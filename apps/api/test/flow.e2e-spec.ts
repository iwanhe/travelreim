import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import sharp from 'sharp';
import request from 'supertest';

process.env.JWT_SECRET = 'test-only-secret-test-only-secret';
process.env.STORAGE_ROOT = mkdtempSync(join(tmpdir(), 'travelreim-e2e-'));

import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/prisma.service';

const PASSWORD = 'password-for-tests';
type Role = 'EMPLOYEE' | 'MANAGER' | 'FINANCE';

describe('reimbursement flow', () => {
  let app: INestApplication;
  const tokens = {} as Record<Role | 'OTHER', string>;
  const as = (who: keyof typeof tokens) => ({ Authorization: `Bearer ${tokens[who]}` });
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    // These tests delete all rows, so refuse anything but a dedicated test database.
    const database = new URL(process.env.DATABASE_URL ?? 'postgresql://unset/unset').pathname;
    if (!database.endsWith('_test')) throw new Error('DATABASE_URL must point to a database ending in _test');

    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(module.createNestApplication());
    await app.init();

    const prisma = app.get(PrismaService);
    await prisma.travelRequest.deleteMany();
    await prisma.user.deleteMany();
    const passwordHash = await bcrypt.hash(PASSWORD, 4);
    const users: [keyof typeof tokens, Role][] = [['EMPLOYEE', 'EMPLOYEE'], ['OTHER', 'EMPLOYEE'], ['MANAGER', 'MANAGER'], ['FINANCE', 'FINANCE']];
    for (const [key, role] of users) {
      const email = `${key.toLowerCase()}@example.com`;
      await prisma.user.create({ data: { name: key, email, role, passwordHash } });
      const login = await http().post('/api/auth/login').send({ email, password: PASSWORD }).expect(201);
      tokens[key] = login.body.accessToken;
    }
  });
  afterAll(async () => {
    await app?.close();
    rmSync(process.env.STORAGE_ROOT!, { recursive: true, force: true });
  });

  const createTravel = async (approvalMode: string) =>
    (await http().post('/api/travels').set(as('EMPLOYEE')).send({
      destination: 'Semarang', purpose: 'Business visit', startDate: '2026-12-27', endDate: '2026-12-29', approvalMode,
    }).expect(201)).body;
  const addExpense = (travelId: string, extra: object = {}) =>
    http().post(`/api/travels/${travelId}/expenses`).set(as('EMPLOYEE'))
      .send({ category: 'MEAL', expenseDate: '2026-12-27', description: 'Lunch', amount: '125000', ...extra });
  const upload = (expenseId: string, image: Buffer, filename: string, contentType: string) =>
    http().post(`/api/expenses/${expenseId}/receipts`).set(as('EMPLOYEE')).attach('files', image, { filename, contentType });
  const image = (format: 'jpeg' | 'png' | 'webp') =>
    sharp({ create: { width: 300, height: 500, channels: 3, background: '#5a8cc8' } })[format]().toBuffer();
  const act = (travelId: string, action: string, who: Role) => http().post(`/api/travels/${travelId}/${action}`).set(as(who));

  it('rejects a login with the wrong password', () =>
    http().post('/api/auth/login').send({ email: 'employee@example.com', password: 'wrong-password' }).expect(401));

  it('rejects an end date before the start date', () =>
    http().post('/api/travels').set(as('EMPLOYEE')).send({
      destination: 'Semarang', purpose: 'Business visit', startDate: '2026-12-29', endDate: '2026-12-27', approvalMode: 'FINANCE_ONLY',
    }).expect(400));

  it('saves an expense with and without a merchant', async () => {
    const travel = await createTravel('FINANCE_ONLY');
    expect((await addExpense(travel.id, { merchant: 'Restaurant' }).expect(201)).body.merchant).toBe('Restaurant');
    expect((await addExpense(travel.id).expect(201)).body.merchant).toBeNull();
  });

  it.each(['0', '-1', 'abc'])('rejects the amount %s', async amount => {
    const travel = await createTravel('FINANCE_ONLY');
    await addExpense(travel.id, { amount }).expect(400);
  });

  it('runs manager then finance approval through to payment, with receipts in the PDF', async () => {
    const travel = await createTravel('MANAGER_FINANCE');
    for (const format of ['jpeg', 'png', 'webp'] as const) {
      const expense = (await addExpense(travel.id).expect(201)).body;
      const saved = await upload(expense.id, await image(format), `r.${format}`, `image/${format}`).expect(201);
      expect(saved.body[0].mimeType).toBe('image/jpeg');
    }
    const pdf = await http().get(`/api/travels/${travel.id}/pdf?perPage=2`).set(as('EMPLOYEE')).buffer().expect(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect((pdf.body as Buffer).toString('latin1').match(/\/Type \/Page\b/g)).toHaveLength(3);

    expect((await act(travel.id, 'submit', 'EMPLOYEE').expect(201)).body.status).toBe('SUBMITTED');
    await addExpense(travel.id).expect(403);
    await act(travel.id, 'approve', 'FINANCE').expect(403);
    expect((await act(travel.id, 'approve', 'MANAGER').expect(201)).body.status).toBe('MANAGER_APPROVED');
    expect((await act(travel.id, 'approve', 'FINANCE').expect(201)).body.status).toBe('APPROVED');
    expect((await act(travel.id, 'mark-paid', 'FINANCE').expect(201)).body.status).toBe('PAID');
    await addExpense(travel.id).expect(403);
  });

  it('lets finance approve directly in the finance-only flow', async () => {
    const travel = await createTravel('FINANCE_ONLY');
    const expense = (await addExpense(travel.id).expect(201)).body;
    await act(travel.id, 'submit', 'EMPLOYEE').expect(400); // no receipt yet
    await upload(expense.id, await image('png'), 'r.png', 'image/png').expect(201);
    await act(travel.id, 'submit', 'EMPLOYEE').expect(201);
    expect((await act(travel.id, 'approve', 'FINANCE').expect(201)).body.status).toBe('APPROVED');
  });

  it('rejects an unsupported file type', async () => {
    const travel = await createTravel('FINANCE_ONLY');
    const expense = (await addExpense(travel.id).expect(201)).body;
    await upload(expense.id, Buffer.from('%PDF-1.4'), 'r.pdf', 'application/pdf').expect(400);
  });

  it('hides a travel request from other employees and anonymous callers', async () => {
    const travel = await createTravel('FINANCE_ONLY');
    await http().get(`/api/travels/${travel.id}`).set(as('OTHER')).expect(403);
    await http().get(`/api/travels/${travel.id}`).expect(401);
  });
});
