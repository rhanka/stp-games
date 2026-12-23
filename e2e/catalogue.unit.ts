import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import type { GameModule } from '../src/core/contract';
import { checkSpecs, directory, ids, idsIn3D, scriptOf, shapeOf, viewsOf } from './catalogue';
import { FILM, LONG_ROUNDS, ONCE } from './cost';
import { KNOWN } from './known-defects';
import { FIXED, FIXED_3D } from './selection';
import base from '../playwright.config';

// The browser checks need the names of their tests before any page is open: they look for view3d.ts, not for the option.
test.each(ids)('%s has a view3d.ts exactly when it offers the option vue', async (id) => {
  const { default: game } = (await import(join(directory, id, 'index.ts'))) as { default: GameModule };
  const labels = game.meta.options?.find((option) => option.id === 'vue')?.choices.map(({ label }) => label);
  expect(labels ?? [null]).toEqual(viewsOf(id));
});

test('every known defect belongs to a game, and says what it is', () => {
  expect(Object.keys(KNOWN).filter((id) => !ids.includes(id))).toEqual([]);
  for (const [id, own] of Object.entries(KNOWN)) for (const [kind, text] of Object.entries(own)) expect(text.length, `${id}, ${kind}`).toBeGreaterThan(10);
});

// A game that is renamed must be replaced there: the first one also carries the tests that run once, which would be skipped in silence.
test('the fixed set exists, with what it is chosen for', () => {
  expect(ids).toEqual(expect.arrayContaining([...FIXED, FIXED_3D]));
  expect(existsSync(scriptOf(FIXED[0]))).toBe(true);
  expect(idsIn3D).toContain(FIXED_3D);
});

test('the costs name real games and real files', () => {
  expect(Object.keys(LONG_ROUNDS).filter((id) => !shapeOf(id).script)).toEqual([]);
  expect(Object.keys(ONCE).filter((file) => !existsSync(join(import.meta.dirname, file)))).toEqual([]);
});

test('the job of the first fixed game runs every file of the game check, and is the only one that counts the shared tests', () => {
  if (!process.env.E2E_GAMES) expect(base.projects?.[0].testMatch).toEqual(checkSpecs);
  expect(checkSpecs).toEqual(expect.arrayContaining(['catalogue.spec.ts', 'games.spec.ts', 'learning.spec.ts', 'ratings.spec.ts', 'view.spec.ts']));
  expect(ids.filter((id) => shapeOf(id).once)).toEqual([FIXED[0]]);
});

// A round longer than the film allows is cut there, which says so: see LONG_ROUNDS.
test.each(ids.filter((id) => existsSync(scriptOf(id)) && (shapeOf(id).long ?? 0) < FILM.scriptMs / 1000))('the script of %s gives itself less time than the film gives it', (id) => {
  const limits = [...readFileSync(scriptOf(id), 'utf8').matchAll(/timeout: ([\d_]+)/g)].map(([, value]) => Number(value.replaceAll('_', '')));
  expect(Math.max(0, ...limits)).toBeLessThan(FILM.scriptMs);
});
