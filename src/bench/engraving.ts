/** Letters cut in metal. The strokes lie on the plate, and their two sides have the normals of a groove: the light catches one edge and leaves the other, as it does in a real one. */
import { soup } from '../gl3d/surfaces';
import type { Mesh } from '../gl3d/shapes';

/** Strokes on a grid 4 wide and 6 high, points as two digits: x then y. */
const STROKES: Readonly<Record<string, string>> = {
  0: '10 01 05 16 36 45 41 30 10', 1: '04 26 20,00 40', 2: '05 16 36 45 44 00 40', 3: '06 46 23 33 42 41 30 10 01', 4: '36 02 42,34 30',
  D: '00 06 26 45 41 20 00', U: '06 01 10 30 41 46',
  5: '46 06 04 34 43 41 30 00', 6: '36 16 04 01 10 30 41 42 33 03', 7: '06 46 10', 8: '13 04 05 16 36 45 44 33 13 02 01 10 30 41 42 33', 9: '43 13 04 05 16 36 45 42 30 10',
  A: '00 26 40,12 32', C: '45 36 16 05 01 10 30 41', E: '46 06 00 40,03 33', I: '26 20', K: '06 00,46 03 40', L: '06 00 40', M: '00 06 23 46 40', N: '00 06 40 46',
  O: '10 01 05 16 36 45 41 30 10', R: '00 06 36 45 44 33 03,23 40', S: '45 36 16 05 04 13 33 42 41 30 10 01', T: '06 46,26 20', V: '06 20 46', '-': '13 33', '.': '20 21',
};
const [WIDE, HIGH, NEXT] = [4, 6, 6];

/** Polylines in metres, from the middle of the text. */
export function linesOf(text: string, height: number): [number, number][][] {
  const unit = height / HIGH;
  const middle = ((text.length - 1) * NEXT + WIDE) / 2;
  return [...text].flatMap((letter, i) => (STROKES[letter] ?? '').split(',').filter(Boolean)
    .map((line) => line.split(' ').map((at): [number, number] => [(Number(at[0]) + i * NEXT - middle) * unit, (Number(at[1]) - HIGH / 2) * unit])));
}

/** Lines cut in a level face that looks along z, `width` across. */
export function groove(lines: readonly (readonly (readonly [number, number])[])[], width: number): Mesh {
  const points: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const side = width / 2;
  for (const line of lines) for (let i = 1; i < line.length; i++) {
    const [[ax, ay], [bx, by]] = [line[i - 1], line[i]];
    const length = Math.hypot(bx - ax, by - ay) || 1;
    const [x, y] = [(bx - ax) / length, (by - ay) / length];
    // A little longer at both ends: the strokes meet without a gap.
    const [fx, fy, tx, ty] = [ax - x * side * 0.8, ay - y * side * 0.8, bx + x * side * 0.8, by + y * side * 0.8];
    for (const way of [1, -1]) {
      const at = points.length / 3;
      const [nx, ny] = [-y * way * side, x * way * side];
      points.push(fx, fy, 0, tx, ty, 0, tx + nx, ty + ny, 0, fx + nx, fy + ny, 0);
      for (let k = 0; k < 4; k++) normals.push(y * way * 0.86, -x * way * 0.86, 0.51);
      indices.push(...(way > 0 ? [at, at + 1, at + 2, at, at + 2, at + 3] : [at, at + 2, at + 1, at, at + 3, at + 2]));
    }
  }
  return soup(points, normals, indices);
}

export const engraved = (text: string, height: number, width = height * 0.13): Mesh => groove(linesOf(text, height), width);

/** The face of a brushed plate, `w` and `h` half its sides: a little bowed, with a streak in each row. A flat one would reflect the same thing everywhere, as a card does. */
export function brushed(w: number, h: number, corner: number): Mesh {
  const [rows, columns] = [Math.round(h * 76), 8];
  const points: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const streak = (row: number, seed: number) => (Math.abs(Math.sin(row * 12.9898 + seed) * 43758.5453) % 1) - 0.5;
  for (let j = 0; j < rows; j++) for (const end of [0, 1]) {
    const y = -h + ((j + end) / rows) * 2 * h;
    const over = Math.max(0, Math.abs(y) - h + corner);
    const side = w - corner + Math.sqrt(corner * corner - over * over);
    for (let i = 0; i <= columns; i++) {
      const u = (i / columns) * 2 - 1;
      const at = points.push(u * side, y, 0) / 3 - 1;
      normals.push(u * 0.34 + streak(j, 1) * 0.06, (y / h) * 0.16 + streak(j, 5) * 0.08, 0.93);
      if (end && i) indices.push(at - columns - 2, at - columns - 1, at, at - columns - 2, at, at - 1);
    }
  }
  return soup(points, normals, indices);
}
