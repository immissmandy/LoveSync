import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const fullChrome1260 = path.join(
  process.env.HOME || '',
  '.cache/ms-playwright/chromium-1260/chrome-linux64/chrome',
);
const chromiumLaunch = fs.existsSync(fullChrome1260)
  ? { executablePath: fullChrome1260, args: ['--headless=new'] }
  : undefined;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3003',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium-mobile',
      use: { ...devices['Pixel 7'], launchOptions: chromiumLaunch },
    },
    {
      name: 'webkit-iphone',
      timeout: 150_000,
      use: { ...devices['iPhone 14'] },
    },
  ],
});
