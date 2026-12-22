import { defineConfig } from '@playwright/test';

// The build only uses relative paths. Serving it under a sub-path, as GitHub Pages does, proves it.
const site = 'http://127.0.0.1:4173/stp-games/';

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'e2e-output/results',
  forbidOnly: true,
  fullyParallel: true,
  // Software rendering is heavy: more workers would slow every game down.
  workers: 2,
  // A flaky game must be seen, not hidden.
  retries: 0,
  timeout: 90_000,
  // Shorter than the limit of the CI job, so that the screenshots are still uploaded.
  globalTimeout: 10 * 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: site,
    browserName: 'chromium',
    locale: 'fr-FR',
    actionTimeout: 10_000,
    // No film strip: capturing it would weigh on the main-thread measures.
    trace: { mode: 'retain-on-failure', screenshots: false },
  },
  webServer: {
    command: 'npx vite preview --base /stp-games/ --host 127.0.0.1 --port 4173 --strictPort',
    url: site,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
