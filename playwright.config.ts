import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  use: {
    baseURL: 'http://127.0.0.1:3102',
    browserName: 'chromium',
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args:['--no-sandbox'] } : {},
  },
  webServer: [
    { command: 'VERCEL_ENV=preview HH_ENABLE_LIVE_CATALOGUE=false npm run start -- --hostname 127.0.0.1 --port 3102', url:'http://127.0.0.1:3102', reuseExistingServer: true },
    { command: 'VERCEL_ENV=production HH_ENABLE_LIVE_CATALOGUE=false npm run start -- --hostname 127.0.0.1 --port 3103', url:'http://127.0.0.1:3103', reuseExistingServer: true },
  ],
});
