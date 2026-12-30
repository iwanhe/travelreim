import { Injectable } from '@nestjs/common';
import { Alignment, Borders, Cell, Font, Workbook } from 'exceljs';
import { ClaimTravel, claimForm } from './claim-form';

const line = { style: 'thin' as const, color: { argb: 'FFCBD5E1' } };
const border: Partial<Borders> = { top: line, left: line, bottom: line, right: line };
const DARK = 'FF1E293B', NAVY = 'FF1B365D', BAR = 'FF2C5282', LABEL = 'FFEBF3FA', WHITE = 'FFFFFFFF';

@Injectable()
export class ExcelService {
  async generate(travel: ClaimTravel): Promise<Buffer> {
    const form = claimForm(travel);
    const book = new Workbook();
    const sheet = book.addWorksheet('LPJ', {
      views: [{ showGridLines: false }],
      pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 1 },
    });
    sheet.columns = [6, 40, 14, 24, 22].map(width => ({ width }));

    const paint = (cell: Cell, fill: string, font: Partial<Font>, horizontal: Alignment['horizontal'], boxed = true) => {
      cell.font = { name: 'Calibri', size: 10, color: { argb: DARK }, ...font };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fill } };
      cell.alignment = { horizontal, vertical: 'middle', wrapText: true };
      if (boxed) cell.border = border;
    };
    const put = (range: string, value: string | number | null, ...style: [string, Partial<Font>, Alignment['horizontal'], boolean?]) => {
      const [first, last] = range.split(':');
      if (last) sheet.mergeCells(range);
      const cell = sheet.getCell(first);
      cell.value = value;
      paint(cell, ...style);
      return cell;
    };
    const bar = (row: number, text: string) => { put(`A${row}:E${row}`, text, BAR, { bold: true, color: { argb: WHITE } }, 'left', false); sheet.getRow(row).height = 20; };
    const bold = { bold: true };

    put('A1:E1', form.title, NAVY, { bold: true, size: 13, color: { argb: WHITE } }, 'center', false);
    sheet.getRow(1).height = 26;
    if (form.notice) {
      put('A2:E2', form.notice, 'FFFFF8E1', { bold: true, size: 9, color: { argb: 'FF92400E' } }, 'center');
      sheet.getRow(2).height = 12 * Math.max(2, Math.ceil(form.notice.length / 110));
    }
    sheet.getRow(3).height = 8;
    bar(4, 'DATA PERJALANAN DINAS (RUTE & TUJUAN)');
    // Column C is narrow in the original form, so rows grow to keep long names readable.
    form.details.forEach(([leftLabel, left, rightLabel, right], index) => {
      const row = 5 + index;
      put(`A${row}:B${row}`, leftLabel, LABEL, bold, 'left');
      put(`C${row}`, left, WHITE, {}, 'left');
      put(`D${row}`, rightLabel, LABEL, bold, 'left');
      put(`E${row}`, right, WHITE, {}, 'left');
      sheet.getRow(row).height = Math.max(22, 14 * Math.max(Math.ceil(left.length / 11), Math.ceil(right.length / 19)));
    });
    sheet.getRow(11).height = 8;
    bar(12, '1. PERINCIAN BIAYA');
    ['No', 'Komponen Biaya', 'Qty', 'Satuan', 'Nominal (Rp)'].forEach((text, i) => put(`${'ABCDE'[i]}13`, text, LABEL, bold, 'center'));
    sheet.getRow(13).height = 21;
    form.rows.forEach((item, index) => {
      const row = 14 + index;
      put(`A${row}`, item.no, WHITE, {}, 'center');
      put(`B${row}`, item.label, WHITE, {}, 'left');
      put(`C${row}`, item.qty, WHITE, {}, 'center');
      put(`D${row}`, item.unit, WHITE, {}, 'center');
      put(`E${row}`, item.amount, WHITE, {}, 'right').numFmt = '#,##0';
      sheet.getRow(row).height = 20;
    });
    put('A20:D20', 'TOTAL', LABEL, { bold: true, color: { argb: NAVY } }, 'right');
    const total = put('E20', null, LABEL, { bold: true, color: { argb: NAVY } }, 'right');
    total.value = { formula: 'SUM(E14:E19)', result: form.total };
    total.numFmt = '#,##0';
    sheet.getRow(20).height = 22;
    sheet.getRow(21).height = 8;
    bar(22, '2. KETERANGAN LAIN - LAIN');
    const notes = put('A23:E23', form.notes, WHITE, { size: 9, italic: true, color: { argb: 'FF475569' } }, 'left');
    notes.alignment = { ...notes.alignment, vertical: 'top' };
    sheet.getRow(23).height = Math.max(42, 13 * form.notes.split('\n').reduce((n, text) => n + Math.max(1, Math.ceil(text.length / 110)), 0));
    sheet.getRow(24).height = 10;
    put('A25:E25', form.signedAt, WHITE, {}, 'left', false);
    put('A26:B26', 'Diajukan oleh Karyawan,', LABEL, bold, 'center');
    put('C26:E26', 'Menyetujui,', LABEL, bold, 'center');
    put('A27:B27', null, WHITE, {}, 'center');
    put('C27:E27', null, WHITE, {}, 'center');
    put('A28:B28', `( ${form.employee} )`, WHITE, {}, 'center');
    put('C28:E28', `( ${form.approver} )`, WHITE, {}, 'center');
    [18, 18, 48, 18].forEach((height, i) => { sheet.getRow(25 + i).height = height; });
    return Buffer.from(await book.xlsx.writeBuffer());
  }
}
