import { expect, it } from 'vitest';
import { AGES } from '../../core/ages';
import { resolveOptions } from '../../core/options';
import { advance, createTestContext, press } from '../../core/testing';
import { TABLE_TOP } from '../../gl3d/board/board';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import module from '.';
import type { ChessGame } from './game';
import emo, { GROUND } from './parts/emo';

const { meta } = module;
const start = (decor: string) => {
  const game = module.create({ ...createTestContext({ meta, options: { mode: 'duo', vue: '3d', decor } }), skin: decor === 'emo' ? emo : undefined }) as ChessGame;
  advance(game, 1);
  return game;
};

it('is for whoever chooses it: no age proposes it', () => {
  for (const age of [undefined, ...AGES]) {
    expect(resolveOptions(meta, {}, age).decor).not.toBe('emo');
    expect(resolveOptions(meta, { decor: 'emo' }, age).decor).toBe('emo');
  }
});

it('plays the same round as the first look, on the same squares', () => {
  const [first, own] = ['classique', 'emo'].map((decor) => {
    const game = start(decor);
    return (['up', 'primary', 'up', 'up', 'primary', 'up', 'primary', 'down', 'down', 'primary'] as const).map((action) => {
      press(game, action);
      advance(game, 1);
      return [game.status.value, game.match.position.board.join()];
    });
  });
  expect(own).toEqual(first);
});

it('covers the table where it is', () => expect(GROUND).toBe(TABLE_TOP));

it('draws its own set within the budget of a scene', () => {
  const { drawCalls, triangles } = createRecordingRenderer3D(meta.view).record(start('emo')).stats();
  expect(drawCalls).toBeLessThanOrEqual(40);
  expect(triangles).toBeLessThan(60_000);
});

it('draws the shadows again once at the end of a move, and not during it', () => {
  const looks: (number | undefined)[] = [];
  const game = start('emo');
  const renderer = createRecordingRenderer3D(meta.view);
  const picture = () => looks.push(renderer.record(game).look?.shadows);
  picture();
  picture();
  for (const action of ['up', 'primary', 'up', 'up'] as const) press(game, action);
  picture();
  press(game, 'primary');
  // The pawn is on its way: its shadow waits.
  for (let i = 0; i < 3; i++) {
    advance(game, 0.05);
    picture();
  }
  advance(game, 1);
  picture();
  picture();
  expect(looks[1]).toBe(looks[0]);
  expect(looks.slice(3, 6)).toEqual([looks[2], looks[2], looks[2]]);
  expect(looks[6]).toBe(looks[2]! + 1);
  expect(looks[7]).toBe(looks[6]);
});

it('gives the bar its own two players, with outlines that differ', () => {
  const [pale, dark] = start('emo').tokens!;
  expect(pale.path).not.toBe(dark.path);
  expect(start('classique').tokens).toBeUndefined();
});
