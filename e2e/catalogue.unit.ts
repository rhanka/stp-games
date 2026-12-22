import { join } from 'node:path';
import { expect, test } from 'vitest';
import type { GameModule } from '../src/core/contract';
import { directory, ids, idsIn3D, viewsOf } from './catalogue';

// The browser checks need the names of their tests before any page is open: they look for view3d.ts, not for the option.
test.each(ids)('%s has a view3d.ts exactly when it offers the option vue', async (id) => {
  const { default: game } = (await import(join(directory, id, 'index.ts'))) as { default: GameModule };
  const labels = game.meta.options?.find((option) => option.id === 'vue')?.choices.map(({ label }) => label);
  expect(labels ?? [null]).toEqual(viewsOf(id));
});

test('at least one game is played and filmed in 3D', () => {
  expect(idsIn3D).toContain('petit-saut');
});
