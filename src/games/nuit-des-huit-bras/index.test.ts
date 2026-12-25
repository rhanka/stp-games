import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import type { GameInstance } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext, frenchFaults, press } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { placeHero } from '../../platform';
import { createHands } from './controls';
import module from './index';
import { LATER } from './beam';
import { drawFlat } from './flat';
import { frameOf } from './frame';
import './later';
import { roundByHand } from './robot';
import { read } from './save';
import { stepWorld } from './rules';
import { fr } from './texts';
import { createScene } from './view3d';
import { createWorld } from './world';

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

  it('climb with the pull that jumped, once the feet are down under a ladder', () => {
    const hands = createHands();
    const world = createWorld(0, 'brise');
    const pull = (x: number, y: number) => hands.input({ type: 'pointer', phase: 'move', x, y, finger: 0 }, 360);
    const run = (steps: number) => { for (let i = 0; i < steps; i++) { world.arms.left = 9; stepWorld(world, hands.ask(world), () => 0.5); } };
    hands.input({ type: 'pointer', phase: 'down', x: 80, y: 440, finger: 0 }, 360);
    placeHero(world.state, 9, 1);
    run(5);
    pull(110, 410);
    run(20);
    expect(world.keeper.stance).toBe('air');
    run(65);
    pull(80, 404);
    run(90);
    expect(world.keeper.y).toBeLessThan(18);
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

describe('a round that was left', () => {
  const at = (text: string, options: Record<string, string> = {}) => start({ vue: '2d', ...options }, text);
  it('is taken up again on its screen, with its lamps, its hats, its points and its time', () => {
    const text = '2.1.2.4200.3.47.110.10';
    const game = at(text);
    expect(game.saves!.value).toBe(text);
    expect(game.chapter!.value.count).toBe('3/4');
    advance(game, 0.1);
    expect(game.score.value).toBe(4200);
    advance(game, 5);
    expect(read(game.saves!.value)).toMatchObject({ index: 2, night: 1, lives: 2, missed: 3, lit: [true, true, false] });
    expect(read(game.saves!.value)!.clock).toBeGreaterThanOrEqual(50);
  });
  it('keeps nothing before the first flame', () => {
    const game = start({ vue: '2d' });
    advance(game, 8);
    expect(game.saves!.value).toBe('');
  });
  it.each(['', '4', '4:1', '0:9', '9.0.3.0.0.0.000.11', '2.1.0.10.0.0.000.11', '2.1.3.10.0.0.111.11', '2.1.3.10.0.0.0000.11', '2.1.3.10.99.0.000.11', '3.0.3.0.0.0.0100.11', '2.1.2.4200.3.47.110', 'x', '{"a":1}', '2.1.2.-5.0.0.000.11'])('that is damaged, « %s », gives a new round', (text) => {
    expect(read(text)).toBeNull();
    const game = at(text);
    advance(game, 1);
    if (text && !/^[0-3](:\d)?$/.test(text)) expect(at(text).status.value).toBe(fr.broken);
    expect([game.chapter!.value.count, game.score.value, game.outcome.value]).toEqual(['1/4', 0, null]);
  });
});

it('waits in 2D for its flat view, then plays', () => {
  const { flat } = LATER;
  LATER.flat = undefined;
  const game = start({ vue: '2d' });
  hold(game, 'right', 1);
  expect(game.status.value).toBe(fr.coming);
  game.render(createRecordingRenderer(meta.view));
  LATER.flat = flat;
  advance(game, 0.1);
  expect(game.status.value).toBe(fr.begin.scaffold);
});

it('shows the lighthouse from the sea at the end, in 3D and in 2D', () => {
  const world = createWorld(3, 'brise');
  world.done = 3;
  const frame = frameOf({ ...meta.view, wide: false }, 10);
  const scene = createScene();
  scene.fit(frame);
  const r3 = createRecordingRenderer3D(meta.view).record({ render3d: (r) => scene.draw(r, world, frame) } as GameInstance);
  expect(r3.stats().triangles).toBeGreaterThan(1000);
  expect(r3.stats().triangles).toBeLessThan(60_000);
  const r = createRecordingRenderer(meta.view);
  drawFlat(r, world, frame);
  expect(r.calls.length).toBeGreaterThan(20);
});

it('forgets a press made while the device is measured', () => {
  const game = start();
  const r3 = createRecordingRenderer3D(meta.view);
  r3.settled = false;
  game.render3d!(r3);
  press(game, 'primary');
  finger(game, 'down', 290, 450, 1);
  advance(game, 1);
  r3.settled = true;
  game.render3d!(r3);
  const quiet = start();
  for (const one of [game, quiet]) advance(one, 0.5);
  const drawn = [game, quiet].map((one) => { const r = createRecordingRenderer3D(meta.view); one.render3d!(r); return JSON.stringify(r.shapes().map(({ position }) => position)); });
  expect(drawn[0]).toBe(drawn[1]);
});

it.each([0, 0.05, 0.1, 0.15, 0.2, 0.25])('ends the round that the browser plays in less than 20 s, with a hand up to %f s late', (late) => {
  const game = start({ vue: '2d' });
  const random = createRandom(7);
  advance(game, 0.1);
  let seconds = 0;
  while (!game.outcome.value && seconds < 120) for (const [x, y, long] of roundByHand(game.hint!.value === fr.teach.light)) {
    for (const [action, on] of [['right', x > 0], ['left', x < 0], ['up', y < 0]] as const) if (on) game.input({ type: 'action', action, phase: 'down' });
    const lasts = long + random() * late;
    advance(game, lasts);
    seconds += lasts;
    for (const action of ['right', 'left', 'up'] as const) game.input({ type: 'action', action, phase: 'up' });
  }
  console.log('round of the browser', late, seconds);
  expect(game.outcome.value).not.toBeNull();
  expect(seconds).toBeLessThan(20);
});

it('has short hints and plain French', () => {
  expect(frenchFaults(fr)).toEqual([]);
  const { teach } = fr;
  for (const text of [...teach.jump, ...teach.climb, teach.fire, teach.light]) expect([...text].length).toBeLessThanOrEqual(60);
  for (const text of [...Object.values(fr.begin), ...Object.values(fr.news.sign), fr.news.out, fr.shining, fr.news.lit(3), fr.news.gust.left]) expect([...text].length).toBeLessThanOrEqual(66);
});
