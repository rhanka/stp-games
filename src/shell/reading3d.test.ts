// What a player reads in the 3D games, measured on the colours of the screen: after the lights and the tone curve.
import { describe, expect, it } from 'vitest';
import type { GameModule } from '../core/contract';
import { advance, createTestContext, darkTestTheme, press, testTheme } from '../core/testing';
import { contrast } from '../gl/color';
import type { Color } from '../gl/types';
import { backdropOf, moodOf, shade } from '../gl3d/moods';
import { RecordingRenderer3D } from '../gl3d/testing';

const modules = import.meta.glob<GameModule>('../games/*/index.ts', { import: 'default', eager: true });
const solid = Object.values(modules).filter(({ meta, create }) =>
  create(createTestContext({ meta, options: { vue: '3d' } })).render3d !== undefined);

it('finds the 3D games', () => {
  expect(solid.map(({ meta }) => meta.id)).toEqual(expect.arrayContaining(['briques', 'course', 'echecs', 'mahjong', 'mot-mystere', 'petit-saut']));
});

describe.each(solid.map((module): [string, GameModule] => [module.meta.id, module]))('%s', (_, module) => {
  describe.each([['light', testTheme], ['dark', darkTestTheme]])('%s theme', (_theme, theme) => {
    const scene = () => {
      const game = module.create(createTestContext({ meta: module.meta, options: { vue: '3d' } }));
      press(game, 'right');
      press(game, 'primary');
      advance(game, 1);
      return new RecordingRenderer3D({ ...module.meta.view, theme }).record(game);
    };

    it('keeps the contrast of any two things', () => {
      const r3 = scene();
      const colors = new Map<string, Color>();
      for (const { shape, color } of r3.shapes()) if (shape !== 'shadow' && color[3] === 1) colors.set(String(color), color);
      const list = [...colors.values()];
      expect(list.length).toBeGreaterThan(4);
      const mood = moodOf(r3.look);
      const seen = list.map((color) => shade(mood, [0, 1, 0], color));
      list.forEach((a, i) => list.slice(0, i).forEach((b, j) => {
        // The curve brings white down to f1f1f1: a pair with white loses up to 15 %, whatever the other colour.
        expect(contrast(seen[i], seen[j])).toBeGreaterThan(contrast(a, b) * 0.85 - 0.01);
      }));
    });

    it('keeps things apart in a shadow too', () => {
      const r3 = scene();
      const mood = moodOf(r3.look);
      const list = [...new Map(r3.shapes().filter(({ shape, color }) => shape !== 'shadow' && color[3] === 1)
        .map(({ color }) => [String(color), color] as const)).values()];
      const seen = list.map((color) => shade(mood, [0, 1, 0], color, { lit: 0, air: 0.8 }));
      list.forEach((a, i) => list.slice(0, i).forEach((b, j) => {
        const before = contrast(a, b);
        if (before >= 3) expect(contrast(seen[i], seen[j])).toBeGreaterThan(before * 0.5);
      }));
    });

    it('keeps the texts written over what is behind the scene', () => {
      const { look } = scene();
      const { top, middle, bottom, light } = backdropOf(look, theme);
      expect(light).toBe(false);
      for (const [r, g, b] of [top, middle, bottom]) {
        for (const ink of [theme.text, theme.textSecondary]) {
          const before = contrast(ink, look?.background ?? theme.background);
          expect(contrast(ink, [r, g, b, 1])).toBeGreaterThanOrEqual(Math.min(4.5, before * 0.9));
        }
      }
    });
  });
});
