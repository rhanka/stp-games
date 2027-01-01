// The evening of a dark theme, on every table and at each step of its story: darker than the day, lit by its own lamps, and the ball as easy to see.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { darkTestTheme, STEP, testTheme } from '../../../core/testing';
import type { Theme } from '../../../gl/types';
import type { Level } from '../../../gl3d/quality';
import { type Mood, shade } from '../../../gl3d/moods';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import { FluidRenderer, type FluidScene } from '../../../gl3d/fluid';
import { keyOf, STEPS } from '../../../gl3d/fluidMeter';
import type { Lamp } from '../../../gl3d/types';
import { setup } from '../../../gl3d/testContext';
import { hex } from '../kit';
import { compile, LANE } from '../physics';
import { createRound } from '../rules';
import { TABLES } from '../tables';
import { createView3D } from '../view3d';
import { PARTS } from './parts';
import { lostOn, seats, UNDER } from './steel';

const ON = Object.values(TABLES).filter((table): table is typeof table & { id: keyof typeof UNDER } => table.id in UNDER);
const bright = (mood: Mood) => {
  const [r, g, b] = shade(mood, [0, 1, 0], hex('c8c8c8'));
  return (r + g + b) / 3;
};
/** The light that falls on the floor at a place, that of the lamps too: the tests of the ball leave them out. */
const fallen = ({ key, sky, exposure }: Mood, lamps: readonly Lamp[], x: number, z: number) => {
  const high = key.direction[1] / Math.hypot(...key.direction);
  return exposure * [0.2126, 0.7152, 0.0722].reduce((sum, share, i) => sum + share * lamps.reduce((light, { at, color, reach }) => {
    const far = (at[0] - x) ** 2 + at[1] ** 2 + (at[2] - z) ** 2;
    return light + (color[i] * at[1]) / Math.sqrt(far) / (1 + far / reach ** 2) ** 2;
  }, key.color[i] * high + sky[i]), 0);
};
afterEach(() => vi.unstubAllGlobals());
/** Red over blue: above 1, a warm light. */
const warm = ([r, , b]: readonly number[]) => r / b;

