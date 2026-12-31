import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import sharp from 'sharp';
import { ClaimForm, ClaimTravel, claimForm, components } from './claim-form';
import { StorageService } from './storage.service';

type Doc = InstanceType<typeof PDFDocument>;
type Style = { fill?: string; color?: string; bold?: boolean; italic?: boolean; size?: number; align?: 'left' | 'center' | 'right'; top?: boolean; border?: boolean };

const LEFT = 42, WIDTH = 511;
const DARK = '#1e293b', NAVY = '#1b365d', BAR = '#2c5282', LABEL = '#ebf3fa', RULE = '#cbd5e1';
const number = (value: number) => value.toLocaleString('id-ID', { maximumFractionDigits: 2 });

@Injectable()
export class PdfService {
  constructor(private storage: StorageService) {}

  /** Throws when PDFKit cannot load its fonts or Sharp cannot process images. */
  async check(): Promise<void> {
    new PDFDocument().font('Helvetica-Bold').font('Helvetica-Oblique').font('Helvetica');
    await sharp({ create: { width: 1, height: 1, channels: 3, background: '#fff' } }).jpeg().toBuffer();
  }

  async generate(travel: ClaimTravel, perPage: number): Promise<Buffer> {
    if (![2, 4, 6].includes(perPage)) throw new Error('perPage must be 2, 4, or 6');
    const doc = new PDFDocument({ size: 'A4', margin: 36, info: { Title: `LPJ ${travel.travelNo}`, Author: 'TRAVELREIM' } });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    const finished = new Promise<Buffer>((resolve, reject) => { doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject); });
    this.form(doc, claimForm(travel));
    await this.receipts(doc, travel, perPage);
    doc.end();
    return finished;
  }

  /** First page: the claim form. Column widths follow the Excel form, with more room for the employee's details. */
  private form(doc: Doc, form: ClaimForm) {
    const font = (s: Style) => doc.font(s.bold ? 'Helvetica-Bold' : s.italic ? 'Helvetica-Oblique' : 'Helvetica').fontSize(s.size ?? 9);
    const heightOf = (text: string, width: number, s: Style = {}) => { font(s); return doc.heightOfString(text || ' ', { width: width - 12 }) + 10; };
    const cell = (x: number, y: number, width: number, height: number, text: string, s: Style = {}) => {
      if (s.fill) doc.rect(x, y, width, height).fill(s.fill);
      if (s.border !== false) doc.rect(x, y, width, height).lineWidth(0.7).stroke(RULE);
      if (!text) return;
      const textHeight = heightOf(text, width, s) - 10;
      // The height limit keeps very long text inside its cell and on this page.
      doc.fillColor(s.color ?? DARK).text(text, x + 6, s.top ? y + 6 : y + Math.max(3, (height - textHeight) / 2 + 1), { width: width - 12, height: height - 5, align: s.align ?? 'left', ellipsis: true });
    };
    const bar = (y: number, text: string) => { cell(LEFT, y, WIDTH, 20, text, { fill: BAR, color: '#ffffff', bold: true, border: false }); return y + 20; };

    let y = 48;
    cell(LEFT, y, WIDTH, 26, form.title, { fill: NAVY, color: '#ffffff', bold: true, size: 13, align: 'center', border: false });
    y += 26;
    if (form.notice) {
      const style: Style = { fill: '#fff8e1', color: '#92400e', bold: true, size: 8, align: 'center' };
      const height = Math.min(60, Math.max(22, heightOf(form.notice, WIDTH, style)));
      cell(LEFT, y, WIDTH, height, form.notice, style);
      y += height;
    }
    y = bar(y + 8, 'DATA PERJALANAN DINAS (RUTE & TUJUAN)');
    const label: Style = { fill: LABEL, bold: true };
    const half = [130, 125, 116, 140];
    for (const row of form.details) {
      const height = Math.min(56, Math.max(22, ...row.map((text, i) => heightOf(text, half[i], i % 2 ? {} : label))));
      let x = LEFT;
      row.forEach((text, i) => { cell(x, y, half[i], height, text, i % 2 ? {} : label); x += half[i]; });
      y += height;
    }

    y = bar(y + 8, '1. PERINCIAN BIAYA');
    const columns = [30, 243, 60, 78, 100];
    const aligns: Style['align'][] = ['center', 'left', 'center', 'center', 'right'];
    const tableRow = (values: string[], height: number, style: (i: number) => Style) => {
      let x = LEFT;
      values.forEach((text, i) => { cell(x, y, columns[i], height, text, style(i)); x += columns[i]; });
      y += height;
    };
    tableRow(['No', 'Komponen Biaya', 'Qty', 'Satuan', 'Nominal (Rp)'], 21, () => ({ ...label, align: 'center' }));
    for (const row of form.rows) {
      tableRow([row.no, row.label, row.qty === null ? '' : number(row.qty), row.unit, number(row.amount)], 20, i => ({ align: aligns[i] }));
    }
    const total: Style = { fill: LABEL, bold: true, color: NAVY, align: 'right' };
    cell(LEFT, y, WIDTH - 100, 22, 'TOTAL', total);
    cell(LEFT + WIDTH - 100, y, 100, 22, number(form.total), total);
    y += 22;

    y = bar(y + 8, '2. KETERANGAN LAIN - LAIN');
    const notes: Style = { size: 8, italic: true, color: '#475569', top: true };
    const notesHeight = Math.min(150, Math.max(42, heightOf(form.notes, WIDTH, notes)));
    cell(LEFT, y, WIDTH, notesHeight, form.notes, notes);
    y += notesHeight + 10;
    cell(LEFT, y, WIDTH, 18, form.signedAt, { border: false });
    y += 18;
    const left = 255, right = WIDTH - left;
    const signature = (height: number, a: string, b: string, s: Style = {}) => {
      cell(LEFT, y, left, height, a, { align: 'center', ...s });
      cell(LEFT + left, y, right, height, b, { align: 'center', ...s });
      y += height;
    };
    signature(18, 'Diajukan oleh Karyawan,', 'Menyetujui,', label);
    signature(52, '', '');
    signature(18, `( ${form.employee} )`, `( ${form.approver} )`);
  }

  private async receipts(doc: Doc, travel: ClaimTravel, perPage: number) {
    const receipts = travel.expenses.flatMap(expense => expense.receipts.map(receipt => ({ ...receipt, expense })));
    const labels = Object.fromEntries(components.map(c => [c.category, c.label]));
    const columns = perPage === 2 ? 1 : 2;
    const rows = perPage / columns;
    // The grid must end above the bottom margin: PDFKit adds a page for any text placed below it.
    const gridTop = 68, gap = 12;
    const gridHeight = doc.page.height - doc.page.margins.bottom - gridTop;
    const cellW = (WIDTH - gap * (columns - 1)) / columns;
    const cellH = (gridHeight - gap * (rows - 1)) / rows;
    // About 200 dpi at the printed size. Keeps the file small enough to mail, and for Vercel to return.
    const longestSide = { 2: 1400, 4: 1100, 6: 900 }[perPage]!;
    const load = async (storageName: string) => {
      const image = await this.storage.read(storageName);
      return image && sharp(image).resize(longestSide, longestSide, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 78 }).toBuffer().catch(() => null);
    };
    for (let offset = 0; offset < receipts.length; offset += perPage) {
      const items = receipts.slice(offset, offset + perPage);
      const images = await Promise.all(items.map(item => load(item.storageName)));
      doc.addPage().font('Helvetica');
      doc.fontSize(12).fillColor(NAVY).text(`${travel.travelNo} - Bukti Pengeluaran`, LEFT, 30);
      doc.fontSize(8).fillColor('#64748b').text(`Halaman ${Math.floor(offset / perPage) + 1} dari ${Math.ceil(receipts.length / perPage)}`, LEFT, 47);
      items.forEach((item, i) => {
        const x = LEFT + (i % columns) * (cellW + gap);
        const top = gridTop + Math.floor(i / columns) * (cellH + gap);
        doc.roundedRect(x, top, cellW, cellH, 5).lineWidth(0.7).stroke(RULE);
        const image = images[i];
        if (image) doc.image(image, x + 8, top + 8, { fit: [cellW - 16, cellH - 68], align: 'center', valign: 'center' });
        else { doc.fontSize(9).fillColor('#b91c1c').text('Gambar bukti tidak dapat dibaca', x + 10, top + 20, { width: cellW - 20 }); }
        const metaY = top + cellH - 48;
        doc.moveTo(x + 8, metaY - 6).lineTo(x + cellW - 8, metaY - 6).stroke('#e2e8f0');
        const { expense } = item;
        doc.fontSize(8).fillColor(DARK).text(`${labels[expense.category]}: ${expense.description}`, x + 8, metaY, { width: cellW - 16, height: 20, ellipsis: true });
        doc.fillColor('#475569').text(`${expense.expenseDate.toLocaleDateString('id-ID', { timeZone: 'UTC' })}, Rp ${number(expense.amount.toNumber())}`, x + 8, metaY + 20, { width: cellW - 16, height: 10, ellipsis: true });
      });
    }
  }
}
