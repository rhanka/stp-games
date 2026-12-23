import { describe, expect, it } from 'vitest';
import { createRecordingRenderer, darkTestTheme, testTheme } from '../../core/testing';
import { createPerspectiveCamera } from '../../gl3d/camera';
import { INSTANCE_FLOATS, trianglesOf } from '../../gl3d/scene';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { CAST, Pen, REACH, type Figure, type MothPose, type PlayerPose } from './cast';
import { HEDGE } from './layout';
import { paletteFor } from './view';

const CORRIDOR = 1 - HEDGE;
type AnyPose = PlayerPose & MothPose;
const POSES: AnyPose[] = [0, 0.5, 1].flatMap((open) => [-1, 0, 1].map((beat) => ({ open, beat, light: 1, awake: open === 1 })));
const FIGURES: [string, Figure<AnyPose>][] = [['player', CAST.player], ...Object.entries(CAST.moths)];

interface Extent { width: number; reach: number }
const extent = (points: readonly (readonly [number, number])[]): Extent => ({
  width: Math.max(...points.map(([x]) => x)) - Math.min(...points.map(([x]) => x)),
  reach: Math.max(...points.map(([x, y]) => Math.hypot(x, y))),
});

/** In cells, whatever the pose. */
function flat(figure: Figure<AnyPose>, pose: AnyPose): Extent {
  const r = createRecordingRenderer({ width: 10, height: 10 });
  figure.flat(new Pen(r, 0, 0, 1, [0, -1]), paletteFor(testTheme), pose);
  return extent(r.calls.flatMap((call) => {
    const around = (x: number, y: number, by: number) => [[x - by, y], [x + by, y], [x, y - by], [x, y + by]] as [number, number][];
    if (call.method === 'poly') return call.args[0].flatMap((x, i, all) => (i % 2 === 0 ? [[x, all[i + 1]] as [number, number]] : []));
    if (call.method === 'circle') return around(call.args[0], call.args[1], call.args[2]);
    if (call.method === 'line') return [...around(call.args[0], call.args[1], call.args[4] / 2), ...around(call.args[2], call.args[3], call.args[4] / 2)];
    throw new Error(`${call.method}: not measured`);
  }));
}

/** Every corner of every shape, seen from above. */
function solid(figure: Figure<AnyPose>, pose: AnyPose): Extent {
  const view = { width: 10, height: 10 };
  const r3 = createRecordingRenderer3D(view);
  r3.begin(createPerspectiveCamera(view, { distance: 5, fov: 1, pitch: 1, target: [0, 0, 0], near: 1, far: 10 }));
  figure.solid(r3, paletteFor(testTheme), pose);
  expect(r3.depth).toBe(0);
  return extent(r3.batches.flatMap((batch) => {
    const { vertices, indices, first, count } = trianglesOf(batch);
    return Array.from({ length: batch.count }, (_, at) => batch.data.subarray(at * INSTANCE_FLOATS, (at + 1) * INSTANCE_FLOATS)).flatMap((m) =>
      Array.from(indices.subarray(first, first + count), (index): [number, number] => {
        const [x, y, z] = [0, 1, 2].map((axis) => vertices[index * 6 + axis] * (m[12 + axis] - 2 * m[15]) + vertices[index * 6 + 3 + axis] * m[15]);
        return [m[0] * x + m[1] * y + m[2] * z + m[3], m[8] * x + m[9] * y + m[10] * z + m[11]];
      }));
  }));
}

describe('those who fly in the garden', () => {
  it.each(FIGURES)('%s stays in the middle of a corridor, wings included, in both views and whichever way it turns', (_, figure) => {
    expect(REACH).toBeLessThan(CORRIDOR / 2);
    for (const pose of POSES) {
      for (const measure of [flat, solid]) expect(measure(figure, pose).reach).toBeLessThan(REACH);
    }
  });

  it('draws the player over three quarters of a corridor, and every moth about as wide', () => {
    const spread = { open: 1, light: 1, awake: true };
    for (const measure of [flat, solid]) {
      const [player, ...moths] = FIGURES.map(([, figure]) => Math.max(...[-1, -0.5, 0].map((beat) => measure(figure, { ...spread, beat }).width)) / CORRIDOR);
      expect(player).toBeGreaterThan(0.7);
      expect(player).toBeLessThan(0.78);
      for (const moth of moths) {
        expect(moth).toBeGreaterThan(0.66);
        expect(moth).toBeLessThan(player + 0.02);
      }
    }
  });

  it('tells the moths apart without their colours: no two share the same wings', () => {
    const outline = (figure: Figure<AnyPose>) => {
      const r = createRecordingRenderer({ width: 10, height: 10 });
      figure.flat(new Pen(r, 0, 0, 1, [0, -1]), paletteFor(testTheme), { open: 1, beat: 0, light: 1, awake: true });
      const inside = (points: readonly number[], x: number, y: number) => {
        let odd = false;
        for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
          if (points[i + 1] > y !== points[j + 1] > y && x < ((points[j] - points[i]) * (y - points[i + 1])) / (points[j + 1] - points[i + 1]) + points[i]) odd = !odd;
        }
        return odd;
      };
      const polys = r.calls.flatMap((call) => (call.method === 'poly' ? [call.args[0]] : []));
      return Array.from({ length: 40 * 40 }, (_, i) => polys.some((points) => inside(points, ((i % 40) - 19.5) * 0.015, (Math.floor(i / 40) - 19.5) * 0.015)));
    };
    const outlines = Object.values(CAST.moths).map((figure) => outline(figure as Figure<AnyPose>));
    outlines.forEach((a, i) => outlines.slice(i + 1).forEach((b) => {
      const either = a.filter((on, at) => on || b[at]).length;
      const both = a.filter((on, at) => on && b[at]).length;
      expect(both / either).toBeLessThan(0.75);
    }));
  });

  it('gives every colour in both themes', () => {
    for (const theme of [testTheme, darkTestTheme]) {
      for (const color of Object.values(CAST.colors(theme)).flatMap((value) => (Array.isArray(value) ? [value] : Object.values(value)))) {
        expect(color).toHaveLength(4);
        expect((color as number[]).every((value) => value >= 0 && value <= 1)).toBe(true);
      }
    }
  });
});
