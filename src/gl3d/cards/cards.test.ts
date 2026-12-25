import { describe, expect, it } from 'vitest';
import type { Color } from '../../gl/types';
import { createOrbit } from '../orbit';
import { project } from '../picking';
import { createRecordingRenderer3D } from '../testing';
import type { MutableVec3, Renderer3D } from '../types';
import { type CardPose, type CardShape, createCast, createPose, drawBody, drawCard, drawMark, pushSide, rounded } from './card';
import { createMotion, floorOf } from './motion';
import { cardAt } from './pick';
import { LETTERS as NAMES } from '../../games/paires/letters';
import { LETTERS as RANKS } from '../../patience/letters';
import { type Letters, type Print, print, prints, readGlyph } from './print';

const SHAPE: CardShape = { width: 1.8, length: 2.34, thickness: 0.13, radius: 0.2 };
const PAPER: Color = [1, 0.95, 0.85, 1];
const INK: Color = [0.2, 0.1, 0.05, 1];
const { camera } = createOrbit({
  view: { width: 360, height: 640 }, free: { x: 0, y: 60, width: 360, height: 520 }, pitch: 0.95, converge: 0.72, depth: 12,
  points: () => [[-4, 0, -6], [4, 0, -6], [-4, 0, 6], [4, 0, 6]],
});
const LOOK = { set: 'test', stage: { min: [-9, -1, -9], max: [9, 3, 9] } } as const;
/** The corners of a card, in the world. */
const cornersOf = (pose: Readonly<CardPose>) => {
  const out: [number, number, number][] = [];
  for (const [right, near, up] of [[1, 1, 1], [1, 1, -1], [1, -1, 1], [1, -1, -1], [-1, 1, 1], [-1, 1, -1], [-1, -1, 1], [-1, -1, -1]]) {
    let [x, y, z] = [(right * SHAPE.width * pose.wide) / 2, (up * SHAPE.thickness) / 2, (near * SHAPE.length * pose.long) / 2];
    [x, y] = [x * Math.cos(pose.turn) - y * Math.sin(pose.turn), x * Math.sin(pose.turn) + y * Math.cos(pose.turn)];
    [y, z] = [y * Math.cos(pose.tilt) - z * Math.sin(pose.tilt), y * Math.sin(pose.tilt) + z * Math.cos(pose.tilt)];
    [x, z] = [x * Math.cos(pose.spin) + z * Math.sin(pose.spin), z * Math.cos(pose.spin) - x * Math.sin(pose.spin)];
    out.push([x + pose.x, y + pose.y, z + pose.z]);
  }
  return out;
};

describe('card', () => {
  const draw = (r3: Renderer3D) => {
    drawBody(r3, SHAPE, PAPER);
    pushSide(r3, SHAPE, 'back');
    r3.box(0, 0.01, 0, 1, 0.02, 1, INK);
    r3.pop();
  };

  it('shows the cards of one model by one call', () => {
    const r3 = createRecordingRenderer3D();
    r3.begin(camera, LOOK);
    for (let i = 0; i < 24; i++) drawCard(r3, 'back', createPose({ x: i, turn: Math.PI }), draw);
    expect(r3.stats()).toMatchObject({ drawCalls: 1, instances: 24 });
    // The board: 24 points around it. Few enough for a whole pack.
    expect(r3.stats().triangles / 24).toBeLessThan(220);
    expect(r3.depth).toBe(0);
  });

  it('has its face up at rest, and its back once turned over', () => {
    const r3 = createRecordingRenderer3D();
    const heightOf = (turn: number) => {
      r3.begin(camera, LOOK);
      drawCard(r3, 'back', createPose({ turn }), draw);
      return r3.shapes('box')[0].position[1];
    };
    expect(heightOf(0)).toBeLessThan(-SHAPE.thickness / 2);
    expect(heightOf(Math.PI)).toBeGreaterThan(SHAPE.thickness / 2);
  });

  it('raises its far edge when it tilts', () => {
    const far = cornersOf(createPose({ tilt: 0.4 })).filter(([, , z]) => z < 0);
    expect(Math.min(...far.map(([, y]) => y))).toBeGreaterThan(0);
  });

  it('puts a mark around a card, on the table', () => {
    const r3 = createRecordingRenderer3D();
    r3.begin(camera, LOOK);
    drawMark(r3, SHAPE, createPose({ x: 2, z: 1 }), 0.1, 0.04, INK);
    const [mark] = r3.shapes('mesh');
    expect(mark.position[0]).toBeCloseTo(2);
    expect(mark.position[1]).toBeCloseTo(0.02);
  });

  it('has round corners inside its size', () => {
    const points = rounded(2, 3, 0.25);
    expect(Math.max(...points.map(([x]) => x))).toBeCloseTo(1);
    expect(Math.min(...points.map(([, y]) => y))).toBeCloseTo(-1.5);
    expect(points.every(([x, y]) => Math.hypot(x, y) < Math.hypot(1, 1.5) - 0.09)).toBe(true);
    expect(rounded(2, 3, 0)).toHaveLength(4);
  });
});

