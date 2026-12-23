// What is written over the slope, on the narrowest screens that are held flat, and what a banner costs.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { advance, createRecordingRenderer, createTestContext, press } from '../../core/testing';
import { placeWide } from '../../shell/placeBoard';
import { VIEW } from './controls';
import { drawRun, drawStation, layoutOf, PAGE, touchedAt, UPRIGHT } from './hud';
import module from './index';
import type { Play } from './mode';
import descente from './parts/descente';
import { nothing } from './progress';
import { createRide } from './rules';
import { createSlope } from './slope';

beforeEach(() => vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} }));
const [run] = descente.runs(nothing(), 'facile', () => 0);
const QUIET: Play = { ghost: null, ball: null, danger: 0, large: '61,2 s', small: 'Portes 3/16', news: null, step() {}, score: () => 0, end: () => null };

describe.each([[740, 360], [640, 360], [844, 390], [1024, 768], [1280, 720], [1280, 800]])('the station on %i x %i', (width, height) => {
  const { shape, scale } = placeWide({ width: width - 24, height: height - 24 }, module.meta.wide!.height);
  const layout = layoutOf(shape);

  it('knows the size of a pixel by what the page puts in the corner', () => {
    expect(shape.over.left * scale).toBeCloseTo(PAGE);
  });
  it('keeps buttons for a finger, and words that can be read', () => {
    const touched = new Map<string, [number, number, number, number]>();
    for (let x = 0; x < shape.width; x += 2) for (let y = 0; y < shape.height; y += 2) {
      const name = touchedAt(layout, x, y);
      if (!name) continue;
      const [left, top, right, bottom] = touched.get(name) ?? [x, y, x, y];
      touched.set(name, [Math.min(left, x), Math.min(top, y), Math.max(right, x), Math.max(bottom, y)]);
    }
    expect([...touched.keys()].sort()).toEqual(['go', 'hero+', 'hero-', 'run+', 'run-']);
    for (const [name, [left, top, right, bottom]] of touched) {
      expect((right - left + 2) * scale, name).toBeGreaterThanOrEqual(44);
      expect((bottom - top + 2) * scale, name).toBeGreaterThanOrEqual(44);
    }
    const r = createRecordingRenderer(shape);
    drawStation(r, layout, run, 12, 'noisette', 0);
    for (const call of r.calls) {
      if (call.method === 'text') expect(call.args[3] * scale, call.args[0]).toBeGreaterThan(11);
      if (call.method === 'rect') {
        expect(call.args[0]).toBeGreaterThanOrEqual(0);
        expect(call.args[0] + call.args[2]).toBeLessThanOrEqual(shape.width);
      }
    }
  });
});

it('gives each difficulty its own shape, and a star that is won another one than a star to win', () => {
  const drawn = (shade: 0 | 1 | 2 | 3, stars: number) => {
    const r = createRecordingRenderer(VIEW);
    drawStation(r, UPRIGHT, { ...run, shade, stars }, 12, 'noisette', 0);
    return r.calls.map(({ method }) => method);
  };
  expect(new Set(([0, 1, 2, 3] as const).map((shade) => JSON.stringify(drawn(shade, 0)))).size).toBeGreaterThanOrEqual(3);
  expect(drawn(0, 3).filter((method) => method === 'poly').length - drawn(0, 0).filter((method) => method === 'poly').length).toBe(15);
});

it('draws a banner in few sizes, for the letters that the renderer keeps', () => {
  const ride = createRide(createSlope(run.plan), 'noisette', 'facile');
  const sizes = new Set<number>();
  for (const text of ['Pouf !', 'Porte ratée', 'Et hop, dans la poudreuse !', '3 saltos + 2 tours + Skis attrapés', 'Réussi : Fais voler 8 bonshommes de neige !']) {
    for (let i = 0; i < 90; i++) {
      const r = createRecordingRenderer(VIEW);
      drawRun(r, UPRIGHT, ride, QUIET, { text, more: '', age: i / 60, gold: false });
      for (const call of r.calls) if (call.method === 'text' && call.args[0] === text) sizes.add(call.args[3]);
    }
  }
  expect(sizes.size).toBeLessThanOrEqual(15);
});

it('says to a screen reader what the banners and the signs say', () => {
  const game = module.create({ ...createTestContext({ meta: module.meta, options: { vue: '2d' } }), part: descente });
  press(game, 'left');
  press(game, 'primary');
  expect(game.status.value).toMatch(/étoiles pour l’ouvrir/);
  expect(game.score.value).toBeNull();
  press(game, 'right');
  press(game, 'primary');
  expect(game.written!.value).toBe(true);
  const heard = new Set<string>();
  for (let i = 0; i < 60 * 60; i++) {
    advance(game, 1 / 60);
    heard.add(game.status.value);
  }
  expect([...heard].some((text) => /Portes \d+\/\d+/.test(text))).toBe(true);
  for (const text of heard) expect(text.length).toBeLessThanOrEqual(66);
});
