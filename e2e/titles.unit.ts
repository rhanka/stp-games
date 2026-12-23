import { expect, it } from 'vitest';
import type { GameModule } from '../src/core/contract';
import { ids } from './catalogue';
import { titlesOf } from './titles';

it('reads the title of a game from its texts, and that of a story from its scenario', async () => {
  expect(await titlesOf('bac-endormi')).toEqual({ fr: 'Le bac endormi', en: 'The Sleeping Ferry' });
  expect((await titlesOf('demineur')).en).toBe('Minesweeper');
});

it.each(ids)('finds both titles of %s, and one of them is on its page', async (id) => {
  const { fr, en } = await titlesOf(id);
  expect(fr.trim()).not.toBe('');
  expect(en.trim()).not.toBe('');
  const { default: game } = (await import(`../src/games/${id}/index.ts`)) as { default: GameModule };
  expect([fr, en]).toContain(game.meta.title);
});
