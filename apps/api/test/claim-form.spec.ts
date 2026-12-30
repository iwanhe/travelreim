import { Prisma } from '@prisma/client';
import { ClaimTravel, claimForm } from '../src/claim-form';

const expense = (category: string, amount: string, quantity: string | null = null, day = '2026-12-27') => ({
  category, amount: new Prisma.Decimal(amount), quantity: quantity && new Prisma.Decimal(quantity), expenseDate: new Date(day), receipts: [],
});
const form = (expenses: object[], extra: object = {}) => claimForm({
  owner: { name: 'Tester', employeeNo: '123', approverName: null }, destination: 'Semarang', purpose: 'Kunjungan',
  startDate: new Date('2026-12-27'), startTime: '07:30', endDate: new Date('2026-12-29'), endTime: null,
  travelType: 'WITH_BREAKFAST', submittedAt: null, notes: null, expenses, ...extra,
} as unknown as ClaimTravel);
const row = (expenses: object[], label: string) => form(expenses).rows.find(r => r.label.includes(label));

describe('claimForm', () => {
  it('lists all six components in the order of the form', () => {
    expect(form([]).rows.map(r => `${r.no} ${r.label}`)).toEqual([
      'a. Fasilitas Transportasi (Pesawat, Kereta, Travel)', 'b. Fasilitas Tempat Tinggal (Hotel)',
      'c. Uang Transport Dari/Ke Bandara/Stasiun', 'd. Uang Makan', 'e. Fasilitas Laundry', 'f. BBM',
    ]);
  });

  it('adds amounts exactly', () => {
    const result = form([expense('MEAL', '0.10'), expense('MEAL', '0.20'), expense('FUEL', '300000')]);
    expect(result.rows[3].amount).toBe(0.3);
    expect(result.total).toBe(300000.3);
  });

  it('counts meal days, unless the number of days was entered', () => {
    const meals = [expense('MEAL', '1'), expense('MEAL', '1'), expense('MEAL', '1', null, '2026-12-28')];
    expect(row(meals, 'Makan')).toMatchObject({ qty: 2, unit: 'Hari' });
    expect(row([expense('MEAL', '450000', '3')], 'Makan')).toMatchObject({ qty: 3, unit: 'Hari' });
  });

  it('adds up hotel nights', () => {
    expect(row([expense('HOTEL', '1', '2'), expense('HOTEL', '1', '1')], 'Hotel')).toMatchObject({ qty: 3, unit: 'Malam' });
  });

  it('shows litres only when every fuel receipt has them', () => {
    expect(row([expense('FUEL', '1', '20.5'), expense('FUEL', '1', '10')], 'BBM')).toMatchObject({ qty: 30.5, unit: 'Liter' });
    expect(row([expense('FUEL', '1', '20.5'), expense('FUEL', '1')], 'BBM')).toMatchObject({ qty: 2, unit: 'Struk' });
  });

  it('shows dates with their times, and signs with the submission date in Jakarta', () => {
    expect(form([]).details[4]).toEqual(['Tanggal Berangkat (Jam)', '27 Desember 2026 (07:30)', 'Tanggal Kembali (Jam)', '29 Desember 2026']);
    expect(form([]).signedAt).toMatch(/^Jakarta, +2026$/);
    expect(form([], { submittedAt: new Date('2026-12-29T18:00:00Z') }).signedAt).toBe('Jakarta, 30 Desember 2026');
  });
});
