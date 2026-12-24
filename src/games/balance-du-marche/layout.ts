/** Where everything is, in logical units, the same in both views: upright, then on the whole stage of a screen held flat. */
import type { GameShape, Rect } from '../../core/contract';
import { MOST, type Side } from './rules';

export const VIEW = { width: 336, height: 506 };
export const WIDE = 540;
/** A thing of the stall, a tag, a pan, a button, or a number of the pad: "f0", "w2", "t1", "n14". */
export type Target = Side | `${'f' | 'w' | 't' | 'n'}${number}` | 'clear' | 'hint' | 'close';

export interface Layout {
  readonly shape: GameShape;
  /** Of the beam, which is level at this height; its pans hang from both ends. */
  readonly beam: { readonly x: number; readonly y: number; readonly half: number };
  /** Top of a level pan, how far it goes up and down, its half width, and the size of a thing on it. */
  readonly pan: number;
  readonly sway: number;
  readonly halfPan: number;
  readonly thing: number;
  readonly slate: Rect;
  readonly foot: number;
  /** The front edge of the stall. */
  readonly shelf: number;
  readonly targets: ReadonlyMap<Target, Rect>;
  /** The pad of numbers, that takes the place of the stall, and where it shows the fruit. */
  readonly pad: ReadonlyMap<Target, Rect>;
  readonly padFruit: Rect;
  readonly field: readonly number[];
}

export const UPRIGHT: GameShape = { ...VIEW, wide: false, over: { left: 0, right: 0 } };

const row = (letter: 'f' | 'w' | 't', count: number, middle: number, y: number, cell: number, height: number): [Target, Rect][] =>
  Array.from({ length: count }, (_, i) => [`${letter}${i}`, { x: middle + (i - count / 2) * cell + 2, y, width: cell - 4, height }]);

export function layoutOf(shape: GameShape, fruits: number, weights: number): Layout {
  const { width, height, wide, over } = shape;
  const pad = new Map<Target, Rect>();
  if (!wide) {
    const targets = new Map<Target, Rect>([
      ['left', { x: 6, y: 4, width: 159, height: 196 }], ['right', { x: 171, y: 4, width: 159, height: 196 }],
      ...row('f', fruits, 168, 268, 80, 64), ...row('t', fruits, 168, 334, 80, 48), ...row('w', weights, 168, 388, 80, 60),
      ['clear', { x: 6, y: 454, width: 159, height: 48 }], ['hint', { x: 171, y: 454, width: 159, height: 48 }],
    ]);
    for (let n = 1; n <= MOST; n++) pad.set(`n${n}`, { x: 60 + ((n - 1) % 5) * 54.5, y: 270 + Math.floor((n - 1) / 5) * 58, width: 50, height: 54 });
    pad.set('close', { x: 5, y: 444, width: 50, height: 54 });
    return {
      shape, targets, pad, padFruit: { x: 5, y: 270, width: 50, height: 60 }, beam: { x: 168, y: 34, half: 84 }, pan: 168, sway: 20, halfPan: 73, thing: 36, foot: 200, shelf: 334,
      slate: { x: 6, y: 208, width: 324, height: 54 }, field: [0, 0, width, 0, width, height, 0, height],
    };
  }
  // The message is at the left above, the buttons of the page at the right: the scales stand between them, and the stall takes the whole foot.
  const sides = Math.max(104, Math.min(150, width * 0.145));
  const cell = Math.min(86, (width - 24 - 2 * sides) / Math.max(7, fruits + weights));
  const tall = Math.min(cell, 78);
  const top = height - 2 * tall - 10;
  const from = Math.min(width * 0.3, over.left * 1.4);
  const to = width - Math.min(width * 0.12, over.right * 0.5);
  const half = Math.min((to - from) / 2, 330);
  const x = (from + to) / 2;
  const slate = { x: x - Math.min(half, 200), y: top - 66, width: 2 * Math.min(half, 200), height: 58 };
  const foot = slate.y - 6;
  const middle = width / 2;
  const fruitsAt = middle - (weights * cell) / 2 - 6;
  const targets = new Map<Target, Rect>([
    ['left', { x: x - half, y: 6, width: half - 3, height: foot - 6 }], ['right', { x: x + 3, y: 6, width: half - 3, height: foot - 6 }],
    ...row('f', fruits, fruitsAt, top, cell, tall), ...row('t', fruits, fruitsAt, top + tall + 4, cell, tall - 4),
    ...row('w', weights, middle + (fruits * cell) / 2 + 6, top + tall * 0.5, cell, tall),
    ['clear', { x: 8, y: height - tall - 8, width: sides - 8, height: tall }], ['hint', { x: width - sides, y: height - tall - 8, width: sides - 8, height: tall }],
  ]);
  const key = Math.min(88, (width - 16) / 11);
  const left = middle - (key * 11) / 2;
  for (let n = 1; n <= MOST; n++) pad.set(`n${n}`, { x: left + (((n - 1) % 10) + 1) * key + 2, y: top + Math.floor((n - 1) / 10) * (tall + 4), width: key - 4, height: tall });
  pad.set('close', { x: left + 2, y: top + tall + 4, width: key - 4, height: tall });
  const thing = Math.min(56, half / 5.2);
  return {
    shape, targets, pad, padFruit: { x: left + 2, y: top, width: key - 4, height: tall }, beam: { x, y: 46, half: half * 0.54 }, pan: foot - 44, sway: 30, halfPan: half * 0.44, thing, foot, shelf: top + tall, slate,
    field: [x - half, 6, x + half, 6, width - sides, height - 4, sides, height - 4],
  };
}

const inside = ({ x, y, width, height }: Rect, px: number, py: number, more = 0) => px >= x - more && px < x + width + more && py >= y - more && py < y + height + more;
/** `open`: the pad of numbers is there, and only it is touched. */
export function targetAt({ targets, pad }: Layout, open: boolean, x: number, y: number): Target | null {
  for (const [name, rect] of open ? pad : targets) if (inside(rect, x, y, 2)) return name;
  return null;
}

/** The nearest target this way for the keyboard, or the same one. */
export function wayFrom(rects: ReadonlyMap<Target, Rect>, from: Target, way: 'up' | 'down' | 'left' | 'right'): Target {
  const start = rects.get(from);
  if (!start) return rects.keys().next().value!;
  const flat = way === 'left' || way === 'right';
  const sign = way === 'left' || way === 'up' ? -1 : 1;
  const middle = ({ x, y, width, height }: Rect) => [x + width / 2, y + height / 2];
  const [sx, sy] = middle(start);
  let best = from;
  let least = Infinity;
  for (const [name, rect] of rects) {
    const [x, y] = middle(rect);
    const along = (flat ? x - sx : y - sy) * sign;
    const aside = Math.abs(flat ? y - sy : x - sx);
    if (name !== from && along > 8 && along + aside * 2.2 < least) [best, least] = [name, along + aside * 2.2];
  }
  return best;
}

/** Middle of the foot of each thing on a pan, from the middle of the pan: three at the front, two on them. */
export const placeOn = (i: number, count: number, thing: number): { x: number; y: number } =>
  (i < 3 ? { x: (i - (Math.min(3, count) - 1) / 2) * thing * 1.06, y: 0 } : { x: (i - 3 - (count - 4) / 2) * thing * 1.06, y: thing * 0.98 });
