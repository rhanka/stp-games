import { expect, it } from 'vitest';
import type { GameInstance, Rect } from '../../core/contract';
import { withParts } from '../../core/parts';
import { advance, checkTutorial, createEar, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import { stoneRect, UPRIGHT, VIEW } from '../../grids/layout';
import { placeWide } from '../../shell/placeBoard';
import game from './index';
import jet from './parts/jet';
import { read } from './rules';
import { texts } from './texts';
import { solve } from './solve';

const module = withParts(game, () => jet);
const open = (vue: string, prepared?: string) => module.create(createTestContext({ meta: module.meta, options: { vue }, prepared }));
const touch = (g: GameInstance, { x, y, width, height }: Rect) => tap(g, x + width / 2, y + height / 2);
const tile = (g: GameInstance, step: number) => touch(g, g.target3d!(game.meta.tutorial![step].target!)!);
const state = (g: GameInstance) => JSON.parse(g.saves!.value);

it('teaches the actual gestures even when earlier steps are skipped', () => {
  expect(checkTutorial(module)).toEqual([]);
});

it('counts quick taps once each, takes them back after resume and restarts the garden', () => {
  const g = open('2d');
  tile(g, 1);
  expect(g.saves!.value).toBe('');
  for (let i = 0; i < 3; i++) tile(g, 0);
  expect(state(g).count).toBe(3);
  expect(state(g).state[0]).toBe('8');
  const resumed = open('3d', g.saves!.value);
  touch(resumed, UPRIGHT.buttons[0]);
  expect(state(resumed).state[0]).toBe('4');
  touch(resumed, UPRIGHT.brushes(2)[0]);
  expect(state(resumed).state[0]).toBe('1');
  expect(state(resumed).count).toBe(0);
  expect(open('2d', '{"level":5}').saves!.value).toBe('');
});

it('keeps the first finger within its tile and cancels a slide off it', () => {
  const g = open('2d');
  const point = (phase: 'down' | 'move' | 'up', x: number, finger: 0 | 1 = 0) =>
    g.input({ type: 'pointer', phase, x, y: 60, finger });
  point('down', 60);
  expect(g.view!.keepTouch!()).toBe(true);
  point('down', 280, 1);
  point('move', 83);
  point('up', 280, 1);
  point('up', 83);
  point('down', 60);
  point('move', 180);
  point('up', 60);
  expect(state(g).count).toBe(1);
  press(g, 'right');
  point('move', 50);
  press(g, 'primary');
  expect(g.status.value).toContain(texts.fixed);
});

it('gives the finger and keyboard the same turns in either view', () => {
  const flat = open('2d'), scene = open('3d');
  advance(scene, 1);
  press(flat, 'primary');
  tile(scene, 0);
  expect(state(scene)).toEqual(state(flat));
  press(flat, 'right');
  press(flat, 'right');
  press(flat, 'primary');
  tile(scene, 2);
  expect(state(scene)).toEqual(state(flat));
  press(scene, 'left');
  press(flat, 'left');
  expect(scene.status.value).toBe(flat.status.value);
  const r = createRecordingRenderer(VIEW);
  scene.render(r);
  expect(r.calls.some((call) => call.method === 'clear')).toBe(false);
});

it('keeps a second hint press away from the turn action', () => {
  const g = open('2d');
  const { x, y } = UPRIGHT.buttons[1];
  tap(g, x + 1, y + 20);
  tap(g, x + 1, y + 20);
  expect(state(g).count).toBe(0);
  const k = open('2d');
  for (let i = 0; i < 3; i++) press(k, 'down');
  press(k, 'right');
  press(k, 'primary');
  press(k, 'primary');
  expect(state(k).count).toBe(0);
});

it('skips finished gardens, wraps from the path and restores a mark after a cut', () => {
  const g = open('2d');
  touch(g, UPRIGHT.buttons[2]);
  touch(g, stoneRect(15));
  expect(state(g).level).toBe(15);
  const solved = solve(read(jet[15]))!.solution.map((m) => m.toString(16)).join('');
  const prepared = JSON.stringify({ ...state(g), state: solved, helped: true });
  const again = (progress: string) => module.create({ ...createTestContext({ prepared }), progress, random: () => 0.5 });
  const resumed = again('12'.padEnd(64, '0'));
  expect(resumed.progress!.value[15]).toBe('1');
  advance(resumed, 2);
  expect(state(resumed).level).toBe(2);
  const last = again('2'.repeat(64));
  advance(last, 2);
  expect(last.progress!.value[15]).toBe('2');
  expect(last.outcome.value?.result).toBe('won');
  const replay = module.create({ ...createTestContext(), progress: '2'.repeat(64), random: () => 0.5 });
  expect(replay.chapter!.value?.count).toBe('9/16');
});

it('shows a hint without turning and ends all four gardens with the same result', () => {
  for (const vue of ['2d', '3d']) {
    const g = open(vue);
    g.render(createRecordingRenderer({ ...VIEW, reducedMotion: true }));
    for (const text of jet.slice(0, 4)) {
      const proof = solve(read(text))!;
      let turns = 0;
      for (const { at } of proof.order) {
        if (!proof.taps[at]) continue;
        touch(g, UPRIGHT.buttons[1]);
        expect(state(g).count).toBe(turns);
        touch(g, UPRIGHT.panelButtons[0]);
        turns += proof.taps[at];
        expect(state(g).count).toBe(turns);
      }
      advance(g, 2);
    }
    expect(g.progress!.value.slice(0, 4)).toBe('1111');
    expect(g.outcome.value?.result).toBe('won');
    expect(g.saves!.value).toBe('');
  }
});

it('rejects damaged turns, wrong parts, impossible lengths and stray shelf marks', () => {
  const g = open('2d');
  tile(g, 0);
  const good = state(g);
  for (const damage of [{ group: 1 }, { state: 'bad' }, { state: '4' + good.state.slice(1) },
    { history: [good.state] }, { directions: '-' }, { count: -1 }, { count: 201, history: Array(201).fill(good.state) }]) {
    expect(open('2d', JSON.stringify({ ...good, ...damage })).saves!.value).toBe('');
  }
  const prepared = JSON.stringify({ ...good, group: 3, left: 3 });
  expect(module.create(createTestContext({ options: { jardin: 'potager' }, prepared })).saves!.value).toBe('');
  expect(game.kept!('bad12')).toBe('');
  expect(game.kept!('12'.padEnd(64, '0'))).toBe(texts.kept(2));
});

it('keeps the turn count through a cut beyond the saved undo limit', () => {
  const g = open('2d');
  for (let i = 0; i < 205; i++) press(g, 'secondary');
  expect(state(g).history).toHaveLength(200);
  const resumed = open('2d', g.saves!.value);
  touch(resumed, UPRIGHT.buttons[0]);
  expect(state(resumed).count).toBe(204);
  expect(state(resumed).state[0]).toBe('1');
});

it('answers the last turn at once in landscape and waits for the bloom', () => {
  const ear = createEar();
  const g = module.create(createTestContext({ prepared: 'bud', options: { vue: '2d' }, sound: ear.sound }));
  g.fit!(placeWide({ width: 716, height: 336 }, VIEW.height).shape);
  expect(ear.of(() => press(g, 'primary'))).toContain('splash');
  expect(g.status.value).toBe(texts.won);
  expect(g.written!.value).toBe(false);
  advance(g, 0.6);
  expect(g.status.value).toBe(texts.done);
  expect(g.outcome.value).toBeNull();
  advance(g, 1);
  expect(g.outcome.value?.result).toBe('won');
});

it('explains the live edge even when the proof used the spring', () => {
  const g = open('2d');
  touch(g, UPRIGHT.buttons[1]);
  expect(g.status.value).toContain(texts.why.edge);
  tap(g, 280, 60);
  expect(state(g).count).toBe(0);
  tile(g, 0);
  expect(state(g).count).toBe(1);
});
