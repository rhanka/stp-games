/** The frozen lake seen from above, and what both views share. */
import { hex, mix, withAlpha } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import type { Shown } from '../../tiles/game';
import type { Grid, Room } from '../../tiles/layout';
import { type Board, cellAt, DX, DY } from '../../tiles/rules';
import { BEYOND, hash } from '../../tiles/numbers';
import type { Ice } from './rules';

export const C = {
  snow: hex(0xf1f6fa), snowShade: hex(0xcddde8), night: hex(0x33506b), nightSnow: hex(0x5f7f9c),
  ice: [hex(0x9fd3e8), hex(0x92c9e2), hex(0xabdaec)], shine: hex(0xe8f8fd), line: hex(0x6fa9c6),
  thin: hex(0xcfeaf0), crack: hex(0x235a78), water: hex(0x174a68), foam: hex(0xbfe6f0),
  fir: hex(0x2e7a55), firLight: hex(0x44976b), trunk: hex(0x6d4630),
  fish: hex(0xe25f16), fishDark: hex(0xa9470f), fin: hex(0xffc65c),
  back: hex(0x35414f), belly: hex(0xfbf6ea), beak: hex(0xf2a32c), eye: hex(0x14181e), scarf: hex(0x4fae5a), scarfDark: hex(0x2c7236),
  igloo: hex(0xffffff), block: hex(0x9fbfd3), door: hex(0x2a4157), glow: hex(0xffcf6b),
};

/** Where the penguin is on its way, in tiles; a slide starts at once and slows down at the end. */
export function placeOf(s: Shown, width: number, isStill: boolean): { x: number; y: number; t: number } {
  const t = isStill ? 1 : 1 - (1 - s.t) ** 1.5;
  const [a, b] = [cellAt(s.from, 0), cellAt(s.to, 0)];
  return { x: (a % width) + ((b % width) - (a % width)) * t, y: Math.floor(a / width) + (Math.floor(b / width) - Math.floor(a / width)) * t, t };
}
/** A fish is there until the penguin reaches it, and thin ice holds until it has left. */
export function isGoneNow(s: Shown, rules: Ice, cell: number, at: { x: number; y: number }, isStill: boolean, more = 0): boolean {
  if (rules.isGone(s.from, cell)) return true;
  if (!rules.isGone(s.to, cell)) return false;
  if (isStill || s.t >= 1) return true;
  const { width } = rules.board;
  return (at.x - (cell % width)) * DX[s.dir] + (at.y - Math.floor(cell / width)) * DY[s.dir] >= more;
}

/** `size` wide, under its snow. */
function drawCabin2d(r: Renderer, x: number, y: number, size: number) {
  const k = size / 76;
  const part = (dx: number, dy: number, w: number, h: number, color: Color, radius: number) => r.rect(x + dx * k, y + dy * k, w * k, h * k, color, { radius: radius * k });
  part(-38, -24, 76, 56, [0.05, 0.15, 0.25, 0.25], 8);
  part(-34, 14, 68, 14, C.trunk, 3);
  part(-6, 14, 12, 14, C.glow, 1);
  part(-38, -28, 76, 46, r.theme.dark ? C.nightSnow : C.igloo, 8);
  r.line(x - 34 * k, y - 5 * k, x + 34 * k, y - 5 * k, 2 * k, C.block);
  part(14, -22, 12, 12, C.block, 2);
}

export function drawSnow(r: Renderer, s: Shown, rooms: readonly Room[] | null) {
  const { dark } = r.theme;
  r.clear(dark ? C.night : C.snow);
  for (let i = 0; i < 16; i++) r.circle(hash(i + 3) * r.width, hash(i + 60) * (r.height + BEYOND) - BEYOND / 2, 14 + 20 * hash(i), withAlpha(dark ? C.nightSnow : C.snowShade, 0.35));
  if (rooms) rooms.forEach(({ x, y, size }, i) => {
    drawCabin2d(r, x + size * 0.04 * (i ? 1 : -1), y - size * 0.1, size * 0.9);
    drawFir2d(r, x + size * 0.3 * (i ? -1 : 1), y + size * 0.3, size * 0.4);
  });
  // Two cabins and firs, above and below the lake; two of them beside the head, where the smallest phone shows them whole.
  else {
    for (const [x, y] of [[112, -88], [262, -94]]) drawCabin2d(r, x, y, 76);
    for (const [x, y, size] of [[34, 16, 46], [326, 12, 50], [30, -70, 62], [334, -60, 56], [187, -78, 44], [40, 592, 66], [318, 604, 60], [96, 622, 42]]) drawFir2d(r, x, y, size);
  }
  if (r.reducedMotion) return;
  for (let i = 0; i < 22; i++) {
    const y = (hash(i + 200) * r.height + s.time * (14 + 12 * hash(i))) % r.height;
    r.circle(hash(i + 100) * r.width + 8 * Math.sin(s.time + i), y, 1.5 + 1.5 * hash(i + 9), dark ? withAlpha(C.snow, 0.7) : C.snowShade);
  }
}

