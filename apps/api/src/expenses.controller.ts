import { Body, Controller, Delete, HttpCode, NotFoundException, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { PartialType } from '@nestjs/mapped-types';
import { ExpenseCategory } from '@prisma/client';
import { IsDateString, IsIn, IsOptional, IsString, Matches, MinLength } from 'class-validator';
import { PrismaService } from './prisma.service';
import { StorageService } from './storage.service';
import { UserId } from './user-id.decorator';

class CreateExpenseDto {
  @IsIn(Object.values(ExpenseCategory)) category!: ExpenseCategory;
  @IsDateString() expenseDate!: string;
  @IsString() @MinLength(1) description!: string;
  // A string keeps the exact decimal value; the limits match Decimal(18,2).
  @Matches(/^(?=.*[1-9])\d{1,16}(\.\d{1,2})?$/, { message: 'amount must be a positive number with at most 2 decimals' }) amount!: string;
  @IsOptional() @IsString() merchant?: string;
  // Nights for a hotel, days covered by a meal or laundry bill, litres for fuel.
  @IsOptional() @Matches(/^(?=.*[1-9])\d{1,6}(\.\d{1,2})?$/, { message: 'quantity must be a positive number with at most 2 decimals' }) quantity?: string | null;
}
class UpdateExpenseDto extends PartialType(CreateExpenseDto, { skipNullProperties: false }) {}

@Controller()
export class ExpensesController {
  constructor(private prisma: PrismaService, private storage: StorageService) {}

  @Post('travels/:id/expenses')
  async create(@UserId() ownerId: string, @Param('id', ParseUUIDPipe) travelId: string, @Body() dto: CreateExpenseDto) {
    if (!(await this.prisma.travelRequest.count({ where: { id: travelId, ownerId } }))) throw new NotFoundException();
    return this.prisma.expenseItem.create({ data: { ...dto, expenseDate: new Date(dto.expenseDate), travelId }, include: { receipts: true } });
  }

  @Patch('expenses/:id')
  async update(@UserId() ownerId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateExpenseDto) {
    await this.find(ownerId, id);
    const expenseDate = dto.expenseDate ? new Date(dto.expenseDate) : undefined;
    return this.prisma.expenseItem.update({ where: { id }, data: { ...dto, expenseDate }, include: { receipts: true } });
  }

  @Delete('expenses/:id')
  @HttpCode(204)
  async remove(@UserId() ownerId: string, @Param('id', ParseUUIDPipe) id: string) {
    const expense = await this.find(ownerId, id);
    await this.prisma.expenseItem.delete({ where: { id } });
    await this.storage.remove(expense.receipts.map(r => r.storageName));
  }

  private async find(ownerId: string, id: string) {
    const expense = await this.prisma.expenseItem.findFirst({ where: { id, travel: { ownerId } }, include: { receipts: true } });
    if (!expense) throw new NotFoundException();
    return expense;
  }
}
