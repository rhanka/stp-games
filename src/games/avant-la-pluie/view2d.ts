/** The garden from above, flat: the clouds at the top, the things under them, the shelter at the foot. */
import { mix, withAlpha } from '../../gl/color';
import { roundOf } from '../../gl/options';
import type { Color, Renderer } from '../../gl/types';
import { BLUE, BROWN, COATS, CREAM, DROP, EMPTY, GOLD, GRASS, HELPERS, INK, LEAF, PETALS, PINK, PLANK, RAINBOW, RED, SIGNAL, TUFT, WHITE, WOOD, cloudOf, filledOf, rowColor, toneOf } from './paint';
import { NONE, ROWS } from './rules';
import { type Helper, LINE, type Layout, BED, SIZE, type Shown, bedOf, centreOf } from './scene';

/** A thing around (x, y), as wide as `s` on each side. */
export function drawThing(r: Renderer, thing: string, x: number, y: number, s: number): void {
  if (thing === 'a') {
    r.circle(x, y, s * 0.82, RED);
    r.rect(x - s * 0.8, y - s * 0.17, s * 1.6, s * 0.34, WHITE, roundOf(s * 0.16));
    r.circle(x, y, s * 0.24, GOLD);
  } else if (thing === 'b') {
    for (const side of [-1, 1]) {
      r.circle(x + side * s * 0.52, y - s * 0.56, s * 0.3, BROWN);
      r.circle(x + side * s * 0.52, y - s * 0.56, s * 0.15, CREAM);
    }
    r.circle(x, y, s * 0.78, BROWN);
    r.circle(x, y + s * 0.22, s * 0.36, CREAM);
    for (const side of [-1, 1]) r.circle(x + side * s * 0.3, y - s * 0.16, s * 0.1, INK);
    r.circle(x, y + s * 0.1, s * 0.13, INK);
  } else if (thing === 'c') {
    r.rect(x - s * 0.7, y - s * 0.78, s * 1.4, s * 1.56, WHITE, roundOf(s * 0.1));
    r.rect(x - s * 0.74, y - s * 0.82, s * 1.32, s * 1.56, BLUE, roundOf(s * 0.1));
    r.rect(x - s * 0.74, y - s * 0.82, s * 0.24, s * 1.56, mix(BLUE, INK, 0.35), roundOf(s * 0.08));
    r.circle(x + s * 0.08, y - s * 0.1, s * 0.32, GOLD);
  } else if (thing === 'd') {
    r.rect(x - s * 0.92, y + s * 0.24, s * 1.84, s * 0.34, GOLD, roundOf(s * 0.17));
    r.circle(x, y + s * 0.02, s * 0.56, GOLD);
    r.rect(x - s * 0.56, y + s * 0.08, s * 1.12, s * 0.2, RED);
  } else if (thing === 'e') {
    r.rect(x - s * 0.7, y - s * 0.4, s * 1.4, s * 0.98, RED, roundOf(s * 0.16));
    for (const side of [-1, 0, 1]) r.line(x + side * s * 0.4 - s * 0.16, y - s * 0.22, x + side * s * 0.4 + s * 0.16, y + s * 0.42, s * 0.09, WHITE);
    r.rect(x - s * 0.78, y - s * 0.6, s * 1.56, s * 0.36, CREAM, roundOf(s * 0.18));
    for (const side of [-1, 1]) {
      r.line(x + side * s * 0.8, y - s * 0.9, x + side * s * 0.1, y - s * 0.46, s * 0.1, BROWN);
      r.circle(x + side * s * 0.1, y - s * 0.46, s * 0.12, BROWN);
    }
  } else if (thing === 'f') {
    r.poly([x - s * 0.86, y + s * 0.26, x + s * 0.86, y + s * 0.26, x + s * 0.5, y + s * 0.74, x - s * 0.5, y + s * 0.74], BLUE);
    r.line(x, y + s * 0.3, x, y - s * 0.86, s * 0.1, BROWN);
    r.poly([x + s * 0.1, y - s * 0.84, x + s * 0.72, y + s * 0.14, x + s * 0.1, y + s * 0.14], WHITE);
    r.poly([x - s * 0.1, y - s * 0.6, x - s * 0.1, y + s * 0.14, x - s * 0.56, y + s * 0.14], GOLD);
  } else {
    const [w, h] = thing === 'g' ? [1.12, 0.98] : [0.56, 0.8];
    r.rect(x - s * w, y - s * h, 2 * s * w, 2 * s * h, CREAM, roundOf(s * 0.08));
    const count = thing === 'g' ? 4 : 2;
    for (let i = 0; i < count; i++) r.rect(x - s * w + ((i + 0.25) * 2 * s * w) / count, y - s * h, (s * w) / count, 2 * s * h, withAlpha(RED, 0.72));
    for (let i = 0; i < 3; i++) r.rect(x - s * w, y - s * h + ((i + 0.25) * 2 * s * h) / 3, 2 * s * w, (s * h) / 3, withAlpha(RED, 0.5));
    if (thing === 'h') r.line(x + s * w, y - s * h, x + s * w, y + s * h, s * 0.1, RED);
  }
}

