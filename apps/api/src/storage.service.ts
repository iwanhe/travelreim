import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { mkdir, rm, writeFile } from 'fs/promises';
import { join } from 'path';

export const receiptPath = (storageName: string) =>
  join(process.env.STORAGE_ROOT ?? '/var/lib/travelreim', 'receipts', storageName);

@Injectable()
export class StorageService {
  async save(image: Buffer): Promise<string> {
    const storageName = `${randomUUID()}.jpg`;
    await mkdir(receiptPath(''), { recursive: true });
    await writeFile(receiptPath(storageName), image, { mode: 0o600 });
    return storageName;
  }

  async remove(storageNames: string[]): Promise<void> {
    await Promise.all(storageNames.map(name => rm(receiptPath(name), { force: true })));
  }
}
