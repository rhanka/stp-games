import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import type { GameModule } from '../src/core/contract';
import { partOf, withParts } from '../src/core/parts';
import { createTestContext } from '../src/core/testing';
import { assertOnceCoverage, checkSpecs, directory, ids, KEPT, KNOWN, LONG_ROUNDS, onceParts, scriptOf, shapeOf, specsOf, stories, viewsOf } from './catalogue';
import { readChecks } from './checks';
import { PLAYERS } from './graph';
import { FILM, ONCE } from './cost';
import { kindOf } from './kinds';
import { partsOf, REPRESENTATIVES, split, toPlay, WITNESS } from './selection';
import base from '../playwright.config';

// The browser checks need the names of their tests before any page is open: they look for view3d.ts, not for the option.
test.each(ids)('%s has a view3d.ts exactly when it offers the option vue', async (id) => {
  const { default: game } = (await import(join(directory, id, 'index.ts'))) as { default: GameModule };
  const labels = game.meta.options?.find((option) => option.id === 'vue')?.choices.map(({ label }) => label);
  expect(labels ?? [null]).toEqual(viewsOf(id));
});

test.each(ids)('the short check knows what %s shows', async (id) => {
  const { default: game } = (await import(join(directory, id, 'index.ts'))) as { default: GameModule };
  const context = createTestContext({ meta: game.meta });
  const name = partOf(game, context.options);
  const part = name === undefined ? undefined : ((await import(join(directory, id, 'parts', `${name}.ts`))) as { default: unknown }).default;
  const kind = withParts(game, () => part).create(context).panel ? 'story' : 'canvas';
  expect(kindOf(id), `${id} shows ${kind === 'story' ? 'a panel of its own' : 'a canvas alone'}, and e2e/kinds.ts takes it for another kind: teach it there, with its check in e2e/short.spec.ts`).toBe(kind);
});

test('the guide names the games whose round is never played to its end', () => {
  const guide = readFileSync(join(import.meta.dirname, '../docs/VISUAL_QA.md'), 'utf8').replace(/\s+/g, ' ');
  const [, names] = /games have none today: ([^.]+)\./.exec(guide)!;
  expect(names.split(/, | and /)).toEqual(ids.filter((id) => !existsSync(scriptOf(id))));
});

test.each(ids)('the tables hold what %s says of itself', (id) => {
  const { round, kept, known } = readChecks(join(directory, id, 'checks.json'));
  expect(LONG_ROUNDS[id]).toBe(round?.seconds);
  expect(KEPT[id]).toBe(kept?.seconds);
  expect(shapeOf(id).kept).toBe(kept?.seconds);
  expect(KNOWN[id]).toEqual(known);
  if (round) expect(shapeOf(id)).toMatchObject({ script: true, long: round.seconds });
});

// If it is renamed, it must be replaced there: it carries the tests that run once, which would be skipped in silence.
test('the witness exists, with the script that the ratings need, and is light: every pull request plays it', () => {
  expect(ids).toEqual(expect.arrayContaining([WITNESS]));
  expect(existsSync(scriptOf(WITNESS))).toBe(true);
  // With a second view, the check of each pull request lasts three minutes more: then take another game.
  expect(shapeOf(WITNESS)).toMatchObject({ views: 1 });
  expect(shapeOf(WITNESS).long).toBeUndefined();
});

test('the games played whole for all the others have a flat board, a scene, two players, an educational game and one in movement', async () => {
  const games = await Promise.all(REPRESENTATIVES.map(async (id) => ((await import(join(directory, id, 'index.ts'))) as { default: GameModule }).default.meta));
  expect(REPRESENTATIVES).toHaveLength(4);
  expect(REPRESENTATIVES).toContain(WITNESS);
  expect(REPRESENTATIVES.some((id) => viewsOf(id).length === 1)).toBe(true);
  expect(REPRESENTATIVES.some((id) => viewsOf(id).includes('3D'))).toBe(true);
  expect(games.some(({ players }) => players !== 1)).toBe(true);
  expect(games.some(({ educational }) => educational)).toBe(true);
  expect(games.some(({ energy }) => energy === 'lively')).toBe(true);
  for (const id of REPRESENTATIVES) expect(existsSync(scriptOf(id)), id).toBe(true);
});

