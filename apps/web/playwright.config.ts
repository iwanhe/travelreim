import { defineConfig, devices } from '@playwright/test';
import { tmpdir } from 'os';
import { join } from 'path';

// Runs the built API and web app. DATABASE_URL must point to a migrated database ending in _test.
if (!new URL(process.env.DATABASE_URL ?? 'postgresql://unset/unset').pathname.endsWith('_test')) {
  throw new Error('DATABASE_URL must point to a database ending in _test');
}
const executablePath = process.env.CHROMIUM_PATH;

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: { baseURL: 'http://localhost:3000', locale: 'id-ID', timezoneId: 'Asia/Jakarta', trace: 'retain-on-failure', launchOptions: { executablePath } },
  projects: [
    { name: 'setup', testMatch: 'login.setup.ts' },
    { name: 'phone', use: { ...devices['Pixel 7'], storageState: 'test-results/session.json' }, dependencies: ['setup'] },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], storageState: 'test-results/session.json' }, dependencies: ['setup'] },
  ],
  webServer: [
    {
      command: 'node ../api/dist/main.js', url: 'http://127.0.0.1:4000/api/health',
      env: { JWT_SECRET: 'test-only-secret-test-only-secret', STORAGE_ROOT: join(tmpdir(), 'travelreim-web-e2e') },
    },
    { command: 'npm run start', url: 'http://127.0.0.1:3000/login' },
  ],
});
