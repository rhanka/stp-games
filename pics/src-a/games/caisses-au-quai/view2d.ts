/** The quay seen from above, and what both views share: its colours, and where things are between two positions. */
import { hex, mix, withAlpha } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import type { Shown } from '../../tiles/game';
import type { Grid, Room } from '../../tiles/layout';
import { type Board, cellAt, DX, DY } from '../../tiles/rules';
import { BEYOND, ease, hash } from '../../tiles/numbers';
import { cratesOf, type Quay } from './rules';

export const C = {
  plank: [hex(0xc9a074), hex(0xbf9366), hex(0xd2ab80)], beam: hex(0x7c5636), post: hex(0x8d6440),
  crate: hex(0xd18a42), slat: hex(0xf2c27c), done: hex(0x3f9c6b), tick: hex(0x1c6440), doneSlat: hex(0xbfe8b4), nail: hex(0x5b3a20),
  barrel: hex(0x9a5a34), hoop: hex(0x4b5661), rope: hex(0xe0c48e), lid: hex(0xb9794b),
  mark: hex(0xfff1cf), markEdge: hex(0x1f5d7a),
  coat: hex(0xf2bf2b), coatDark: hex(0xb57f0e), jersey: hex(0xf7f1e3), stripe2: hex(0x2c4a63), fur: hex(0x7d5238), furLight: hex(0xe9d2b0), boot: hex(0x3f5a4a), nose: hex(0x2b1b18), eye: hex(0x231a18), funnel: hex(0xd8392f), stone: hex(0xb3ad9c), pale: hex(0xd8d2bf),
  hull: hex(0xb83b34), stripe: hex(0xf6ead2), cabin: hex(0xf3e3c3), roof: hex(0x2e6d8c), glass: hex(0x9fd4e6), smoke: hex(0xf4f1ea), flag: hex(0xf0b429),
  sea: hex(0x3f9fb5), night: hex(0x1d4c66), foam: hex(0xd8f1f2),
};


/** Where the things of a position are between two of them: crates keep their place in the list but one, which slides. */
export function between(from: string, to: string, t: number): { crates: { cell: number; to: number; t: number }[]; porter: { cell: number; to: number; t: number } } {
  const [before, after] = [cratesOf(from), cratesOf(to)];
  const left = before.filter((cell) => !after.includes(cell));
  const come = after.filter((cell) => !before.includes(cell));
  return {
    crates: before.map((cell) => (left[0] === cell && come.length > 0 ? { cell, to: come[0], t } : { cell, to: cell, t: 0 })),
    porter: { cell: cellAt(from, 0), to: cellAt(to, 0), t },
  };
}

/** A rowing boat, `size` long. */
function drawBoat2d(r: Renderer, x: number, y: number, size: number, color: Color) {
  const k = size / 68;
  const plank = (dx: number, dy: number, w: number, h: number, paint: Color, radius: number) => r.rect(x + dx * k, y + dy * k, w * k, h * k, paint, { radius: radius * k });
  plank(-34, -14, 68, 28, C.beam, 14);
  plank(-32, -12, 64, 24, color, 12);
  plank(-24, -8, 48, 16, C.plank[0], 7);
  for (const at of [-10, 8]) plank(at, -9, 6, 18, C.beam, 1);
}
function drawBuoy2d(r: Renderer, x: number, y: number, size: number) {
  r.circle(x, y, size, withAlpha(C.foam, 0.4));
  r.circle(x, y, size * 0.8, C.hull);
  r.circle(x, y, size * 0.52, C.stripe);
  r.circle(x, y, size * 0.24, C.hull);
}