function drawFir2d(r: Renderer, cx: number, cy: number, size: number) {
  r.circle(cx + size * 0.04, cy + size * 0.08, size * 0.44, [0.05, 0.15, 0.25, 0.3]);
  for (const [radius, color] of [[0.44, C.fir], [0.31, C.firLight], [0.18, C.fir]] as const) {
    for (let i = 0; i < 6; i++) {
      const [a, b, c] = [(i * Math.PI) / 3, (i * Math.PI) / 3 + 0.62, (i * Math.PI) / 3 - 0.62];
      r.poly([cx, cy, cx + Math.sin(c) * radius * size * 0.72, cy - Math.cos(c) * radius * size * 0.72, cx + Math.sin(a) * radius * size, cy - Math.cos(a) * radius * size, cx + Math.sin(b) * radius * size * 0.72, cy - Math.cos(b) * radius * size * 0.72], color);
    }
  }
  r.circle(cx, cy, size * 0.08, C.igloo);
}

export function drawFish(r: Renderer, x: number, y: number, size: number, won = true) {
  const pale: Color = [0.62, 0.55, 0.45, 1];
  const [body, edge] = won ? [C.fish, C.fishDark] : [mix(pale, C.snow, 0.5), pale];
  for (const [color, more] of [[edge, 1.18], [body, 0.96]] as const) {
    r.poly([x - size * 0.3, y, x - size * 0.8 * more, y - size * 0.42 * more, x - size * 0.8 * more, y + size * 0.42 * more], color);
    for (let i = -2; i <= 3; i++) r.circle(x + i * size * 0.13, y, size * (0.4 - 0.045 * (i - 0.5) ** 2) * more, color);
  }
  r.circle(x + size * 0.32, y - size * 0.1, size * 0.09, won ? C.eye : pale);
  if (won) r.line(x + size * 0.06, y - size * 0.18, x + size * 0.06, y + size * 0.18, size * 0.07, C.fin);
}
export const drawPrize = (r: Renderer, x: number, y: number, size: number, won: boolean) => drawFish(r, x + size * 0.15, y, size, won);

