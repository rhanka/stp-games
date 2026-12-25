import { describe, expect, it } from 'vitest';
import { testTheme } from '../core/testing';
import { luminance } from '../gl/color';
import type { Color } from '../gl/types';
import { MOODS, NEUTRAL, shade, skyColorOf } from './moods';
import type { Vec3 } from './types';

const UP: Vec3 = [0, 1, 0];
const FRONT: Vec3 = [0, 0, 1];
const RIGHT: Vec3 = [1, 0, 0];
const colors = Object.entries(testTheme).flatMap(([name, value]): [string, Color][] =>
  name === 'pieces' || name === 'vivid' ? testTheme[name].map((piece, i) => [`${name} ${i}`, piece]) : Array.isArray(value) ? [[name, value as unknown as Color]] : []);
const levels = (a: Color, b: Color) => Math.max(...[0, 1, 2].map((i) => Math.abs(a[i] - b[i]) * 255));

describe('the sky of the simple rendering', () => {
  const sky = (middle?: Vec3, background?: Color) => skyColorOf({ background, mood: middle && { ...NEUTRAL, backdrop: { top: middle, middle, bottom: middle, horizon: 0.5 } } }, testTheme, [9, 9, 9, 9]);

  it('is a colour that a screen can show, whatever the light of the horizon', () => {
    expect(sky([0, 0, 0])).toEqual([0, 0, 0, 1]);
    expect(sky([4, 4, 4])).toEqual([1, 1, 1, 1]);
    expect(sky([-1, 0.2, 3])).toEqual([0, expect.closeTo(0.2 ** 0.45, 6), 1, 1]);
  });

  it('is the background that a game says, then the backdrop of the look, then the one of its mood, then the page', () => {
    expect(sky([0.03, 0.05, 0.06], [0.2, 0.4, 0.6, 1])).toEqual([0.2, 0.4, 0.6, 1]);
    const [night, day] = [[0.03, 0.05, 0.06], [0.4, 0.6, 0.9]].map((middle) => ({ top: UP, middle: middle as unknown as Vec3, bottom: UP, horizon: 0.5 }));
    const own = skyColorOf({ backdrop: day, mood: { ...NEUTRAL, backdrop: night } }, testTheme, [0, 0, 0, 0]);
    expect(own).toEqual(sky(day.middle));
    expect(own).not.toEqual(sky(night.middle));
    expect(sky()).toEqual([...testTheme.background.slice(0, 3), 1]);
    expect(skyColorOf(undefined, testTheme, [0, 0, 0, 0])).toEqual([...testTheme.background.slice(0, 3), 1]);
  });
});

it.each(colors)('keeps the colour of the theme on a level face in the neutral light: %s', (_, color) => {
  // The curve keeps room for the lights above the brightest colours: a channel near 1 loses up to 15 levels, white becomes f1f1f1.
  const bright = Math.max(color[0], color[1], color[2]) > 0.9;
  expect(levels(shade(NEUTRAL, UP, color), color)).toBeLessThanOrEqual(bright ? 15 : 8);
});

describe.each(Object.entries(MOODS))('%s', (_, mood) => {
  it('gives three tones to a box', () => {
    const [top, front, side] = [UP, FRONT, RIGHT].map((normal) => luminance(shade(mood, normal, testTheme.pieces[4])));
    expect(top / front).toBeGreaterThan(1.3);
    expect(top / side).toBeGreaterThan(1.3);
  });

  it('stays inside the colours of the screen, and a shadow is darker without being black', () => {
    for (const [, color] of colors) {
      const lit = shade(mood, UP, color);
      for (const value of lit.slice(0, 3)) expect(value >= 0 && value <= 1).toBe(true);
      const dark = shade(mood, UP, testTheme.pieces[1], { lit: 0 });
      expect(luminance(dark)).toBeLessThan(luminance(shade(mood, UP, testTheme.pieces[1])) / 1.25);
      expect(luminance(dark)).toBeGreaterThan(0.01);
    }
  });
});
