// The race as the page has it: its lessons, what it keeps, its end, and what is read over the snow.
import { afterEach, describe, expect, it } from 'vitest';
import type { GameContext, GameInstance } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext } from '../../core/testing';
import { inputKind } from '../../core/words';
import { contrast, mix } from '../../gl/color';
import type { Color } from '../../gl/types';
import { moodOf, shade } from '../../gl3d/moods';
import { look } from './descent/light';
import { INK } from './hud';
import module from './index';
import { after, recall, written } from './memory';
import { figureName, texts } from './texts';

const { meta } = module, SIZE = { width: 390, height: 700 };
const start = (more: Partial<GameContext> = {}, options: Record<string, string> = {}) => {
  const game = module.create({ ...createTestContext({ meta, options }), ...more });
  game.fit!({ ...SIZE, wide: false, upright: true, pixels: 1, over: { left: 0, right: 0 } });
  return game;
};
const thumb = (game: GameInstance, phase: 'down' | 'move' | 'up', x = 195, y = 500) => game.input({ type: 'pointer', phase, x, y });
const drawn = (game: GameInstance) => { const r = createRecordingRenderer(SIZE); game.render(r); return r; };
afterEach(() => void (inputKind.value = 'mouse'));

/** Rides to the end with the thumb down. */
function race(progress = '', options: Record<string, string> = {}) {
  const game = start({ progress }, options);
  thumb(game, 'down');
  for (let i = 0; i < 130 && !game.outcome.value; i++) advance(game, 1);
  return game;
}

it('ends with a place, a time and the word of the rider, and keeps the best time of the level', () => {
  const game = race();
  expect(game.outcome.value!.message).toMatch(/^(1er|2e|3e|4e|5e) sur 5, en 1′ \d\d,\d″\. Ton plus long vol : \d,\d s\.$/);
  const memory = recall(game.progress!.value);
  expect(memory.races).toBe(1);
  const [, minutes, seconds, tenth] = /(\d)′ (\d\d),(\d)/.exec(game.outcome.value!.message!)!;
  expect(Math.floor(memory.best.tranquille! / 10)).toBe(Number(minutes) * 600 + Number(seconds) * 10 + Number(tenth));
  expect(module.kept!(game.progress!.value)).toContain('Corne bleue');
  expect(module.kept!('')).toBe('');
});

it('keeps a better time and nothing else, reads any text without a fault', () => {
  const one = after(recall(''), 'vif', 61.234);
  expect(one).toEqual({ memory: { races: 1, best: { vif: 6123 } }, record: false });
  expect(after(one.memory, 'vif', 70)).toEqual({ memory: { races: 2, best: { vif: 6123 } }, record: false });
  expect(after(one.memory, 'vif', 60).record).toBe(true);
  expect(recall(written(one.memory))).toEqual(one.memory);
  for (const broken of ['x', '1;-4;;', '1;NaN;1e9', '2;4;5', '1;3;abc;5000;']) expect(recall(broken).races).toBeGreaterThanOrEqual(0);
});

