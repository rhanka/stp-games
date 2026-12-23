// The share of the screen that the table takes in 3D, on tablets and on phones, with every place of a ball in sight.
import { describe, expect, it } from 'vitest';
import { RecordingRenderer3D } from '../../gl3d/testing';
import { compile } from './physics';
import { createRound } from './rules';
import { TABLES } from './tables';
import { READY } from './tables/ready';
import { solidView } from './testing/parts';
import { screenOf } from './testing/screen';
import { VIEW } from './view2d';

const NAMES = Object.entries(TABLES).filter(([, table]) => READY.some(({ value }) => value === table.id)).map(([name]) => name as keyof typeof TABLES);
/** Half the width of the frame, and its height. */
const [SIDE, HIGH] = [5.62, 0.85];

/** In percent of the screen: before this layout, and what each size must keep. */
const SCREENS: readonly (readonly [width: number, height: number, before: number, least: number])[] = [
  [1280, 800, 22, 31], [1280, 720, 19.3, 28], [1920, 1080, 21.1, 28], [1024, 768, 26.2, 37],
  [800, 1280, 61.5, 67], [768, 1024, 49.5, 58], [720, 1280, 57.5, 66],
  [360, 640, 57.5, 57.4], [412, 915, 51.6, 51.5], [640, 360, 14.6, 27], [915, 412, 12.6, 22],
];

describe.each(NAMES)('the room of %s', (name) => {
  it.each(SCREENS)('on a screen of %i x %i', (width, height, before, least) => {
    const world = compile(TABLES[name], 'classic');
    const screen = screenOf(width, height);
    const r = new RecordingRenderer3D(VIEW);
    r.free = screen.free;
    const view = solidView(createRound(world, 3));
    r.record({ render3d: (r3) => view.render(r3, null) });
    const [{ projection: p, view: v }] = r.camera!.views;
    /** In CSS pixels. */
    const at = (x: number, y: number, z: number) => {
      const e = [0, 1, 2, 3].map((i) => v[i] * x + v[4 + i] * y + v[8 + i] * z + v[12 + i]);
      const c = [0, 1, 2, 3].map((i) => p[i] * e[0] + p[4 + i] * e[1] + p[8 + i] * e[2] + p[12 + i] * e[3]);
      return [screen.left + screen.scale * (c[0] / c[3] + 1) * (VIEW.width / 2), screen.top + screen.scale * (1 - c[1] / c[3]) * (VIEW.height / 2)] as const;
    };
    const round = Array.from({ length: 19 }, (_, i) => at(SIDE * Math.cos((i * Math.PI) / 18), HIGH, 5 - SIDE * Math.sin((i * Math.PI) / 18)));
    const frame = [at(SIDE, HIGH, 21.9), ...round, at(-SIDE, HIGH, 21.9)];
    const area = Math.abs(frame.reduce((sum, [x, y], i) => sum + x * frame[(i + 1) % frame.length][1] - y * frame[(i + 1) % frame.length][0], 0)) / 2;
    const share = (100 * area) / (width * height);
    expect(share).toBeGreaterThan(least);
    expect(share).toBeGreaterThan(before - 0.1);
    // All of the frame, and a ball anywhere on a rail, are under what the page keeps for itself: on a wide screen it is on both sides.
    const top = screen.top + screen.free.y * screen.scale;
    for (const [x, y] of [...frame, ...world.rails.flatMap(({ pts }) => pts.map(([a, b, c]) => at(a, b + 0.72, c)))]) {
      expect(y).toBeGreaterThan(top - 0.5);
      expect(y).toBeLessThan(height);
      expect(x).toBeGreaterThan(-0.5);
      expect(x).toBeLessThan(width + 0.5);
    }
    // The capsule and the message of a wide screen are beside the frame: at their height it is not yet wide.
    if (width / height >= 6 / 5) expect(Math.min(...frame.filter(([, y]) => y < 190).map(([x]) => x)), 'the column at the left').toBeGreaterThan(Math.min(0.2 * width, 160));
  });
});
