import { hex, mix, withAlpha } from '../../gl/color';
import { roundOf } from '../../gl/options';
import type { Color, Renderer } from '../../gl/types';
import { drawMarkBox } from '../../gl/wood';
import type { Board } from '../../grids/layout';
import type { Point } from '../../lines/trace';
import { centre, indexOf } from './layout';
import { type Grid, type Paths, type hint, joined } from './rules';

export interface Picture {
  board: Board;
  grid: Grid;
  paths: Paths;
  cursor: number;
  active: number;
  point?: Point;
  finish: number;
  guide: ReturnType<typeof hint> | null;
}

export const ink = hex(0x241729), ivory = hex(0xfffae4), gold = hex(0xffcd59);
export const silk = [0x9d0e39, 0x114aa1, 0x046048, 0x752a99, 0x963503, 0x005771, 0x833456, 0x395010, 0x302c5d].map(value => hex(value));
export const maple = [hex(0xf5d097), hex(0xe9b97f)];
export const rim = hex(0x69372a), joint = hex(0x89503a);
export const mat = [hex(0x257576), hex(0x133941)];
const shade = withAlpha(ink, 0.28);
const gleam = silk.map(c => mix(c, ivory, 0.42));
const hem = silk.map(c => mix(c, ink, 0.4));
const light = Array.from({ length: 17 }, (_, i) => withAlpha(ivory, i / 24));
const pi = Math.PI;

/** Both views weave the very same marks. Widths are fractions of one square. */
export interface Needle {
  bar(x: number, y: number, width: number, depth: number, angle: number, color: Color, height: number): void;
  dot(x: number, y: number, radius: number, color: Color, height: number): void;
  fold(x: number, y: number, slope: number, i: number): void;
  shine(x: number, y: number, amount: number): void;
}
export function sign(pen: Needle, i: number, x: number, y: number, size: number, h: number) {
  const bar = (turn: number, w = 1, d = 0.26, a = 0, b = 0, color = ivory, lift = 0) =>
    pen.bar(x + a * size, y + b * size, w * size, d * size, turn, color, h + lift);
  const dot = (a: number, b: number, r: number) => pen.dot(x + a * size, y + b * size, r * size, ivory, h);
  switch (i) {
    case 0: dot(0, 0, 0.43); break;
    case 1: bar(0); bar(pi / 2); break;
    case 2: bar(pi / 4, 0.71, 0.71); break;
    case 3: bar(0, 0.94, 0.22, 0, -0.23); bar(0, 0.94, 0.22, 0, 0.23); break;
    case 4: dot(0, 0, 0.5); pen.dot(x, y, 0.26 * size, silk[i], h + 0.009); break;
    case 5: dot(0, -0.27, 0.2); dot(-0.26, 0.2, 0.2); dot(0.26, 0.2, 0.2); break;
    case 6: for (let a = 0; a < 3; a++) bar(pi * a / 3, 1.08, 0.2); break;
    case 7: for (const a of [-1, 1]) bar(a * pi / 4, 0.68, 0.25, a * 0.2); break;
    case 8: bar(0, 0.9, 0.9); bar(0, 0.45, 0.45, 0, 0, silk[i], 0.009); break;
  }
}

export function shineAt(finish: number, i: number, count: number, part: number) {
  if (finish < 0) return 0;
  const t = finish / 1.8 * (count + 1) - i - part * 0.65;
  return t > 0 && t < 1.35 ? Math.sin(t * pi / 1.35) : 0;
}

