// Names the games whose tests failed, first in the annotations of the run, then at the top of its summary (visual/make-sheet.ts): the complete run of the
// night has twenty jobs, and nobody should have to open them.
import { mkdirSync, writeFileSync } from 'node:fs';
import type { FullConfig, Reporter, Suite, TestCase, TestResult } from '@playwright/test/reporter';
import { ids } from './catalogue';
import type { RedTest } from './visual/sheet';

/** The game of a test, from its name: `phone › paires in 3D`. Null for a test of the shell. */
export const gameIn = (titles: readonly string[]) => ids.find((id) => titles.some((title) => title === id || title.startsWith(`${id} in `))) ?? null;

export default class RedReporter implements Reporter {
  private name = 'tests';
  private all: TestCase[] = [];
  private readonly results = new Map<TestCase, TestResult['status']>();

  onBegin(_config: FullConfig, suite: Suite) {
    this.all = suite.allTests();
    this.name = this.all[0]?.parent.project()?.name || 'films';
  }

  onTestEnd(test: TestCase, { status }: TestResult) {
    this.results.set(test, status);
  }

  onEnd() {
    // A step that reaches its limit leaves tests without any result: they are not green.
    const red = this.all.filter((test) => !this.results.has(test) || !test.ok()).map((test): RedTest => {
      const titles = test.titlePath().slice(3);
      return { game: gameIn(titles), test: titles.join(' › '), status: this.results.get(test) ?? 'not played' };
    });
    if (red.length === 0) return;
    mkdirSync('e2e-output', { recursive: true });
    writeFileSync(`e2e-output/red-${this.name}.json`, `${JSON.stringify(red, null, 2)}\n`);
    if (process.env.CI) console.log(`::error title=Red games::${[...new Set(red.map(({ game }) => game ?? 'tests of the shell'))].join(', ')}`);
  }

  printsToStdio() {
    return false;
  }
}
