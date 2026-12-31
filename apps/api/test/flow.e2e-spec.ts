import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as bcrypt from 'bcrypt';
import { Workbook } from 'exceljs';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import sharp from 'sharp';
import JSZip from 'jszip';
import request from 'supertest';

process.env.JWT_SECRET = 'test-only-secret-test-only-secret';
process.env.STORAGE_ROOT = mkdtempSync(join(tmpdir(), 'travelreim-e2e-'));

import { AppModule } from '../src/app.module';
import { BackupService } from '../src/backup.service';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/prisma.service';

const PASSWORD = 'password-for-tests';
const UNKNOWN = '00000000-0000-4000-8000-000000000000';

describe('personal reimbursement', () => {
  let app: NestExpressApplication;
  const tokens: Record<string, string> = {};
  const http = () => request(app.getHttpServer());
  const as = (who = 'me') => ({ Cookie: tokens[who] });
  const files = () => {
    const dir = join(process.env.STORAGE_ROOT!, 'receipts');
    return existsSync(dir) ? readdirSync(dir).length : 0;
  };

  beforeAll(async () => {
    // These tests delete all rows, so refuse anything but a dedicated test database.
    const database = new URL(process.env.DATABASE_URL ?? 'postgresql://unset/unset').pathname;
    if (!database.endsWith('_test')) throw new Error('DATABASE_URL must point to a database ending in _test');

    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(module.createNestApplication<NestExpressApplication>());
    await app.init();
    const prisma = app.get(PrismaService);
    await prisma.travelRequest.deleteMany();
    await prisma.user.deleteMany();
    const passwordHash = await bcrypt.hash(PASSWORD, 4);
    for (const name of ['me', 'other']) {
      await prisma.user.create({ data: { name, email: `${name}@example.com`, passwordHash } });
      const login = await http().post('/api/auth/login').send({ email: `${name}@example.com`, password: PASSWORD }).expect(204);
      const cookie = login.headers['set-cookie'][0];
      expect(cookie).toMatch(/HttpOnly/);
      expect(cookie).toMatch(/Secure/);
      expect(cookie).toMatch(/SameSite=Strict/);
      tokens[name] = cookie.split(';')[0];
    }
  });
  afterAll(async () => {
    await app?.close();
    rmSync(process.env.STORAGE_ROOT!, { recursive: true, force: true });
  });

  const trip = { destination: 'Semarang', purpose: 'Business visit', startDate: '2026-12-27', endDate: '2026-12-29' };
  const lunch = { category: 'MEAL', expenseDate: '2026-12-27', description: 'Lunch', amount: '125000' };
  const newTravel = async () => (await http().post('/api/travels').set(as()).send(trip).expect(201)).body;
  const addExpense = (travelId: string, extra: object = {}) => http().post(`/api/travels/${travelId}/expenses`).set(as()).send({ ...lunch, ...extra });
  const upload = (expenseId: string, data: Buffer, contentType: string, who = 'me') =>
    http().post(`/api/expenses/${expenseId}/receipts`).set(as(who)).attach('files', data, { filename: 'receipt', contentType });
  const image = (format: 'jpeg' | 'png' | 'webp') =>
    sharp({ create: { width: 300, height: 500, channels: 3, background: '#5a8cc8' } })[format]().toBuffer();
  const setStatus = (id: string, status: string) => http().patch(`/api/travels/${id}`).set(as()).send({ status });

  it('goes from trip to receipts to PDF without any approval', async () => {
    const travel = await newTravel();
    for (const format of ['jpeg', 'png', 'webp'] as const) {
      const expense = (await addExpense(travel.id).expect(201)).body;
      const [saved] = (await upload(expense.id, await image(format), `image/${format}`).expect(201)).body;
      const file = await http().get(`/api/receipts/${saved.id}/file`).set(as()).expect(200);
      expect(file.headers['content-type']).toBe('image/jpeg');
      const thumb = await http().get(`/api/receipts/${saved.id}/file?thumb=1`).set(as()).buffer().expect(200);
      expect(await sharp(thumb.body).metadata()).toMatchObject({ width: 240, height: 240 });
    }
    const pdf = await http().get(`/api/travels/${travel.id}/pdf?perPage=2`).set(as()).buffer().expect(200);
    expect((pdf.body as Buffer).toString('latin1').match(/\/Type \/Page\b/g)).toHaveLength(3);
  });

  it('fills the claim form in Excel from the profile, the trip and the expenses', async () => {
    const profile = { name: 'Nama Saya', employeeNo: '00123', position: 'Manager', department: 'IT', costCenter: 'CC-1', approverName: 'Nama Atasan' };
    expect((await http().patch('/api/profile').set(as()).send(profile).expect(200)).body).toEqual(profile);
    expect((await http().get('/api/profile').set(as('other')).expect(200)).body).toMatchObject({ name: 'other', employeeNo: null });
    await http().patch('/api/profile').set(as()).send({ name: null }).expect(400);

    const travel = (await http().post('/api/travels').set(as()).send({
      ...trip, origin: 'Kudus', startTime: '07:30', endTime: '', travelType: 'WITHOUT_BREAKFAST', requestNo: 'REQ-9', notes: '=1+1',
    }).expect(201)).body;
    expect(travel).toMatchObject({ endTime: null, notice: null });
    await addExpense(travel.id, { category: 'HOTEL', amount: '900000', quantity: '2' }).expect(201);
    await addExpense(travel.id, { category: 'FUEL', amount: '300000.50' }).expect(201);
    await addExpense(travel.id, { quantity: '0' }).expect(400);
    await http().patch(`/api/travels/${travel.id}`).set(as()).send({ startTime: '25:00' }).expect(400);

    const response = await http().get(`/api/travels/${travel.id}/xlsx`).set(as()).buffer().parse((res, done) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk)).on('end', () => done(null, Buffer.concat(chunks)));
    }).expect(200);
    const book = new Workbook();
    await book.xlsx.load(response.body);
    const cell = (address: string) => book.getWorksheet('LPJ')!.getCell(address);
    expect(['C5', 'E5', 'C6', 'E6', 'C7', 'E7', 'C8', 'E8', 'C9', 'C10', 'E10'].map(a => cell(a).value)).toEqual(
      ['Nama Saya', '00123', 'Manager', 'REQ-9', 'IT', 'CC-1', 'Kudus', 'Semarang', '27 Desember 2026 (07:30)', 'Tanpa Breakfast', 'Business visit']);
    expect([cell('C15').value, cell('E15').value, cell('E19').value]).toEqual([2, 900000, 300000.5]);
    expect(cell('E20').value).toEqual({ formula: 'SUM(E14:E19)', result: 1200000.5 });
    expect(cell('A23').value).toBe('=1+1'); // stays text, never a formula
    expect(cell('C28').value).toBe('( Nama Atasan )');
    await http().get(`/api/travels/${travel.id}/xlsx`).set(as('other')).expect(404);
  });

  it('returns what may be claimed under the daily caps', async () => {
    const travel = (await http().post('/api/travels').set(as()).send({ ...trip, mealCap: '150000', laundryCap: '' }).expect(201)).body;
    expect(travel).toMatchObject({ mealCap: '150000', laundryCap: null, claim: { spent: 0, total: 0 } });
    await addExpense(travel.id, { amount: '500000' }).expect(201);
    const { claim } = (await http().get(`/api/travels/${travel.id}`).set(as()).expect(200)).body;
    expect(claim).toMatchObject({ spent: 500000, total: 450000 });
    expect(claim.categories.find((c: any) => c.category === 'MEAL')).toEqual({ category: 'MEAL', spent: 500000, amount: 450000, limit: 450000 });
    await http().patch(`/api/travels/${travel.id}`).set(as()).send({ mealCap: '-1' }).expect(400);
  });

  it('tracks the status in both directions', async () => {
    const { id } = await newTravel();
    const submitted = (await setStatus(id, 'SUBMITTED').expect(200)).body;
    expect(submitted.submittedAt).not.toBeNull();
    const paid = (await setStatus(id, 'PAID').expect(200)).body;
    expect(paid.submittedAt).toBe(submitted.submittedAt);
    expect(paid.paidAt).not.toBeNull();
    expect((await setStatus(id, 'DRAFT').expect(200)).body).toMatchObject({ status: 'DRAFT', submittedAt: null, paidAt: null });
    await setStatus(id, 'APPROVED').expect(400);
  });

  it('edits a trip and an expense, leaving other fields alone', async () => {
    const travel = await newTravel();
    const updated = (await http().patch(`/api/travels/${travel.id}`).set(as()).send({ destination: 'Solo' }).expect(200)).body;
    expect(updated).toMatchObject({ destination: 'Solo', purpose: trip.purpose, startDate: travel.startDate });
    const expense = (await addExpense(travel.id, { merchant: 'Resto' }).expect(201)).body;
    const edited = (await http().patch(`/api/expenses/${expense.id}`).set(as()).send({ amount: '99000.50' }).expect(200)).body;
    expect(edited).toMatchObject({ amount: '99000.5', merchant: 'Resto', expenseDate: expense.expenseDate });
  });

  it('rejects invalid dates, also when only one of them is edited', async () => {
    await http().post('/api/travels').set(as()).send({ ...trip, endDate: '2026-12-26' }).expect(400);
    const { id } = await newTravel();
    await http().patch(`/api/travels/${id}`).set(as()).send({ endDate: '2026-12-26' }).expect(400);
    await http().patch(`/api/travels/${id}`).set(as()).send({ destination: null }).expect(400);
  });

  it.each(['0', '0.00', '-1', 'abc', '1e5', '1.234', ''])('rejects the amount "%s"', async amount => {
    await addExpense((await newTravel()).id, { amount }).expect(400);
  });

  it('removes files together with a receipt, an expense and a trip', async () => {
    const start = files();
    const travel = await newTravel();
    const [a, b] = [(await addExpense(travel.id)).body, (await addExpense(travel.id)).body];
    const [first] = (await upload(a.id, await image('png'), 'image/png').expect(201)).body;
    await upload(a.id, await image('png'), 'image/png').expect(201);
    await upload(b.id, await image('png'), 'image/png').expect(201);
    expect(files()).toBe(start + 3);
    await http().delete(`/api/receipts/${first.id}`).set(as()).expect(204);
    expect(files()).toBe(start + 2);
    await http().delete(`/api/expenses/${a.id}`).set(as()).expect(204);
    expect(files()).toBe(start + 1);
    await http().delete(`/api/travels/${travel.id}`).set(as()).expect(204);
    expect(files()).toBe(start);
    await http().get(`/api/travels/${travel.id}`).set(as()).expect(404);
  });

  it('rejects unusable uploads without leaving files behind', async () => {
    const start = files();
    const expense = (await addExpense((await newTravel()).id)).body;
    await upload(expense.id, Buffer.from('%PDF-1.4'), 'application/pdf').expect(400);
    await upload(expense.id, Buffer.from('not an image'), 'image/jpeg').expect(400);
    await upload(expense.id, Buffer.alloc(8 * 1024 * 1024 + 1), 'image/jpeg').expect(413);
    await upload(UNKNOWN, await image('png'), 'image/png').expect(404);
    expect(files()).toBe(start);
  });

  it('keeps data away from other accounts and anonymous callers', async () => {
    const travel = await newTravel();
    const expense = (await addExpense(travel.id)).body;
    const [receipt] = (await upload(expense.id, await image('png'), 'image/png').expect(201)).body;
    for (const path of [`travels/${travel.id}`, `travels/${travel.id}/pdf`, `receipts/${receipt.id}/file`]) {
      await http().get(`/api/${path}`).set(as('other')).expect(404);
      await http().get(`/api/${path}`).expect(401);
    }
    for (const path of [`travels/${travel.id}`, `expenses/${expense.id}`, `receipts/${receipt.id}`]) {
      await http().delete(`/api/${path}`).set(as('other')).expect(404);
    }
    await upload(expense.id, await image('png'), 'image/png', 'other').expect(404);
    expect((await http().get('/api/travels').set(as('other')).expect(200)).body).toEqual([]);
    await http().get('/api/travels/not-an-id').set(as()).expect(400);
  });

  it('clears the session on logout and rejects a forged one', async () => {
    const logout = await http().post('/api/auth/logout').expect(204);
    expect(logout.headers['set-cookie'][0]).toMatch(/^travelreim_session=;.*1970/);
    await http().get('/api/travels').set('Cookie', `${tokens.me}x`).expect(401);
  });

  it('downloads a backup that restores everything into an empty account', async () => {
    const prisma = app.get(PrismaService);
    const { id: ownerId } = await prisma.user.findUniqueOrThrow({ where: { email: 'me@example.com' } });
    await prisma.travelRequest.deleteMany();
    const travel = await newTravel();
    // Together above Vercel's 4.5 MB limit for responses that are not streamed.
    const noise = () => sharp({ create: { width: 1500, height: 1500, channels: 3, background: '#888', noise: { type: 'gaussian', mean: 128, sigma: 60 } } }).jpeg({ quality: 95 }).toBuffer();
    for (let i = 0; i < 4; i++) {
      const expense = (await addExpense(travel.id, { description: `Makan ${i}`, amount: `${1000 + i}.50` }).expect(201)).body;
      await upload(expense.id, await noise(), 'image/jpeg').expect(201);
    }
    const state = async () => (await http().get('/api/travels').set(as()).expect(200)).body;
    const photo = async (trips: any[]) => (await http().get(`/api/receipts/${trips[0].expenses[0].receipts[0].id}/file`).set(as()).expect(200)).body;
    const download = (who?: string) => http().get('/api/backup').set(who ? as(who) : {}).buffer().parse((res, done) => {
      const parts: Buffer[] = [];
      res.on('data', part => parts.push(part)).on('end', () => done(null, Buffer.concat(parts)));
    });

    await download().expect(401);
    const zip = await download('me').expect(200);
    expect(zip.headers['content-disposition']).toMatch(/TRAVELREIM-cadangan-\d{4}-\d\d-\d\d\.zip/);
    expect(zip.headers['transfer-encoding']).toBe('chunked');
    expect(zip.body.length).toBeGreaterThan(4.5 * 1024 * 1024);
    const opened = await JSZip.loadAsync(zip.body, { checkCRC32: true });
    expect(await opened.file('BACA-SAYA.txt')!.async('string')).toContain('4 dari 4 foto');
    expect(await opened.file('data.json')!.async('string')).not.toMatch(/passwordHash|\$2b\$/);
    const others = await JSZip.loadAsync((await download('other').expect(200)).body);
    expect(Object.keys(others.files).filter(name => name.startsWith('foto/'))).toEqual([]);

    const before = await state(), photoBefore = await photo(before);
    const backup = app.get(BackupService);
    await expect(backup.restore(ownerId, zip.body)).rejects.toThrow('already has trips');
    await http().delete(`/api/travels/${travel.id}`).set(as()).expect(204);
    const left = files();

    // A damaged photo stops the restore and leaves nothing behind.
    const path = Object.keys(opened.files).filter(name => name.endsWith('.jpg')).pop()!;
    opened.file(path, Buffer.from('damaged'));
    await expect(backup.restore(ownerId, await opened.generateAsync({ type: 'nodebuffer' }))).rejects.toThrow('Damaged photo');
    expect([files(), (await state()).length]).toEqual([left, 0]);

    expect(await backup.restore(ownerId, zip.body)).toEqual({ travels: 1, photos: 4, missing: [] });
    const after = await state();
    const comparable = (trips: any[]) => JSON.parse(JSON.stringify(trips, (key, value) => ['storageName', 'updatedAt'].includes(key) ? undefined : value));
    expect(comparable(after)).toEqual(comparable(before));
    expect((await photo(after)).equals(photoBefore)).toBe(true);
  }, 60_000);

  it('completes a backup when a photo is gone, and says which', async () => {
    const [travel] = (await http().get('/api/travels').set(as()).expect(200)).body;
    const gone = travel.expenses[0].receipts[0].storageName;
    rmSync(join(process.env.STORAGE_ROOT!, 'receipts', gone));
    const zip = await http().get('/api/backup').set(as()).buffer().parse((res, done) => {
      const parts: Buffer[] = [];
      res.on('data', part => parts.push(part)).on('end', () => done(null, Buffer.concat(parts)));
    }).expect(200);
    const text = await (await JSZip.loadAsync(zip.body)).file('BACA-SAYA.txt')!.async('string');
    expect(text).toContain('3 dari 4 foto');
    expect(text).toContain(gone);
  });

  it('creates one account with the setup code, and only one', async () => {
    const prisma = app.get(PrismaService);
    const account = { code: 'the-setup-code', name: 'Baru', email: 'baru@example.com', password: 'a-long-password' };
    const setup = (body: object) => http().post('/api/auth/setup').set('X-Forwarded-For', '203.0.113.50').send(body);
    await setup(account).expect(403); // no SETUP_CODE configured
    process.env.SETUP_CODE = 'the-setup-code';
    await setup(account).expect(403); // accounts exist
    await prisma.travelRequest.deleteMany();
    await prisma.user.deleteMany();
    await setup({ ...account, code: 'wrong' }).expect(403);
    await setup({ ...account, password: 'short' }).expect(400);
    const cookie = (await setup(account).expect(204)).headers['set-cookie'][0].split(';')[0];
    expect((await http().get('/api/profile').set('Cookie', cookie).expect(200)).body.name).toBe('Baru');
    await setup({ ...account, email: 'kedua@example.com' }).expect(403);
    delete process.env.SETUP_CODE;
  });

  it('reports whether database, storage and PDF work', async () => {
    expect((await http().get('/api/health').expect(200)).body).toEqual({ status: 'ok', checks: { database: true, storage: true, pdf: true } });
  });

  it('limits login attempts per client address', async () => {
    const attempt = (ip: string) => http().post('/api/auth/login').set('X-Forwarded-For', ip).send({ email: 'me@example.com', password: 'wrong-password' });
    for (let i = 0; i < 10; i++) await attempt('203.0.113.7').expect(401);
    await attempt('203.0.113.7').expect(429);
    await attempt('203.0.113.8').expect(401);
  });
});
