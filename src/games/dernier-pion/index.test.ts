// The keys of Le dernier pion, for who hears the board: docs/TILES.md
import { expect, it, vi } from 'vitest';
import { createTestContext, press } from '../../core/testing';
import module from './index';

it('says what is under the keys, and that a peg is chosen', () => {
  vi.stubGlobal('window', { localStorage: { getItem: () => null, setItem: () => undefined } });
  const game = module.create(createTestContext({ meta: module.meta }));
  const said: string[] = [];
  for (const action of ['left', 'left', 'primary'] as const) {
    press(game, action);
    said.push(game.status.value);
    expect(game.written!.value).toBe(true);
  }
  for (const text of said.slice(0, 2)) expect(text).toMatch(/^Ligne \d, colonne \d : (pion|trou vide)\.$/);
  expect(said[1]).not.toBe(said[0]);
  expect(said[2]).toMatch(/ : (pion choisi|trou vide)\.$/);
});