export function drawGround(r: Renderer, s: Shown, rooms: readonly Room[] | null) {
  const { dark } = r.theme;
  const sea = dark ? C.night : C.sea;
  r.clear(sea);
  const foam = withAlpha(C.foam, dark ? 0.16 : 0.34);
  for (let i = 0; i < 14; i++) {
    const swell = r.reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(s.time * 0.8 + i * 1.9);
    const [x, y] = [hash(i + 3) * r.width, hash(i + 40) * (r.height + BEYOND) - BEYOND / 2];
    r.line(x, y, x + 14 + 16 * swell, y, 2, foam);
  }
  if (rooms) {
    rooms.forEach(({ x, y, size }, i) => {
      drawBoat2d(r, x, y - size * 0.1, size, i ? C.done : C.roof);
      drawBuoy2d(r, x + size * 0.2, y + size * 0.4, size * 0.09);
    });
    return;
  }
  // The stones of the harbour above and below, with what waits on them, and rowing boats: two of them beside the head, where the smallest phone shows them whole.
  for (const [y, edge] of [[-BEYOND - 82, -88], [582, 582]]) {
    r.rect(-BEYOND, y, r.width + 2 * BEYOND, BEYOND, dark ? mix(C.stone, C.night, 0.55) : C.stone);
    r.rect(-BEYOND, edge, r.width + 2 * BEYOND, 6, dark ? mix(C.pale, C.night, 0.45) : C.pale);
  }
  for (const [x, y, size] of [[24, -132, 34], [62, -128, 30], [300, 596, 36], [272, 618, 30]]) drawCrate2d(r, x, y, size, false);
  drawBuoy2d(r, 180, 552, 8);
  for (const [x, y] of [[318, -112], [286, -118], [40, 612], [74, 604]]) drawBarrel2d(r, x, y, 34);
  for (const [x, y, color] of [[36, 20, C.roof], [325, 16, C.done], [112, -66, C.hull], [256, -62, C.roof]] as const) {
    drawBoat2d(r, x, y, 62, color);
  }
}

export function drawFlat(r: Renderer, s: Shown, grid: Grid, board: Board, rules: Quay) {
  const { width } = board;
  drawQuay(r, grid, board, rules);
  const { size } = grid;
  const t = r.reducedMotion ? 1 : ease(s.t);
  const { crates, porter } = between(s.from, s.to, t);
  const at = ({ cell, to, t: way }: { cell: number; to: number; t: number }) => ({
    x: grid.x + ((cell % width) + ((to % width) - (cell % width)) * way) * size,
    y: grid.y + (Math.floor(cell / width) + (Math.floor(to / width) - Math.floor(cell / width)) * way) * size,
  });
  for (const crate of crates) {
    const { x, y } = at(crate);
    drawCrate2d(r, x, y, size, rules.isMark(crate.t > 0.5 ? crate.to : crate.cell));
  }
  const { x, y } = at(porter);
  drawPorter2d(r, x + size / 2, y + size / 2, size, s);
}

export function drawQuay(r: Renderer, { x, y, size }: Grid, { width, height }: Board, rules: Quay) {
  const edge = size * 0.3;
  r.rect(x - edge, y - edge + 4, width * size + 2 * edge, height * size + 2 * edge, [0, 0, 0, 0.22], { radius: edge * 0.7 });
  r.rect(x - edge, y - edge, width * size + 2 * edge, height * size + 2 * edge, C.beam, { radius: edge * 0.7 });
  for (let row = 0; row < height * 2; row++) r.rect(x - edge * 0.4, y + (row * size) / 2 + 0.5, width * size + edge * 0.8, size / 2 - 1, C.plank[row % 3]);
  for (let column = 1; column < width; column++) r.rect(x + column * size - 0.5, y, 1, height * size, withAlpha(C.beam, 0.4));
  for (let cell = 0; cell < width * height; cell++) {
    const [left, top] = [x + (cell % width) * size, y + Math.floor(cell / width) * size];
    const [cx, cy] = [left + size / 2, top + size / 2];
    if (rules.isMark(cell)) {
      r.rect(left + size * 0.08, top + size * 0.08, size * 0.84, size * 0.84, C.markEdge, { radius: size * 0.08 });
      r.rect(left + size * 0.15, top + size * 0.15, size * 0.7, size * 0.7, C.mark, { radius: size * 0.05 });
      const arm = size * 0.2;
      r.line(cx - arm, cy - arm, cx + arm, cy + arm, size * 0.12, C.markEdge);
      r.line(cx - arm, cy + arm, cx + arm, cy - arm, size * 0.12, C.markEdge);
    }
    if (rules.isFree(cell)) continue;
    drawBarrel2d(r, cx, cy, size);
  }
}

function drawBarrel2d(r: Renderer, x: number, y: number, size: number) {
  r.circle(x, y + size * 0.05, size * 0.45, [0, 0, 0, 0.25]);
  r.circle(x, y, size * 0.43, C.barrel);
  r.circle(x, y, size * 0.43, C.hoop, { stroke: size * 0.07 });
  r.circle(x, y, size * 0.31, C.lid);
  for (const k of [-0.12, 0.05]) r.line(x - size * 0.24, y + k * size, x + size * 0.24, y + k * size, 1.5, withAlpha(C.beam, 0.6));
}

