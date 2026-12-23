import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import base from '../playwright.config';
import visual from '../playwright.visual.config';
import { COST, FILM, fits, type GameShape, LAST_FILM_MS, LONG_ROUND, MINUTES, playSeconds, runSeconds, SETUP_SECONDS, SLOW, stepSeconds, sum } from './cost';
import { ids, shapeOf } from './catalogue';
import { FIXED, SAMPLE, split } from './selection';

const read = (file: string) => readFileSync(join(import.meta.dirname, '..', file), 'utf8');
const plain = (count: number): GameShape[] => Array.from({ length: count }, (_, i) => ({ id: `game-${i}`, views: 1, script: false }));
const solid: GameShape = { id: 'solid', views: 2, script: true };

test('the time of a step: tests shared between two workers, the longest one last', () => {
  expect(stepSeconds(plain(1))).toEqual({ check: 31 + 19 / 2, ergonomics: 80, film: 60 + (50 + 25) / 2 });
  expect(stepSeconds(plain(2)).ergonomics).toBe(120);
  expect(stepSeconds([])).toEqual({ check: 0, ergonomics: 0, film: 0 });
});

test('a game with two views and a script fits alone in a job, even with the longest round', () => {
  expect(fits([solid])).toBe(true);
  expect(stepSeconds([{ ...solid, long: LONG_ROUND }]).check).toBe(LONG_ROUND + (31 + 19 + 50 + 28) / 2);
  expect(fits([{ ...solid, long: LONG_ROUND }])).toBe(true);
});

test('the tests needed once count in the job that runs them', () => {
  const [plainGame] = plain(1);
  expect(stepSeconds([{ ...plainGame, once: { check: [10, 6], ergonomics: [4] } }])).toEqual({ check: 31 + (19 + 16) / 2, ergonomics: 82, film: 97.5 });
});

test.each([[['check'] as const], [undefined]])('the games of today fit in their jobs, all together or few: %j', (steps) => {
  const ofJob = (games: string) => games.split(',').map(shapeOf);
  const runs = [ids, ...ids.map((id) => [...new Set([id, ...FIXED])])];
  for (const run of runs) for (const { games } of split(run.map(shapeOf), steps)) expect(fits(ofJob(games), steps), games).toBe(true);
  const shared = split(ids.map(shapeOf), steps).filter(({ games }) => ofJob(games).some(({ once }) => once));
  expect(shared).toHaveLength(1);
});

test('the limits of the steps hold within the limit of the job', () => {
  const [, minutes] = /\n {2}play:\n(?:.*\n)*? {4}timeout-minutes: (\d+)/.exec(read('.github/workflows/ci.yml'))!;
  expect(sum(Object.values(MINUTES))).toBeLessThanOrEqual(Number(minutes));
  expect(MINUTES.ergonomics).toBe(MINUTES.check); // the same configuration
  expect(visual.globalTimeout).toBe(MINUTES.film * 60_000);
  expect(SETUP_SECONDS * SLOW).toBeLessThan(MINUTES.setup * 60);
});

test('a job of the release has the time of its installation, its game check and its upload', () => {
  const [, minutes] = /\n {2}browser:\n(?:.*\n)*? {4}timeout-minutes: (\d+)/.exec(read('.github/workflows/release.yml'))!;
  expect(MINUTES.setup + MINUTES.check + MINUTES.upload).toBeLessThanOrEqual(Number(minutes));
  expect(base.globalTimeout).toBe(process.env.E2E_GAMES ? MINUTES.check * 60_000 : 0);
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
