import { expect, it } from 'vitest';
import type { GameInstance, Rect } from '../../core/contract';
import { withParts } from '../../core/parts';
import { advance, checkTutorial, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import { UPRIGHT, VIEW } from '../../grids/layout';
import game from './index';
import jet from './parts/jet';
import { read } from './rules';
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

it('shows a hint without turning and ends all four gardens with the same result', () => {
  for (const vue of ['2d', '3d']) {
    const g = open(vue);
    g.render(createRecordingRenderer({ ...VIEW, reducedMotion: true }));
    for (const text of jet.slice(0, 4)) {
      const proof = solve(read(text))!;
      for (let i = 0; i < proof.taps.reduce((a, b) => a + b); i++) {
        touch(g, UPRIGHT.buttons[1]);
        expect(state(g).count).toBe(i);
        touch(g, UPRIGHT.panelButtons[0]);
      }
      advance(g, 2);
    }
    expect(g.progress!.value.slice(0, 4)).toBe('1111');
    expect(g.outcome.value?.result).toBe('won');
    expect(g.saves!.value).toBe('');
  }
});
