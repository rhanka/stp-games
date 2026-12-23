import { defineConfig } from '@playwright/test';
import { FILM, LAST_FILM_MS, MINUTES } from './e2e/cost';
import base from './playwright.config';

// The workers read this file again and keep the value of the main process, which they inherit: one moment for the whole step.
process.env.VISUAL_LAST_START ??= String(Date.now() + LAST_FILM_MS);

/** The visual QA has its own command: its time never shortens the game checks, and it writes in its own directory. */
export default defineConfig({
  ...base,
  projects: undefined,
  testMatch: 'visual/visual.qa.ts',
  outputDir: 'e2e-output/visual-results',
  globalTimeout: MINUTES.film * 60_000,
  timeout: FILM.testMs,
  reporter: [['list'], ...(process.env.CI ? [['github'] as const] : []), ['./e2e/red-reporter.ts']],
});
