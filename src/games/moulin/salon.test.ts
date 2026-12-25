import { expect, it } from 'vitest';
import { AGES } from '../../core/ages';
import { resolveOptions } from '../../core/options';
import { advance, createRecordingRenderer, createTestContext, press } from '../../core/testing';
import { contrast } from '../../gl/color';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import module from './index';
import salon from './parts/salon';

const { meta } = module;
const start = (decor: string, vue = '3d') => {
  const game = module.create({ ...createTestContext({ meta, options: { mode: 'duo', vue, decor } }), skin: decor === 'salon' ? salon : undefined });
  advance(game, 1);
  return game;
};
/** A round of two players, by the hint and the keyboard. */
const play = (decor: string, look?: (game: ReturnType<typeof start>) => void) => {
  const game = start(decor);
  const told: string[] = [];
  for (let i = 0; i < 40 && !game.outcome.value; i++) {
    look?.(game);
    press(game, i % 2 ? 'left' : 'down');
    press(game, 'primary');
    advance(game, 2);
    told.push(game.status.value);
  }
  return told;
};

it('is proposed from 15 years, and never against what the player has chosen', () => {
  expect(AGES.map((age) => resolveOptions(meta, {}, age).decor)).toEqual(['classique', 'classique', 'classique', 'salon']);
  for (const age of [undefined, ...AGES]) expect(resolveOptions(meta, { decor: 'classique' }, age).decor).toBe('classique');
});

it('answers the same way in both looks', () => {
  expect(play('salon')).toEqual(play('classique'));
});

it('stays within the budget of a scene', () => {
  play('salon', (game) => {
    const { drawCalls, triangles } = createRecordingRenderer3D(meta.view).record(game).stats();
    expect(drawCalls).toBeLessThanOrEqual(40);
    expect(triangles).toBeLessThan(60_000);
  });
});

it('shows each side and the lines by more than their hue', () => {
  const { discs, board } = salon;
  expect(contrast(discs.dark, discs.light)).toBeGreaterThan(7);
  expect(contrast(discs.dark, discs.line!)).toBeGreaterThan(3);
  for (const edge of [discs.line!, discs.light, board.line.color]) expect(contrast(edge, board.slab.color)).toBeGreaterThanOrEqual(3);
});

it('has the cloth of the desk around the board in 2D, and no mill', () => {
  const [flat, first] = ['salon', 'classique'].map((decor) => {
    const r = createRecordingRenderer(meta.view);
    start(decor, '2d').render(r);
    return r.calls.filter(({ method }) => method === 'poly').length;
  });
  expect(flat).toBeLessThan(first);
});