function drawHelper(r: Renderer, { kind, plays }: Helper, x: number, y: number, s: number): void {
  const [fur, light] = HELPERS[kind];
  if (plays) {
    r.circle(x, y, s * 1.24, INK, roundOf(0, s * 0.2));
    r.circle(x, y, s * 1.2, SIGNAL, roundOf(0, s * 0.12));
  }
  // The coat, round the neck.
  r.circle(x, y + s * 0.34, s * 0.76, COATS[kind]);
  for (const side of [-1, 1]) {
    if (kind === 0) {
      r.line(x + side * s * 0.3, y - s * 0.4, x + side * s * 0.38, y - s * 1.05, s * 0.32, fur);
      r.line(x + side * s * 0.3, y - s * 0.4, x + side * s * 0.38, y - s * 1.02, s * 0.14, light);
    } else if (kind === 1) r.circle(x + side * s * 0.5, y - s * 0.62, s * 0.25, fur);
    else if (kind === 2) r.poly([x + side * s * 0.14, y - s * 0.6, x + side * s * 0.6, y - s * 1.02, x + side * s * 0.68, y - s * 0.2], fur);
  }
  r.circle(x, y - s * 0.12, s * 0.7, fur);
  if (kind === 1) r.circle(x, y + s * 0.12, s * 0.32, light);
  for (const side of [-1, 1]) r.circle(x + side * s * 0.28, y - s * 0.24, s * 0.1, INK);
  if (kind === 3) r.poly([x - s * 0.36, y, x + s * 0.36, y, x + s * 0.16, y + s * 0.24, x - s * 0.16, y + s * 0.24], light);
  else r.circle(x, y + s * 0.04, s * 0.1, kind === 0 ? PINK : INK);
  if (kind === 2) for (const side of [-1, 1]) for (const up of [-0.02, 0.12]) r.line(x + side * s * 0.24, y + s * (up + 0.04), x + side * s * 0.78, y + s * up, 1.5, INK);
}

function drawCloud(r: Renderer, x: number, y: number, cell: number, drops: number, full: number, windy: boolean): void {
  const size = cell * (0.8 + 0.2 * Math.min(1, drops / full));
  const color = cloudOf(drops, full);
  for (const [dx, dy, radius] of [[-0.27, 0.06, 0.19], [0.27, 0.06, 0.19], [-0.1, -0.09, 0.25], [0.14, -0.06, 0.22], [0, 0.08, 0.2]]) r.circle(x + dx * size, y + dy * size - cell * 0.1, radius * size, color);
  // One bead for each drop that it holds. The drop that comes is already there, smaller.
  const step = Math.min(0.2, 0.86 / full) * cell;
  for (let i = 0; i < full; i++) {
    const [bx, by, bead] = [x + (i - (full - 1) / 2) * step, y + cell * 0.3, step * 0.42];
    r.circle(bx, by, bead + 1.5, INK);
    r.circle(bx, by, bead, EMPTY);
    const filled = filledOf(drops, i, windy);
    if (filled > 0) r.circle(bx, by, bead * filled, DROP);
  }
  if (!windy) return;
  // Three strokes on each side: the wind is on this one.
  for (const side of [-1, 1]) for (const [i, high] of [-0.24, -0.1, 0.04].entries()) {
    const from = x + side * cell * 0.42;
    r.line(from, y + high * cell, from + side * cell * (i === 1 ? 0.07 : 0.03), y + (high - 0.05) * cell, cell * 0.045, INK);
  }
}

