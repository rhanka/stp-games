import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import type { GameModule } from '../src/core/contract';
import { checkSpecs, directory, ids, KNOWN, LONG_ROUNDS, scriptOf, shapeOf, viewsOf } from './catalogue';
import { readChecks } from './checks';
import { FILM, ONCE } from './cost';
import { WITNESS } from './selection';
import base from '../playwright.config';

// The browser checks need the names of their tests before any page is open: they look for view3d.ts, not for the option.
test.each(ids)('%s has a view3d.ts exactly when it offers the option vue', async (id) => {
  const { default: game } = (await import(join(directory, id, 'index.ts'))) as { default: GameModule };
  const labels = game.meta.options?.find((option) => option.id === 'vue')?.choices.map(({ label }) => label);
  expect(labels ?? [null]).toEqual(viewsOf(id));
});

test.each(ids)('the tables hold what %s says of itself', (id) => {
  const { round, known } = readChecks(join(directory, id, 'checks.json'));
  expect(LONG_ROUNDS[id]).toBe(round?.seconds);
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

test('the costs name real files', () => {
  expect(Object.keys(ONCE).filter((file) => !existsSync(join(import.meta.dirname, file)))).toEqual([]);
});

test('the job of the witness runs every file of the game check, and is the only one that counts the shared tests', () => {
  if (!process.env.E2E_GAMES) expect(base.projects?.[0].testMatch).toEqual(checkSpecs);
  expect(checkSpecs).toEqual(expect.arrayContaining(['catalogue.spec.ts', 'games.spec.ts', 'learning.spec.ts', 'ratings.spec.ts', 'view.spec.ts']));
  expect(ids.filter((id) => shapeOf(id).once)).toEqual([WITNESS]);
});

// A round longer than the film allows is cut there, which says so: see LONG_ROUNDS.
test.each(ids.filter((id) => existsSync(scriptOf(id)) && (shapeOf(id).long ?? 0) < FILM.scriptMs / 1000))('the script of %s gives itself less time than the film gives it', (id) => {
  const limits = [...readFileSync(scriptOf(id), 'utf8').matchAll(/timeout: ([\d_]+)/g)].map(([, value]) => Number(value.replaceAll('_', '')));
  expect(Math.max(0, ...limits)).toBeLessThan(FILM.scriptMs);
});
