import { ExpenseCategory, Prisma } from '@prisma/client';
import { claim, tripDays } from './claim';

export type ClaimTravel = Prisma.TravelRequestGetPayload<{ include: { owner: true; expenses: { include: { receipts: true } } } }>;
type Expense = ClaimTravel['expenses'][number];

/** The cost components of the claim form, in the order in which it lists them. */
export const components: { category: ExpenseCategory; label: string }[] = [
  { category: 'TRANSPORT', label: 'Fasilitas Transportasi (Pesawat, Kereta, Travel)' },
  { category: 'HOTEL', label: 'Fasilitas Tempat Tinggal (Hotel)' },
  { category: 'LOCAL_TRANSPORT', label: 'Uang Transport Dari/Ke Bandara/Stasiun' },
  { category: 'MEAL', label: 'Uang Makan' },
  { category: 'LAUNDRY', label: 'Fasilitas Laundry' },
  { category: 'FUEL', label: 'BBM' },
];

const travelTypes = { WITHOUT_BREAKFAST: 'Tanpa Breakfast', WITH_BREAKFAST: 'Dengan Breakfast' };
// Dates carry no time, so they are read as UTC to stay on the same day in every time zone.
const longDate = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const jakartaDate = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' });
const withTime = (date: Date, time: string | null) => longDate.format(date) + (time ? ` (${time})` : '');

const sum = (values: (Prisma.Decimal | null)[]) =>
  values.reduce<Prisma.Decimal>((total, value) => total.plus(value ?? 0), new Prisma.Decimal(0)).toNumber();

function quantity(category: ExpenseCategory, expenses: Expense[], days: number): { qty: number | null; unit: string } {
  const entered = expenses.filter(e => e.quantity !== null).map(e => e.quantity);
  switch (category) {
    case 'HOTEL':
      return { qty: entered.length ? sum(entered) : null, unit: 'Malam' };
    case 'MEAL':
      if (!expenses.length) return { qty: null, unit: 'Hari' };
      return { qty: entered.length ? sum(entered) : days, unit: 'Hari' };
    case 'FUEL': // Litres only add up when every receipt has them; otherwise count the receipts.
      if (!expenses.length) return { qty: null, unit: 'Liter / Struk' };
      return entered.length === expenses.length ? { qty: sum(entered), unit: 'Liter' } : { qty: expenses.length, unit: 'Struk' };
    default:
      return { qty: null, unit: '' };
  }
}

const rupiah = (value: number) => `Rp ${value.toLocaleString('id-ID', { maximumFractionDigits: 2 })}`;

/** Everything the claim form shows, shared by the PDF and the Excel version. */
export function claimForm(travel: ClaimTravel) {
  const { owner } = travel;
  const claimed = claim(travel);
  const result = (category: ExpenseCategory) => claimed.categories.find(c => c.category === category)!;
  const days = tripDays(travel);
  // Says how each budget was reached, and why the receipts may add up to more than the claim.
  const capNotes = ([['uang makan', 'MEAL', travel.mealCap], ['laundry', 'LAUNDRY', travel.laundryCap]] as const).flatMap(([label, category, cap]) => {
    const { spent, limit } = result(category);
    if (!cap || !limit || !spent) return [];
    return `Plafon ${label}: ${days} hari x ${rupiah(cap.toNumber())} = ${rupiah(limit)}.${spent > limit ? ` Total struk ${rupiah(spent)}, diajukan sebesar plafon.` : ''}`;
  });
  const rows = components.map(({ category, label }, index) => {
    const expenses = travel.expenses.filter(e => e.category === category);
    return { no: `${'abcdef'[index]}.`, label, ...quantity(category, expenses, days), amount: result(category).amount };
  });
  const year = travel.endDate.getUTCFullYear();
  return {
    title: 'LAPORAN KLAIM PERJALANAN DINAS (LPJ)',
    notice: travel.notice,
    details: [
      ['Nama Karyawan', owner.name, 'NIK', owner.employeeNo],
      ['Jabatan', owner.position, 'No. Request ProInt (Bila Ada)', travel.requestNo],
      ['Departemen / Unit', owner.department, 'Cost Center', owner.costCenter],
      ['Tempat Berangkat', travel.origin, 'Tempat Tujuan', travel.destination],
      ['Tanggal Berangkat (Jam)', withTime(travel.startDate, travel.startTime), 'Tanggal Kembali (Jam)', withTime(travel.endDate, travel.endTime)],
      ['Travel Type (Tanpa Breakfast / Dengan Breakfast)', travel.travelType && travelTypes[travel.travelType], 'Tujuan Dinas', travel.purpose],
    ].map(row => row.map(value => value ?? '')) as [string, string, string, string][],
    rows,
    total: claimed.total,
    notes: [travel.notes ?? 'Bukti struk/e-receipt terlampir.', ...capNotes].join('\n'),
    // The date stays open for handwriting until the claim is marked as submitted.
    signedAt: `Jakarta, ${travel.submittedAt ? jakartaDate.format(travel.submittedAt) : `${' '.repeat(40)}${year}`}`,
    employee: owner.name,
    approver: owner.approverName ?? ' '.repeat(45),
  };
}
export type ClaimForm = ReturnType<typeof claimForm>;
