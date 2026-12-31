import { ExpenseCategory, Prisma } from '@prisma/client';

type Expense = { category: ExpenseCategory; amount: Prisma.Decimal };
type Travel = { startDate: Date; endDate: Date; mealCap: Prisma.Decimal | null; laundryCap: Prisma.Decimal | null; expenses: Expense[] };

/** Days of the trip, counting both the first and the last. */
export const tripDays = (travel: Pick<Travel, 'startDate' | 'endDate'>) =>
  Math.round((travel.endDate.getTime() - travel.startDate.getTime()) / 86_400_000) + 1;

/** What may be claimed. A daily cap is a budget for the whole trip: days can make up for each other. */
export function claim(travel: Travel) {
  const zero = new Prisma.Decimal(0);
  const caps: Partial<Record<ExpenseCategory, Prisma.Decimal | null>> = { MEAL: travel.mealCap, LAUNDRY: travel.laundryCap };
  const categories = Object.values(ExpenseCategory).map(category => {
    const spent = travel.expenses.filter(e => e.category === category).reduce((total, e) => total.plus(e.amount), zero);
    const limit = caps[category]?.times(tripDays(travel)) ?? null;
    return { category, spent: spent.toNumber(), amount: (limit ? Prisma.Decimal.min(spent, limit) : spent).toNumber(), limit: limit?.toNumber() ?? null };
  });
  const add = (key: 'spent' | 'amount') => categories.reduce((total, c) => total.plus(c[key]), zero).toNumber();
  return { spent: add('spent'), total: add('amount'), categories };
}
