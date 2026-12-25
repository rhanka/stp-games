import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

/** The look at WebKit, run by hand: .github/workflows/webkit.yml. WebKit on Linux, not Safari on an iPhone. */
export default defineConfig({
  ...base,
  testMatch: 'webkit/*.qa.ts',
  globalTimeout: 0,
  timeout: 240_000,
  expect: { timeout: 30_000 },
  reporter: 'list',
  use: { baseURL: base.use!.baseURL, locale: 'fr-FR', actionTimeout: 20_000, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  // Each with the screen, the finger and the name that Playwright gives to that device, and its own engine: WebKit.
  projects: [
    { name: 'iphone', use: devices['iPhone 15'], outputDir: 'e2e-output/webkit-results/iphone' },
    { name: 'ipad', use: devices['iPad Pro 11'], outputDir: 'e2e-output/webkit-results/ipad' },
    // The same look in Chromium: what fails here too is a fault of the look, or of the site everywhere, and says nothing about WebKit.
    { name: 'control', use: { ...devices['iPhone 15'], browserName: 'chromium' }, outputDir: 'e2e-output/webkit-results/control' },
  ],
});
