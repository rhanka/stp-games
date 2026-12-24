/** Reads what is written in a picture as an eye would, from its strokes: the tests hold it against the text of the scenario, in both languages. */
import type { DrawCall } from '../core/testing';
import type { Color } from '../gl/types';

/** Five columns and seven rows, as on a sign of small lamps. */
const SHAPES: Readonly<Record<string, string>> = {
  A: '..#.. .#.#. .#.#. #...# ##### #...# #...#',
  L: '#.... #.... #.... #.... #.... #.... #####',
  O: '.###. #...# #...# #...# #...# #...# .###.',
  S: '.#### #.... #.... .###. ....# ....# ####.',
  T: '##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..',
  U: '#...# #...# #...# #...# #...# #...# .###.',
  Y: '#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..',
  1: '...## ..### ####. #..## ...## ...## ...##',
};

type Region = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
type Stroke = Region & { near(x: number, y: number): boolean };
const box = (x1: number, y1: number, x2: number, y2: number) => ({ x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x1 - x2), height: Math.abs(y1 - y2) });

function strokeOf({ method, args }: DrawCall): Stroke | null {
  if (method === 'line') {
    const [x1, y1, x2, y2, width] = args;
    return { ...box(x1, y1, x2, y2), near: (x, y) => {
      const t = Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / ((x2 - x1) ** 2 + (y2 - y1) ** 2 || 1)));
      return Math.hypot(x - x1 - t * (x2 - x1), y - y1 - t * (y2 - y1)) <= width / 2;
    } };
  }
  if (method === 'circle' && args[4]?.stroke) {
    const [cx, cy, radius, , { stroke }] = args as [number, number, number, Color, { stroke: number }];
    return { ...box(cx - radius, cy - radius, cx + radius, cy + radius), near: (x, y) => Math.abs(Math.hypot(x - cx, y - cy) - radius) <= stroke / 2 };
  }
  return null;
}

/** One line of capitals, from left to right: the strokes of this colour in this part of the picture. `?` for a shape that is no letter. */
export function readLetters(calls: readonly DrawCall[], color: Color, { x, y, width, height }: Region): string {
  const strokes = calls.filter(({ args }) => args.some((one) => Array.isArray(one) && one.length === 4 && one.every((part, i) => part === color[i]))).flatMap((call) => strokeOf(call) ?? [])
    .filter((one) => one.x >= x && one.y >= y && one.x + one.width <= x + width && one.y + one.height <= y + height)
    .sort((a, b) => a.x - b.x);
  const glyphs: Stroke[][] = [];
  let end = -Infinity;
  for (const stroke of strokes) {
    if (stroke.x > end + 0.5) glyphs.push([]);
    glyphs.at(-1)!.push(stroke);
    end = Math.max(end, stroke.x + stroke.width);
  }
  return glyphs.map((parts) => {
    const [left, top] = [Math.min(...parts.map((one) => one.x)), Math.min(...parts.map((one) => one.y))];
    const [wide, high] = [Math.max(...parts.map((one) => one.x + one.width)) - left, Math.max(...parts.map((one) => one.y + one.height)) - top];
    if (wide < high / 5) return 'I';
    const inks = Array.from({ length: 35 }, (_, i) => {
      // The share of the cell that is inked, from nine points of it.
      const [column, row] = [i % 5, Math.floor(i / 5)];
      return Array.from({ length: 9 }, (__, k) => parts.some((one) => one.near(left + ((column + ((k % 3) - 1) / 3) / 4) * wide, top + ((row + (Math.floor(k / 3) - 1) / 3) / 6) * high))).filter(Boolean).length / 9;
    });
    const far = (shape: string) => [...shape.replaceAll(' ', '')].reduce((sum, mark, i) => sum + Math.abs((mark === '#' ? 1 : 0) - inks[i]), 0);
    const [best, next] = Object.entries(SHAPES).map(([letter, shape]) => ({ letter, away: far(shape) })).sort((a, b) => a.away - b.away);
    return best.away <= 12 && next.away - best.away > 1 ? best.letter : '?';
  }).join('');
}
