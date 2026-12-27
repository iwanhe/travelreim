import { expect, Page, test } from '@playwright/test';
import sharp from 'sharp';

const photo = async (name: string, width = 900, height = 1600) => ({
  name, mimeType: 'image/jpeg',
  buffer: await sharp({ create: { width, height, channels: 3, background: '#d8d2c4' } }).jpeg().toBuffer(),
});
const alert = (page: Page) => page.getByRole('main').getByRole('alert');

async function newTrip(page: Page, destination: string) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Perjalanan baru' }).click();
  await page.getByLabel('Tujuan').fill(destination);
  await page.getByLabel('Keperluan').fill('Kunjungan kerja');
  await page.getByLabel('Berangkat').fill('2026-12-27');
  await page.getByLabel('Pulang').fill('2026-12-29');
  await page.getByRole('button', { name: 'Simpan perjalanan' }).click();
  await expect(page.getByRole('heading', { name: destination })).toBeVisible();
}

async function fillExpense(page: Page, category: string, amount: string, description: string) {
  await page.getByRole('button', { name: 'Tambah biaya' }).click();
  await page.getByText(category, { exact: true }).last().click();
  await page.getByLabel('Nominal').fill(amount);
  await page.getByLabel('Keterangan').fill(description);
}
const save = (page: Page) => page.getByRole('button', { name: 'Simpan biaya' }).click();

test('trip, expenses with photos, status, PDF', async ({ page }, info) => {
  const name = `Semarang ${info.project.name}`;
  await newTrip(page, name);

  await fillExpense(page, 'Makan', '125000', 'Makan siang');
  await expect(page.getByLabel('Nominal')).toHaveValue('125.000');
  await page.getByLabel('Pilih dari galeri').setInputFiles([await photo('a.jpg'), await photo('b.jpg', 1600, 900)]);
  await save(page);
  await expect(page.getByTestId('total')).toHaveText(/125\.000/);

  await fillExpense(page, 'Transportasi', '80500,50', 'Taksi ke hotel');
  await save(page);
  await expect(page.getByTestId('total')).toHaveText(/205\.500,5/);
  await expect(page.getByText('1 biaya belum punya foto kwitansi.')).toBeVisible();

  // A decimal amount must survive opening and saving the form unchanged.
  await page.getByRole('button', { name: /Taksi ke hotel/ }).click();
  await expect(page.getByLabel('Nominal')).toHaveValue('80.500,5');
  await page.getByLabel('Ambil foto').setInputFiles(await photo('c.jpg'));
  await save(page);
  await expect(page.getByText(/belum punya foto/)).toBeHidden();
  await expect(page.getByTestId('total')).toHaveText(/205\.500,5/);

  await page.getByText('Diajukan', { exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Diajukan' })).toBeChecked();

  await page.getByText('2', { exact: true }).last().click();
  const link = page.getByRole('link', { name: 'Buka PDF, 3 halaman A4' });
  const pdf = await page.request.get((await link.getAttribute('href'))!);
  expect(pdf.headers()['content-type']).toBe('application/pdf');
  expect((await pdf.body()).toString('latin1').match(/\/Type \/Page\b/g)).toHaveLength(3);

  const noSideScroll = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(noSideScroll).toBe(true);

  await page.getByRole('link', { name: 'Semua perjalanan' }).click();
  await expect(page.getByRole('link', { name: new RegExp(name) })).toContainText('Diajukan');
});

test('views and deletes a receipt, an expense and a trip', async ({ page }, info) => {
  const name = `Solo ${info.project.name}`;
  page.on('dialog', dialog => dialog.accept());
  await newTrip(page, name);
  await fillExpense(page, 'Laundry', '45000', 'Laundry hotel');
  await page.getByLabel('Pilih dari galeri').setInputFiles(await photo('a.jpg'));
  await save(page);
  await page.getByRole('button', { name: /Laundry hotel/ }).click();
  await page.getByRole('button', { name: 'Lihat kwitansi 1' }).click();
  await expect(page.getByAltText('Foto kwitansi')).toHaveJSProperty('naturalWidth', 900);
  await page.getByRole('button', { name: 'Hapus foto' }).click();
  await expect(page.getByRole('button', { name: 'Lihat kwitansi 1' })).toBeHidden();
  await page.getByRole('button', { name: 'Hapus biaya' }).click();
  await expect(page.getByText('Belum ada biaya.')).toBeVisible();
  await page.getByRole('button', { name: 'Hapus perjalanan' }).click();
  await expect(page.getByRole('heading', { name: 'Perjalanan' })).toBeVisible();
  await expect(page.getByText(name)).toBeHidden();
});

test('retries a failed upload without creating the expense twice', async ({ page }, info) => {
  await newTrip(page, `Kudus ${info.project.name}`);
  await fillExpense(page, 'Makan', '50000', 'Sarapan');
  await page.getByLabel('Pilih dari galeri').setInputFiles([await photo('a.jpg'), await photo('b.jpg')]);
  let uploads = 0;
  await page.route('**/api/expenses/*/receipts', route => (++uploads === 2 ? route.abort() : route.continue()));
  await save(page);
  await expect(alert(page)).toContainText('Biaya sudah tersimpan, tetapi 1 foto belum terunggah.');
  await save(page);
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByRole('button', { name: /Sarapan/ })).toHaveCount(1);
  await expect(page.getByTestId('total')).toHaveText(/50\.000/);
  await expect(page.getByRole('link', { name: /Buka PDF, 2 halaman/ })).toBeVisible();
  expect(uploads).toBe(3);
});

test('shrinks an oversized photo before uploading it', async ({ page }, info) => {
  await newTrip(page, `Pati ${info.project.name}`);
  await fillExpense(page, 'Makan', '10000', 'Kopi');
  const width = 3200, height = 2400;
  const noise = await sharp({ create: { width, height, channels: 3, background: '#888', noise: { type: 'gaussian', mean: 128, sigma: 60 } } }).jpeg({ quality: 100 }).toBuffer();
  expect(noise.length).toBeGreaterThan(8 * 1024 * 1024);
  await page.getByLabel('Pilih dari galeri').setInputFiles({ name: 'big.jpg', mimeType: 'image/jpeg', buffer: noise });
  await save(page);
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByText(/belum punya foto/)).toBeHidden();
});

test('asks before discarding an unsaved expense', async ({ page }, info) => {
  await newTrip(page, `Jepara ${info.project.name}`);
  await fillExpense(page, 'Makan', '10000', 'Kopi');
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('button', { name: 'Tutup' }).click();
  await expect(page.getByLabel('Keterangan')).toHaveValue('Kopi');
  page.once('dialog', dialog => dialog.dismiss());
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Keterangan')).toBeVisible();
});