describe('cast', () => {
  it('draws the shadows again when a card moves, changes or leaves, and only then', () => {
    const cast = createCast(LOOK);
    const poses = [createPose(), createPose({ x: 3 })];
    const frame = (names: readonly string[]) => {
      names.forEach((name, i) => cast.add(name, poses[i]));
      cast.end();
      return (cast.look as { shadows: number }).shadows;
    };
    const first = frame(['back', 'back']);
    expect(frame(['back', 'back'])).toBe(first);
    poses[1].tilt = 1e-4;
    expect(frame(['back', 'back'])).toBe(first + 1);
    expect(frame(['back', 'face'])).toBe(first + 2);
    expect(frame(['back'])).toBe(first + 3);
    expect(frame(['back'])).toBe(first + 3);
  });

  it('draws the shadows again when a table is set anew, even if nothing moves on it', () => {
    const shown = (z: number) => {
      const cast = createCast(LOOK);
      cast.add('back', createPose({ z }));
      cast.end();
      return (cast.look as { shadows: number }).shadows;
    };
    expect(shown(1)).not.toBe(shown(0));
  });
});

describe('motion', () => {
  const rest = createPose({ y: SHAPE.thickness / 2, turn: Math.PI });
  const open = createPose({ x: 0.4, y: 1, z: -0.2, tilt: 0.5, wide: 1.2, long: 1.2 });

  it('never goes through the table, whatever the way', () => {
    const motion = createMotion(SHAPE, rest);
    const flat = createPose({ y: SHAPE.thickness / 2 });
    motion.go({ to: flat, time: 0.4, ease: 'soft' }, { to: open, time: 0.3 }, { to: { ...rest, spin: 2 * Math.PI }, time: 0.5, ease: 'land' });
    for (let i = 0; i < 90; i++) {
      motion.update(1 / 60);
      expect(Math.min(...cornersOf(motion.pose).map(([, y]) => y))).toBeGreaterThan(-1e-9);
    }
    expect(motion.busy).toBe(false);
    expect(floorOf(SHAPE, createPose({ turn: Math.PI / 2 }))).toBeCloseTo(SHAPE.width / 2);
  });

  it('arrives exactly, says when a part ends, and rests', () => {
    const motion = createMotion(SHAPE, rest);
    motion.go({ to: open, time: 0.2, after: 0.1, arc: 0.5 });
    motion.then({ to: rest, time: 0.1 });
    expect(motion.update(0.1)).toBe(false);
    expect(motion.pose).toEqual(rest);
    expect(motion.update(0.21)).toBe(true);
    expect(motion.busy).toBe(true);
    expect(motion.update(1)).toBe(true);
    expect(motion.busy).toBe(false);
    expect(motion.pose).toEqual(rest);
    expect(motion.update(1)).toBe(false);
  });

  it('is taken over in the air without a jump', () => {
    const motion = createMotion(SHAPE, rest);
    motion.go({ to: open, time: 0.4 });
    motion.update(0.15);
    const before = { ...motion.pose };
    motion.go({ to: rest, time: 0.4 });
    motion.update(1e-6);
    expect(motion.pose.y).toBeCloseTo(before.y, 3);
    expect(motion.pose.turn).toBeCloseTo(before.turn, 3);
    motion.settle();
    expect(motion.pose).toEqual(rest);
    expect(motion.busy).toBe(false);
  });
});

describe('cardAt', () => {
  const at: MutableVec3 = [0, 0, 0];
  const poses = [
    createPose({ x: -2, z: 1, y: 0.07, turn: Math.PI }),
    createPose({ x: 0.5, z: 1, y: 0.07, spin: 0.1 }),
    createPose({ x: 0.6, z: 0.6, y: 1.2, tilt: 0.5, spin: 0.7, wide: 1.2, long: 1.2 }),
  ];
  const pick = (x: number, y: number) => cardAt(camera, SHAPE, poses.length, (i) => poses[i], x, y);

  it.each(poses.map((pose, index) => ({ pose, index })).filter(({ index }) => index !== 1))('finds card $index by its middle', ({ pose, index }) => {
    project(camera, pose.x, pose.y, pose.z, at);
    expect(pick(at[0], at[1])).toBe(index);
  });

  it('takes the nearest to the eye, and the one behind where it shows', () => {
    project(camera, 0.5, 0.07, 1, at);
    expect(pick(at[0], at[1])).toBe(2);
    project(camera, -0.2, 0.07, 2, at);
    expect(pick(at[0], at[1])).toBe(1);
  });

  it('finds nothing on the table', () => {
    project(camera, 3.5, 0, -4, at);
    expect(pick(at[0], at[1])).toBe(-1);
  });
});