export function drawFlat(r: Renderer, s: Shown, { x: left, y: top, size }: Grid, { width, height, tiles }: Board, rules: Ice) {
  const rim = size * 0.3;
  r.rect(left - rim, top - rim + 5, width * size + 2 * rim, height * size + 2 * rim, [0.1, 0.2, 0.3, 0.28], { radius: size * 0.5 });
  r.rect(left - rim, top - rim, width * size + 2 * rim, height * size + 2 * rim, r.theme.dark ? C.nightSnow : C.igloo, { radius: size * 0.5 });
  r.rect(left - 3, top - 3, width * size + 6, height * size + 6, C.line, { radius: size * 0.1 });
  const at = placeOf(s, width, r.reducedMotion);
  for (let cell = 0; cell < tiles.length; cell++) {
    const [x, y, tile] = [left + (cell % width) * size, top + Math.floor(cell / width) * size, tiles[cell]];
    const [cx, cy] = [x + size / 2, y + size / 2];
    r.rect(x + 0.75, y + 0.75, size - 1.5, size - 1.5, C.ice[Math.floor(hash(cell + 7) * 3)], { radius: size * 0.06 });
    if (hash(cell + 31) < 0.4) r.line(x + size * 0.2, y + size * 0.42, x + size * 0.42, y + size * 0.2, 2, withAlpha(C.shine, 0.8));
    if (tile === 't') {
      if (isGoneNow(s, rules, cell, at, r.reducedMotion, 0.6)) {
        r.rect(x + 2, y + 2, size - 4, size - 4, C.water, { radius: size * 0.22 });
        r.line(x + size * 0.25, cy, x + size * 0.5, cy, 2, C.foam);
        r.line(x + size * 0.5, y + size * 0.7, x + size * 0.75, y + size * 0.7, 2, C.foam);
      } else {
        r.rect(x + 2, y + 2, size - 4, size - 4, C.thin, { radius: size * 0.1 });
        for (const [ax, ay, bx, by] of [[0.12, 0.3, 0.46, 0.46], [0.46, 0.46, 0.38, 0.88], [0.46, 0.46, 0.86, 0.58], [0.62, 0.52, 0.72, 0.14]]) r.line(x + ax * size, y + ay * size, x + bx * size, y + by * size, 2, C.crack);
      }
    } else if (tile === 's') {
      r.rect(x + size * 0.05, y + size * 0.05, size * 0.9, size * 0.9, C.snowShade, { radius: size * 0.3 });
      for (const [dx, dy, radius] of [[-0.14, -0.1, 0.26], [0.16, -0.06, 0.24], [0, 0.15, 0.25]]) r.circle(cx + dx * size, cy + dy * size, radius * size, C.igloo);
    } else if (tile === '#') {
      drawFir2d(r, cx, cy, size);
    } else if (tile === 'f' && !isGoneNow(s, rules, cell, at, r.reducedMotion)) drawFish(r, cx + size * 0.06, cy, size * 0.36);
    else if (tile === 'x') {
      r.circle(cx, cy + size * 0.05, size * 0.46, [0.05, 0.15, 0.25, 0.3]);
      r.circle(cx, cy, size * 0.45, C.block);
      r.circle(cx, cy, size * 0.42, C.igloo);
      r.circle(cx, cy, size * 0.27, C.block, { stroke: 2 });
      for (let i = 0; i < 6; i++) r.line(cx + Math.sin(i * 1.047 + 0.5) * size * 0.28, cy - Math.cos(i * 1.047 + 0.5) * size * 0.28, cx + Math.sin(i * 1.047 + 0.5) * size * 0.41, cy - Math.cos(i * 1.047 + 0.5) * size * 0.41, 2, C.block);
      const isReady = rules.fish.every((one) => isGoneNow(s, rules, one, at, r.reducedMotion));
      r.rect(cx - size * 0.15, cy + size * 0.16, size * 0.3, size * 0.32, C.door, { radius: size * 0.1 });
      // A light in the door once every fish is there.
      if (isReady) r.rect(cx - size * 0.1, cy + size * 0.22, size * 0.2, size * 0.24, C.glow, { radius: size * 0.07 });
    }
  }
  const hop = s.joy >= 0 && !r.reducedMotion ? Math.abs(Math.sin(s.joy * 9.4)) * size * 0.2 : 0;
  drawPenguin(r, left + (at.x + 0.5) * size, top + (at.y + 0.5) * size - hop, size, s);
}

function drawPenguin(r: Renderer, x: number, y: number, size: number, s: Shown) {
  const spot = (ahead: number, aside: number) => [x + (DX[s.dir] * ahead - DY[s.dir] * aside) * size, y + (DY[s.dir] * ahead + DX[s.dir] * aside) * size] as const;
  const isSliding = s.t < 1 && !r.reducedMotion;
  const wing = isSliding ? 0.38 : 0.3;
  r.circle(x, y + size * 0.06, size * 0.34, [0.05, 0.12, 0.2, 0.3]);
  for (const side of [-1, 1]) {
    r.line(...spot(0.02, side * 0.2), ...spot(-0.12, side * wing), size * 0.13, C.back);
    r.circle(...spot(-0.3, side * 0.1), size * 0.07, C.beak);
  }
  r.circle(x, y, size * 0.32, C.belly);
  r.circle(x, y, size * 0.295, C.back);
  r.circle(...spot(0.08, 0), size * 0.235, C.scarfDark);
  r.circle(...spot(0.08, 0), size * 0.21, C.scarf);
  r.circle(...spot(0.1, 0), size * 0.17, C.back);
  r.line(...spot(0.2, 0), ...spot(0.36, 0), size * 0.09, C.beak);
  for (const side of [-1, 1]) {
    r.circle(...spot(0.17, side * 0.1), size * 0.05, C.belly);
    r.circle(...spot(0.18, side * 0.1), size * 0.028, C.eye);
  }
}
