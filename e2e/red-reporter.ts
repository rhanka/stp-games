// Names the games whose tests failed, first in the annotations of the run, then at the top of its summary (visual/make-sheet.ts): the complete run of the
// night has twenty jobs, and nobody should have to open them.
import { mkdirSync, writeFileSync } from 'node:fs';
import type { FullConfig, Reporter, Suite, TestCase, TestResult } from '@playwright/test/reporter';
import { ids, KEPT, LONG_ROUNDS } from './catalogue';
import { COST } from './cost';
import type { RedTest } from './visual/sheet';

/** The game of a test, from its name: `phone › paires in 3D`. Null for a test of the shell. */
export const gameIn = (titles: readonly string[]) => ids.find((id) => titles.some((title) => title === id || title.startsWith(`${id} in `))) ?? null;

/** Seconds that the plan counts for a round, or for the look at every step of a still picture. Null for the other tests, and for the films. */
export function plannedFor(titles: readonly string[]): number | null {
  const id = titles.at(-1)!;
  if (titles.includes('full round')) return LONG_ROUNDS[id] ?? COST.check.script;
  return titles.some((title) => KEPT_TESTS.includes(title)) ? KEPT[id] : null;
}
const KEPT_TESTS = ['a still picture reaches the screen', 'every step shows as much as the most beautiful one'];

export default class RedReporter implements Reporter {
  private name = 'tests';
  private all: TestCase[] = [];
  private readonly results = new Map<TestCase, TestResult['status']>();

  onBegin(_config: FullConfig, suite: Suite) {
    this.all = suite.allTests();
    this.name = this.all[0]?.parent.project()?.name || 'films';
  }

  onTestEnd(test: TestCase, { status, duration }: TestResult) {
    this.results.set(test, status);
    // A warning, not a failure: too many tests in one job would end in its limit, some day.
    const planned = plannedFor(test.titlePath());
    const seconds = Math.ceil(duration / 1000);
    if (planned !== null && seconds > planned) console.log(`${process.env.CI ? '::warning title=Longer than planned::' : ''}${test.title}: ${seconds} s, and its checks.json says ${planned}`);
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
