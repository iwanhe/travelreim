import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { join } from 'path';

@Injectable()
export class PdfService {
  async generate(travel: any, perPage: number): Promise<Buffer> {
    if (![2, 4, 6].includes(perPage)) throw new Error('perPage must be 2, 4, or 6');
    const doc = new PDFDocument({ size: 'A4', margin: 36, autoFirstPage: true, bufferPages: false, info: { Title: `Travel reimbursement ${travel.travelNo}`, Author: 'TRAVELREIM' } });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    const finished = new Promise<Buffer>((resolve, reject) => { doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject); });
    const expenses = travel.expenses ?? [];
    const total = expenses.reduce((sum: number, e: any) => sum + Number(e.amount), 0);
    doc.fontSize(22).fillColor('#172033').text('TRAVEL REIMBURSEMENT', { align: 'left' });
    doc.moveDown(0.5).fontSize(12).text(`No: ${travel.travelNo}`);
    doc.text(`Employee: ${travel.employee?.name ?? '-'}`);
    doc.text(`Destination: ${travel.destination ?? '-'}`);
    doc.moveDown(1.5).fontSize(14).text('Ringkasan Pengeluaran');
    const categories = ['MEAL', 'TRANSPORT', 'LAUNDRY'];
    let y = doc.y + 12;
    doc.fontSize(10).fillColor('#334155');
    doc.text('Kategori', 42, y); doc.text('Transaksi', 230, y); doc.text('Total', 330, y, { width: 220, align: 'right' });
    y += 18; doc.moveTo(42, y).lineTo(553, y).strokeColor('#cbd5e1').stroke(); y += 10;
    for (const category of categories) {
      const rows = expenses.filter((e: any) => e.category === category);
      const amount = rows.reduce((s: number, e: any) => s + Number(e.amount), 0);
      doc.text(category, 42, y); doc.text(String(rows.length), 230, y); doc.text(`Rp ${amount.toLocaleString('id-ID')}`, 330, y, { width: 220, align: 'right' }); y += 22;
    }
    doc.moveTo(42, y).lineTo(553, y).stroke(); y += 16;
    doc.fontSize(13).fillColor('#0f172a').text(`TOTAL: Rp ${total.toLocaleString('id-ID')}`, 42, y, { width: 511, align: 'right' });
    const receipts = expenses.flatMap((expense: any) => (expense.receipts ?? []).map((receipt: any) => ({ ...receipt, expense })));
    const columns = perPage === 2 ? 1 : 2;
    const rows = perPage / columns;
    // The grid must end above the bottom margin: PDFKit adds a page for any text placed below it.
    const gridTop = 68, pageWidth = 511, gap = 12;
    const pageHeight = doc.page.height - doc.page.margins.bottom - gridTop;
    const cellW = (pageWidth - gap * (columns - 1)) / columns;
    const cellH = (pageHeight - gap * (rows - 1)) / rows;
    const storage = process.env.STORAGE_ROOT ?? '/var/lib/travelreim';
    for (let offset = 0; offset < receipts.length; offset += perPage) {
      doc.addPage();
      doc.fontSize(12).fillColor('#172033').text(`${travel.travelNo} — Bukti Pengeluaran`, 42, 30);
      doc.fontSize(8).fillColor('#64748b').text(`Halaman ${Math.floor(offset / perPage) + 1} dari ${Math.ceil(receipts.length / perPage)}`, 42, 47);
      const batch = receipts.slice(offset, offset + perPage);
      for (let i = 0; i < batch.length; i++) {
        const item = batch[i]; const col = i % columns; const row = Math.floor(i / columns);
        const x = 42 + col * (cellW + gap); const top = gridTop + row * (cellH + gap);
        doc.roundedRect(x, top, cellW, cellH, 5).lineWidth(0.7).strokeColor('#cbd5e1').stroke();
        const filePath = join(storage, 'receipts', item.storageName);
        try { doc.image(filePath, x + 8, top + 8, { fit: [cellW - 16, cellH - 68], align: 'center', valign: 'center' }); }
        catch { doc.fontSize(9).fillColor('#b91c1c').text('Gambar bukti tidak dapat dibaca', x + 10, top + 20, { width: cellW - 20 }); }
        const metaY = top + cellH - 48;
        doc.moveTo(x + 8, metaY - 6).lineTo(x + cellW - 8, metaY - 6).strokeColor('#e2e8f0').stroke();
        doc.fontSize(8).fillColor('#0f172a').text(`${item.expense.category} · ${item.expense.description ?? ''}`, x + 8, metaY, { width: cellW - 16, height: 20, ellipsis: true });
        doc.fontSize(8).fillColor('#475569').text(`${new Date(item.expense.expenseDate).toLocaleDateString('id-ID')} · Rp ${Number(item.expense.amount).toLocaleString('id-ID')}`, x + 8, metaY + 20, { width: cellW - 16 });
      }
    }
    doc.end();
    return finished;
  }
}
