import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  timeout: 60_000,
  fullyParallel: true,
  reporter: process.env.CI ? 'github' : 'list',
  // The offline cache (service worker) is blocked except in the test that checks it: page.route stays reliable.
  use: { baseURL: 'http://localhost:4173/', trace: 'off', serviceWorkers: 'block' },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { viewport: { width: 1280, height: 860 } } },
  ],
  webServer: { command: 'pnpm preview', port: 4173, reuseExistingServer: !process.env.CI },
});
