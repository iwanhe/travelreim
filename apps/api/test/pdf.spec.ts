import { mkdirSync, mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import sharp from 'sharp';
import { PdfService } from '../src/pdf.service';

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

  const travel = (receipts: number, storageName?: string) => ({
    travelNo: 'TR-TEST',
    employee: { name: 'Tester' },
    destination: 'Semarang',
    expenses: Array.from({ length: receipts }, (_, i) => ({
      category: 'MEAL', amount: '125000', expenseDate: new Date('2026-12-27'),
      description: 'Makan siang bersama tim proyek '.repeat(8),
      receipts: [{ storageName: storageName ?? (i % 2 ? 'landscape.jpg' : 'portrait.jpg') }],
    })),
  });

  const cases = [2, 4, 6].flatMap(perPage => [0, 1, 4, 5, 6, 10, 12, 20].map(n => [n, perPage] as const));
  it.each(cases)('%i receipts at %i per page', async (n, perPage) => {
    const pdf = await new PdfService().generate(travel(n), perPage);
    expect(pageCount(pdf)).toBe(1 + Math.ceil(n / perPage));
  });

  it('still renders when a receipt file is missing', async () => {
    expect(pageCount(await new PdfService().generate(travel(4, 'missing.jpg'), 4))).toBe(2);
  });
});
