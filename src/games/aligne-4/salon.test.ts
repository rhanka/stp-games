import { expect, it } from 'vitest';
import { AGES } from '../../core/ages';
import { resolveOptions } from '../../core/options';
import { advance, createTestContext, press } from '../../core/testing';
import { contrast } from '../../gl/color';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import module from './index';
import salon from './parts/salon';

const { meta } = module;
const start = (decor: string) => {
  const game = module.create({ ...createTestContext({ meta, options: { mode: 'duo', vue: '3d', decor } }), skin: decor === 'salon' ? salon : undefined });
  advance(game, 1);
  return game;
};
/** Two players, column after column. */
const play = (decor: string, look?: (game: ReturnType<typeof start>) => void) => {
  const game = start(decor);
  const told: string[] = [];
  for (let i = 0; i < 60 && !game.outcome.value; i++) {
    look?.(game);
    for (let step = 0; step < (i * 5) % 4; step++) press(game, i % 3 ? 'right' : 'left');
    press(game, 'primary');
    advance(game, 3);
    told.push(game.status.value);
  }
  look?.(game);
  return [told, game.outcome.value];
};

it('is proposed from 15 years, and never against what the player has chosen', () => {
  expect(AGES.map((age) => resolveOptions(meta, {}, age).decor)).toEqual(['classique', 'classique', 'classique', 'salon']);
  for (const age of [undefined, ...AGES]) expect(resolveOptions(meta, { decor: 'classique' }, age).decor).toBe('classique');
});

it('plays the same round in both looks', () => {
  expect(play('salon')).toEqual(play('classique'));
});

it('stays within the budget of a scene all along a round', () => {
  play('salon', (game) => {
    const { drawCalls, triangles } = createRecordingRenderer3D(meta.view).record(game).stats();
    expect(drawCalls).toBeLessThanOrEqual(40);
    expect(triangles).toBeLessThan(85_000);
  });
});

it('shows each side, the grid and an empty hole by more than their hue', () => {
  const { discs, grid, hollow } = salon;
  expect(contrast(discs[1].body, discs[2].body)).toBeGreaterThan(7);
  expect(contrast(grid.color, hollow)).toBeGreaterThanOrEqual(3);
  // Each disc in the grid, by its edge; and against an empty hole, by its body or its mark.
  for (const edge of [discs[1].line!, discs[2].body]) expect(contrast(edge, grid.color)).toBeGreaterThanOrEqual(3);
  for (const part of [discs[1].body, discs[2].mark]) expect(contrast(part, hollow)).toBeGreaterThanOrEqual(3);
});
