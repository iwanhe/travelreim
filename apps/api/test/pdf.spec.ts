import { Prisma } from '@prisma/client';
import { mkdirSync, mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import sharp from 'sharp';
import { ClaimTravel } from '../src/claim-form';
import { PdfService } from '../src/pdf.service';
import { StorageService } from '../src/storage.service';

const pageCount = (pdf: Buffer) => (pdf.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length;

describe('PdfService', () => {
  let root: string;
  beforeAll(async () => {
    root = mkdtempSync(join(tmpdir(), 'travelreim-pdf-'));
    mkdirSync(join(root, 'receipts'));
    process.env.STORAGE_ROOT = root;
    const image = (width: number, height: number, name: string) =>
      sharp({ create: { width, height, channels: 3, background: '#5a8cc8' } }).jpeg().toFile(join(root, 'receipts', name));
    await image(900, 1600, 'portrait.jpg');
    await image(1600, 900, 'landscape.jpg');
  });
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  const date = new Date('2026-12-27');
  const travel = (receipts: number, storageName?: string, extra: object = {}) => ({
    travelNo: 'TR-TEST', origin: null, destination: 'Semarang', purpose: 'Kunjungan kerja', startDate: date, endDate: date,
    startTime: null, endTime: null, travelType: null, requestNo: null, mealCap: null, laundryCap: null, notice: null, notes: null, submittedAt: null,
    owner: { name: 'Tester', employeeNo: null, position: null, department: null, costCenter: null, approverName: null },
    expenses: Array.from({ length: receipts }, (_, i) => ({
      category: 'MEAL', amount: new Prisma.Decimal('125000'), quantity: null, expenseDate: date,
      description: 'Makan siang bersama tim proyek '.repeat(8),
      receipts: [{ storageName: storageName ?? (i % 2 ? 'landscape.jpg' : 'portrait.jpg') }],
    })),
    ...extra,
  }) as unknown as ClaimTravel;

  const cases = [2, 4, 6].flatMap(perPage => [0, 1, 4, 5, 6, 10, 12, 20].map(n => [n, perPage] as const));
  it.each(cases)('%i receipts at %i per page', async (n, perPage) => {
    const pdf = await new PdfService(new StorageService()).generate(travel(n), perPage);
    expect(pageCount(pdf)).toBe(1 + Math.ceil(n / perPage));
  });

  it('still renders when a receipt file is missing', async () => {
    expect(pageCount(await new PdfService(new StorageService()).generate(travel(4, 'missing.jpg'), 4))).toBe(2);
  });

  it('keeps the form on one page when every field is as long as allowed', async () => {
    const long = 'Perjalanan dinas panjang '.repeat(8), notes = 'Keterangan yang panjang. '.repeat(40);
    const owner = { name: long, employeeNo: long, position: long, department: long, costCenter: long, approverName: long };
    const pdf = await new PdfService(new StorageService()).generate(travel(0, undefined, { owner, origin: long, destination: long, purpose: long, requestNo: long, notice: long + long, notes }), 4);
    expect(pageCount(pdf)).toBe(1);
  });
});