export function drawFlat(r: Renderer, layout: Layout, shown: Shown): void {
  const tone = toneOf(r.theme.dark);
  const { cell, across } = layout;
  const wide = across - 0.06 * cell;
  const at = (column: number, line: number) => centreOf(layout, column, line);
  r.clear(tone(GRASS));
  for (let i = 0; i < 60; i++) {
    const [x, y] = [((i * 97) % 211) / 211 * r.width, ((i * 61) % 173) / 173 * r.height];
    r.circle(x, y, cell * 0.05, tone(TUFT));
  }
  if (shown.won) for (const [i, color] of RAINBOW.entries()) {
    const { x, y } = at(1.5, 1.9);
    r.circle(x, y, cell * (2.05 - i * 0.12), color, roundOf(0, cell * 0.13));
  }
  for (let row = 0; row < ROWS; row++) {
    const { x, y } = at(row, 1);
    if (!shown.won) r.rect(x - wide / 2, y - cell * 0.5, wide, cell * 3, tone(rowColor(row, shown.clouds[row], shown.full)), roundOf(cell * 0.14));
    if (shown.helped === row) {
      r.rect(x - wide / 2, y - cell * 0.5, wide, cell * 3, INK, roundOf(cell * 0.14, 6));
      r.rect(x - wide / 2, y - cell * 0.5, wide, cell * 3, GOLD, roundOf(cell * 0.14, 4));
    }
    // It has rained on an empty row: flowers.
    if (shown.rain[row] > 0 && shown.clouds[row] >= shown.full) for (let i = 0; i < 6; i++) {
      const place = shown.things[row + ROWS * (i % 3)];
      if (place !== NONE) continue;
      const [fx, fy] = [x + (i < 3 ? -0.22 : 0.2) * cell, y + ((i % 3) + (i < 3 ? 0.12 : -0.14)) * cell];
      r.line(fx, fy, fx, fy + cell * 0.16, 2, tone(LEAF));
      // 1.257: a fifth of a turn.
      for (let k = 0; k < 5; k++) r.circle(fx + Math.cos(k * 1.257) * cell * 0.06, fy + Math.sin(k * 1.257) * cell * 0.06, cell * 0.05, PETALS[i % 3]);
      r.circle(fx, fy, cell * 0.04, i % 3 === 1 ? RED : GOLD);
    }
  }
  const flower = (x: number, y: number, i: number) => {
    for (let k = 0; k < 5; k++) r.circle(x + Math.cos(k * 1.257) * cell * 0.06, y + Math.sin(k * 1.257) * cell * 0.06, cell * 0.05, PETALS[i % 3]);
    r.circle(x, y, cell * 0.04, i % 3 === 1 ? RED : GOLD);
  };
  const [left, right] = [at(-0.5, 3.52), at(ROWS - 0.5, SIZE.rows - 0.5)];
  r.rect(left.x, left.y, right.x - left.x, right.y - left.y, tone(WOOD), roundOf(cell * 0.1));
  for (let i = 1; i < 4; i++) r.line(left.x + 4, left.y + (i * (right.y - left.y)) / 4, right.x - 4, left.y + (i * (right.y - left.y)) / 4, 1.5, tone(PLANK));
  for (const [i, column] of bedOf(shown.flowers).entries()) {
    const { x, y } = at(column, BED + 0.02);
    r.circle(x, y + cell * 0.05, cell * 0.08, tone(LEAF));
    flower(x, y, i);
  }
  for (const [i, thing] of shown.home.slice(-12).entries()) {
    const { x, y } = at(((i + 0.5) * ROWS) / 12 - 0.5, 4.38);
    drawThing(r, thing, x, y, cell * 0.105);
  }
  for (const [place, thing] of shown.things.entries()) {
    const { x, y } = at(place % ROWS, LINE(place));
    if (thing !== NONE) {
      // It got wet: a puddle, and it will dry.
      if (shown.rain[place % ROWS] > 0) r.circle(x, y + cell * 0.1, cell * 0.44 * shown.rain[place % ROWS], withAlpha(DROP, 0.55));
      r.circle(x, y + cell * 0.06, cell * 0.35, [0, 0, 0, 0.12]);
      drawThing(r, thing, x, y, cell * 0.33);
    }
    if (shown.aimed === place) {
      r.rect(x - cell * 0.46, y - cell * 0.46, cell * 0.92, cell * 0.92, INK, roundOf(cell * 0.14, 6));
      r.rect(x - cell * 0.44, y - cell * 0.44, cell * 0.88, cell * 0.88, SIGNAL, roundOf(cell * 0.12, 3));
    }
  }
  for (const helper of shown.helpers) {
    const { x, y } = at(helper.column, helper.line - 0.06 - helper.up);
    drawHelper(r, helper, x, y, cell * 0.27);
    if (helper.carries) drawThing(r, helper.carries, x, y - cell * 0.36, cell * 0.2);
  }
  for (let row = 0; row < ROWS; row++) {
    const { x, y } = at(row + shown.slide[row], 0);
    const color: Color = withAlpha(DROP, 0.75);
    if (shown.rain[row] > 0) for (let i = 0; i < 16; i++) {
      if (i / 16 > shown.rain[row]) break;
      // 0.37: no simple part of 1, so that neighbours are never together.
      const fall = (((i * 0.37 + shown.time * 1.3) % 1) + 1) % 1;
      const [dx, dy] = [(((i * 7) % 16) / 16 - 0.47) * cell * 0.9, (0.5 + fall * 2.9) * cell];
      r.line(x + dx, y + dy, x + dx - cell * 0.02, y + dy + cell * 0.13, 2, color);
    }
    if (shown.swap === row) {
      // These two will change places.
      const [from, to, high] = [at(row + 0.24, 0).x, at(row + 0.76, 0).x, y + cell * 0.47];
      for (const [width, color] of [[0.13, INK], [0.07, GOLD]] as const) {
        r.line(from, high, to, high, cell * width, color);
        for (const [tip, way] of [[from, 1], [to, -1]]) for (const side of [-1, 1]) r.line(tip, high, tip + way * cell * 0.11, high + side * cell * 0.09, cell * width, color);
      }
    }
    drawCloud(r, x + shown.sway[row] * cell, y, cell, shown.clouds[row], shown.full, shown.wind.includes(row));
  }
}