describe('the lessons', () => {
  const told = (prepared: string, act: (game: GameInstance, seconds: number) => void, least = 20) => {
    const did: string[] = [], game = start({ prepared, did: (action) => did.push(action) });
    for (let t = 0; t < least && !did.length; t += .1) { act(game, t); advance(game, .1); }
    return did;
  };
  it('has one for each gesture, each one short, and each one can be done', () => {
    expect(meta.tutorial).toHaveLength(5);
    expect(told('turn', (g, t) => { if (t === 0) thumb(g, 'down'); thumb(g, 'move', 195 + 70); })).toEqual(['turn']);
    expect(told('jump', (g, t) => thumb(g, Math.floor(t * 10) % 8 < 6 ? 'down' : 'up'))).toEqual(['jump']);
    expect(told('trick', (g, t) => { if (t === 0) thumb(g, 'down'); thumb(g, 'move', 195 + (t > .3 && t < 1.4 ? 70 : 0)); })).toEqual(['trick']);
    expect(told('blast', (g, t) => { if (t === 0) thumb(g, 'down'); else thumb(g, 'move', 195, 500 - 90 * Math.min(1, t * 5)); })).toEqual(['blast']);
    expect(told('wall', (g, t) => { if (t === 0) thumb(g, 'down'); thumb(g, 'move', 195 + 70); })).toEqual(['wall']);
  });
  it('takes a gesture that is over before the next step: a tap, a flick', () => {
    const at = (x: number, y: number) => (g: GameInstance, t: number) => { if (t === 0) { thumb(g, 'down'); thumb(g, 'move', 195 + x, 500 + y); thumb(g, 'up', 195 + x, 500 + y); } };
    expect(told('jump', at(0, 0), 3)).toEqual(['jump']);
    expect(told('trick', at(90, 0), 3)).toEqual(['trick']);
    expect(told('blast', at(0, -90), 3)).toEqual(['blast']);
  });
  it('waits for the gesture: a rider who does nothing is put back and the lesson goes on', () => {
    for (const { action } of meta.tutorial!) expect(told(action!, () => {}, 20), action).toEqual([]);
    expect(told('blast', (g, t) => { if (t === 0) thumb(g, 'down'); }, 60)).toEqual([]);
  });
});

it('closes the tunnel in the very first race only, and helps with words in the first three', () => {
  const words = (progress: string) => { inputKind.value = 'touch'; const game = start({ progress }); thumb(game, 'down'); const all = new Set<string>(); for (let i = 0; i < 40; i++) { advance(game, .5); drawn(game).texts().forEach((t) => all.add(t)); } return all; };
  expect(words('').has(texts.tips.hold[0])).toBe(true);
  expect(words('1;3;7000;;').has(texts.tips.hold[0])).toBe(false);
});

it('lets go of the thumb in a pause, and goes on', () => {
  const game = start();
  thumb(game, 'down');
  advance(game, 5);
  expect(() => { game.pause!(); advance(game, 1); }).not.toThrow();
  expect(module.meta.fingers).toBeUndefined();
});

it('names every figure in words', () => {
  expect(figureName('spin-720+back-2+grab', 'tuba')).toBe('720° + Double salto arrière + Grab');
  expect(figureName('signature+front-1', 'sacha')).toBe('Le Grand Nœud + Salto avant');
});

it('writes in white on a dark edge, or on a ground of its own', () => {
  expect(contrast(INK.white, INK.edge)).toBeGreaterThan(7);
  expect(contrast(INK.print, INK.paper)).toBeGreaterThan(7);
  expect(contrast(INK.print, INK.gold)).toBeGreaterThan(7);
  for (const behind of [[1, 1, 1, 1], [1, .8, .7, 1]] as Color[]) expect(contrast(INK.white, mix(behind, INK.panel, INK.panel[3]))).toBeGreaterThan(7);
  // Each word without a ground of its own has its dark edge under it: the same word, drawn six times before it.
  const game = start();
  advance(game, 6);
  const calls = drawn(game).calls.filter(({ method }) => method === 'text').map(({ args }) => args as unknown as [string, number, number, number, Color]);
  for (const text of new Set(calls.filter(([, , , , ink]) => ink[0] === 1).map(([t]) => t))) expect(calls.filter(([t, , , , ink]) => t === text && ink === INK.edge).length, text).toBeGreaterThanOrEqual(6);
});

it('shows each rider on the snow, in the light and in the shade', () => {
  const mood = moodOf(look);
  for (const lit of [1, 0]) {
    const seen = (color: Color) => shade(mood, [0, 1, 0], color, { lit, air: 1, material: 'felt' });
    // The cloth of each one that stands out the most, from descent/crew.ts.
    for (const [id, cloth] of Object.entries({ sacha: 0x322a5e, tonnerre: 0x12694e, plume: 0x3b1d6e, banquise: 0x173f8a, tuba: 0xff3d8f })) expect(contrast(seen([(cloth >> 16) / 255, ((cloth >> 8) & 255) / 255, (cloth & 255) / 255, 1]), seen([.95, .96, 1, 1])), id).toBeGreaterThan(lit ? 2.2 : 1.8);
  }
});
