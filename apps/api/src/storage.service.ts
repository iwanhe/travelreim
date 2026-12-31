import { Injectable } from '@nestjs/common';
import { del, get, list, put } from '@vercel/blob';
import { randomUUID } from 'crypto';
import { access, mkdir, readFile, rm, writeFile } from 'fs/promises';
import { join } from 'path';

const ACCESS = 'private' as const;
const blobPath = (storageName: string) => `receipts/${storageName}`;
const filePath = (storageName: string) => join(process.env.STORAGE_ROOT ?? '/var/lib/travelreim', 'receipts', storageName);
// Vercel sets one of these when a Blob store is connected. Its functions have no disk to keep files on.
const useBlob = () => Boolean(process.env.BLOB_STORE_ID ?? process.env.BLOB_READ_WRITE_TOKEN);

/** Keeps receipt photos in a private Vercel Blob store when there is one, and on disk otherwise. */
@Injectable()
export class StorageService {
  async save(image: Buffer): Promise<string> {
    const storageName = `${randomUUID()}.jpg`;
    if (useBlob()) {
      await put(blobPath(storageName), image, { access: ACCESS, contentType: 'image/jpeg' });
    } else {
      await mkdir(filePath(''), { recursive: true });
      await writeFile(filePath(storageName), image, { mode: 0o600 });
    }
    return storageName;
  }

  /** Returns null when the photo is missing. */
  async read(storageName: string): Promise<Buffer | null> {
    if (!useBlob()) return readFile(filePath(storageName)).catch(() => null);
    const result = await get(blobPath(storageName), { access: ACCESS });
    return result?.stream ? Buffer.from(await new Response(result.stream).arrayBuffer()) : null;
  }

  async remove(storageNames: string[]): Promise<void> {
    if (!storageNames.length) return;
    if (useBlob()) await del(storageNames.map(blobPath));
    else await Promise.all(storageNames.map(name => rm(filePath(name), { force: true })));
  }

  /** Throws when photos cannot be stored. */
  async check(): Promise<void> {
    if (useBlob()) await list({ limit: 1 });
    else if (process.env.VERCEL) throw new Error('No Blob store is connected');
    else await mkdir(filePath(''), { recursive: true }).then(() => access(filePath('')));
  }
}
