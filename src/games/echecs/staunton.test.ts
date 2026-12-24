import { expect, it } from 'vitest';
import { createSeatedCamera } from '../../gl3d/board/camera';
import { VERTEX_FLOATS } from '../../gl3d/geometry';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { carved, profile } from '../../gl3d/turning';
import { SEATED_AREA, VIEW } from './layout';
import { BISHOP, KING, KNIGHT, PAWN, QUEEN, ROOK, type Kind } from './rules';
import { FEET, HEIGHTS, drawPiece3D, solidOf } from './staunton';

const KINDS: readonly Kind[] = [PAWN, ROOK, KNIGHT, BISHOP, QUEEN, KING];
const record = (piece: number) => createRecordingRenderer3D(VIEW).record({
  render3d(r3) {
    r3.begin(createSeatedCamera(VIEW, { columns: 8, rows: 8 }, { fit: SEATED_AREA }));
    drawPiece3D(r3, piece);
  },
});

it('rises in the usual order, on feet that fit a square', () => {
  const heights = KINDS.map((kind) => HEIGHTS[kind]);
  expect([...heights].sort((a, b) => a - b)).toEqual(heights);
  for (const kind of KINDS) {
    expect(FEET[kind] * 2, String(kind)).toBeLessThan(0.7);
    expect(FEET[kind] * 2, String(kind)).toBeGreaterThan(0.45);
  }
  expect((2 * FEET[KING]) / HEIGHTS[KING]).toBeGreaterThan(0.4);
});

it('stands on the board and ends at its height, on its square alone', () => {
  for (const kind of KINDS) for (const side of [1, -1]) {
    let low = Infinity;
    for (const { position, size } of record(kind * side).shapes()) {
      low = Math.min(low, position[1] - size[1] / 2);
      expect(Math.hypot(position[0], position[2])).toBeLessThan(FEET[kind]);
    }
    expect(Math.abs(low), String(kind)).toBeLessThan(0.002);
    const { height, radius } = solidOf(kind * side);
    expect(radius).toBeLessThan(0.36);
    expect(Math.abs(height - HEIGHTS[kind]), `${kind}: ${height}`).toBeLessThan(0.02);
  }
});

it('costs no more than a board of thirty-two pieces can pay', () => {
  const [pawn, rook, knight, bishop, queen, king] = KINDS.map((kind) => record(kind).stats().triangles);
  expect(16 * pawn + 4 * (rook + knight + bishop) + 2 * (queen + king)).toBeLessThan(44_000);
});

it('gives a finger a volume for each piece', () => {
  for (const kind of KINDS) expect(solidOf(kind)).toBeDefined();
});

it('turns a curve through its points, and carves a body whose faces look outside', () => {
  const line = profile([[[0, 0], [0.3, 0]], [[0.3, 0], [0.2, 0.5], [0.3, 1]]]);
  expect(line).toHaveLength(9);
  expect(line[5]).toEqual([0.2, 0.5]);
  const { vertices, indices, size, centre } = carved([[-0.2, 0, 0.2, 0, 0.2], [-0.2, 0.5, 0.2, 0.5, 0.2], [-0.2, 1, 0.2, 1, 0.2]]);
  const at = (index: number) => [0, 1, 2].map((axis) => vertices[index * VERTEX_FLOATS + axis] * size[axis] + centre[axis]);
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [at(indices[i]), at(indices[i + 1]), at(indices[i + 2])];
    const [u, v] = [b.map((value, axis) => value - a[axis]), c.map((value, axis) => value - a[axis])];
    const out = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const middle = [0, 1, 2].map((axis) => (a[axis] + b[axis] + c[axis]) / 3 - [0, 0.5, 0][axis]);
    expect(out[0] * middle[0] + out[1] * middle[1] + out[2] * middle[2]).toBeGreaterThan(0);
    const normal = [3, 4, 5].map((axis) => vertices[indices[i] * VERTEX_FLOATS + axis]);
    expect(out[0] * normal[0] + out[1] * normal[1] + out[2] * normal[2]).toBeGreaterThan(0);
  }
});
