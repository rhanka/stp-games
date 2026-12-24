/** What a player has to tell apart on the pond, measured on the colours of the screen; and the round with pads that go away. */
import { describe, expect, it } from 'vitest';
import type { BoardRound } from '../../boards/game';
import { centreOf, layoutOf } from '../../boards/view';
import { advance, createRecordingRenderer, createTestContext, darkTestTheme, testTheme } from '../../core/testing';
import { contrast } from '../../gl/color';
import { moodOf, shade } from '../../gl3d/moods';
import { RecordingRenderer3D } from '../../gl3d/testing';
import module from '.';
import { PAD, WATER, tiles } from './pads';
import { DAY, DUSK, GREEN, RED } from './pieces';
import { ground } from './place';
import { SIZE } from './rules';

const { meta } = module;
const start = (vue = '3d', options: Record<string, string> = {}) => module.create(createTestContext({ meta, options: { vue, mode: 'duo', ...options } })) as BoardRound;
const tap = (game: BoardRound, cell: number) => {
  const { x, y } = centreOf(SIZE, layoutOf(SIZE), cell);
  for (const phase of ['down', 'up'] as const) game.input({ type: 'pointer', phase, x, y });
};
const pictureOf = (game: BoardRound, more: object = {}) => {
  const r = Object.assign(createRecordingRenderer(meta.view), more);
  game.render(r);
  return JSON.stringify(r.calls);
};

describe.each([['light', testTheme], ['dark', darkTestTheme]])('%s theme', (_, theme) => {
  it('tells the pads apart from the water', () => {
    const mood = moodOf(ground.look(theme));
    expect(contrast(shade(mood, [0, 1, 0], PAD, { material: 'leaf' }), shade(mood, [0, 1, 0], WATER, { material: 'water' }))).toBeGreaterThan(3);
    expect(contrast(PAD, WATER)).toBeGreaterThan(3);
  });

  it('draws its place within the budget', () => {
    const { drawCalls, triangles } = new RecordingRenderer3D({ ...meta.view, theme }).record(start()).stats();
    expect(drawCalls).toBeLessThanOrEqual(40);
    expect(triangles).toBeLessThan(60_000);
  });
});

it('tells the two tokens apart', () => {
  expect(contrast(DAY, DUSK)).toBeGreaterThan(7);
  expect(contrast(GREEN, DAY)).toBeGreaterThan(3);
  expect(contrast(RED, DUSK)).toBeGreaterThan(3);
});

it('is played with two touches: a hop, then the pad that sinks', () => {
  const game = start('2d');
  expect(game.status.value).toBe('La verte : saute à côté.');
  tap(game, 38);
  expect(game.status.value).toBe('La verte : coule une feuille.');
  tap(game, 10);
  expect(game.status.value).toBe('La rousse : saute à côté.');
  expect(game.saves.value).toBe('45-38-10');
  tap(game, 10);
  expect(game.hint.value.trim()).toBe('Pas ici : essaie une autre case.');
});

it('takes the hop and the pad back together, and the hop alone when the pad is still to choose', () => {
  const game = start('2d');
  const before = pictureOf(game);
  tap(game, 38);
  game.input({ type: 'action', action: 'secondary', phase: 'down' });
  advance(game, 3);
  expect(pictureOf(game)).toBe(before);
  tap(game, 38);
  tap(game, 10);
  advance(game, 3);
  expect(pictureOf(game)).not.toBe(before);
  game.input({ type: 'action', action: 'secondary', phase: 'down' });
  advance(game, 3);
  expect(pictureOf(game)).toBe(before);
});

it('sinks a pad in less than two seconds, and at once for who wants no motion', () => {
  const at = (gone: number, reducedMotion = false) => {
    const r = Object.assign(createRecordingRenderer(meta.view), { reducedMotion });
    tiles.drawFlat(r, 100, 100, 48, 10, gone);
    return JSON.stringify(r.calls);
  };
  expect(at(-0.3)).toBe(at(0));
  expect(at(0.9)).not.toBe(at(0));
  expect(at(0.9)).not.toBe(at(Infinity));
  expect(at(1.9)).toBe(at(Infinity));
  expect(at(0.3, true)).toBe(at(Infinity, true));
});

it('waits for the frog of the computer to land before its pad sinks', () => {
  const game = start('2d', { mode: 'ordinateur', debut: 'ordinateur' });
  for (let i = 0; i < 600 && !game.saves.value.trim(); i++) game.update(1 / 60);
  expect(game.saves.value).not.toBe('');
  const first = pictureOf(game);
  advance(game, 3);
  expect(pictureOf(game)).not.toBe(first);
});
