// The evening of a dark theme, on every table and at each step of its story: darker than the day, lit by its own lamps, and the ball as easy to see.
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
import { solidView } from './parts';
import { lostOn, seats, UNDER } from './steel';

const ON = Object.values(TABLES).filter((table): table is typeof table & { id: keyof typeof UNDER } => table.id in UNDER);
const bright = (mood: Mood) => {
  const [r, g, b] = shade(mood, [0, 1, 0], hex('c8c8c8'));
  return (r + g + b) / 3;
};
/** Red over blue: above 1, a warm light. */
const warm = ([r, , b]: readonly number[]) => r / b;

describe.each(ON.map((table) => [table.id, table] as const))('the evening of %s', (id, table) => {
  const round = createRound(compile(table, 'classic'), 3);
  const view = solidView(round);
  const look = (theme: Theme, level: Level) => new RecordingRenderer3D({ width: 360, height: 592, theme, level }).record({ render3d: (r) => view.render(r, null) }).look!;
  const at = (step: number) => {
    round.step = step;
    view.see();
    for (let i = 0; i < 1200; i++) view.update(STEP);
  };

  it('is darker than the day, or as dark as the night of the story, and the ball is never lost', () => {
    const from = seats(view);
    for (let step = 0; step < 4; step++) {
      at(step);
      const [day, evening] = [look(testTheme, 'high').mood!, look(darkTestTheme, 'high').mood!];
      expect(bright(evening) / bright(day), `${step}`).toBeLessThan(step === 0 ? 0.93 : 1.05);
      const { fog } = look(darkTestTheme, 'plain');
      expect(look(testTheme, 'plain').fog).toBeUndefined();
      expect(lostOn(evening, id, UNDER[id], from, { ...fog!, color: darkTestTheme.background }), `${step}`).toEqual([]);
    }
  });

  // The file of the Nautilus has no room for the edge.
  it('has a warm lamp that shines on what is near it, a warm light on the edge of the ball, and only the glow at the low levels', () => {
    at(0);
    if (id !== 'vingt-mille-lieues') expect(warm(look(darkTestTheme, 'high').mood!.rim.color)).toBeGreaterThan(1.5);
    const lit = (theme: Theme, level: Level) => look(theme, level).lamps!.filter(({ color }) => color[0] > 1 && warm(color) > 1.5).length;
    expect(lit(darkTestTheme, 'high')).toBeGreaterThan(0);
    for (const level of ['low', 'plain'] as const) expect(lit(darkTestTheme, level), level).toBeLessThanOrEqual(lit(testTheme, level));
  });
});
