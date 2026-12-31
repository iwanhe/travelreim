import { expect, test } from '@playwright/test';
import { execFileSync } from 'child_process';

test('logs in', async ({ page }) => {
  execFileSync('npm', ['run', '-s', 'user:set', '--', 'e2e@example.com', 'E2E'], { cwd: '../api', input: 'password-for-tests' });
  await page.goto('/');
  await expect(page).toHaveURL('/login'); // visitors without a session are sent here

  await page.getByLabel('Email').fill('e2e@example.com');
  await page.getByLabel('Password').fill('wrong-password');
  await page.getByRole('button', { name: 'Masuk' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('Email atau password salah.');

  await page.getByLabel('Password').fill('password-for-tests');
  await page.getByRole('button', { name: 'Masuk' }).click();
  await expect(page.getByRole('heading', { name: 'Perjalanan' })).toBeVisible();
  // Start empty, so that the tests can run again on the same database.
  for (const trip of await (await page.request.get('/api/travels')).json()) await page.request.delete(`/api/travels/${trip.id}`);
  await page.context().storageState({ path: 'test-results/session.json' });
});
