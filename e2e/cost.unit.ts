import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import base from '../playwright.config';
import visual from '../playwright.visual.config';
import { checkOf, COST, FILM, fits, type GameShape, LAST_FILM_MS, LONG_ROUND, MINUTES, NEW_SPEC, ONCE, PARALLEL, playSeconds, reportsOf, runSeconds, SETUP_SECONDS, SLOW, splitOnce, STEPS, stepSeconds, sum, wallOf } from './cost';
import { ids, onceParts, shapeOf } from './catalogue';
import { split, WITNESS } from './selection';

const read = (file: string) => readFileSync(join(import.meta.dirname, '..', file), 'utf8');
const plain = (count: number): GameShape[] => Array.from({ length: count }, (_, i) => ({ id: `game-${i}`, views: 1, script: false }));
/** The first words of a round, in both languages. */
const words = 2 * COST.words;
const solid: GameShape = { id: 'solid', views: 2, script: true };
const all = (...games: GameShape[]) => games.flatMap((game) => [checkOf(game), ...reportsOf(game)]);

test('the time of a step: tests shared between two workers, the longest one last', () => {
  expect(stepSeconds(all(...plain(1)))).toEqual({ check: 31 + (19 + words) / 2, ergonomics: 80, film: 60 + (50 + 25) / 2 });
  expect(stepSeconds(all(...plain(2))).ergonomics).toBe(120);
  expect(stepSeconds([])).toEqual({ check: 0, ergonomics: 0, film: 0 });
});

test('a game with two views and a script fits alone in a job, even with the longest round', () => {
  expect(fits(all(solid))).toBe(true);
  expect(stepSeconds(all({ ...solid, long: LONG_ROUND })).check).toBe(LONG_ROUND + (31 + 19 + 50 + 28 + words) / 2);
  expect(fits(all({ ...solid, long: LONG_ROUND }))).toBe(true);
});

test('the tests needed once count in the job that runs them', () => {
  const files = [...Object.keys(ONCE), 'new.spec.ts'];
  const parts = splitOnce(files);
  expect(parts).toEqual(splitOnce(files.toReversed()));
  expect(parts.flatMap(({ files }) => files).sort()).toEqual(files.sort());
  expect(parts.length).toBeGreaterThanOrEqual(2);
  for (const { files, seconds } of parts) {
    const tests = files.flatMap((file) => ONCE[file] ?? [NEW_SPEC]);
    expect(seconds).toBe(Math.ceil(wallOf(sum(tests), Math.max(...tests))));
    expect(seconds).toBeLessThanOrEqual(310);
    expect(fits([{ step: 'check', game: '', view: null, tests }])).toBe(true);
  }
});

test('the short check takes some seconds for each view, and has no report', () => {
  const [plainGame] = plain(1);
  expect(checkOf(plainGame, true)).toEqual({ step: 'check', game: 'game-0', short: true, view: null, tests: [COST.short.flat, COST.words, COST.words] });
  expect(playSeconds([checkOf(solid, true)])).toBe(wallOf(COST.short.flat + COST.short.solid + words, Math.max(COST.short.flat, COST.short.solid)));
  expect(playSeconds([checkOf(solid, true)])).toBeLessThan(playSeconds([checkOf(solid)]) / 2);
});

/** A run of every game has two halves at most, one after the other: with a third one, e2e/proof.ts would not see all its jobs in one page of 100. */
const HALVES = 2;
/** Outside the play matrix: five unit parts, proof, check, plan, whole, contact-sheet and browser. */
const AROUND = 11;

test.each([[['check'] as const], [undefined]])('the games of today fit in their jobs, all together or few: %j', (steps) => {
  const runs = [ids, ...ids.map((id) => [...new Set([id, WITNESS])])];
  for (const run of runs) {
    const jobs = split(run.map(shapeOf), { short: ids.filter((id) => !run.includes(id)).map(shapeOf), steps, once: onceParts });
    // A change of one game never waits for a second half.
    expect(jobs.length).toBeLessThanOrEqual(run === ids ? HALVES * PARALLEL : PARALLEL);
    for (const { name, seconds } of jobs) expect(seconds * SLOW, name).toBeLessThan((MINUTES.check + MINUTES.ergonomics + MINUTES.film) * 60);
    expect(jobs.filter(({ games }) => games.split(',').includes(WITNESS))).toHaveLength(1);
  }
});

/** The mix of the 53 games of version 0.2.92: two in three have a long round and a script, and four in five of them a second view. */
const likeToday = (count: number) => Array.from({ length: count }, (_, i): GameShape => ({ id: `game-${i}`, views: i % 5 === 0 ? 1 : 2, script: i % 3 !== 0, ...(i % 3 !== 0 && { long: 90 }) }));

