import { describe, expect, it } from 'vitest';
import { project } from '../picking';
import { createRecordingRenderer3D } from '../testing';
import type { MutableVec3 } from '../types';
import {
  type BoardCamera, type BoardSize, columnX, createBoardCamera, drawBoard, drawCorners, drawDot, drawFrame, drawRing, nearSide, pickSquare,
  projectBadge, pushPiece, rowZ, squareUnits,
} from './board';

const VIEW = { width: 328, height: 428 };
const AREA = { x: 0, y: 44, width: 328, height: 334 };
const CHESS = { columns: 8, rows: 8 };
/** The boards of the next games as well: Dames, and a wide one. */
const SIZES: BoardSize[] = [CHESS, { columns: 10, rows: 10 }, { columns: 7, rows: 6 }];

const centre = (camera: BoardCamera, size: BoardSize, square: number, height = 0): MutableVec3 => {
  const out: MutableVec3 = [0, 0, 0];
  expect(project(camera, columnX(size, square % size.columns), height, rowZ(size, Math.floor(square / size.columns)), out)).toBe(true);
  return out;
};
const any = { reach: 22, isUseful: () => true };

describe('board camera', () => {
  it.each(SIZES)('shows the whole board in its area, from both sides: %o', (size) => {
    for (const back of [false, true]) {
      const camera = createBoardCamera(VIEW, size, AREA, back);
      const [x, z] = [size.columns / 2, size.rows / 2];
      const out: MutableVec3 = [0, 0, 0];
      for (const corner of [[-x, -z], [x, -z], [-x, z], [x, z]]) expect(project(camera, corner[0], 0, corner[1], out)).toBe(true);
      // Column 0 is on the left for the front player and on the right for the other.
      const [first, last] = [centre(camera, size, 0), centre(camera, size, size.columns * size.rows - 1)];
      expect(first[0] < last[0]).toBe(!back);
      expect(first[1] < last[1]).toBe(!back);
    }
  });

  it('gives nearly the whole width to the squares', () => {
    const camera = createBoardCamera(VIEW, CHESS, AREA);
    expect(squareUnits(camera) * 8).toBeGreaterThan(0.97 * VIEW.width);
    expect(centre(camera, CHESS, 1)[0] - centre(camera, CHESS, 0)[0]).toBeCloseTo(squareUnits(camera), 3);
  });

  it('turns to the other player, gliding or at once', () => {
    const camera = createBoardCamera(VIEW, CHESS, AREA);
    camera.face(true, 1 / 60);
    expect(camera.isTurning()).toBe(true);
    let steps = 1;
    while (camera.isTurning()) {
      camera.face(true, 1 / 60);
      if (steps++ > 120) throw new Error('endless turn');
    }
    const goal = createBoardCamera(VIEW, CHESS, AREA, true);
    expect(camera.views[0].view).toEqual(goal.views[0].view);
    camera.face(false);
    expect(camera.views[0].view).toEqual(createBoardCamera(VIEW, CHESS, AREA).views[0].view);
  });
});

describe('touch', () => {
  it.each(SIZES)('finds every square, at rest and while the board turns: %o', (size) => {
    const camera = createBoardCamera(VIEW, size, AREA);
    for (let turn = 0; turn < 20; turn++) {
      for (let square = 0; square < size.columns * size.rows; square++) {
        const [x, y] = centre(camera, size, square);
        expect(pickSquare(camera, size, x, y, any)).toBe(square);
        // The tallest pieces everywhere: each one hides the edge of a square behind it, never its centre.
        expect([turn, pickSquare(camera, size, x, y, { ...any, heightAt: () => 1.2 })]).toEqual([turn, square]);
      }
      camera.face(true, 1 / 60);
    }
    expect(pickSquare(camera, size, -5, 10, any)).toBe(-1);
  });

  it('gives the head of a piece to its own square, and the rest of the square behind to itself', () => {
    const camera = createBoardCamera(VIEW, CHESS, AREA);
    const [front, behind] = [36, 28];
    const heightAt = (square: number) => (square === front ? 1.18 : 0);
    const [x, y] = centre(camera, CHESS, front, 1.1);
    expect(pickSquare(camera, CHESS, x, y, any)).toBe(behind); // the ground, seen through the piece
    expect(pickSquare(camera, CHESS, x, y, { ...any, heightAt })).toBe(front);
    // Up to the top, over the whole width of a head.
    const [topX, topY] = centre(camera, CHESS, front, 1.17);
    for (const side of [-0.19, 0, 0.19]) {
      expect(pickSquare(camera, CHESS, topX + squareUnits(camera) * side, topY, { ...any, heightAt })).toBe(front);
    }
    expect(pickSquare(camera, CHESS, x + squareUnits(camera) * 0.3, y, { ...any, heightAt })).toBe(behind);
    // A piece of no use now does not get in the way of a square that has one.
    expect(pickSquare(camera, CHESS, x, y, { ...any, heightAt, isUseful: (square) => square === behind })).toBe(behind);
  });

  it('answers around a useful square, up to the reach', () => {
    const camera = createBoardCamera(VIEW, CHESS, AREA);
    const only = { reach: 22, isUseful: (square: number) => square === 27 };
    const [x, y] = centre(camera, CHESS, 27);
    for (const [dx, dy] of [[21, 0], [-21, 0], [0, 21], [0, -21]]) expect(pickSquare(camera, CHESS, x + dx, y + dy, only)).toBe(27);
    expect(pickSquare(camera, CHESS, x, y - 24, only)).toBe(19);
  });
});