describe('print', () => {
  // From outlines.mjs, Gabarito 700: a letter with a hole.
  const letters: Letters = { e: 'UA:;;6=2@.D-I,O-V.[2`6c;eAfFeKcP`S[TUUPUNUL7L:F=DADGEKITEP@L=G; 7UJUHYE[A]=[:Y' };
  const theme = { ink: INK };
  const printed = (draw: (pen: Print<typeof theme>) => void) => {
    const r3 = createRecordingRenderer3D();
    r3.begin(camera, LOOK);
    print(r3, theme, letters, 100, 1.8, draw);
    return r3.shapes('mesh');
  };

  it('reads the outlines: the letter, then its hole', () => {
    const { advance, contours } = readGlyph(letters.e);
    expect(advance).toBeGreaterThan(0.4);
    expect(contours.map(({ hole }) => hole)).toEqual([false, true]);
    const ys = contours[0].points.map(([, y]) => y);
    expect(Math.min(...ys)).toBeCloseTo(0, 1);
    expect(Math.max(...ys)).toBeCloseTo(0.51, 1);
  });

  it('takes one mesh for each colour, at the size of the card', () => {
    const shapes = printed((pen) => {
      pen.circle(0, 0, 50, INK);
      pen.rect(-10, -10, 20, 20, PAPER, { radius: 4 });
      pen.rect(-50, -65, 100, 130, INK, { radius: 8, stroke: 3 });
      pen.line(-20, 0, 20, 0, 4, PAPER);
      pen.poly([0, 0, 0, 10, 10, 10], PAPER);
    });
    expect(shapes).toHaveLength(2);
    const [ink] = shapes.filter(({ color }) => color === INK || color.every((value, i) => Math.abs(value - INK[i]) < 1e-6));
    expect(ink.size[0]).toBeCloseTo(1.8);
    expect(ink.size[2]).toBeCloseTo(2.34);
  });

  it('lays what is drawn later above what it covers, and only there', () => {
    const heights = (second: number) => printed((pen) => {
      pen.circle(-30, 0, 10, INK);
      pen.circle(second, 0, 5, PAPER);
    }).map(({ position }) => position[1]);
    const [below, above] = heights(-30);
    expect(above).toBeGreaterThan(below);
    const [one, other] = heights(30);
    expect(other).toBeCloseTo(one);
  });

  it.each(Object.entries({ ...NAMES, ...RANKS }))('cuts %s in triangles that leave its holes empty', (_, text) => {
    const area = (points: readonly (readonly [number, number])[]) => Math.abs(points.reduce((sum, [x, y], i) => {
      const [nextX, nextY] = points[(i + 1) % points.length];
      return sum + (x * nextY - nextX * y) / 2;
    }, 0));
    const { contours } = readGlyph(text);
    const [{ mesh: { vertices, indices, size } }] = prints(null, { x: text }, 1, 1, (pen) => pen.word('x', 0, 0, 1, INK));
    let covered = 0;
    for (let i = 0; i < indices.length; i += 3) {
      covered += area([0, 1, 2].map((k): [number, number] => [vertices[indices[i + k] * 6] * size[0], vertices[indices[i + k] * 6 + 2] * size[2]]));
    }
    expect(covered).toBeCloseTo(contours.reduce((sum, { points, hole }) => sum + (hole ? -1 : 1) * area(points), 0), 2);
  });

  it('looks up, whatever the way of the outline', () => {
    const r3 = createRecordingRenderer3D();
    r3.begin(camera, LOOK);
    const meshes: { vertices: Float32Array; indices: Uint16Array }[] = [];
    r3.mesh = (mesh) => { meshes.push(mesh); };
    print(r3, theme, letters, 100, 1.8, (pen) => {
      pen.poly([0, 0, 10, 0, 10, 10], INK);
      pen.poly([20, 0, 30, 10, 30, 0], INK);
      pen.circle(-20, 0, 8, INK, { stroke: 2 });
      pen.word('ee', 0, 40, 16, INK);
    });
    for (const { vertices, indices } of meshes) {
      for (let i = 0; i < indices.length; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => vertices.subarray(indices[i + k] * 6, indices[i + k] * 6 + 3));
        expect((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])).toBeGreaterThan(0);
      }
    }
  });

  it('centres a word, and refuses a letter without an outline', () => {
    const [ink] = printed((pen) => {
      expect(pen.measure('ee', 20)).toBeCloseTo(2 * pen.measure('e', 20));
      pen.word('ee', 0, 0, 20, INK);
    });
    expect(Math.abs(ink.position[0])).toBeLessThan(0.03);
    expect(Math.abs(ink.position[2])).toBeLessThan(0.03);
    expect(() => printed((pen) => pen.word('z', 0, 0, 20, INK))).toThrow('no outline for z');
  });
});
