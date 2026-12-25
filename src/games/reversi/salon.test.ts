import { expect, it } from 'vitest';
import { AGES } from '../../core/ages';
import { resolveOptions } from '../../core/options';
import { advance, createTestContext, press } from '../../core/testing';
import { contrast } from '../../gl/color';
import { STUFFS } from '../../gl3d/stuffs';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import module from './index';
import salon from './parts/salon';

const { meta } = module;
const start = (decor: string) => {
  const game = module.create({ ...createTestContext({ meta, options: { mode: 'duo', vue: '3d', decor } }), skin: decor === 'salon' ? salon : undefined });
  advance(game, 1);
  return game;
};
const record = (game: ReturnType<typeof start>) => createRecordingRenderer3D(meta.view).record(game);

it('is proposed from 15 years, and never against what the player has chosen', () => {
  expect(AGES.map((age) => resolveOptions(meta, {}, age).decor)).toEqual(['classique', 'classique', 'classique', 'salon']);
  for (const age of [undefined, ...AGES]) expect(resolveOptions(meta, { decor: 'classique' }, age).decor).toBe('classique');
});

it('plays the same round in both looks', () => {
  const [classic, real] = ['classique', 'salon'].map((decor) => {
    const game = start(decor);
    const told = [];
    for (let i = 0; i < 80 && !game.outcome.value; i++) {
      press(game, 'secondary');
      press(game, 'primary');
      advance(game, 3);
      told.push([game.status.value, game.score.value]);
    }
    return [told, game.outcome.value];
  });
  expect(real).toEqual(classic);
  expect(real[1]).not.toBeNull();
});

it('stays within the budget of a scene until the board is full', () => {
  const game = start('salon');
  let most = 0;
  for (let i = 0; i < 80 && !game.outcome.value; i++) {
    const { drawCalls, triangles } = record(game).stats();
    expect(drawCalls).toBeLessThanOrEqual(40);
    most = Math.max(most, triangles);
    press(game, 'secondary');
    press(game, 'primary');
    advance(game, 3);
  }
  expect(most).toBeLessThan(60_000);
});

it('shows each side, the squares and the edge of a dark disc by more than their hue', () => {
  const { discs } = salon;
  const cloth = Array.from({ length: 64 }, (_, square) => salon.clothOf(square));
  expect(contrast(discs.ebony, discs.ivory)).toBeGreaterThan(7);
  expect(contrast(discs.ebony, discs.line!)).toBeGreaterThan(3);
  // Each piece on each square: the edge of the dark one is its line of brass.
  for (const felt of cloth) for (const edge of [discs.line!, discs.ivory, STUFFS.maple.color]) expect(contrast(edge, felt)).toBeGreaterThanOrEqual(3);
});

it('makes no colour for a picture', () => {
  for (let square = 0; square < 64; square++) expect(salon.clothOf(square)).toBe(salon.clothOf(square));
});
