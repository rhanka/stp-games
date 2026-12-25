import { hex, withAlpha } from '../../gl/color';
import { roundOf } from '../../gl/options';
import type { Renderer } from '../../gl/types';
import type { Sheet } from '../../grids/game';
import { boardOf } from '../../grids/layout';
import { drawFlatMarks } from '../../grids/marks';
import { GRASS, HUT, pairs, type Glade } from './rules';

export const boardFor = ({ columns, rows }: Pick<Glade, 'columns' | 'rows'>) => boardOf(columns, rows, 1.25, 0.18);
export const ink = hex(0x232521);
export const cedar = hex(0xbb6836);
export const roof = hex(0x943e26);
export const light = hex(0xffdf74);
export const pine = [hex(0x164839), hex(0x236549), hex(0x39875a)];
const cream = hex(0xfff2d6);
const mist = withAlpha(cream, 0.86);
const shadow = withAlpha(ink, 0.3);
const amber = withAlpha(light, 0.24);
const bark = hex(0x55301e);
const red = hex(0x912e28);
const dawn = [hex(0x648757), hex(0xb1cc83), hex(0xc6d992)];
const dusk = [hex(0x233d41), hex(0x799379), hex(0x92a685)];
const bold = { weight: 'bold' } as const;

export const edge = (n: number, part: number) => part < n ? [-1.1, part] : [part - n, -1.1];
export function plate(r: Renderer, s: Sheet<Glade>, part: number, x: number, y: number, unit: number, least = 16) {
  const wrong = s.wrong?.parts?.includes(part);
  const hint = s.hint?.parts?.includes(part);
  const right = s.right[part] >= 0;
  const a = unit * 0.39;
  r.circle(x, y, a, ink);
  r.circle(x, y, a * 0.9, wrong ? red : right ? light : cream);
  if (hint) r.circle(x, y, a * 0.78, light);
  r.text(String(s.puzzle.clues[part]), x, y, Math.max(least, unit * 0.47), wrong ? cream : ink, bold);
  if (!right && !wrong && !hint) return;
  const [u, v, b] = [x + a * 0.79, y - a * 0.72, a * 0.36];
  r.circle(u, v, b, ink);
  if (hint) r.circle(u, v, b * 0.58, light);
  else if (wrong) {
    r.line(u, v - b * 0.6, u, v, b * 0.34, cream);
    r.circle(u, v + b * 0.48, b * 0.19, cream);
  } else {
    r.line(u - b * 0.54, v, u - b * 0.12, v + b * 0.42, b * 0.32, light);
    r.line(u - b * 0.12, v + b * 0.42, u + b * 0.56, v - b * 0.42, b * 0.32, light);
  }
}

function fir(r: Renderer, x: number, y: number, d: number) {
  r.rect(x - d * 0.07, y, d * 0.14, d * 0.39, bark);
  for (let k = 0; k < 3; k++) {
    const w = d * (0.35 - 0.06 * k);
    const foot = y + d * (0.24 - 0.17 * k);
    r.poly([x - w, foot, x, foot - d * 0.36, x + w, foot], pine[k]);
    r.poly([x - w, foot, x, foot - d * 0.36, x, foot], shadow);
  }
}

export function brush(r: Renderer, value: number, x: number, y: number, d: number, lit = 1) {
  if (value === GRASS) {
    for (const sign of [-1, 1]) r.line(x - d * 0.19, y - sign * d * 0.19, x + d * 0.19, y + sign * d * 0.19, d * 0.085, bark);
    return;
  }
  r.rect(x - d * 0.32, y - d * 0.1, d * 0.64, d * 0.46, bark);
  r.rect(x - d * 0.27, y - d * 0.1, d * 0.54, d * 0.41, cedar);
  r.rect(x + d * 0.15, y - d * 0.38, d * 0.1, d * 0.3, bark);
  r.poly([x - d * 0.42, y, x, y - d * 0.4, x + d * 0.42, y], roof);
  for (const sign of [-1, 1]) r.line(x, y - d * 0.4, x + sign * d * 0.42, y, d * 0.07, bark);
  r.rect(x - d * 0.22, y + d * 0.06, d * 0.17, d * 0.26, bark);
  r.rect(x, y + d * 0.04, d * 0.24, d * 0.23, bark);
  const size = d * 0.16 * lit;
  r.circle(x + d * 0.12, y + d * 0.15, size, amber);
  r.rect(x + d * 0.12 - size / 2, y + d * 0.15 - size / 2, size, size, light);
}

export const smoke = (finish: number, calm: boolean) => finish < 0 ? 0 : calm ? 1 : Math.min(1, finish / 1.6);
export function flat(r: Renderer, s: Sheet<Glade>) {
  const { board: { left, top, pitch: d }, puzzle: p, values, finish } = s;
  const n = p.rows;
  const [ground, pale, grass] = r.theme.dark ? dusk : dawn;
  r.rect(-900, -500, 2200, 1600, ground);
  for (let i = 0; i < 110; i++) {
    const x = (i * 167 % 1200) - 420;
    const y = (i * 113 % 780) - 160;
    if (x < -8 || x > 368 || y < -12 || y > 370) fir(r, x, y, 32 + i % 17);
  }
  r.rect(left - 4, top - 4, n * d + 8, n * d + 8, bark, roundOf(6));
  for (let i = 0; i < Math.min(6, s.gifts); i++) {
    const u = left - d * 0.6 + (i % 3 - 1) * d * 0.25;
    const v = top - d * (i < 3 ? 0.77 : 0.43);
    r.circle(u, v, d * 0.12, bark);
    r.circle(u, v, d * 0.085, light);
  }
  const x = (i: number) => left + (i % n + 0.5) * d;
  const y = (i: number) => top + (Math.floor(i / n) + 0.5) * d;
  values.forEach((_, i) => {
    r.rect(x(i) - d / 2 + 0.8, y(i) - d / 2 + 0.8, d - 1.6, d - 1.6, (i % n + Math.floor(i / n)) % 2 ? pale : grass, roundOf(3));
  });
  if (finish >= 0) pairs(p, values)?.forEach((hut, t) => r.line(x(t), y(t), x(hut), y(hut), d * 0.15, cedar));
  values.forEach((v, i) => {
    const [u, w] = [x(i), y(i)];
    if (p.given[i]) fir(r, u, w, d);
    else if (v >= 0) brush(r, v, u, w, d, r.reducedMotion ? 1 : Math.min(1, s.since[i] * 4));
  });
  p.clues.forEach((_, part) => {
    const [col, row] = edge(n, part);
    plate(r, s, part, left + (col + 0.5) * d, top + (row + 0.5) * d, d);
  });
  const rise = smoke(finish, r.reducedMotion);
  if (rise) values.forEach((v, i) => {
    if (v === HUT) for (let k = 1; k <= 3; k++)
      r.circle(x(i) + d * (0.2 + Math.sin(k * 2) * 0.05 * rise), y(i) - d * (0.39 + k * (i < n ? 0.045 : 0.105) * rise), d * (0.04 + k * 0.014) * rise, mist);
  });
  drawFlatMarks(r, s);
}