test('a whole run holds in one half up to seventy games like those of today, and in two up to a hundred and forty', () => {
  for (const count of [54, 60, 70]) expect(split(likeToday(count)).length, String(count)).toBeLessThanOrEqual(PARALLEL);
  for (const count of [80, 100, 120, 140]) for (const steps of [STEPS, ['check'] as const]) expect(split(likeToday(count), { steps }).length, String(count)).toBeLessThanOrEqual(HALVES * PARALLEL);
  expect(HALVES * PARALLEL + AROUND).toBeLessThanOrEqual(100);
});

test('a change of one game holds in the jobs that go at the same time, with a hundred and forty games', () => {
  const [changed, ...others] = likeToday(140).reverse();
  expect(changed).toMatchObject({ views: 2, long: 90 });
  expect(split([changed, shapeOf(WITNESS)], { short: others, reports: [changed], once: onceParts }).length).toBeLessThanOrEqual(PARALLEL);
});

test('a slow runner makes a check longer, but no report longer than its own limit', () => {
  const report = (step: 'ergonomics' | 'film', count: number) => reportsOf({ ...solid, long: LONG_ROUND }).filter((unit) => unit.step === step).slice(0, 1).flatMap((unit) => Array<typeof unit>(count).fill(unit));
  // 160 s for each one, cut. Five end after 480 s at the latest and six after 560 s, for a limit of 540 s.
  expect([5, 6].map((count) => fits(report('ergonomics', count)))).toEqual([true, false]);
  // Three films of 160 + 80 + 160 s: the last one starts at 560 s at the latest, and may until 630 s.
  expect([3, 4].map((count) => fits(report('film', count)))).toEqual([true, false]);
  const check = (seconds: number) => fits([{ step: 'check', game: 'solid', view: null, tests: [seconds] }]);
  expect([540 / SLOW, 541 / SLOW].map(check)).toEqual([true, false]);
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
  expect(base.globalTimeout).toBe(process.env.E2E_GAMES || process.env.E2E_SHORT || process.env.E2E_ONCE ? MINUTES.check * 60_000 : 0);
});

test('a slow film ends by itself, before any limit of Playwright', () => {
  // What a film does before the end of the round, on a slow runner, then the longest script.
  const beforeEnd = (COST.film.phone - 12) * SLOW * 1000; // 12 s of blind play in the slowest film
  expect(beforeEnd + FILM.scriptMs).toBeLessThan(FILM.limitMs);
  expect(FILM.limitMs).toBeLessThan(visual.timeout!);
  expect(LAST_FILM_MS + visual.timeout!).toBeLessThan(visual.globalTimeout!);
});

test('the duration model includes every step and schedules the jobs in waves', () => {
  const steps = stepSeconds(all(...plain(5)));
  expect(playSeconds(all(...plain(5)))).toBe(steps.check + steps.ergonomics + steps.film);
  const jobs = Array.from({ length: PARALLEL }, () => ({ seconds: 200 }));
  expect(runSeconds([...jobs, ...jobs])).toBe(runSeconds(jobs) + 200 + SETUP_SECONDS);
  expect(read('docs/VISUAL_QA.md')).toContain(`${Object.values(MINUTES).join(' + ')} = ${sum(Object.values(MINUTES))} minutes`);
});

// docs/VISUAL_QA.md, "Duration": the failure lists the lines that the page should have, so a change of cost has to change the page.
test('the docs show the sums of the present costs', () => {
  const minutes = (seconds: number) => (seconds / 60).toFixed(1);
  const row = (name: string, games: GameShape[], reports = games) => {
    const jobs = split(games, { reports, once: onceParts });
    const longest = jobs.reduce((a, b) => (b.seconds > a.seconds ? b : a));
    return `| ${name} | ${games.length} | ${jobs.length} | ${longest.seconds} s | ${Math.round(longest.seconds * SLOW)} s | ${minutes(runSeconds(jobs))} min |`;
  };
  const mixed = Array.from({ length: 200 }, (_, i): GameShape => ({ id: `game-${i}`, views: i % 5 === 0 ? 2 : 1, script: i % 3 === 0 }));
  const steps = stepSeconds(all(...plain(5)));
  const { flat, solid: scene } = COST.short;
  const expected = [
    `| Short check, per view: flat, 3D | | ${flat}, ${scene}: an estimate, on the same scale as the game check |`,
    row('Pull request, one game', [...plain(1), shapeOf(WITNESS)], plain(1)),
    row('Pull request, one game with a 3D view and a script', [solid, shapeOf(WITNESS)], [solid]),
    row('Every game, one view each', plain(20)),
    row('Every game, one view each', plain(200)),
    row('Every game, 40 of them with a 3D view, 67 with a script', mixed),
    `${steps.check} + ${steps.ergonomics} + ${steps.film} = ${playSeconds(all(...plain(5)))} s`,
    `${Object.values(MINUTES).join(' + ')} = ${sum(Object.values(MINUTES))} minutes`,
  ];
  const page = read('docs/VISUAL_QA.md');
  expect(expected.filter((line) => !page.includes(line))).toEqual([]);
});
