import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext, frenchFaults, press } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import module from './index';
import { fr } from './texts';

const { meta } = module;
const start = (options: Record<string, string> = {}, prepared?: string) => module.create(createTestContext({ seed: 4, meta, options, prepared }));
const hold = (game: GameInstance, action: 'left' | 'right' | 'up' | 'primary', seconds: number) => {
  game.input({ type: 'action', action, phase: 'down' });
  advance(game, seconds);
  game.input({ type: 'action', action, phase: 'up' });
};
const finger = (game: GameInstance, phase: 'down' | 'move' | 'up', x: number, y: number, one: 0 | 1 = 0) => game.input({ type: 'pointer', phase, x, y, finger: one });

/** Where the keeper is, by what is drawn: its lantern hangs beside it. Read from the first hint instead. */
describe('the hands', () => {
  it('go from the first hint to the ladder with the keys, by a jump over the gap', () => {
    const game = start();
    advance(game, 0.1);
    const first = game.hint!.value;
    hold(game, 'right', 0.7);
    game.input({ type: 'action', action: 'right', phase: 'down' });
    hold(game, 'primary', 0.4);
    advance(game, 0.8);
    game.input({ type: 'action', action: 'right', phase: 'up' });
    expect(game.hint!.value).not.toBe(first);
    expect(game.hint!.value).not.toBe('');
  });

  it('do the same with one thumb: a pad born under it, and up to jump', () => {
    const game = start();
    advance(game, 0.1);
    const first = game.hint!.value;
    finger(game, 'down', 80, 440);
    finger(game, 'move', 120, 440);
    advance(game, 0.72);
    finger(game, 'move', 118, 400);
    advance(game, 1.2);
    finger(game, 'up', 118, 400);
    expect(game.hint!.value).not.toBe(first);
  });

  it('do the same with two thumbs', () => {
    const game = start();
    advance(game, 0.1);
    const first = game.hint!.value;
    finger(game, 'down', 80, 440);
    finger(game, 'move', 120, 440);
    advance(game, 0.72);
    finger(game, 'down', 290, 450, 1);
    advance(game, 0.4);
    finger(game, 'up', 290, 450, 1);
    advance(game, 0.6);
    finger(game, 'up', 120, 440);
    expect(game.hint!.value).not.toBe(first);
  });
});

describe('the views', () => {
  const screens = ['0:1', '1:2', '2:1', '3:3'];
  it.each(screens)('draw the screen %s, upright and flat, within the budget', (prepared) => {
    for (const shape of [{ ...meta.view, wide: false }, { width: 604, height: 340, wide: true }]) {
      const game = start({}, prepared);
      game.fit!({ ...shape, over: { left: 0, right: 0 } });
      advance(game, 9);
      const r3 = createRecordingRenderer3D(shape).record(game);
      const { triangles, drawCalls } = r3.stats();
      console.log(prepared, shape.width, { triangles, drawCalls });
      expect(triangles).toBeLessThan(60_000);
      expect(drawCalls).toBeLessThanOrEqual(40);
      const plain = start({ vue: '2d' }, prepared);
      plain.fit!({ ...shape, over: { left: 0, right: 0 } });
      advance(plain, 9);
      const r = createRecordingRenderer(shape);
      plain.render(r);
      expect(r.calls.length).toBeGreaterThan(100);
    }
  });

  it('tell the same story', () => {
    const [a, b] = ['2d', '3d'].map((vue) => start({ vue, allure: 'tempete' }, '1:1'));
    for (const game of [a, b]) for (let i = 0; i < 20; i++) { hold(game, i % 3 ? 'right' : 'left', 0.7); press(game, 'primary'); advance(game, 0.3); }
    expect([a.status.value, a.score.value]).toEqual([b.status.value, b.score.value]);
  });
});

it('has short hints and plain French', () => {
  expect(frenchFaults(fr)).toEqual([]);
  const { teach } = fr;
  for (const text of [...teach.jump, ...teach.climb, teach.fire, teach.light]) expect([...text].length).toBeLessThanOrEqual(60);
  for (const text of [...Object.values(fr.begin), ...Object.values(fr.news.sign), fr.news.out, fr.shining, fr.news.lit(3), fr.news.gust.left]) expect([...text].length).toBeLessThanOrEqual(66);
});
