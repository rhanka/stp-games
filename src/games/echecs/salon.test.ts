import { expect, it } from 'vitest';
import { AGES } from '../../core/ages';
import { resolveOptions } from '../../core/options';
import { advance, createTestContext, press } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import type { Renderer3D } from '../../gl3d/types';
import type { ChessGame } from './game';
import module from '.';
import { SEATED_AREA, VIEW } from './layout';
import salon from './parts/salon';

const { meta } = module;
const start = (decor: string) => {
  const game = module.create({ ...createTestContext({ meta, options: { mode: 'duo', vue: '3d', decor } }), skin: decor === 'salon' ? salon : undefined }) as ChessGame;
  advance(game, 1);
  return game;
};
const record = (game: ChessGame) => createRecordingRenderer3D(meta.view).record(game);

it('is proposed from 11 years, and never against what the player has chosen', () => {
  expect(AGES.map((age) => resolveOptions(meta, {}, age).decor)).toEqual(['classique', 'classique', 'salon', 'salon']);
  expect(resolveOptions(meta, {}).decor).toBe('classique');
  for (const age of AGES) expect(resolveOptions(meta, { decor: 'classique' }, age).decor).toBe('classique');
});

it('plays the same round in both looks, on the same squares', () => {
  const played = ['classique', 'salon'].map((decor) => {
    const game = start(decor);
    const told = [];
    for (const action of ['up', 'primary', 'up', 'up', 'primary', 'up', 'primary', 'down', 'down', 'primary'] as const) {
      press(game, action);
      advance(game, 1);
      told.push([game.status.value, game.match.position.board.join()]);
    }
    return told;
  });
  expect(played[1]).toEqual(played[0]);
  expect(new Set(played[0].map(([, board]) => board)).size).toBeGreaterThan(1);
});

it('draws another set and other woods, within the budget of a scene', () => {
  const [classic, real] = ['classique', 'salon'].map((decor) => record(start(decor)));
  const { drawCalls, triangles } = real.stats();
  expect(drawCalls).toBeLessThanOrEqual(40);
  expect(triangles).toBeLessThan(60_000);
  expect(JSON.stringify(real.shapes())).not.toBe(JSON.stringify(classic.shapes()));
});

it('gives the board more room on a wide screen only, clear of the buttons at its right', () => {
  const phone = { x: -16, y: -60, width: 360, height: 560 };
  expect(salon.areaOf(phone)).toEqual(SEATED_AREA);
  const wide = salon.areaOf({ x: -220, y: -14, width: 770, height: 440 });
  expect([wide.x + wide.width, wide.y + wide.height]).toEqual([VIEW.width, SEATED_AREA.y + SEATED_AREA.height]);
  expect(wide.width).toBeGreaterThan(1.2 * SEATED_AREA.width);
  // On a phone held flat, never beyond what is free.
  expect(salon.areaOf({ x: -40, y: 0, width: 520, height: 428 }).x).toBeGreaterThanOrEqual(-40);
});

it('mixes each tone once: a picture makes no colour', () => {
  const colours: unknown[] = [];
  const free = { x: 0, y: 0, ...VIEW };
  // Every call of the drawing, and only the lists that it gives: they are its colours.
  const r3 = new Proxy({}, { get: (_, name) => (name === 'free' ? free : (...given: unknown[]) => void colours.push(...given.filter(Array.isArray))) }) as Renderer3D;
  const picture = () => {
    colours.length = 0;
    for (const kind of [1, 2, 3, 4, 5, 6]) for (const side of [1, -1]) salon.drawPiece(r3, kind * side);
    salon.things(r3, 4);
    return [...colours];
  };
  const first = picture();
  const second = picture();
  expect(first.length).toBeGreaterThan(40);
  expect(second).toHaveLength(first.length);
  expect(second.filter((colour, i) => colour !== first[i])).toEqual([]);
});
