const { defineConfig, devices } = require('@playwright/test');
const path = require('node:path');

module.exports = defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.js',
  fullyParallel: true,
  workers: 2,
  retries: 0,
  outputDir: path.join(
    process.env.LOCALAPPDATA || require('node:os').tmpdir(),
    'Temp',
    'opencode',
    'ecole-playwright',
  ),
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4175',
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npm run dev --workspace frontend -- --host 127.0.0.1 --port 4175 --strictPort',
    url: 'http://127.0.0.1:4175',
    reuseExistingServer: false,
    env: {
      VITE_SUPABASE_URL: 'https://offline-e2e.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'offline-e2e-placeholder-not-a-secret',
    },
  },
});
