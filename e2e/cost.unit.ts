import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import base from '../playwright.config';
import visual from '../playwright.visual.config';
import { checkName, COST, FILM, fits, type GameShape, LAST_FILM_MS, MINUTES, ONE_JOB_MINUTES, oneJob, playSeconds, runSeconds, SETUP_SECONDS, SLOW, stepSeconds, sum } from './cost';
import { ids, shapeOf } from './catalogue';
import { FIXED, SAMPLE, split } from './selection';

const read = (file: string) => readFileSync(join(import.meta.dirname, '..', file), 'utf8');
const plain = (count: number): GameShape[] => Array.from({ length: count }, (_, i) => ({ id: `game-${i}`, views: 1, script: false }));
const solid: GameShape = { id: 'solid', views: 2, script: true };

test('the time of a step: tests shared between two workers, the longest one last', () => {
  expect(stepSeconds(plain(1))).toEqual({ check: 28 + 19 / 2, ergonomics: 60, film: 60 + (41 + 22) / 2 });
  expect(stepSeconds(plain(2)).ergonomics).toBe(90);
  expect(stepSeconds([])).toEqual({ check: 0, ergonomics: 0, film: 0 });
});

test('a game with two views and a script fits alone in a job', () => {
  expect(fits([solid])).toBe(true);
});

test('the limits of the steps hold within the limit of the job', () => {
  const [, minutes] = /\n {2}play:\n(?:.*\n)*? {4}timeout-minutes: (\d+)/.exec(read('.github/workflows/ci.yml'))!;
  expect(sum(Object.values(MINUTES))).toBeLessThanOrEqual(Number(minutes));
  expect(MINUTES.ergonomics).toBe(MINUTES.check); // the same configuration
  expect(visual.globalTimeout).toBe(MINUTES.film * 60_000);
  expect(SETUP_SECONDS * SLOW).toBeLessThan(MINUTES.setup * 60);
});

// .github/workflows/release.yml runs `npm run e2e` on the content of the archive, without E2E_GAMES.
test('one job plays the whole catalogue of a release within its limit', () => {
  const [, minutes] = /\n {2}browser:\n(?:.*\n)*? {4}timeout-minutes: (\d+)/.exec(read('.github/workflows/release.yml'))!;
  expect(Number(minutes)).toBeLessThanOrEqual(15);
  expect(ONE_JOB_MINUTES + MINUTES.setup).toBeLessThanOrEqual(Number(minutes));
  if (!process.env.E2E_GAMES) expect(base.globalTimeout).toBe(ONE_JOB_MINUTES * 60_000);
  const held = oneJob(ids.map(shapeOf));
  expect(ids.filter((id) => !held.has(checkName('phone', id)))).toEqual([]);
});

test('when a single job cannot hold everything, touch and the two views come before the keyboard', () => {
  const small = [...plain(5), solid];
  expect(oneJob(small).size).toBe(2 * 5 + 4);
  const held = [...oneJob([...plain(25), solid])];
  expect(held.filter((name) => name.startsWith('phone'))).toHaveLength(27);
  expect(held.length).toBeLessThan(2 * 25 + 4);
  expect(oneJob(plain(500)).size).toBeLessThan(500);
});

test('a slow film ends by itself, before any limit of Playwright', () => {
  // What a film does before the end of the round, on a slow runner, then the longest script.
  const beforeEnd = (COST.film.phone - 12) * SLOW * 1000; // 12 s of blind play in the slowest film
  expect(beforeEnd + FILM.scriptMs).toBeLessThan(FILM.limitMs);
  expect(FILM.limitMs).toBeLessThan(visual.timeout!);
  expect(LAST_FILM_MS + visual.timeout!).toBeLessThan(visual.globalTimeout!);
});

// docs/VISUAL_QA.md, "Duration": the failure lists the lines that the page should have, so a change of cost has to change the page.
test('the docs show the sums of the present costs', () => {
  const minutes = (seconds: number) => (seconds / 60).toFixed(1);
  const row = (name: string, games: GameShape[]) => {
    const jobs = split(games);
    const longest = jobs.reduce((a, b) => (b.seconds > a.seconds ? b : a));
    return `| ${name} | ${games.length} | ${jobs.length} | ${longest.seconds} s | ${Math.round(longest.seconds * SLOW)} s | ${minutes(runSeconds(jobs))} min |`;
  };
  const mixed = Array.from({ length: 200 }, (_, i): GameShape => ({ id: `game-${i}`, views: i % 5 === 0 ? 2 : 1, script: i % 3 === 0 }));
  const steps = stepSeconds(plain(5));
  const expected = [
    row('Pull request, one game', plain(FIXED.length + 1)),
    row('Pull request, shared files', [solid, ...plain(FIXED.length + SAMPLE)]),
    row('Every game, one view each', plain(200)),
    row('Every game, 40 of them with a 3D view, 67 with a script', mixed),
    `${steps.check} + ${steps.ergonomics} + ${steps.film} = ${playSeconds(plain(5))} s`,
    `${Object.values(MINUTES).join(' + ')} = ${sum(Object.values(MINUTES))} minutes`,
  ];
  const page = read('docs/VISUAL_QA.md');
  expect(expected.filter((line) => !page.includes(line))).toEqual([]);
});