describe('over the scene', () => {
  it('keeps a badge over its square, far and on the right, at every moment of a turn', () => {
    const camera = createBoardCamera(VIEW, CHESS, AREA);
    const badge: MutableVec3 = [0, 0, 0];
    const sides = new Set<number>();
    for (let turn = 0; turn < 60; turn++) {
      sides.add(nearSide(camera));
      const units = squareUnits(camera);
      for (const square of [0, 7, 27, 56, 63]) {
        expect(projectBadge(camera, CHESS, square, badge)).toBe(true);
        const [x, y] = centre(camera, CHESS, square, 0.05);
        expect((badge[0] - x) / units).toBeCloseTo(0.34, 2);
        expect((y - badge[1]) / units).toBeCloseTo(0.34 * Math.sin((55 * Math.PI) / 180), 2);
      }
      camera.face(true, 1 / 60);
    }
    expect([...sides]).toEqual([1, -1]);
  });
});

describe('drawing', () => {
  const color = [1, 0, 0, 1] as const;

  it('puts every mark inside its square, on the board', () => {
    const camera = createBoardCamera(VIEW, CHESS, AREA);
    const marks = {
      dot: (r3) => drawDot(r3, 0, 0, color, color),
      ring: (r3) => drawRing(r3, 0, 0, 0.42, 0.1, 0.05, color),
      frame: (r3) => drawFrame(r3, 0, 0, 0.08, 0.05, color),
      corners: (r3) => drawCorners(r3, 0, 0, color),
    } satisfies Record<string, (r3: ReturnType<typeof createRecordingRenderer3D>) => void>;
    const outlines = Object.values(marks).map((mark) => {
      const r3 = createRecordingRenderer3D(VIEW);
      r3.record({ render3d() { r3.begin(camera); mark(r3); } });
      for (const { position } of r3.shapes()) expect(Math.max(Math.abs(position[0]), Math.abs(position[2]))).toBeLessThanOrEqual(0.5);
      return JSON.stringify(r3.shapes().map(({ shape, size }) => [shape, size]));
    });
    expect(new Set(outlines).size).toBe(outlines.length); // no two marks differ by colour alone
  });

  it('draws each square once, and lays a fallen piece on its square', () => {
    const camera = createBoardCamera(VIEW, CHESS, AREA);
    const r3 = createRecordingRenderer3D(VIEW);
    r3.record({
      render3d() {
        r3.begin(camera);
        const asked: number[] = [];
        drawBoard(r3, CHESS, color, (square) => { asked.push(square); return color; });
        expect(asked).toEqual(Array.from({ length: 64 }, (_, square) => square));
        pushPiece(r3, CHESS, { piece: 1, square: 0, column: 3.5, row: 3.5, lift: 0, scale: 1, fall: 1, yaw: 0, flip: 0 }, 1, 0.3);
        r3.sphere(0, 0.45, 0, 0.1, color); // its middle
        r3.pop();
      },
    });
    const [{ position, up }] = r3.shapes('sphere');
    expect(Math.hypot(position[0], position[2])).toBeLessThan(0.1);
    expect(position[1]).toBeGreaterThan(0.2);
    expect(up[1]).toBeLessThan(0.2);
  });

  it('turns a piece to face a direction, and over on its middle', () => {
    const camera = createBoardCamera(VIEW, CHESS, AREA);
    /** A point in front of a disc 0.2 high, and the way up of the disc. */
    const pose = (turn: { yaw?: number; flip?: number }) => {
      const r3 = createRecordingRenderer3D(VIEW);
      r3.record({
        render3d() {
          r3.begin(camera);
          pushPiece(r3, CHESS, { piece: 1, square: 0, column: 3.5, row: 3.5, lift: 0, scale: 1, fall: 0, yaw: 0, flip: 0, ...turn }, 0.2, 0.3);
          r3.sphere(0, 0.1, 0.3, 0.1, color);
          r3.pop();
        },
      });
      const [{ position, up }] = r3.shapes('sphere');
      return { position: position.map((value) => Math.round(value * 100) / 100 + 0), up: Math.round(up[1] * 100) / 100 };
    };
    expect(pose({})).toEqual({ position: [0, 0.1, 0.3], up: 1 });
    expect(pose({ yaw: Math.PI / 2 })).toEqual({ position: [0.3, 0.1, 0], up: 1 });
    expect(pose({ flip: Math.PI })).toEqual({ position: [0, 0.1, -0.3], up: -1 });
  });
});