export function drawCrate2d(r: Renderer, x: number, y: number, size: number, isDone: boolean) {
  const [wood, slat] = isDone ? [C.done, C.doneSlat] : [C.crate, C.slat];
  const [left, top, side] = [x + size * 0.09, y + size * 0.09, size * 0.82];
  r.rect(left, top + size * 0.06, side, side, [0, 0, 0, 0.3], { radius: size * 0.08 });
  r.rect(left, top, side, side, C.nail, { radius: size * 0.08 });
  r.rect(left + 1.5, top + 1.5, side - 3, side - 3, slat, { radius: size * 0.07 });
  r.rect(left + size * 0.13, top + size * 0.13, side - size * 0.26, side - size * 0.26, wood);
  const [a, b] = [left + size * 0.17, left + side - size * 0.17];
  if (isDone) {
    // A tick on a round seal: it differs by its shape too.
    const [cx, cy] = [x + size / 2, y + size / 2];
    r.circle(cx, cy, size * 0.24, C.mark);
    r.line(cx - size * 0.11, cy + size * 0.01, cx - size * 0.03, cy + size * 0.1, size * 0.07, C.tick);
    r.line(cx - size * 0.03, cy + size * 0.1, cx + size * 0.12, cy - size * 0.09, size * 0.07, C.tick);
  } else r.line(a, top + side - size * 0.17, b, top + size * 0.17, size * 0.11, slat);
}

export function drawPorter2d(r: Renderer, x: number, y: number, size: number, s: Shown) {
  const hop = s.joy >= 0 && !r.reducedMotion ? Math.abs(Math.sin(s.joy * 9.4)) * size * 0.18 : 0;
  const swing = s.t < 1 && !r.reducedMotion ? Math.sin(s.time * 13) * size * 0.05 : 0;
  // A pale ring with a dark edge, as in 3D.
  r.circle(x, y, size * 0.47, C.eye);
  r.circle(x, y, size * 0.43, C.jersey);
  r.circle(x, y + size * 0.06, size * 0.35, [0, 0, 0, 0.25]);
  const top = y - hop;
  /** `ahead` and `aside` in tiles, from the middle of the otter. */
  const at = (ahead: number, aside: number) => [x + (DX[s.dir] * ahead - DY[s.dir] * aside) * size, top + (DY[s.dir] * ahead + DX[s.dir] * aside) * size] as const;
  const dot = (ahead: number, aside: number, radius: number, color: Color) => r.circle(...at(ahead, aside), radius * size, color);
  // A thick tail behind, two paws in front, a yellow oilskin with its striped collar, and a round head.
  r.line(...at(-0.2, 0), ...at(-0.44, 0.04), size * 0.15, C.fur);
  for (const side of [-1, 1]) dot(0.24 + (side * swing) / size, side * 0.22, 0.08, C.fur);
  dot(0, 0, 0.33, C.coatDark);
  dot(0, 0, 0.305, C.coat);
  dot(0.02, 0, 0.255, C.jersey);
  dot(0.02, 0, 0.245, C.stripe2);
  dot(0.02, 0, 0.225, C.jersey);
  for (const side of [-1, 1]) dot(-0.06, side * 0.19, 0.045, C.fur);
  dot(0.04, 0, 0.2, C.fur);
  dot(0.12, 0, 0.145, C.furLight);
  dot(0.25, 0, 0.04, C.nose);
  for (const side of [-1, 1]) dot(0.13, side * 0.1, 0.028, C.eye);
  // The rain hat, on the back of the head.
  dot(-0.11, 0, 0.19, C.coatDark);
  dot(-0.11, 0, 0.17, C.coat);
  dot(-0.11, 0, 0.1, C.coatDark);
  dot(-0.11, 0, 0.085, C.coat);
}

/** A pennant of the boat, for a stage of the path. */
export function drawPennant(r: Renderer, x: number, y: number, size: number, won: boolean) {
  const pale: Color = [0.62, 0.55, 0.45, 1];
  r.line(x - size * 0.6, y - size, x - size * 0.6, y + size, 3, won ? C.post : pale);
  if (won) {
    r.poly([x - size * 0.5, y - size * 0.95, x + size * 0.95, y - size * 0.35, x - size * 0.5, y + size * 0.25], C.funnel);
    r.circle(x - size * 0.12, y - size * 0.36, size * 0.2, C.mark);
  } else {
    r.line(x - size * 0.5, y - size * 0.9, x + size * 0.85, y - size * 0.35, 2, pale);
    r.line(x + size * 0.85, y - size * 0.35, x - size * 0.5, y + size * 0.2, 2, pale);
  }
}
