import { applyDecorators, BadRequestException, Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query, Res } from '@nestjs/common';
import { PartialType } from '@nestjs/mapped-types';
import { TravelStatus, TravelType } from '@prisma/client';
import { IsDateString, IsIn, IsOptional, IsString, Matches, MinLength } from 'class-validator';
import { Response } from 'express';
import { claim } from './claim';
import { ExcelService } from './excel.service';
import { OptionalText } from './optional-text.decorator';
import { PdfService } from './pdf.service';
import { PrismaService } from './prisma.service';
import { StorageService } from './storage.service';
import { UserId } from './user-id.decorator';

const OptionalTime = () => applyDecorators(OptionalText(), Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'time must be HH:mm' }));

const OptionalCap = () => applyDecorators(OptionalText(), Matches(/^(?=.*[1-9])\d{1,16}(\.\d{1,2})?$/, { message: 'cap must be a positive number with at most 2 decimals' }));

class CreateTravelDto {
  @IsString() @MinLength(2) destination!: string;
  @IsString() @MinLength(3) purpose!: string;
  @IsDateString() startDate!: string;
  @IsDateString() endDate!: string;
  @OptionalText() origin?: string | null;
  @OptionalTime() startTime?: string | null;
  @OptionalTime() endTime?: string | null;
  @IsOptional() @IsIn(Object.values(TravelType)) travelType?: TravelType | null;
  @OptionalText() requestNo?: string | null;
  @OptionalCap() mealCap?: string | null;
  @OptionalCap() laundryCap?: string | null;
  @OptionalText(300) notice?: string | null;
  @OptionalText(1000) notes?: string | null;
}
class UpdateTravelDto extends PartialType(CreateTravelDto, { skipNullProperties: false }) {
  @IsOptional() @IsIn(Object.values(TravelStatus)) status?: TravelStatus;
}

const withExpenses = {
  expenses: {
    orderBy: [{ expenseDate: 'asc' as const }, { createdAt: 'asc' as const }],
    include: { receipts: { orderBy: { createdAt: 'asc' as const } } },
  },
};

const withClaim = <T extends Parameters<typeof claim>[0]>(travel: T) => ({ ...travel, claim: claim(travel) });

@Controller('travels')
export class TravelsController {
  constructor(private prisma: PrismaService, private pdf: PdfService, private excel: ExcelService, private storage: StorageService) {}

  @Get()
  async list(@UserId() ownerId: string) {
    return (await this.prisma.travelRequest.findMany({ where: { ownerId }, include: withExpenses, orderBy: { startDate: 'desc' } })).map(withClaim);
  }

  @Post()
  async create(@UserId() ownerId: string, @Body() dto: CreateTravelDto) {
    const startDate = new Date(dto.startDate), endDate = new Date(dto.endDate);
    this.checkDates(startDate, endDate);
    const travelNo = `TR-${startDate.getFullYear()}-${Date.now().toString().slice(-8)}`;
    return withClaim(await this.prisma.travelRequest.create({ data: { ...dto, startDate, endDate, travelNo, ownerId }, include: withExpenses }));
  }

  @Get(':id')
  async detail(@UserId() ownerId: string, @Param('id', ParseUUIDPipe) id: string) {
    return withClaim(await this.find(ownerId, id));
  }

  @Patch(':id')
  async update(@UserId() ownerId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTravelDto) {
    const travel = await this.find(ownerId, id);
    const startDate = dto.startDate ? new Date(dto.startDate) : travel.startDate;
    const endDate = dto.endDate ? new Date(dto.endDate) : travel.endDate;
    this.checkDates(startDate, endDate);
    // The dates record when a status was first reached, and are cleared when it is undone.
    const status = dto.status ?? travel.status;
    const submittedAt = status === 'DRAFT' ? null : travel.submittedAt ?? new Date();
    const paidAt = status === 'PAID' ? travel.paidAt ?? new Date() : null;
    return withClaim(await this.prisma.travelRequest.update({ where: { id }, data: { ...dto, startDate, endDate, submittedAt, paidAt }, include: withExpenses }));
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@UserId() ownerId: string, @Param('id', ParseUUIDPipe) id: string) {
    const travel = await this.find(ownerId, id);
    await this.prisma.travelRequest.delete({ where: { id } });
    await this.storage.remove(travel.expenses.flatMap(e => e.receipts.map(r => r.storageName)));
  }

  @Get(':id/pdf')
  async pdfFile(@UserId() ownerId: string, @Param('id', ParseUUIDPipe) id: string, @Query('perPage') perPage: string | undefined, @Res() res: Response) {
    const count = Number(perPage ?? 4);
    if (![2, 4, 6].includes(count)) throw new BadRequestException('perPage must be 2, 4 or 6');
    const travel = await this.findForClaim(ownerId, id);
    const buffer = await this.pdf.generate(travel, count);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${travel.travelNo}-LPJ.pdf"`);
    res.send(buffer);
  }

  @Get(':id/xlsx')
  async excelFile(@UserId() ownerId: string, @Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const travel = await this.findForClaim(ownerId, id);
    const buffer = await this.excel.generate(travel);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${travel.travelNo}-LPJ.xlsx"`);
    res.send(buffer);
  }

  private async findForClaim(ownerId: string, id: string) {
    const travel = await this.prisma.travelRequest.findFirst({ where: { id, ownerId }, include: { ...withExpenses, owner: true } });
    if (!travel) throw new NotFoundException();
    return travel;
  }

  private async find(ownerId: string, id: string) {
    const travel = await this.prisma.travelRequest.findFirst({ where: { id, ownerId }, include: withExpenses });
    if (!travel) throw new NotFoundException();
    return travel;
  }

  private checkDates(start: Date, end: Date) {
    if (end < start) throw new BadRequestException('End date must be on or after start date');
  }
}
