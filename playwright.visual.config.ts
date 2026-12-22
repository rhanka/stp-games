import { defineConfig } from '@playwright/test';
import base from './playwright.config';

/** The visual QA has its own command: its time never shortens the game checks, and it writes in its own directory. */
export default defineConfig({
  ...base,
  projects: undefined,
  testMatch: 'visual/visual.qa.ts',
  outputDir: 'e2e-output/visual-results',
  globalTimeout: 7 * 60_000,
  timeout: 80_000,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
});