describe.each(ON.map((table) => [table.id, table] as const))('the evening of %s', (id, table) => {
  const round = createRound(compile(table, 'classic'), 3);
  const scenery = PARTS[id].scene(round.sim.world);
  const view = createView3D(round, () => scenery);
  const drawn = (theme: Theme, level: Level) => new RecordingRenderer3D({ width: 360, height: 592, theme, level }).record({ render3d: (r) => view.render(r, null) });
  const look = (theme: Theme, level: Level) => drawn(theme, level).look!;
  const at = (step: number) => {
    round.step = step;
    view.see();
    for (let i = 0; i < 1200; i++) view.update(STEP);
  };

  it('is darker than the day at every step, and the ball is never lost', () => {
    const from = seats(view);
    for (let step = 0; step < 4; step++) {
      at(step);
      const [day, evening] = [look(testTheme, 'high').mood!, look(darkTestTheme, 'high').mood!];
      expect(bright(evening) / bright(day), `${step}`).toBeLessThan(step === 0 ? 0.95 : 1);
      const { fog } = look(darkTestTheme, 'plain');
      expect(look(testTheme, 'plain').fog).toBeUndefined();
      expect(lostOn(evening, id, UNDER[id], from, { ...fog!, color: darkTestTheme.background }, scenery.floorRGB), `${step}`).toEqual([]);
    }
  });

  // The file of the Nautilus has no room for the edge.
  it('has a stronger warm lamp, a warm light on the edge of the ball, and nowhere more light on the floor than by day', () => {
    at(0);
    const [day, evening] = [testTheme, darkTestTheme].map((theme) => {
      const { mood, lamps } = look(theme, 'high'); // copied before the next table draws on the same lamps
      return { mood: mood!, lamps: lamps!.map((lamp) => ({ ...lamp, color: [...lamp.color] as const })) };
    });
    // Their colours are written again by the next frame: each look is read at once.
    const strongest = (theme: Theme, level: Level) => Math.max(...look(theme, level).lamps!.map(({ color }) => (warm(color) > 1.5 ? color[0] : 0)));
    const [by, night] = [strongest(testTheme, 'high'), strongest(darkTestTheme, 'high')];
    expect(night).toBeGreaterThan(1.5 * by + 0.3);
    for (const level of ['low', 'plain'] as const) expect(strongest(darkTestTheme, level), level).toBeLessThanOrEqual(strongest(testTheme, level));
    if (id !== 'vingt-mille-lieues') expect(warm(evening.mood.rim.color)).toBeGreaterThan(1.5);
    const most = (light: typeof day) => {
      let best = 0;
      for (let x = -3.8; x < 3.7; x += 0.2) for (let z = 1; z < 17; z += 0.2) best = Math.max(best, fallen(light.mood, light.lamps, x, z));
      return best;
    };
    expect(most(evening)).toBeLessThan(most(day));
  });

  it('has more things that shine at every level, and none of their halos lies over the table or reaches the lane of the launcher', () => {
    at(0);
    for (const level of ['high', 'low', 'plain'] as const) {
      const [day, evening] = [drawn(testTheme, level), drawn(darkTestTheme, level)];
      const shining = (r: typeof day) => r.shapes().reduce((sum, { shape, glow, color }) => sum + color[3] * (shape === 'halo' ? 1 : glow), 0);
      expect(shining(evening) - shining(day), level).toBeGreaterThan(0.3);
      const known = day.shapes('halo').map(({ position }) => position.join());
      for (const { position: [x, y, z], size: [wide] } of evening.shapes('halo')) {
        if (known.includes([x, y, z].join()) || z < 5 || Math.abs(x) > 5) continue;
        expect(wide, `${x} ${z}`).toBeLessThan(1);
        if (x > 0) expect(x + wide / 2).toBeLessThan(LANE + 0.08);
        expect(y).toBeGreaterThan(0.6);
      }
    }
  });

  it('comes and goes with the theme in the middle of a round, also in a picture that is kept', () => {
    at(0);
    let now = 1000;
    vi.stubGlobal('performance', { now: () => now });
    const stored = new Map([[keyOf('game'), JSON.stringify({ step: STEPS.findIndex(({ level }) => level === 'low'), wait: 99, next: 1, room: false })]]);
    vi.stubGlobal('localStorage', { getItem: (key: string) => stored.get(key) ?? null, setItem: () => {} });
    const { renderer } = setup(true, undefined, undefined, { width: 360, height: 592 }, FluidRenderer);
    const picture = (theme: Theme) => {
      renderer.theme = theme;
      let scene!: FluidScene;
      for (let i = 0; i < 40; i++) {
        now += 16;
        renderer.frame(() => {}, (r) => {
          scene = r as FluidScene;
          view.render(r, null);
        });
      }
      expect(scene.keeps).toBe(true);
      const { batches, look: shown } = scene.behind;
      return { mood: shown!.mood, things: batches.filter(({ count }) => count > 0).map(({ shape, count, data }) => [shape, count, [...data.subarray(0, 24 * count)].map((value) => value.toFixed(4)).join()].join(' ')) };
    };
    const [day, evening, again] = [picture(testTheme), picture(darkTestTheme), picture(testTheme)];
    expect(evening.mood === day.mood).toBe(false);
    if (id !== 'vingt-mille-lieues') expect(evening.things.join() === day.things.join()).toBe(false);
    expect(again.things).toEqual(day.things);
  });

  if (id === 'vingt-mille-lieues') it('keeps the dive a dive', () => {
    at(0);
    const lagoon = look(darkTestTheme, 'high').mood!;
    at(1);
    const deep = look(darkTestTheme, 'high').mood!;
    expect(bright(deep) / bright(lagoon)).toBeLessThan(0.97);
    expect(lagoon.key.color[1] / deep.key.color[1]).toBeGreaterThan(1.25);
  });
});