/** The last piece grows under the finger until it reaches the centre. */
export function weave(pen: Needle, picture: Picture, calm: boolean) {
  const { paths, grid, guide, finish, active, point, cursor: tip } = picture;
  const n = grid.side;
  paths.forEach((line, i) => {
    for (let j = 1; j < line.length; j++) {
      const a = centre(n, line[j - 1]), b = centre(n, line[j]);
      const dx = b.x - a.x, dy = b.y - a.y;
      const last = j === line.length - 1;
      const free = last && !joined(grid, paths, i);
      const follow = free && active === i && point && tip === line[j] && indexOf(n, point) === tip;
      const end = follow && point ? Math.max(0.55, Math.min(1.4, (point.x - a.x) * dx + (point.y - a.y) * dy)) : free ? 1.22 : 0.75;
      const len = end - 0.25;
      const x = a.x + dx * (end - len / 2), y = a.y + dy * (end - len / 2);
      const angle = dy ? pi / 2 : 0;
      const strip = (across: number, width: number, color: Color, h: number) =>
        pen.bar(x - dy * across, y + dx * across, len + 0.005, width, angle, color, h);
      strip(0, 0.52, hem[i], 0.021);
      strip(0, 0.47, silk[i], 0.03);
      strip(-0.2, 0.032, gleam[i], 0.04);
      if (end >= 0.64) sign(pen, i, a.x + dx * 0.5, a.y + dy * 0.5, 0.3, 0.045);
      if (!last) {
        const c = centre(n, line[j + 1]);
        const bend = c.x - b.x !== dx || c.y - b.y !== dy;
        if (bend) {
          const slope = (c.x - a.x) * (c.y - a.y);
          pen.fold(b.x, b.y, slope, i);
          pen.bar(b.x, b.y, 0.69, 0.033, -slope * pi / 4, gleam[i], 0.066);
        } else {
          pen.bar(b.x, b.y, 0.5, 0.52, angle, hem[i], 0.02);
          pen.bar(b.x, b.y, 0.5, 0.47, angle, silk[i], 0.031);
          pen.bar(b.x + dy * 0.2, b.y - dx * 0.2, 0.5, 0.032, angle, gleam[i], 0.04);
          sign(pen, i, b.x, b.y, 0.3, 0.045);
        }
      }
      const lit = calm ? 0 : shineAt(finish, i, n, j / line.length);
      if (lit) pen.shine(x, y, lit);
    }
  });
  // The free end can already turn inside the current square. It does
  // not claim the next square until the finger crosses the seam.
  if (active >= 0 && point && indexOf(n, point) === tip && !joined(grid, paths, active)) {
    const line = paths[active];
    const a = centre(n, tip);
    const dx = point.x - a.x, dy = point.y - a.y;
    const vertical = Math.abs(dy) > Math.abs(dx);
    const distance = vertical ? dy : dx;
    const step = (vertical ? n : 1) * Math.sign(distance);
    const incoming = line.at(-1) === tip && line.length > 1 ? tip - line.at(-2)! : 0;
    if (Math.abs(distance) > 0.26 && Math.abs(incoming) !== Math.abs(step)) {
      const width = Math.abs(distance);
      const x = a.x + (vertical ? 0 : distance / 2), y = a.y + (vertical ? distance / 2 : 0);
      const angle = vertical ? pi / 2 : 0;
      pen.bar(x, y, width, 0.52, angle, hem[active], 0.032);
      pen.bar(x, y, width, 0.47, angle, silk[active], 0.041);
      if (incoming) pen.fold(a.x, a.y, Math.sign(incoming * step), active);
    }
  }
  if (!guide) return;
  const line = guide.wrong ? paths[guide.i] : guide.line;
  for (let j = 1; j < line.length; j++) {
    const a = centre(n, line[j - 1]), b = centre(n, line[j]);
    const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
    if (guide.wrong) {
      pen.dot(x, y, 0.23, ink, 0.09);
      for (const d of [-1, 1]) pen.bar(x, y, 0.37, 0.09, d * pi / 4, gold, 0.11);
    } else for (const k of [0.25, 0.5, 0.75, 1]) {
      if (j === 1 && k < 0.5) continue;
      if (j === line.length - 1 && k > 0.5) break;
      const u = a.x + k * (b.x - a.x), v = a.y + k * (b.y - a.y);
      pen.dot(u, v, 0.115, ink, 0.09);
      pen.dot(u, v, 0.077, gold, 0.105);
    }
  }
}

export function drawFlat(r: Renderer, picture: Picture) {
  const { board: { pitch: s, left, top }, grid: { pairs, side: n }, active, cursor, paths, finish } = picture;
  const X = (u: number) => left + u * s, Y = (v: number) => top + v * s;
  const pen: Needle = {
    bar(x, y, w, d, rotation, color) {
      r.rect(X(x - w / 2), Y(y - d / 2), w * s, d * s, color, { rotation });
    },
    dot(x, y, radius, c) { r.circle(X(x), Y(y), radius * s, c); },
    fold(x, y, slope, i) {
      r.rect(X(x - 0.26), Y(y - 0.26), 0.52 * s, 0.52 * s, silk[i]);
      r.poly([X(x - 0.26), Y(y + slope * 0.26), X(x + 0.26), Y(y - slope * 0.26), X(x - 0.26), Y(y - slope * 0.26)], hem[i]);
    },
    shine(x, y, amount) { r.circle(X(x), Y(y), s * 0.72, light[Math.round(amount * 16)], { halo: true }); },
  };
  r.rect(-1000, -500, 2400, 1500, mat[Number(r.theme.dark)]);
  const width = n * s;
  r.rect(left - 6, top - 3, width + 12, width + 12, shade, roundOf(8));
  r.rect(left - 5, top - 5, width + 10, width + 10, rim, roundOf(7));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    r.rect(X(x) + 0.65, Y(y) + 0.65, s - 1.3, s - 1.3, maple[(x + y) % 2], roundOf(2));
  }
  weave(pen, picture, r.reducedMotion);
  pairs.forEach((pair, i) => pair.forEach(at => {
    const { x, y } = centre(n, at);
    pen.dot(x, y + 0.035, 0.415, shade, 0);
    pen.dot(x, y, 0.406, ink, 0);
    pen.dot(x, y, 0.368, active === i ? gold : ivory, 0);
    pen.dot(x, y, 0.318, silk[i], 0);
    sign(pen, i, x, y, 0.51, 0);
    if (active === i) r.circle(X(x), Y(y), s * 0.462, ink, roundOf(0, 2));
    if (!r.reducedMotion && finish >= 0) pen.shine(x, y, shineAt(finish, i, n, Number(at !== paths[i][0])));
  }));
  if (cursor >= 0) drawMarkBox(r, X(cursor % n), Y(Math.floor(cursor / n)), s, s, 4);
}
