import { hex, mix } from '../../gl/color';
import { roundOf } from '../../gl/options';
import type { Renderer } from '../../gl/types';
import { cellRect } from '../../grids/layout';
import { drawFlatMarks } from '../../grids/marks';
import { sides } from '../../lines/flow';
import { flower, quarter, reach, type Water } from './water';

export const soil = hex(0x946948), damp = hex(0x472e25), clay = hex(0xdf7543), lip = hex(0xffbd78);
export const hollow = hex(0x321d20), stone = hex(0xc8bdab), pool = hex(0x26bce0), foam = hex(0xe0ffff);
export const petals = [hex(0xff859e), hex(0xfff3da), hex(0xd9a3ff)], pollen = hex(0xffbf27);
export const lawn = hex(0x7eaa58), leaf = hex(0x375e39), timber = hex(0x713d27);

const layers = (fixed: boolean) => [[0.44, hollow], [0.39, fixed ? stone : lip], [0.32, fixed ? stone : clay], [0.21, hollow]] as const;
const clayLayers = layers(false), stoneLayers = layers(true);
const spray = [[0.105, hollow], [0.054, foam]] as const;
// Scratch space for the arms of one tile, shared by its four paint layers.
const arms = sides.map(() => ({ s: 0, dx: 0, dy: 0 }));

export function drawFlat(r: Renderer, water: Water) {
  const { board, puzzle, network, values } = water;
  const { tray, pitch: p } = board;
  const grass = r.theme.dark ? hex(0x203e39) : lawn;
  r.rect(-900, -400, 2160, 1400, grass);
  for (let i = 0; i < 160; i++) {
    const x = (i * 367) % 1200 - 420, y = (i * 149) % 850 - 200;
    for (const way of [-1, 1]) r.line(x, y, x + 5 * way, y - 7, 3, leaf);
    if (i % 4 === 0) r.circle(x, y - 6, 3, petals[i % 3]);
  }
  r.rect(tray.x, tray.y + 3, tray.width, tray.height, hollow, roundOf(9));
  r.rect(tray.x, tray.y, tray.width, tray.height, timber, roundOf(9));
  r.rect(tray.x + 2, tray.y + 2, tray.width - 4, tray.height - 4, lip, roundOf(8, 2));
  values.forEach((mask, at) => {
    const { x, y } = cellRect(board, at);
    const fill = water.fill(at, r.reducedMotion);
    r.rect(x + 1, y + 1, p - 2, p - 2, mask ? mix(soil, damp, fill) : grass, roundOf(p * 0.08));
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const u = x + p * (0.5 + a * 0.34), v = y + p * (0.5 + b * 0.34);
      if (mask && puzzle.fixed[at]) {
        r.rect(u - p * 0.09, v - p * 0.09, p * 0.18, p * 0.18, stone);
        r.circle(u, v, p * 0.046, hollow);
      } else r.circle(u, v, p * 0.03, mask ? timber : leaf);
    }
  });
  values.forEach((mask, at) => {
    if (!mask) return;
    const rect = cellRect(board, at);
    const x = rect.x + p / 2, y = rect.y + p / 2;
    const { fill, open, angle, time } = water.pose(at, r.reducedMotion);
    const fixed = puzzle.fixed[at];
    let count = 0;
    for (let k = 0; k < sides.length; k++) {
      if (!(mask & sides[k])) continue;
      const arm = arms[count++];
      const a = k * quarter + angle;
      arm.s = sides[k];
      arm.dx = Math.sin(a) * p;
      arm.dy = -Math.cos(a) * p;
    }
    for (const [size, color] of fixed ? stoneLayers : clayLayers) {
      for (let j = 0; j < count; j++) {
        const { dx, dy } = arms[j];
        r.line(x, y, x + dx * 0.5, y + dy * 0.5, size * p, color);
      }
      r.circle(x, y, p * size / 2, color);
    }
    for (let j = 0; j < count; j++) {
      const { s, dx, dy } = arms[j];
      const incoming = water.inlet[at] === s;
      const length = reach(fill, incoming) / 2;
      const start = incoming ? 0.5 - length : 0, end = start + length;
      if (end > start) {
        r.line(x + dx * start, y + dy * start, x + dx * end, y + dy * end, 0.19 * p, pool);
        const t = start + (end - start) * (0.51 + 0.15 * Math.sin(time * 4 + at));
        r.line(x + dx * t, y + dy * t, x + dx * (t + 0.2 * length), y + dy * (t + 0.2 * length), 0.044 * p, foam);
      }
      if (!(network.leaks[at] & s)) continue;
      for (const sign of [-1, 1]) {
        const u = x + dx * 0.37 + dy * 0.1 * sign, v = y + dy * 0.37 - dx * 0.1 * sign;
        for (const [width, color] of spray)
          r.line(u, v, u + dx * 0.07 + dy * 0.09 * sign, v + dy * 0.07 - dx * 0.09 * sign, p * width, color);
      }
      r.circle(x + dx * 0.44, y + dy * 0.44, 0.05 * p, foam);
    }
    if (at === puzzle.source) {
      r.circle(x, y, p * 0.25, stone);
      r.circle(x, y, p * 0.21, pool);
      r.circle(x, y, p * (0.14 + 0.016 * Math.sin(time * 4)), foam, roundOf(0, p * 0.03));
      r.circle(x, y, p * 0.06, foam);
    } else if (flower(mask)) {
      const { dx, dy } = arms[0];
      const u = x - dx * 0.1, v = y - dy * 0.1;
      for (const side of [-1, 1]) r.line(u, v, u + side * dy * 0.18, v - side * dx * 0.18, p * 0.13, leaf);
      for (let k = 0; k < 5; k++) {
        const a = k * Math.PI * 0.4;
        r.circle(u + Math.cos(a) * p * open * 0.17, v + Math.sin(a) * p * open * 0.17, p * 0.111, petals[at % 3]);
      }
      if (open > 0) r.circle(u, v, p * open * 0.092, pollen);
    }
  });
  drawFlatMarks(r, water);
}
