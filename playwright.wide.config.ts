import { defineConfig } from '@playwright/test';
import base from './playwright.config';

/** Beside the port of the checks: 4173 is theirs. */
const PORT = 4187;
const site = `http://127.0.0.1:${PORT}/stp-games/`;

/** The pictures and the shares of docs/WIDE_SCREENS.md. WIDE_DIST: another build than `dist`, such as the one of before a change. */
export default defineConfig({
  ...base,
  projects: undefined,
  testMatch: 'wide/*.qa.ts',
  outputDir: 'e2e-output/wide-results',
  globalTimeout: 0,
  timeout: 120_000,
  reporter: 'list',
  use: { ...base.use, baseURL: site, trace: 'off' },
  webServer: {
    command: `npx vite preview --base /stp-games/ --host 127.0.0.1 --port ${PORT} --strictPort --outDir ${process.env.WIDE_DIST ?? 'dist'}`,
    url: site,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
