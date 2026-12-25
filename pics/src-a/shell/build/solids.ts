// Runs when the site is built: records the box that a game draws with `cover.box`, or lays its 2D view on a table when it has none.
import type { BoxKit, Look, Place } from '../../core/box';
import type { GameModule } from '../../core/contract';
import type { Color, Renderer, Theme } from '../../gl/types';
import { prepareCover } from '../catalogue/cover';
import type { Solid, SolidShape } from '../catalogue/solid';
import { lookOf } from './looks';
import { estimateWidth, recordDrawing } from './pictures';

const round = (value: number) => Math.round(value * 1000) / 1000 + 0;
const hex = (color: string) => {
  if (!/^#[0-9a-f]{6}$/i.test(color)) throw new Error(`A colour of a box is written #rrggbb: ${color}`);
  return parseInt(color.slice(1), 16);
};
const colorOf = (color: string): Color => [16, 8, 0].map((shift) => ((hex(color) >> shift) & 255) / 255).concat(1) as unknown as Color;
const darker = (color: string, by = 0.74) => `#${[16, 8, 0].map((shift) => Math.round(((hex(color) >> shift) & 255) * by).toString(16).padStart(2, '0')).join('')}`;

/** A place as three rows of four numbers: the turn and the scale, then where it is. */
type Matrix = readonly (readonly number[])[];
const times = (a: Matrix, b: Matrix): Matrix => a.map((row) => [0, 1, 2, 3].map((k) => row[0] * b[0][k] + row[1] * b[1][k] + row[2] * b[2][k] + (k === 3 ? row[3] : 0)));
const moved = ([x, y, z]: Place): Matrix => [[1, 0, 0, x], [0, 1, 0, y], [0, 0, 1, z]];
const stretched = ([x, y, z]: Place): Matrix => [[x, 0, 0, 0], [0, y, 0, 0], [0, 0, z, 0]];
function turnedBy([x, y, z]: Place): Matrix {
  const [a, b, c] = [x, y, z].map((degrees) => (degrees * Math.PI) / 180);
  const about: Matrix[] = [
    [[1, 0, 0, 0], [0, Math.cos(a), -Math.sin(a), 0], [0, Math.sin(a), Math.cos(a), 0]],
    [[Math.cos(b), 0, Math.sin(b), 0], [0, 1, 0, 0], [-Math.sin(b), 0, Math.cos(b), 0]],
    [[Math.cos(c), -Math.sin(c), 0, 0], [Math.sin(c), Math.cos(c), 0, 0], [0, 0, 1, 0]],
  ];
  return times(about[2], times(about[1], about[0]));
}

/** Draws the square of a view on a print, as large as it can be there. */
function viewOf(game: { render(r: Renderer): void }, area: { x: number; y: number; size: number }, view: { width: number; height: number }) {
  return (r: Renderer, width: number, height: number) => {
    const s = Math.max(width, height) / area.size;
    const [dx, dy] = [width / 2 - (area.x + area.size / 2) * s, height / 2 - (area.y + area.size / 2) * s];
    const [X, Y] = [(x: number) => x * s + dx, (y: number) => y * s + dy];
    game.render({
      ...r, theme: r.theme, reducedMotion: r.reducedMotion, ...view,
      opacity: (value) => r.opacity(value),
      clear: (color) => r.clear(color),
      rect: (x, y, w, h, color, { radius = 0, rotation = 0, stroke = 0 } = {}) => r.rect(X(x), Y(y), w * s, h * s, color, { radius: radius * s, rotation, stroke: stroke * s }),
      circle: (x, y, radius, color, { stroke = 0, halo } = {}) => r.circle(X(x), Y(y), radius * s, color, { stroke: stroke * s, halo }),
      line: (x1, y1, x2, y2, w, color) => r.line(X(x1), Y(y1), X(x2), Y(y2), w * s, color),
      poly: (points, color) => r.poly(points.map((value, i) => (i % 2 ? Y(value) : X(value))), color),
      text: (value, x, y, size, color, options) => r.text(value, X(x), Y(y), size * s, color, options),
      measureText: (value, size, options) => estimateWidth(value, size, options?.weight),
    });
  };
}

/** Without a drawing of its own, the game lies on a table as a board. */
function plain({ room, group, block, view }: BoxKit, id: string) {
  const { band } = lookOf(id);
  room({ ground: darker(band, 1.5), far: band, eye: [0.5, 2.9, 4.9], at: [0, 0.62, 0] });
  group({ at: [0, 0.75, 0], turn: [38, -9, 0] }, () => {
    block([0, 0, 0], [2.06, 0.16, 2.06], '#f3e6c8', 0.07);
    block([0, 0.075, 0], [1.88, 0.05, 1.88], { color: '#ffffff', print: view, gloss: 0.3 }, 0.02);
  });
  block([0, 0.3, -0.75], [1.2, 0.6, 0.12], darker(band, 0.8), 0.05);
}

/** The same game and the same theme give the same box. */
export function recordSolid(module: GameModule, evening: Theme): Solid {
  const { game, area } = prepareCover(module);
  const shapes: SolidShape[] = [];
  const keys: string[] = [];
  const solid: Solid = { room: [0x7a8a99, 0x5a6a79, 0, 0.2, 2.2, 5.3, 0, 0.7, 0], shapes, parts: [], prints: [] };
  const printed: string[] = [];
  let now: Matrix = moved([0, 0, 0]);

  const put = (shape: SolidShape, place: Matrix, look: Look, sides: Place) => {
    const { color, gloss = 0.4, metal = false, glow = 0, print, on = 'top' } = typeof look === 'string' ? { color: look } : look;
    const rounded = shape.map((value) => (typeof value === 'number' ? round(value) : Array.isArray(value) ? value.map(round) : value)) as SolidShape;
    const key = JSON.stringify(rounded);
    if (!keys.includes(key)) {
      keys.push(key);
      shapes.push(rounded);
    }
    let ink = 0;
    if (print) {
      const high = Math.round((100 * (on === 'top' ? sides[2] : sides[1])) / sides[0]);
      const drawing = recordDrawing((r) => {
        r.clear(colorOf(color));
        print(r, 100, high);
      }, evening, { width: 100, height: high });
      const text = JSON.stringify(drawing);
      if (!printed.includes(text)) {
        printed.push(text);
        solid.prints.push(drawing);
      }
      ink = (printed.indexOf(text) + 1) * (on === 'top' ? 1 : -1);
    }
    const all = times(now, place);
    const numbers = [...all.map((row) => row[3]), ...all.flatMap((row) => row.slice(0, 3))].map(round);
    if (!numbers.every(Number.isFinite)) throw new Error('A box has a place that is not a number');
    const still = numbers.slice(3).join() === '1,0,0,0,1,0,0,0,1';
    solid.parts.push([keys.indexOf(key), hex(color), metal ? round(-1 - gloss) : gloss, glow, ink, ...(still ? numbers.slice(0, 3) : numbers)]);
  };

  const kit: BoxKit = {
    room({ ground, far = darker(ground), eye = [0.2, 2.2, 5.3], at = [0, 0.7, 0], night = false }) {
      solid.room = [hex(ground), hex(far), night ? 1 : 0, ...eye, ...at];
    },
    block(at, size, look, edge = 0.05) {
      put(['b', ...size, Math.min(edge, ...size.map((side) => side / 2))], moved(at), look, size);
    },
    ball(at, size, look) {
      const sizes: Place = typeof size === 'number' ? [size, size, size] : size;
      put(['s'], times(moved(at), stretched(sizes)), look, sizes);
    },
    turned(at, profile, look) {
      const wide = 2 * Math.max(...profile.map(([radius]) => radius));
      put(['l', profile.flat()], moved(at), look, [wide, wide, wide]);
    },
    cut(at, outline, depth, look, bevel = 0.02) {
      const [xs, ys] = [outline.map(([x]) => x), outline.map(([, y]) => y)];
      put(['p', outline.flat(), depth, bevel], moved(at), look, [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), depth]);
    },
    rod(from, to, radius, look) {
      const way = to.map((value, i) => value - from[i]);
      const length = Math.hypot(...way);
      // The vertical, tipped towards `to`, then turned to it.
      const tip = (Math.acos(way[1] / length) * 180) / Math.PI;
      const turn = (Math.atan2(way[0], way[2]) * 180) / Math.PI;
      const cap = Math.min(radius * 0.4, length / 2);
      const profile = [0, 0, radius - cap, 0, radius, cap, radius, length - cap, radius - cap, length, 0, length];
      put(['l', profile], times(moved(from), turnedBy([tip, turn, 0])), look, [2 * radius, length, 2 * radius]);
    },
    group({ at = [0, 0, 0], turn = [0, 0, 0], scale = 1 }, draw) {
      const before = now;
      now = times(now, times(moved(at), times(turnedBy(turn), stretched([scale, scale, scale]))));
      draw();
      now = before;
    },
    behind(draw) {
      const from = solid.parts.length;
      draw();
      (solid.behind ??= []).push(...solid.parts.slice(from).map((_, i) => from + i));
    },
    view: viewOf(game, area, module.meta.view),
  };
  try {
    if (module.cover?.box) module.cover.box(kit);
    else plain(kit, module.meta.id);
  } finally {
    game.dispose();
  }
  return solid;
}
