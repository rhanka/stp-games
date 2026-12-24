import { describe, expect, it } from 'vitest';
import { AGES } from '../../core/ages';
import type { GameContext } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext, darkTestTheme, press, STEP, testTheme } from '../../core/testing';
import { contrast, withAlpha } from '../../gl/color';
import type { Color } from '../../gl/types';
import { moodOf, shade } from '../../gl3d/moods';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { project } from '../../gl3d/picking';
import type { MutableVec3 } from '../../gl3d/types';
import { column } from './forest';
import module from './index';
import { UPRIGHT } from './layout';
import { isIn } from './meadow';
import { colors } from './night';
import night from './parts/foret';
import { resolveOptions } from '../../core/options';
import { placeWide } from '../../shell/placeBoard';
import { planStart } from '../../shell/startPlan';
import { en, fr, MAX_STATUS } from './texts';
import { paletteFor } from './view';

const { meta } = module;
const open = (decor: string, vue: string, seed = 3, niveau = 'moyen') => {
  const context: GameContext = createTestContext({ seed, meta, options: { vue, niveau, decor } });
  return module.create(decor === 'foret' ? { ...context, part: night } : context);
};

describe('the night forest', () => {
  it('is the same round as in the garden, step by step', () => {
    for (const vue of ['2d', '3d']) {
      const [garden, forest] = [open('jardin', vue), open('foret', vue)];
      for (let i = 0; i < 40 / STEP && !garden.outcome.value; i++) {
        for (const game of [garden, forest]) {
          if (i % 90 === 0) press(game, (['right', 'up', 'left', 'down'] as const)[(i / 90) % 4]);
          game.update(STEP);
        }
        expect(forest.score.value).toBe(garden.score.value);
      }
      expect(forest.outcome.value?.result).toBe(garden.outcome.value?.result);
      expect(garden.score.value).toBeGreaterThan(0);
    }
  });

  it('draws the whole place in both views and both themes, within the budget', () => {
    for (const theme of [testTheme, darkTestTheme]) {
      const flat = Object.assign(createRecordingRenderer(meta.view), { theme });
      open('foret', '2d').render(flat);
      expect(flat.calls.length).toBeGreaterThan(300);
      // On a tablet held flat, what only the forest draws: its trees, its lights, its drone and its hunters.
      const { shape } = placeWide({ width: 1256, height: 776 }, meta.view.height);
      const above = (decor: string) => {
        const r = Object.assign(createRecordingRenderer(shape), { theme });
        const game = open(decor, '2d');
        game.fit!(shape);
        game.render(r);
        return { r, game };
      };
      const { r: wide, game: held } = above('foret');
      const painted = (color: Color) => wide.calls.filter(({ args }) => args.some((arg) => Array.isArray(arg) && arg.length === 4 && arg.every((value, i) => value === color[i]))).length;
      expect(painted(withAlpha(colors.trunk, 0.4))).toBeGreaterThan(5);
      expect(painted(colors.lamp)).toBeGreaterThan(3);
      const flying = night.cast.colors(theme);
      expect(painted(flying.fireflyBody)).toBeGreaterThan(0);
      const used = new Set(above('jardin').r.calls.map(({ args }) => JSON.stringify(args.at(-1))));
      expect(wide.calls.filter(({ args }) => !used.has(JSON.stringify(args.at(-1)))).length).toBeGreaterThan(200);
      // A second picture works out nothing again: the trees keep their very colours.
      const again = Object.assign(createRecordingRenderer(shape), { theme });
      held.render(again);
      const shades = (r: typeof wide) => r.calls.flatMap(({ method, args }) => (method === 'circle' && args[3] ? [args[3]] : []));
      expect(shades(again)[0]).toBe(shades(wide)[0]);
      const game = open('foret', '3d', 3, 'difficile');
      press(game, 'right');
      advance(game, 3);
      const { drawCalls, triangles, still } = createRecordingRenderer3D({ ...meta.view, theme }).record(game).stats();
      expect(drawCalls).toBeLessThan(40);
      // What moves, and the lights: the forest itself is a model, made once.
      expect(triangles - still).toBeLessThan(25_000);
      expect(triangles).toBeLessThan(60_000);
      expect(still).toBeGreaterThan(5000);
    }
  });

  it('shows no tree behind the title, the words nor the arrows of a phone', () => {
    const r3 = createRecordingRenderer3D(meta.view).record(open('foret', '3d'));
    const at: MutableVec3 = [0, 0, 0];
    // The tufts are cones too, far smaller.
    const firs = r3.shapes('cone').filter(({ size }) => size[1] > 0.5);
    expect(firs.length).toBeGreaterThan(20);
    for (const { position: [x, y, z], size } of firs) {
      for (const up of [-size[1] / 2, 0, size[1] / 2]) {
        // Past the edges too: the title is over the box.
        project(r3.camera!, x, y + up, z, at);
        expect(column(UPRIGHT).some(isIn(at[0], at[1], 0)), `${at}`).toBe(false);
      }
    }
  });

  it('never shows the top of a trunk, on the largest garden either', () => {
    for (const niveau of ['facile', 'difficile']) {
      const r3 = createRecordingRenderer3D(meta.view).record(open('foret', '3d', 3, niveau));
      const trunks = r3.shapes('cylinder').filter(({ size }) => size[1] > 3);
      expect(trunks.length).toBeGreaterThan(8);
      const { view: m, projection } = r3.camera!.views[0];
      // The distance of the eye is in the projection: see `cameraAt` of view3d.ts.
      const eye = -(m[4] * m[12] + m[5] * m[13] + m[6] * (m[14] - projection[15]));
      expect(eye).toBeGreaterThan(3);
      for (const { position, size } of trunks) expect(position[1] + size[1] / 2 - 1).toBeGreaterThan(eye);
    }
  });

  it('keeps the words, the paths and those who fly apart in the light of the moon', () => {
    const { colors: c, cast } = night;
    const flying = cast.colors(testTheme);
    const mood = moodOf(createRecordingRenderer3D(meta.view).record(open('foret', '3d')).look);
    const seen = (color: Color) => shade(mood, [0, 1, 0], color, {});
    for (const ground of [c.path, c.pathAlt]) {
      for (const at of [(color: Color) => color, seen]) {
        for (const hedge of c.hedge) expect(contrast(at(ground), at(hedge))).toBeGreaterThan(1.6);
        for (const color of [flying.fireflyFace, flying.fireflyBody, ...Object.values(flying.mothEdge)]) expect(contrast(at(color), at(ground))).toBeGreaterThan(3);
      }
      expect(contrast(c.words, ground)).toBeGreaterThan(4.5);
    }
    // The drone in its own light: a coloured hull in a dark rim.
    expect(contrast(flying.fireflyBody, flying.fireflyDark)).toBeGreaterThan(4.5);
    expect(contrast(paletteFor(testTheme, night).glow, flying.fireflyDark)).toBeGreaterThan(3);
    expect(contrast(c.words, seen(colors.leaves[0]))).toBeGreaterThan(4.5);
    expect(contrast(c.words, colors.leaves[0])).toBeGreaterThan(4.5);
  });

  it('is the look proposed from 11 years on, and the garden is the one of every other visit', () => {
    expect([undefined, ...AGES].map((age) => resolveOptions(meta, {}, age).decor)).toEqual(['jardin', 'jardin', 'jardin', 'foret', 'foret']);
    expect(resolveOptions(meta, {}, '15')).toEqual({ ...resolveOptions(meta), decor: 'foret' });
  });

  it('is not a part whose best results are kept, and the version before leaves an unknown look aside', () => {
    expect(planStart(meta, resolveOptions(meta)).part).toBeNull();
    const before = { ...meta, options: meta.options!.filter(({ id }) => id !== 'decor') };
    expect(resolveOptions(before, { niveau: 'moyen', decor: 'foret' })).toEqual({ niveau: 'moyen', vue: '3d' });
  });

  it('has short sentences, and names of its own', () => {
    const { lightsLeft, mothNames, caught, ...others } = night.words;
    for (const text of [lightsLeft!(1), lightsLeft!(88), ...Object.values(mothNames!).map((name) => caught!(name)), others.bonusStart, others.bonusEnd, others.soon, others.respawn, others.waveClear, others.wonStatus, others.lostStatus]) {
      expect(text!.length, text).toBeLessThanOrEqual(MAX_STATUS);
    }
    // Nobody waits for a firefly in the forest.
    expect(night.words.soon).toMatch(/drone/);
    for (const texts of [fr, en]) for (const name of Object.values(mothNames!)) expect(Object.values(texts.mothNames)).not.toContain(name);
  });
});
