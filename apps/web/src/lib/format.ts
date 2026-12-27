import type { Expense } from './api';

const rupiahFormat = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0, maximumFractionDigits: 2 });
export const rupiah = (value: number) => rupiahFormat.format(value);

// Summed in cents so that decimals stay exact.
export const total = (expenses: Expense[]) => expenses.reduce((sum, e) => sum + Math.round(Number(e.amount) * 100), 0) / 100;

/** "125000.5" from the API becomes "125.000,5" in the form. */
export const toAmountInput = (value: string) => formatAmount(value.replace('.', ','));

/** Groups thousands while typing. The comma is the decimal separator. */
export function formatAmount(text: string): string {
  const [whole, ...rest] = text.replace(/[^\d,]/g, '').split(',');
  const grouped = whole.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+$)/g, '.');
  return rest.length ? `${grouped || '0'},${rest.join('').slice(0, 2)}` : grouped;
}

export const parseAmount = (text: string) => text.replace(/\./g, '').replace(',', '.').replace(/\.$/, '');

export const dateOnly = (iso: string) => iso.slice(0, 10);

export function today(): string {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
}

// Dates carry no time; reading them as UTC keeps the day the same in every time zone.
const format = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat('id-ID', { ...options, timeZone: 'UTC' });
  return (iso: string) => formatter.format(new Date(iso));
};
export const longDate = format({ weekday: 'long', day: 'numeric', month: 'long' });
const dayMonthYear = format({ day: 'numeric', month: 'short', year: 'numeric' });
const dayMonth = format({ day: 'numeric', month: 'short' });

export function dateRange(start: string, end: string): string {
  if (dateOnly(start) === dateOnly(end)) return dayMonthYear(start);
  if (start.slice(0, 7) === end.slice(0, 7)) return `${Number(start.slice(8, 10))}–${dayMonthYear(end)}`;
  return `${start.slice(0, 4) === end.slice(0, 4) ? dayMonth(start) : dayMonthYear(start)} – ${dayMonthYear(end)}`;
}
