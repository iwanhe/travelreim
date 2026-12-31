import { StorageService } from '../src/storage.service';

const blobs = new Map<string, Buffer>();
jest.mock('@vercel/blob', () => ({
  put: jest.fn(async (path: string, data: Buffer, options: { access: string }) => {
    if (options.access !== 'private') throw new Error('receipts must stay private');
    blobs.set(path, data);
  }),
  get: jest.fn(async (path: string) => (blobs.has(path) ? { statusCode: 200, stream: new Response(new Uint8Array(blobs.get(path)!)).body } : null)),
  del: jest.fn(async (paths: string[]) => paths.forEach(path => blobs.delete(path))),
  list: jest.fn(async () => ({ blobs: [] })),
}));

describe('StorageService with a Blob store', () => {
  beforeAll(() => { process.env.BLOB_STORE_ID = 'store_test'; });
  afterAll(() => { delete process.env.BLOB_STORE_ID; });

  it('stores, reads and removes a photo', async () => {
    const storage = new StorageService();
    const name = await storage.save(Buffer.from('photo'));
    expect([...blobs.keys()]).toEqual([`receipts/${name}`]);
    expect((await storage.read(name))?.toString()).toBe('photo');
    await storage.remove([name]);
    expect(await storage.read(name)).toBeNull();
  });

  it('refuses to use the disk on Vercel', async () => {
    delete process.env.BLOB_STORE_ID;
    process.env.VERCEL = '1';
    await expect(new StorageService().check()).rejects.toThrow('No Blob store');
    delete process.env.VERCEL;
  });
});
