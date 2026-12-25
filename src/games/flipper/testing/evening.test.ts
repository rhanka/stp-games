// The evening of a dark theme, on every table and at each step of its story: darker, and the ball as easy to see.
import { describe, expect, it } from 'vitest';
import { darkTestTheme, STEP, testTheme } from '../../../core/testing';
import type { Theme } from '../../../gl/types';
import type { Level } from '../../../gl3d/quality';
import { type Mood, shade } from '../../../gl3d/moods';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import { hex } from '../kit';
import { compile } from '../physics';
import { createRound } from '../rules';
import { TABLES } from '../tables';
import { duskOf } from '../view3d';
import { solidView } from './parts';
import { lostOn, seats, UNDER } from './steel';

const ON = Object.values(TABLES).filter((table): table is typeof table & { id: keyof typeof UNDER } => table.id in UNDER);
const bright = (mood: Mood) => {
  const [r, g, b] = shade(mood, [0, 1, 0], hex('c8c8c8'));
  return (r + g + b) / 3;
};

describe.each(ON.map((table) => [table.id, table] as const))('the evening of %s', (id, table) => {
  it('is darker than the day, more in the far sky, but where the story is dark already; the ball is never lost', () => {
    const round = createRound(compile(table, 'classic'), 3);
    const view = solidView(round);
    const look = (theme: Theme, level: Level) => {
      const r = new RecordingRenderer3D({ width: 360, height: 592, theme, level }).record({ render3d: (r3) => view.render(r3, null) });
      return r.look!;
    };
    const from = seats(view);
    for (let step = 0; step < 4; step++) {
      round.step = step;
      view.see();
      for (let i = 0; i < 1200; i++) view.update(STEP);
      const [day, evening] = [look(testTheme, 'high').mood!, look(darkTestTheme, 'high').mood!];
      const { fog } = look(darkTestTheme, 'plain');
      const dusk = duskOf(day, darkTestTheme);
      expect(dusk, `${step}`).toBe(day.key.color[1] < 1.15 ? 0 : 1);
      expect(evening.exposure / day.exposure).toBeCloseTo(dusk ? 0.518 : 1, 2);
      expect(bright(evening) / bright(day)).toBeLessThan(dusk ? 0.92 : 1.001);
      expect(look(testTheme, 'plain').fog!.far).toBe(Infinity);
      expect(fog!.far).toBe(dusk ? 51 : Infinity);
      expect(lostOn(evening, id, UNDER[id], from, { ...fog!, color: darkTestTheme.background }), `${step}`).toEqual([]);
    }
  });
});

it('keeps the light of the day in a light theme', () => {
  const view = solidView(createRound(compile(TABLES['treasure-island'], 'classic'), 3));
  const { mood } = new RecordingRenderer3D({ width: 360, height: 592 }).record({ render3d: (r) => view.render(r, null) }).look!;
  expect(duskOf(mood!, testTheme)).toBe(0);
  expect(mood!.exposure).toBeCloseTo(1.02 * 1.12);
});
