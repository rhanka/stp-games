import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import type { GameModule } from '../src/core/contract';
import { directory, ids, idsIn3D, scriptOf, viewsOf } from './catalogue';
import { FILM } from './cost';
import { KNOWN } from './known-defects';
import { FIXED, FIXED_3D } from './selection';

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

test.each(ids.filter((id) => existsSync(scriptOf(id))))('the script of %s gives itself less time than the film gives it', (id) => {
  const limits = [...readFileSync(scriptOf(id), 'utf8').matchAll(/timeout: ([\d_]+)/g)].map(([, value]) => Number(value.replaceAll('_', '')));
  expect(Math.max(0, ...limits)).toBeLessThan(FILM.scriptMs);
});
