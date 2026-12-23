import { defineConfig } from '@playwright/test';
import { checkSpecs, played } from './e2e/catalogue';
import { MINUTES, WORKERS } from './e2e/cost';
import { runsOnce } from './e2e/selection';

// The build only uses relative paths. Serving it under a sub-path, as a host may do, proves it.
const site = 'http://127.0.0.1:4173/stp-games/';

/** Every file of shared tests runs in one job only: the one that plays the witness of e2e/selection.ts. */
const specs = [...(runsOnce(played.games) ? checkSpecs : played.games.length > 0 ? ['games.spec.ts'] : []), ...(played.short.length > 0 ? ['short.spec.ts'] : [])];

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: true,
  fullyParallel: true,
  // Software rendering is heavy: more workers would slow every game down.
  workers: WORKERS,
  // A flaky game must be seen, not hidden.
  retries: 0,
  timeout: 90_000,
  // Shorter than the limit of the CI job, so that the screenshots are still uploaded.
  // Without E2E_GAMES or E2E_SHORT, every game is played, for as long as it takes: only on a computer, never in a workflow.
  globalTimeout: process.env.E2E_GAMES || process.env.E2E_SHORT ? MINUTES.check * 60_000 : 0,
  expect: { timeout: 10_000 },
  reporter: [['list'], ...(process.env.CI ? [['github'] as const] : []), ['./e2e/ergonomics-reporter.ts'], ['./e2e/red-reporter.ts']],
  use: {
    baseURL: site,
    browserName: 'chromium',
    locale: 'fr-FR',
    actionTimeout: 10_000,
    // No film strip: capturing it would weigh on the main-thread measures.
    trace: { mode: 'retain-on-failure', screenshots: false },
  },
  // Two projects, run by two commands: the time spent on the ergonomics report never shortens the game checks.
  // Each has its own output directory, because a run empties the one of its project.
  projects: [
    { name: 'games', testMatch: specs, outputDir: 'e2e-output/results' },
    { name: 'ergonomics', testMatch: 'ergonomics.spec.ts', outputDir: 'e2e-output/ergonomics-results' },
  ],
  webServer: {
    command: 'npx vite preview --base /stp-games/ --host 127.0.0.1 --port 4173 --strictPort',
    url: site,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