test('the costs name real files', () => {
  expect(Object.keys(ONCE).filter((file) => !existsSync(join(import.meta.dirname, file)))).toEqual([]);
});

test('the local check with the witness runs every shared spec', () => {
  expect(base.projects?.[0].testMatch).toEqual(specsOf());
  // The first words of a round go with each game, whole or not: no job is without them.
  expect(specsOf({ games: [WITNESS], short: [] })).toEqual([...checkSpecs, 'words.spec.ts']);
  expect(specsOf({ games: ['serpent'], short: [] })).toEqual(['games.spec.ts', 'words.spec.ts']);
  expect(specsOf({ games: [], short: ['serpent'] })).toEqual(['short.spec.ts', 'words.spec.ts']);
  for (const file of ['short.spec.ts', 'words.spec.ts']) expect(checkSpecs).not.toContain(file);
  for (const file of PLAYERS) expect(existsSync(join(import.meta.dirname, '..', file)), file).toBe(true);
  expect(checkSpecs).toEqual(expect.arrayContaining(['catalogue.spec.ts', 'games.spec.ts', 'learning.spec.ts', 'ratings.spec.ts', 'view.spec.ts']));
});

test('each shared spec has one matrix job and a missing spec fails the plan', () => {
  for (const steps of [['check'] as const, undefined]) {
    const jobs = split([shapeOf(WITNESS)], { steps, once: onceParts });
    const shared = jobs.filter(({ once }) => once);
    const specs = shared.flatMap(({ games, short, once }) => specsOf({ ...toPlay({ E2E_GAMES: games, E2E_SHORT: short, E2E_ONCE: once }, ids, viewsOf, stories), once }));
    expect(specs.sort()).toEqual(checkSpecs);
    expect(() => assertOnceCoverage(jobs)).not.toThrow();
    expect(() => assertOnceCoverage(jobs.slice(1))).toThrow(/Shared browser spec .* is assigned to 0 jobs/);
    expect(() => assertOnceCoverage(jobs, [...checkSpecs, 'new.spec.ts'])).toThrow('Shared browser spec new.spec.ts is assigned to 0 jobs');
    expect(() => assertOnceCoverage([...jobs, shared[0]])).toThrow(/is assigned to 2 jobs/);
    expect(specsOf({ games: [WITNESS], short: [], once: '' })).toEqual(['games.spec.ts', 'words.spec.ts']);
    expect(() => specsOf({ games: [], short: [], once: '0' })).toThrow('Unknown shared browser part');
  }
});
test('the jobs of a run have together the first words of every game, each one once', () => {
  for (const whole of [ids, REPRESENTATIVES, [WITNESS]]) {
    const shapes = (some: readonly string[]) => some.map((id) => shapeOf(id));
    // As the workflow does: a job without a game of its own has only pictures, and does not run the check.
    const jobs = split(shapes(whole), { short: shapes(ids.filter((id) => !whole.includes(id))) }).filter(({ games, short }) => games || short);
    const words = jobs.flatMap(({ games, short }) => {
      const job = toPlay({ E2E_GAMES: games, E2E_SHORT: short }, ids, viewsOf, stories);
      return specsOf(job).includes('words.spec.ts') ? [...job.games, ...job.short] : [];
    });
    expect(words.sort()).toEqual(ids.toSorted());
    // And the places of every story, in each language.
    const told = jobs.flatMap(({ games, short }) => toPlay({ E2E_GAMES: games, E2E_SHORT: short }, ids, viewsOf, stories).told.map(({ id, language }) => `${id}:${language}`));
    expect(told.sort()).toEqual(stories.flatMap(partsOf).sort());
  }
});

// A round longer than the film allows is cut there, which says so: see LONG_ROUNDS.
test.each(ids.filter((id) => existsSync(scriptOf(id)) && (shapeOf(id).long ?? 0) < FILM.scriptMs / 1000))('the script of %s gives itself less time than the film gives it', (id) => {
  const limits = [...readFileSync(scriptOf(id), 'utf8').matchAll(/timeout: ([\d_]+)/g)].map(([, value]) => Number(value.replaceAll('_', '')));
  expect(Math.max(0, ...limits)).toBeLessThan(FILM.scriptMs);
});
