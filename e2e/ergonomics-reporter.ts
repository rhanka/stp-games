// Gathers the summaries attached by ergonomics.spec.ts into one JSON file and one table in the summary of the job.
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import type { Reporter, TestCase, TestResult } from '@playwright/test/reporter';
import { type GameSummary, isCertain, toMarkdown } from '../src/ergo/summary';

export const ATTACHMENT = 'ergonomics-summary';

export interface Attached {
  blocking: boolean;
  summary: GameSummary;
}

export default class ErgonomicsReporter implements Reporter {
  private readonly attached: Attached[] = [];
  private readonly missing: string[] = [];

  onTestEnd(test: TestCase, result: TestResult) {
    const own = result.attachments.filter(({ name, body }) => name === ATTACHMENT && body);
    for (const { body } of own) this.attached.push(JSON.parse(body!.toString('utf8')) as Attached);
    // A test cut by its time limit attaches nothing: say so instead of leaving the game out.
    if (own.length === 0 && test.parent.title === 'ergonomics report') this.missing.push(`${test.title}: ${result.status}`);
  }

  onEnd() {
    if (this.attached.length === 0 && this.missing.length === 0) return;
    const games = this.attached.map(({ summary }) => summary).sort((a, b) => a.game.localeCompare(b.game));
    const blocking = this.attached.some((item) => item.blocking);
    mkdirSync('e2e-output', { recursive: true });
    writeFileSync('e2e-output/ergonomics.json', `${JSON.stringify({ blocking, games, missing: this.missing }, null, 2)}\n`);
    for (const { game, defects, notCovered } of games) {
      const certain = defects.filter(isCertain).length;
      console.log(`ergonomics › ${game}: ${certain} defects, ${defects.length - certain} to review${notCovered.length ? `, not covered: ${notCovered.join('; ')}` : ''}`);
    }
    let text = toMarkdown(games, blocking);
    if (this.missing.length > 0) text += `\nNo report for ${this.missing.join(', ')}.\n`;
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
  }

  printsToStdio() {
    return false;
  }
}
