import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: 'carousel.spec.ts',
  outputDir: '../tmp/carousel/results',
  workers: 1,
  timeout: 45_000,
  reporter: 'list',
  use: { browserName: 'chromium', hasTouch: true, isMobile: true },
});
