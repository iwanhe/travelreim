import { ExpenseCategory, Prisma } from '@prisma/client';

type Expense = { category: ExpenseCategory; expenseDate: Date; amount: Prisma.Decimal; quantity: Prisma.Decimal | null };
type Caps = { mealCap: Prisma.Decimal | null; laundryCap: Prisma.Decimal | null };

const zero = new Prisma.Decimal(0);
export const day = (date: Date) => date.toISOString().slice(0, 10);

/**
 * What may be claimed for one category. A daily cap applies to each date separately.
 * One bill can cover several days (an expense with a quantity), which raises that date's cap.
 */
export function claimCategory(expenses: Expense[], cap: Prisma.Decimal | null) {
  const dates = new Map<string, Expense[]>();
  for (const expense of expenses) dates.set(day(expense.expenseDate), [...(dates.get(day(expense.expenseDate)) ?? []), expense]);
  let spent = zero, amount = zero, days = zero;
  const over: { date: string; amount: number }[] = [];
  for (const [date, items] of dates) {
    const sum = items.reduce((total, e) => total.plus(e.amount), zero);
    const covered = Prisma.Decimal.max(1, ...items.map(e => e.quantity ?? 0));
    const allowed = cap ? Prisma.Decimal.min(sum, cap.times(covered)) : sum;
    if (sum.gt(allowed)) over.push({ date, amount: sum.minus(allowed).toNumber() });
    spent = spent.plus(sum); amount = amount.plus(allowed); days = days.plus(covered);
  }
  return { spent: spent.toNumber(), amount: amount.toNumber(), days: days.toNumber(), over };
}

export function claim(travel: Caps & { expenses: Expense[] }) {
  const caps: Partial<Record<ExpenseCategory, Prisma.Decimal | null>> = { MEAL: travel.mealCap, LAUNDRY: travel.laundryCap };
  const categories = Object.values(ExpenseCategory).map(category => ({
    category, ...claimCategory(travel.expenses.filter(e => e.category === category), caps[category] ?? null),
  }));
  const add = (key: 'spent' | 'amount') => categories.reduce((total, c) => total.plus(c[key]), zero).toNumber();
  return { spent: add('spent'), total: add('amount'), categories };
}
