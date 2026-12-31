import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash } from 'crypto';
import JSZip from 'jszip';
import { Readable } from 'stream';
import { PrismaService } from './prisma.service';
import { StorageService } from './storage.service';

const VERSION = 1;
const contents = {
  name: true, employeeNo: true, position: true, department: true, costCenter: true, approverName: true,
  travels: {
    orderBy: { startDate: 'asc' },
    include: { expenses: { orderBy: [{ expenseDate: 'asc' }, { createdAt: 'asc' }], include: { receipts: { orderBy: { createdAt: 'asc' } } } } },
  },
} satisfies Prisma.UserSelect;

const sha256 = (data: Buffer) => createHash('sha256').update(data).digest('hex');
const photoPath = (travelNo: string, expense: { expenseDate: Date | string; category: string }, storageName: string) =>
  `foto/${travelNo}/${new Date(expense.expenseDate).toISOString().slice(0, 10)}-${expense.category}-${storageName}`;

@Injectable()
export class BackupService {
  constructor(private prisma: PrismaService, private storage: StorageService) {}

  /** A ZIP with all data and photos. Reads one photo at a time, only when the download gets to it. */
  async create(ownerId: string): Promise<Readable> {
    const { travels, ...profile } = await this.prisma.user.findUniqueOrThrow({ where: { id: ownerId }, select: contents });
    const createdAt = new Date().toISOString();
    const zip = new JSZip();
    const missing: string[] = [];
    let photos = 0;
    zip.file('data.json', JSON.stringify({ version: VERSION, createdAt, profile, travels }, null, 2), { compression: 'DEFLATE' });
    for (const travel of travels) for (const expense of travel.expenses) for (const receipt of expense.receipts) {
      const path = photoPath(travel.travelNo, expense, receipt.storageName);
      photos++;
      const { storage } = this;
      zip.file(path, Readable.from((async function* () {
        const photo = await storage.read(receipt.storageName);
        if (photo) yield photo; else missing.push(path);
      })()));
    }
    // Last, so that it knows about every photo.
    zip.file('BACA-SAYA.txt', Readable.from((async function* () {
      yield Buffer.from([
        `Cadangan TRAVELREIM, dibuat ${createdAt}`,
        `${travels.length} perjalanan, ${photos - missing.length} dari ${photos} foto.`,
        ...(missing.length ? ['', 'FOTO YANG TIDAK DITEMUKAN DI SERVER (filenya kosong):', ...missing] : []),
        '', 'data.json berisi semua data, folder foto berisi kwitansi.',
        'Cara memulihkan: lihat bagian Backup di README aplikasi.', '',
      ].join('\r\n'));
    })()));
    return zip.generateNodeStream({ streamFiles: true, compression: 'STORE' }) as Readable;
  }

  /** Puts a backup into an account without trips. Nothing is kept when any part of it fails. */
  async restore(ownerId: string, file: Buffer): Promise<{ travels: number; photos: number; missing: string[] }> {
    if (await this.prisma.travelRequest.count({ where: { ownerId } })) throw new Error('This account already has trips. Restore into an empty account.');
    const zip = await JSZip.loadAsync(file);
    const json = await zip.file('data.json')?.async('string');
    if (!json) throw new Error('Not a TRAVELREIM backup: data.json is missing');
    const data = JSON.parse(json);
    if (data.version !== VERSION) throw new Error(`Unknown backup version: ${data.version}`);

    const missing: string[] = [];
    const saved: string[] = [];
    try {
      const travels: Prisma.TravelRequestUncheckedCreateInput[] = [];
      for (const { expenses, ownerId: _owner, ...travel } of data.travels) {
        const items: Prisma.ExpenseItemUncheckedCreateWithoutTravelInput[] = [];
        for (const { receipts, travelId: _travel, ...expense } of expenses) {
          const rows: Prisma.ReceiptUncheckedCreateWithoutExpenseInput[] = [];
          for (const { expenseId: _expense, storageName, ...receipt } of receipts) {
            const path = photoPath(travel.travelNo, expense, storageName);
            const photo = await zip.file(path)?.async('nodebuffer');
            if (!photo?.length) { missing.push(path); continue; }
            if (sha256(photo) !== receipt.sha256) throw new Error(`Damaged photo: ${path}`);
            const name = await this.storage.save(photo);
            saved.push(name);
            rows.push({ ...receipt, storageName: name });
          }
          items.push({ ...expense, receipts: { create: rows } });
        }
        travels.push({ ...travel, ownerId, expenses: { create: items } });
      }
      await this.prisma.$transaction([
        this.prisma.user.update({ where: { id: ownerId }, data: data.profile }),
        ...travels.map(travel => this.prisma.travelRequest.create({ data: travel })),
      ]);
      return { travels: travels.length, photos: saved.length, missing };
    } catch (error) {
      await this.storage.remove(saved);
      throw error;
    }
  }
}
