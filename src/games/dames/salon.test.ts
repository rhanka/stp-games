import { expect, it } from 'vitest';
import { AGES } from '../../core/ages';
import { resolveOptions } from '../../core/options';
import { createRandom, randomInt } from '../../core/random';
import { advance, createTestContext, tap } from '../../core/testing';
import { contrast } from '../../gl/color';
import { STUFFS } from '../../gl3d/stuffs';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { DamesGame } from './game';
import module from './index';
import salon from './parts/salon';
import { legalMoves } from './rules';

const { meta } = module;
const start = (decor: string) => {
  const game = new DamesGame({ ...createTestContext({ meta, options: { opponent: 'duo', vue: '3d', decor } }), skin: decor === 'salon' ? salon : undefined });
  advance(game, 1);
  return game;
};
const record = (game: ReturnType<typeof start>) => createRecordingRenderer3D(meta.view).record(game);

it('is proposed from 15 years, and never against what the player has chosen', () => {
  expect(AGES.map((age) => resolveOptions(meta, {}, age).decor)).toEqual(['classique', 'classique', 'classique', 'salon']);
  for (const age of [undefined, ...AGES]) expect(resolveOptions(meta, { decor: 'classique' }, age).decor).toBe('classique');
});

/** The moves of two players who play at random, by touch; `look` sees each position. */
const play = (decor: string, look?: (game: DamesGame) => void) => {
  const game = start(decor);
  const random = createRandom(3);
  const told: string[] = [];
  for (let turn = 0; turn < 120 && !game.outcome.value; turn++) {
    const legal = legalMoves(game.state);
    if (legal.length === 0) break;
    const { from, path } = legal[randomInt(random, legal.length)];
    for (const square of [from, ...path]) {
      const { x, y } = game.centre(square);
      tap(game, x, y);
      advance(game, 1.2);
    }
    look?.(game);
    told.push(game.status.value, game.state.board.join());
  }
  advance(game, 2);
  return [told, game.outcome.value];
};

it('plays the same round in both looks', () => {
  expect(play('salon')).toEqual(play('classique'));
});

it('stays within the budget of a scene all along a round, and with kings', () => {
  let most = 0;
  const see = (game: DamesGame) => {
    const { drawCalls, triangles } = record(game).stats();
    expect(drawCalls).toBeLessThanOrEqual(40);
    most = Math.max(most, triangles);
  };
  see(start('salon'));
  play('salon', see);
  expect(most).toBeLessThan(70_000);
});

it('shows each side and each square by more than their hue', () => {
  const { white, black, light, dark } = salon;
  expect(contrast(white.body, black.body)).toBeGreaterThan(7);
  expect(contrast(light, dark)).toBeGreaterThan(3);
  for (let cell = 0; cell < 100; cell++) for (const edge of [white.body, black.line!]) expect(contrast(edge, salon.toneOf(cell, true))).toBeGreaterThanOrEqual(3);
});

it('makes no colour for a picture', () => {
  for (let cell = 0; cell < 100; cell++) expect(salon.toneOf(cell, cell % 2 > 0)).toBe(salon.toneOf(cell, cell % 2 > 0));
});
