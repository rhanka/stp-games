import { describe, expect, it } from 'vitest';
import { project } from '../picking';
import { createSolid } from '../solid';
import { createRecordingRenderer3D } from '../testing';
import type { MutableVec3 } from '../types';
import {
  type BoardCamera, type BoardPieces, type BoardSize, columnX, createBoardCamera, createSeatedCamera, drawBoard, drawCorners, drawDot,
  drawFrame, drawRing, drawTable, findOpenSpot, nearSide, pickSquare, projectBadge, pushPiece, rowZ,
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
/** Width of a square on the screen. */
const squareUnits = (camera: BoardCamera, size: BoardSize, square: number) => {
  const [column, row] = [square % size.columns, Math.floor(square / size.columns)];
  const [left, right]: MutableVec3[] = [[0, 0, 0], [0, 0, 0]];
  project(camera, columnX(size, column) - 0.5, 0, rowZ(size, row), left);
  project(camera, columnX(size, column) + 0.5, 0, rowZ(size, row), right);
  return Math.hypot(right[0] - left[0], right[1] - left[1]);
};
const FIT = { x: 0, y: 40, width: 328, height: 336 };
const cameras = [
  { name: 'high', create: (size: BoardSize, back?: boolean) => createBoardCamera(VIEW, size, AREA, back) },
  { name: 'seated', create: (size: BoardSize, back?: boolean) => createSeatedCamera(VIEW, size, { fit: FIT, back }) },
];
const any = { reach: 22, isUseful: () => true };
/** Round posts on a wide foot, as tall as `heightAt` tells, 0 for none. */
const posts = (heightAt: (square: number) => number): BoardPieces => {
  const made = new Map([0.88, 1.42].map((height) => [height, createSolid((r3) => {
    r3.cylinder(0, height / 2, 0, 0.14, height, [1, 1, 1, 1]);
    r3.cylinder(0, 0.07, 0, 0.3, 0.14, [1, 1, 1, 1]);
  })]));
  return { solidAt: (square) => made.get(heightAt(square)) ?? null };
};

describe.each(cameras)('$name camera', ({ create }) => {
  it.each(SIZES)('shows the whole board in its area, from both sides: %o', (size) => {
    for (const back of [false, true]) {
      const camera = create(size, back);
      const [x, z] = [size.columns / 2, size.rows / 2];
      const out: MutableVec3 = [0, 0, 0];
      for (const corner of [[-x, -z], [x, -z], [-x, z], [x, z]]) {
        expect(project(camera, corner[0], 0, corner[1], out)).toBe(true);
        // The head of the tallest piece on the square of the corner.
        expect(project(camera, corner[0] - 0.4 * Math.sign(corner[0]), 1.4, corner[1] - 0.5 * Math.sign(corner[1]), out)).toBe(true);
      }
      // Column 0 is on the left for the front player and on the right for the other.
      const [first, last] = [centre(camera, size, 0), centre(camera, size, size.columns * size.rows - 1)];
      expect(first[0] < last[0]).toBe(!back);
      expect(first[1] < last[1]).toBe(!back);
    }
  });

  it('turns to the other player, gliding or at once', () => {
    const camera = create(CHESS);
    camera.face(true, 1 / 60);
    expect(camera.isTurning()).toBe(true);
    let steps = 1;
    while (camera.isTurning()) {
      camera.face(true, 1 / 60);
      if (steps++ > 120) throw new Error('endless turn');
    }
    expect(camera.views[0].view).toEqual(create(CHESS, true).views[0].view);
    camera.face(false);
    expect(camera.views[0].view).toEqual(create(CHESS).views[0].view);
  });
});

describe('high camera', () => {
  it('gives nearly the whole width to the squares, all of one size', () => {
    const camera = createBoardCamera(VIEW, CHESS, AREA);
    for (const square of [0, 27, 63]) expect(squareUnits(camera, CHESS, square) * 8).toBeCloseTo(squareUnits(camera, CHESS, 0) * 8, 3);
    expect(squareUnits(camera, CHESS, 0) * 8).toBeGreaterThan(0.97 * VIEW.width);
  });
});

describe('seated camera', () => {
  it.each(SIZES)('fills the width with a board that converges, inside its area: %o', (size) => {
    for (const back of [false, true]) {
      const camera = createSeatedCamera(VIEW, size, { fit: FIT, back });
      const out: MutableVec3 = [0, 0, 0];
      const [x, z] = [size.columns / 2 + camera.rim, (size.rows / 2 + camera.rim) * (back ? -1 : 1)];
      const edge = (row: number) => {
        const ends = [-x, x].map((column) => { project(camera, column, 0, row, out); return out[0]; });
        return Math.abs(ends[1] - ends[0]);
      };
      const ratio = edge(-z) / edge(z);
      expect(ratio).toBeLessThan(0.8);
      expect(ratio).toBeGreaterThan(size === CHESS ? 0.7 : 0.65);
      expect(edge(z)).toBeLessThanOrEqual(FIT.width + 1e-3);
      if (size.rows <= size.columns) expect(edge(z)).toBeGreaterThan(0.97 * FIT.width);
      project(camera, 0, 1.42, -z, out);
      expect(out[1]).toBeGreaterThanOrEqual(FIT.y - 0.01);
      project(camera, 0, -0.42, z, out); // the foot of the front of the board: its thickness shows
      expect(out[1]).toBeLessThanOrEqual(FIT.y + FIT.height + 0.01);
      const foot = out[1];
      project(camera, 0, 0, z, out);
      expect(foot - out[1]).toBeGreaterThan(size === CHESS ? 6 : 5); // smaller squares, thinner board
    }
  });

  it('comes down from high above in less than a second, and at once without a clock', () => {
    const camera = createSeatedCamera(VIEW, CHESS, { fit: FIT, arrives: true });
    const seat = createSeatedCamera(VIEW, CHESS, { fit: FIT }).views[0].view;
    /** The sine of the height of the eye above the horizon. */
    const height = () => camera.views[0].view[6];
    expect(height()).toBeGreaterThan(0.95);
    let steps = 0;
    for (let last = height(); camera.views[0].view.some((value, i) => value !== seat[i]); steps++) {
      camera.face(false, 1 / 60);
      expect(height()).toBeLessThanOrEqual(last);
      last = height();
      if (steps > 60) throw new Error('longer than a second');
    }
    expect(steps).toBeGreaterThan(20);
    const calm = createSeatedCamera(VIEW, CHESS, { fit: FIT, arrives: true });
    calm.face(false);
    expect(calm.views[0].view).toEqual(seat);
  });
});

describe.each(cameras)('touch, $name', ({ create }) => {
  it.each(SIZES)('finds every square and the head of every piece, at rest and while the board turns: %o', (size) => {
    const camera = create(size);
    // A small piece in a crowd of the tallest ones.
    const crowds = Array.from({ length: size.columns * size.rows }, (_, square) => posts((other) => (other === square ? 0.88 : 1.42)));
    for (let turn = 0; turn < 20; turn++) {
      for (let square = 0; square < size.columns * size.rows; square++) {
        const [x, y] = centre(camera, size, square);
        expect(pickSquare(camera, size, x, y, any)).toBe(square);
        const pieces = crowds[square];
        const [headX, headY] = centre(camera, size, square, 0.75);
        expect([turn, pickSquare(camera, size, headX, headY, { ...any, pieces })]).toEqual([turn, square]);
      }
      camera.face(true, 1 / 60);
    }
    expect(pickSquare(camera, size, -5, 10, any)).toBe(-1);
  });

  it('gives the head of a piece to its own square, and the rest of the square behind to itself', () => {
    const camera = create(CHESS);
    const [front, behind] = [36, 28];
    const units = squareUnits(camera, CHESS, front);
    const pieces = posts((square) => (square === front ? 1.42 : 0));
    const [x, y] = centre(camera, CHESS, front, 1.35);
    expect(pickSquare(camera, CHESS, x, y, any)).toBe(behind); // the ground, seen through the piece
    expect(pickSquare(camera, CHESS, x, y, { ...any, pieces })).toBe(front);
    // Up to the top, over the whole width of a head.
    const [topX, topY] = centre(camera, CHESS, front, 1.41);
    for (const side of [-0.12, 0, 0.12]) expect(pickSquare(camera, CHESS, topX + units * side, topY, { ...any, pieces })).toBe(front);
    expect(pickSquare(camera, CHESS, x + units * 0.35, y, { ...any, pieces })).toBe(behind);
    // A piece of no use now does not get in the way of a square that has one.
    expect(pickSquare(camera, CHESS, x, y, { ...any, pieces, isUseful: (square) => square === behind })).toBe(behind);
    // A mark on the square behind goes where nothing hides it, and a touch there means that square.
    const spot: MutableVec3 = [0, 0, 0];
    for (const square of [behind, front - 9, front + 1]) {
      expect(findOpenSpot(camera, CHESS, square, pieces, spot)).toBe(true);
      const [column, row] = [spot[0] + 3.5, spot[2] + 3.5];
      expect(Math.max(Math.abs(column - (square % 8)), Math.abs(row - Math.floor(square / 8)))).toBeLessThan(0.31);
      project(camera, spot[0], 0, spot[2], spot);
      expect(pickSquare(camera, CHESS, spot[0], spot[1], { ...any, pieces })).toBe(square);
    }
  });

  it('answers around a useful square, up to the reach, and along the piece that stands on it', () => {
    const camera = create(CHESS);
    const only = { reach: 22, isUseful: (square: number) => square === 27 };
    const [x, y] = centre(camera, CHESS, 27);
    for (const [dx, dy] of [[21, 0], [-21, 0], [0, 21], [0, -21]]) expect(pickSquare(camera, CHESS, x + dx, y + dy, only)).toBe(27);
    expect(pickSquare(camera, CHESS, x, y - 24, only)).toBe(19);
    const [headX, headY] = centre(camera, CHESS, 27, 1.42);
    expect(pickSquare(camera, CHESS, headX + 15, headY - 4, only)).not.toBe(27);
    expect(pickSquare(camera, CHESS, headX + 15, headY - 4, { ...only, pieces: posts((square) => (square === 27 ? 1.42 : 0)) })).toBe(27);
  });
});

describe('over the scene', () => {
  it('keeps a badge over its square, far and on the right, at every moment of a turn', () => {
    const camera = createBoardCamera(VIEW, CHESS, AREA);
    const badge: MutableVec3 = [0, 0, 0];
    const sides = new Set<number>();
    for (let turn = 0; turn < 60; turn++) {
      sides.add(nearSide(camera));
      for (const square of [0, 7, 27, 56, 63]) {
        expect(projectBadge(camera, CHESS, square, badge)).toBe(true);
        const units = (camera.views[0].projection[0] * AREA.width) / 2; // the board shrinks a little while it turns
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

  it('throws the shadow of a piece away from the light, longer for a tall one, and apart from a lifted one', () => {
    const shadowOf = (height: number, lift: number) => {
      const r3 = createRecordingRenderer3D(VIEW);
      r3.record({
        render3d() {
          r3.begin(createSeatedCamera(VIEW, CHESS, { fit: FIT }));
          pushPiece(r3, CHESS, { piece: 1, square: 0, column: 3.5, row: 3.5, lift, scale: 1, fall: 0, yaw: 0, flip: 0 }, height, 0.3);
          r3.pop();
        },
      });
      const [{ position, size }] = r3.shapes('shadow');
      return { x: position[0], y: position[1], length: size[0], width: size[2] };
    };
    const [pawn, king, lifted] = [shadowOf(0.88, 0), shadowOf(1.42, 0), shadowOf(0.88, 1)];
    expect(pawn.length).toBeGreaterThan(pawn.width * 1.3);
    expect(king.length).toBeGreaterThan(pawn.length * 1.2);
    expect(lifted.x).toBeGreaterThan(pawn.x + 0.4);
    for (const { y } of [pawn, king, lifted]) expect(Math.abs(y)).toBeLessThan(0.01); // on the board
  });

  it('lays a table under the board, wider than the view, in front of the player who looks', () => {
    for (const back of [false, true]) {
      const camera = createSeatedCamera(VIEW, CHESS, { fit: FIT, back });
      const r3 = createRecordingRenderer3D(VIEW);
      r3.record({ render3d() { r3.begin(camera); drawTable(r3, camera, CHESS, { top: color, plank: color, side: color }); } });
      const [slab] = r3.shapes('roundedBox');
      expect(slab.position[1]).toBeLessThan(-0.4);
      expect(slab.position[2] * (back ? -1 : 1)).toBeLessThan(0); // most of it is behind the board
      const out: MutableVec3 = [0, 0, 0];
      const near = (CHESS.rows / 2) * (back ? -1 : 1);
      expect(project(camera, slab.size[0] / 2, -0.42, near, out)).toBe(false);
    }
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
