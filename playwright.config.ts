import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  fullyParallel: true,
  reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:47831' },
  webServer: { command: 'npx astro preview --host 127.0.0.1 --port 47831', url: 'http://127.0.0.1:47831/', reuseExistingServer: false, timeout: 60_000 },
});
