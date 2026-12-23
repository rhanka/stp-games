// Gathers the summaries attached by ergonomics.spec.ts into one JSON file and one table in the summary of the job.
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import type { Reporter, TestCase, TestResult } from '@playwright/test/reporter';
import { TO_REVIEW } from '../src/ergo/check';
import { type GameSummary, isCertain, isNew, nameOf, toMarkdown } from '../src/ergo/summary';
import type { View } from './catalogue';
import type { ErgonomicsReport } from './visual/sheet';

export const ATTACHMENT = 'ergonomics-summary';

/** Name of the test of a game, for each of its views. */
export const titleOf = (game: string, view: View | null) => (view ? `${game} in ${view}` : game);

/** One line of a workflow command: the texts come from the games. */
const escaped = (text: string) => text.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');

export interface Attached {
  blocking: boolean;
  summary: GameSummary;
}

export default class ErgonomicsReporter implements Reporter {
  private readonly attached: Attached[] = [];
  private readonly missing: ErgonomicsReport['missing'] = [];

  onTestEnd(test: TestCase, result: TestResult) {
    const own = result.attachments.filter(({ name, body }) => name === ATTACHMENT && body);
    for (const { body } of own) this.attached.push(JSON.parse(body!.toString('utf8')) as Attached);
    // A test cut by its time limit attaches nothing: say so instead of leaving the game out.
    if (own.length === 0 && test.parent.title === 'ergonomics report') {
      const [, game, view] = /^(.*?)(?: in (2D|3D))?$/.exec(test.title)!;
      this.missing.push({ game, view: (view as View | undefined) ?? null, status: result.status });
    }
  }

  onEnd() {
    if (this.attached.length === 0 && this.missing.length === 0) return;
    const games = this.attached.map(({ summary }) => summary).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
    const blocking = this.attached.some((item) => item.blocking);
    mkdirSync('e2e-output', { recursive: true });
    const report: ErgonomicsReport = { blocking, toReview: [...TO_REVIEW], games, missing: this.missing };
    writeFileSync('e2e-output/ergonomics.json', `${JSON.stringify(report, null, 2)}\n`);
    for (const summary of games) {
      const { defects, notCovered } = summary;
      const certain = defects.filter(isCertain).length;
      const fresh = defects.filter(isNew);
      console.log(`ergonomics › ${nameOf(summary)}: ${fresh.length} new defects, ${certain - fresh.length} known, ${defects.length - certain} to review${notCovered.length ? `, not covered: ${notCovered.join('; ')}` : ''}`);
      if (process.env.CI && fresh.length > 0) {
        const list = fresh.map(({ kind, text, detail }) => `${kind}: ${text} (${detail})`).join('\n');
        console.log(`::warning title=New layout defects in ${escaped(nameOf(summary))}::${escaped(list)}`);
      }
    }
    let text = toMarkdown(games, blocking);
    if (this.missing.length > 0) text += `\nNo report for ${this.missing.map((entry) => `${nameOf(entry)}: ${entry.status}`).join(', ')}.\n`;
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
  }

  printsToStdio() {
    return false;
  }
}
