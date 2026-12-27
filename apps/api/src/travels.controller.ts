import { Body, Controller, Get, Param, Post, Query, Req, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { IsDateString, IsIn, IsOptional, IsString, MinLength } from 'class-validator';
import { PrismaService } from './prisma.service';
import { PdfService } from './pdf.service';
import { Response } from 'express';
import { Res } from '@nestjs/common';

class CreateTravelDto {
  @IsString() @MinLength(2) destination!: string;
  @IsString() @MinLength(3) purpose!: string;
  @IsDateString() startDate!: string;
  @IsDateString() endDate!: string;
  @IsIn(['FINANCE_ONLY', 'MANAGER_FINANCE']) approvalMode!: string;
}
class CreateExpenseDto {
  @IsIn(['MEAL', 'TRANSPORT', 'LAUNDRY']) category!: 'MEAL'|'TRANSPORT'|'LAUNDRY';
  @IsDateString() expenseDate!: string;
  @IsString() description!: string;
  @IsString() amount!: string;
  @IsOptional() @IsString() merchant?: string;
}

@Controller('travels')
export class TravelsController {
  constructor(private prisma: PrismaService, private pdf: PdfService) {}

  // MVP note: in production, derive req.user only from a verified JWT guard.
  private actor(req: any) {
    if (!req.user?.sub || !req.user?.role) throw new ForbiddenException('Authentication required');
    return req.user as { sub: string; role: string };
  }

  @Get()
  async list(@Req() req: any) {
    const actor = this.actor(req);
    return this.prisma.travelRequest.findMany({
      where: actor.role === 'ADMIN' || actor.role === 'FINANCE' ? {} : { employeeId: actor.sub },
      include: { expenses: { include: { receipts: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Post()
  async create(@Req() req: any, @Body() dto: CreateTravelDto) {
    const actor = this.actor(req);
    if (new Date(dto.endDate) < new Date(dto.startDate)) throw new BadRequestException('End date must be on or after start date');
    const travelNo = `TR-${new Date().getFullYear()}-${Date.now().toString().slice(-8)}`;
    return this.prisma.travelRequest.create({
      data: { ...dto, travelNo, employeeId: actor.sub, startDate: new Date(dto.startDate), endDate: new Date(dto.endDate) },
    });
  }

  @Get(':id')
  async detail(@Req() req: any, @Param('id') id: string) {
    const actor = this.actor(req);
    const travel = await this.prisma.travelRequest.findUnique({
      where: { id }, include: { expenses: { include: { receipts: true } }, approvals: true },
    });
    if (!travel) throw new NotFoundException();
    if (actor.role === 'EMPLOYEE' && travel.employeeId !== actor.sub) throw new ForbiddenException();
    return travel;
  }

  @Post(':id/expenses')
  async addExpense(@Req() req: any, @Param('id') id: string, @Body() dto: CreateExpenseDto) {
    const actor = this.actor(req);
    const travel = await this.prisma.travelRequest.findUnique({ where: { id } });
    if (!travel) throw new NotFoundException();
    if (travel.employeeId !== actor.sub || travel.status !== 'DRAFT' && travel.status !== 'REVISION_REQUIRED') throw new ForbiddenException();
    if (!Number.isFinite(Number(dto.amount)) || Number(dto.amount) <= 0) throw new BadRequestException('Amount must be positive');
    return this.prisma.expenseItem.create({ data: { ...dto, amount: dto.amount, expenseDate: new Date(dto.expenseDate), travelId: id } });
  }

  @Post(':id/submit')
  async submit(@Req() req: any, @Param('id') id: string) {
    const actor = this.actor(req);
    const travel = await this.prisma.travelRequest.findUnique({ where: { id }, include: { expenses: { include: { receipts: true } } } });
    if (!travel || travel.employeeId !== actor.sub) throw new ForbiddenException();
    if (!travel.expenses.length || travel.expenses.some(e => !e.receipts.length)) throw new BadRequestException('Every expense must have at least one receipt');
    if (!['DRAFT', 'REVISION_REQUIRED'].includes(travel.status)) throw new BadRequestException('Invalid status transition');
    return this.prisma.travelRequest.update({ where: { id }, data: { status: 'SUBMITTED', submittedAt: new Date() } });
  }

  @Post(':id/approve')
  async approve(@Req() req: any, @Param('id') id: string) {
    const actor = this.actor(req);
    const travel = await this.prisma.travelRequest.findUnique({ where: { id } });
    if (!travel) throw new NotFoundException();
    const managerRequired = travel.approvalMode === 'MANAGER_FINANCE';
    let stage: 'MANAGER'|'FINANCE';
    let next: any;
    if (managerRequired && travel.status === 'SUBMITTED' && ['MANAGER','ADMIN'].includes(actor.role)) {
      stage = 'MANAGER'; next = 'MANAGER_APPROVED';
    } else if ((!managerRequired && travel.status === 'SUBMITTED' || managerRequired && travel.status === 'MANAGER_APPROVED') && ['FINANCE','ADMIN'].includes(actor.role)) {
      stage = 'FINANCE'; next = 'APPROVED';
    } else throw new ForbiddenException('Not authorized for this approval stage');
    return this.prisma.$transaction(async tx => {
      await tx.approval.create({ data: { travelId: id, approverId: actor.sub, stage, decision: 'APPROVED' } });
      return tx.travelRequest.update({ where: { id }, data: { status: next } });
    });
  }

  @Post(':id/request-revision')
  async requestRevision(@Req() req: any, @Param('id') id: string, @Body() body: { comments: string }) {
    const actor = this.actor(req);
    if (!['MANAGER','FINANCE','ADMIN'].includes(actor.role)) throw new ForbiddenException();
    return this.prisma.$transaction(async tx => {
      await tx.approval.create({ data: { travelId: id, approverId: actor.sub, stage: actor.role === 'MANAGER' ? 'MANAGER' : 'FINANCE', decision: 'REVISION_REQUIRED', comments: body.comments } });
      return tx.travelRequest.update({ where: { id }, data: { status: 'REVISION_REQUIRED' } });
    });
  }

  @Post(':id/mark-paid')
  async markPaid(@Req() req: any, @Param('id') id: string) {
    const actor = this.actor(req);
    if (!['FINANCE','ADMIN'].includes(actor.role)) throw new ForbiddenException();
    return this.prisma.travelRequest.update({ where: { id, status: 'APPROVED' }, data: { status: 'PAID', paidAt: new Date() } });
  }

  @Get(':id/pdf')
  async pdfFile(@Req() req: any, @Param('id') id: string, @Query('perPage') perPage: string, @Res() res: Response) {
    const actor = this.actor(req);
    const travel = await this.prisma.travelRequest.findUnique({ where: { id }, include: { expenses: { include: { receipts: true } }, employee: true } });
    if (!travel) throw new NotFoundException();
    if (actor.role === 'EMPLOYEE' && travel.employeeId !== actor.sub) throw new ForbiddenException();
    const count = [2,4,6].includes(Number(perPage)) ? Number(perPage) : 4;
    const buffer = await this.pdf.generate(travel, count);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${travel.travelNo}-reimbursement.pdf"`);
    res.send(buffer);
  }
}
