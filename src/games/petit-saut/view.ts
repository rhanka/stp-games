/** Draws the world in a pseudo-3D view: rows from far to near, raised banks, side faces and soft shadows. */
import { mix, withAlpha } from '../../gl/color';
import type { Color, Renderer, Theme } from '../../gl/types';
import { CELL, FIELD_HEIGHT, PAD, padButton, ROW_DEPTH, VIEW } from './layout';
import {
  type Block, BUMP_TIME, COLUMNS, type Direction, END_TIME, HOP_TIME, type Item, itemX, type Lane, type Meadow, type Row, rowAt,
  type World,
} from './rules';

/** Front edge of the camera row. */
const ANCHOR = 360;
/** Heights lean to the left, which shows the right side face of every box. */
const LEAN = 0.25;
const ELEVATION: Record<Row['kind'], number> = { meadow: 9, path: 4, stream: 0 };
const LOG_HEIGHT = 9;

export interface Palette {
  /** Towards the darkest and the lightest colour of the theme. */
  shade(color: Color, amount: number): Color;
  light(color: Color, amount: number): Color;
  shadow: Color;
  ground: Record<Row['kind'], Color>;
  leaf: Color;
  stone: Color;
  wood: Color;
  hay: Color;
  pumpkin: Color;
  spines: Color;
  face: Color;
  ink: Color;
}

export function createPalette(theme: Theme): Palette {
  const dark = theme.dark ? theme.background : theme.inverse;
  const bright = theme.dark ? theme.inverse : theme.background;
  const [blue, orange, , teal, green, yellow] = theme.pieces;
  const shade = (color: Color, amount: number) => mix(color, dark, amount);
  const light = (color: Color, amount: number) => mix(color, bright, amount);
  const base = theme.background;
  return {
    shade,
    light,
    shadow: withAlpha(dark, 0.22),
    ground: {
      meadow: mix(green, base, 0.52),
      path: mix(mix(orange, yellow, 0.5), base, 0.62),
      stream: mix(mix(blue, teal, 0.45), base, 0.4),
    },
    leaf: shade(green, 0.2),
    stone: theme.borderStrong,
    wood: shade(orange, 0.38),
    hay: yellow,
    pumpkin: orange,
    spines: shade(orange, 0.68),
    face: light(orange, 0.72),
    ink: dark,
  };
}

const screenX = (x: number) => (x + 0.5) * CELL;
/** Stable variety for the scenery, without touching the seeded generator. */
export const scatter = (row: number, column: number) => (((row * 73 + column * 151 + 7) % 97) + 97) % 97;

/** A box standing on the ground: `y` is its front edge, `depth` goes away from the viewer. */
function box(r: Renderer, p: Palette, x: number, y: number, width: number, depth: number, height: number, color: Color): void {
  const lean = height * LEAN;
  const right = x + width;
  r.poly([x, y, right, y, right - lean, y - height, x - lean, y - height], color);
  r.poly([right, y, right, y - depth, right - lean, y - depth - height, right - lean, y - height], p.shade(color, 0.28));
  r.rect(x - lean, y - height - depth, width, depth, p.light(color, 0.25));
}

function shadow(r: Renderer, p: Palette, x: number, y: number, width: number, depth: number): void {
  r.rect(x - width / 2 + 3, y - depth / 2, width, depth, p.shadow, { radius: depth / 2 });
}

function drawBlock(r: Renderer, p: Palette, block: Block, x: number, y: number): void {
  shadow(r, p, x, y - 9, 34, 15);
  if (block === 'bush') {
    r.circle(x - 8, y - 14, 10, p.shade(p.leaf, 0.25));
    r.circle(x + 8, y - 14, 10, p.shade(p.leaf, 0.35));
    r.circle(x, y - 21, 12, p.leaf);
    r.circle(x - 4, y - 25, 5, p.light(p.leaf, 0.25));
    for (const [dx, dy] of [[-9, -15], [7, -19], [2, -11]]) r.circle(x + dx, y + dy, 2, p.face);
  } else if (block === 'stone') {
    r.poly([x - 16, y - 6, x - 13, y - 18, x + 13, y - 18, x + 16, y - 6, x + 10, y - 3, x - 11, y - 3], p.shade(p.stone, 0.25));
    r.poly([x - 13, y - 18, x - 6, y - 27, x + 7, y - 26, x + 13, y - 18, x + 4, y - 14, x - 6, y - 14], p.light(p.stone, 0.2));
  } else {
    r.rect(x - 12, y - 20, 24, 17, p.shade(p.wood, 0.15), { radius: 5 });
    r.rect(x - 12, y - 27, 24, 13, p.light(p.wood, 0.5), { radius: 6.5 });
    r.rect(x - 7, y - 24, 14, 7, p.wood, { radius: 3.5, stroke: 1.5 });
  }
}

function drawMeadow(r: Renderer, p: Palette, meadow: Meadow, index: number, y: number): void {
  for (let column = 0; column < COLUMNS; column++) {
    const block = meadow.blocks[column];
    const x = screenX(column);
    if (block) {
      drawBlock(r, p, block, x, y - 5);
      continue;
    }
    const seed = scatter(index, column);
    const tx = x - 10 + (seed % 20);
    if (seed % 3 === 0) {
      for (const lean of [-4, 0, 4]) r.line(tx, y - 12, tx + lean, y - 18, 1.5, p.leaf);
    } else if (seed % 7 === 1) {
      r.line(tx, y - 12, tx, y - 19, 1.5, p.leaf);
      for (const [dx, dy] of [[-2.5, 0], [2.5, 0], [0, -2.5], [0, 2.5]]) r.circle(tx + dx, y - 21 + dy, 2, p.light(p.hay, 0.6));
      r.circle(tx, y - 21, 1.6, p.pumpkin);
    }
  }
}

function drawCart(r: Renderer, p: Palette, item: Item, x: number, y: number, forward: 1 | -1): void {
  const width = item.size * CELL;
  const left = x - width / 2;
  shadow(r, p, x, y - 13, width + 6, 26);
  // The shaft shows which way the cart rolls.
  const nose = x + (forward * width) / 2;
  r.line(nose, y - 13, nose + forward * 9, y - 10, 3, p.wood);
  r.circle(nose + forward * 10, y - 10, 3, p.wood);
  box(r, p, left, y - 8, width, 20, 9, p.wood);
  const top = y - 19;
  if (item.cargo === 'hay') {
    r.rect(left + 2, top - 19, width - 9, 22, p.hay, { radius: 10 });
    for (let i = 0; i < 4; i++) {
      const sx = left + 10 + (i * (width - 24)) / 3;
      r.line(sx, top - 3, sx + 4, top - 12, 1.5, p.shade(p.hay, 0.3));
    }
  } else if (item.cargo === 'pumpkins') {
    const count = Math.max(2, Math.floor(width / 24));
    for (let i = 0; i < count; i++) {
      const cx = left + 12 + (i * (width - 28)) / (count - 1);
      r.circle(cx, top - 7, 10, p.pumpkin);
      r.rect(cx - 3.5, top - 16, 7, 18, p.shade(p.pumpkin, 0.2), { radius: 3.5, stroke: 1.5 });
      r.line(cx, top - 16, cx + 2, top - 20, 2.5, p.leaf);
    }
  } else {
    const side = (width - 14) / 2;
    for (const cx of [left + 4, left + 8 + side]) {
      box(r, p, cx, top + 2, side, 9, 12, p.light(p.wood, 0.45));
      r.line(cx + 2, top, cx + side - 5, top - 8, 1.5, p.wood);
    }
  }
  for (const wx of [left + 11, left + width - 11]) {
    r.circle(wx, y - 7, 7, p.shade(p.wood, 0.55));
    r.circle(wx, y - 7, 4.5, p.light(p.wood, 0.4), { stroke: 1.5 });
    r.circle(wx, y - 7, 1.5, p.light(p.wood, 0.4));
  }
}

function drawLog(r: Renderer, p: Palette, item: Item, x: number, y: number): void {
  const width = item.size * CELL;
  const left = x - width / 2;
  r.rect(left - 3, y - 13, width + 8, 13, p.shadow, { radius: 6 });
  r.rect(left, y - 33, width, 28, p.shade(p.wood, 0.3), { radius: 13 });
  r.rect(left, y - 35, width, 22, p.light(p.wood, 0.12), { radius: 11 });
  r.rect(left + 10, y - 32, width - 34, 5, p.light(p.wood, 0.35), { radius: 2.5 });
  r.line(left + 18, y - 19, left + width * 0.55, y - 19, 1.5, p.shade(p.wood, 0.3));
  // Cut end with its rings.
  r.circle(left + width - 12, y - 20, 11, p.light(p.wood, 0.55));
  r.circle(left + width - 12, y - 20, 7, p.wood, { stroke: 1.5 });
  r.circle(left + width - 12, y - 20, 2, p.wood);
}

function drawLane(r: Renderer, p: Palette, lane: Lane, y: number, time: number): void {
  const forward = lane.velocity > 0 ? 1 : -1;
  const ground = p.ground[lane.kind];
  if (lane.kind === 'path') {
    r.rect(0, y - 35, VIEW.width, 3, p.shade(ground, 0.12));
    r.rect(0, y - 11, VIEW.width, 3, p.shade(ground, 0.12));
    for (let x = 45; x < VIEW.width; x += 90) {
      for (const dy of [-5, 5]) r.line(x - forward * 5, y - 21 + dy, x, y - 21, 2, p.shade(ground, 0.25));
    }
  } else {
    // Ripples drift with the current.
    const drift = (((lane.velocity * time * CELL) % 60) + 60) % 60;
    for (let x = drift - 60; x < VIEW.width + 20; x += 60) {
      r.line(x, y - 36, x + 16, y - 36, 2, p.light(ground, 0.5));
      r.line(x + 30, y - 6, x + 44, y - 6, 2, p.light(ground, 0.5));
    }
  }
  for (const item of lane.items) {
    const x = screenX(itemX(lane, item, time));
    const reach = (item.size * CELL) / 2 + 16;
    if (x < -reach || x > VIEW.width + reach) continue;
    if (lane.kind === 'path') drawCart(r, p, item, x, y - 4, forward);
    else drawLog(r, p, item, x, y);
  }
}

export const HEADING: Record<Direction, readonly [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

function drawHedgehog(r: Renderer, p: Palette, x: number, y: number, facing: Direction): void {
  const [hx, hy] = HEADING[facing];
  const cx = x;
  const cy = y - 13;
  for (const side of [-1, 1]) r.circle(cx + (hx === 0 ? side * 7 : side * 5), y - 2, 3.5, p.face);
  r.circle(cx, cy, 14, p.light(p.spines, 0.75));
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6;
    const ax = Math.cos(angle);
    const ay = Math.sin(angle);
    r.poly([cx + ax * 17, cy + ay * 16, cx - ay * 4 + ax * 10, cy + ax * 4 + ay * 10, cx + ay * 4 + ax * 10, cy - ax * 4 + ay * 10], p.spines);
  }
  r.circle(cx, cy, 12.5, p.spines);
  for (const [dx, dy] of [[-5, -4], [0, -6], [5, -4], [-3, 1], [3, 1]]) {
    r.line(cx + dx - hx * 4, cy + dy, cx + dx - hx * 7, cy + dy - 3, 1.5, p.light(p.spines, 0.45));
  }
  if (facing === 'up') {
    // Seen from behind: two ears and the tip of the nose.
    for (const side of [-1, 1]) r.circle(cx + side * 7, cy - 10, 3.5, p.face);
    r.circle(cx, cy - 15, 2.5, p.ink);
    return;
  }
  const fx = cx + hx * 8;
  const fy = cy + 3 + hy * 2;
  r.circle(fx, fy, 8, p.face);
  if (hy !== 0) {
    for (const side of [-1, 1]) r.circle(fx + side * 3.5, fy - 2, 1.7, p.ink);
    r.circle(fx, fy + 3, 2.3, p.ink);
  } else {
    r.circle(fx + hx * 7, fy + 2, 4, p.face);
    r.circle(fx + hx * 10.5, fy + 1, 2.3, p.ink);
    r.circle(fx + hx * 2, fy - 2, 1.8, p.ink);
  }
}

/** Rolled up and safe: a spiny ball with a sleepy smile. */
function drawBall(r: Renderer, p: Palette, x: number, y: number, turn: number): void {
  for (let i = 0; i < 14; i++) {
    const angle = turn + (i * Math.PI) / 7;
    const ax = Math.cos(angle);
    const ay = Math.sin(angle);
    r.poly([x + ax * 18, y + ay * 18, x - ay * 4 + ax * 11, y + ax * 4 + ay * 11, x + ay * 4 + ax * 11, y - ax * 4 + ay * 11], p.spines);
  }
  r.circle(x, y, 13.5, p.spines);
  r.circle(x, y + 2, 7.5, p.face);
  for (const side of [-1, 1]) r.line(x + side * 4.5, y + 1, x + side * 2, y + 1, 1.5, p.ink);
  r.circle(x, y + 4.5, 1.8, p.ink);
}

const surfaceOf = (row: Row) => ELEVATION[row.kind] + (row.kind === 'stream' ? LOG_HEIGHT : 0);

function drawHero(r: Renderer, p: Palette, world: World, frontY: (row: number) => number): void {
  const { hog, end } = world;
  const row = rowAt(world, hog.row);
  if (end) {
    const t = r.reducedMotion ? 1 : 1 - (1 - end.elapsed / END_TIME) ** 2;
    const x = screenX(hog.x);
    if (end.cause === 'water') {
      const y = frontY(hog.row) - 27;
      const ring = p.light(p.ground.stream, 0.6);
      r.circle(x, y + 3, 18 + 12 * t, withAlpha(ring, 1 - 0.5 * t), { stroke: 2.5 });
      r.circle(x, y + 3, 17 + 5 * t, ring, { stroke: 2 });
      drawBall(r, p, x, y - 4 * (1 - t), 0);
      return;
    }
    // The ball rolls to the near side of the path while the cart waits.
    const forward = row.kind !== 'meadow' && row.velocity < 0 ? -1 : 1;
    const bx = Math.min(VIEW.width - 20, Math.max(20, x + forward * 14 * t));
    const by = frontY(hog.row) - 24 + 14 * t;
    shadow(r, p, bx, by + 14, 30, 11);
    drawBall(r, p, bx, by, forward * t * Math.PI * 2);
    return;
  }
  if (hog.hop) {
    const { fromRow, fromX, toRow, toX, elapsed } = hog.hop;
    const t = r.reducedMotion ? 1 : Math.min(1, elapsed / HOP_TIME);
    const ground = mixNumber(frontY(fromRow) - surfaceOf(rowAt(world, fromRow)), frontY(toRow) - surfaceOf(rowAt(world, toRow)), t) - 11;
    const x = screenX(mixNumber(fromX, toX, t));
    shadow(r, p, x, ground - 1, 26, 10);
    drawHedgehog(r, p, x, ground - Math.sin(Math.PI * t) * 15, hog.facing);
    return;
  }
  const nudge = hog.bump === null || r.reducedMotion ? 0 : Math.sin((Math.PI * hog.bump) / BUMP_TIME) * 5;
  const [hx, hy] = HEADING[hog.facing];
  const x = screenX(hog.x) + hx * nudge;
  const ground = frontY(hog.row) - surfaceOf(row) - 11 + hy * nudge;
  shadow(r, p, x, ground - 1, 28, 11);
  drawHedgehog(r, p, x, ground, hog.facing);
}

export const mixNumber = (a: number, b: number, t: number) => a + (b - a) * t;

function drawPad(r: Renderer, pressed: Direction | null): void {
  const { theme } = r;
  r.rect(0, FIELD_HEIGHT, VIEW.width, VIEW.height - FIELD_HEIGHT, theme.surface);
  r.rect(0, FIELD_HEIGHT, VIEW.width, 1.5, theme.border);
  for (const direction of PAD) {
    const { x, y, width, height } = padButton(direction);
    const main = direction === 'up';
    const down = direction === pressed;
    const top = down ? y + 3 : y;
    r.rect(x, y + 3, width, height - 3, theme.borderStrong, { radius: 12 });
    r.rect(x, top, width, height - 3, main ? theme.accent : theme.raised, { radius: 12 });
    if (!main) r.rect(x, top, width, height - 3, theme.borderStrong, { radius: 12, stroke: 1.5 });
    const cx = x + width / 2;
    const cy = top + (height - 3) / 2;
    const [hx, hy] = HEADING[direction];
    const color = main ? theme.accentText : theme.text;
    r.line(cx - hx * 11, cy - hy * 11, cx + hx * 4, cy + hy * 4, 5, color);
    r.poly([cx + hx * 14, cy + hy * 14, cx + hx * 2 - hy * 10, cy + hy * 2 + hx * 10, cx + hx * 2 + hy * 10, cy + hy * 2 - hx * 10], color);
  }
}

/** Texts and buttons, the same over both views. */
export function drawControls(r: Renderer, world: World, pressed: Direction | null): void {
  if (world.best === 0 && !world.end) {
    const hint = 'Touche le décor ou presse Entrée';
    const width = r.measureText(hint, 15, { weight: 'bold' }) + 32;
    r.rect((VIEW.width - width) / 2, 14, width, 36, r.theme.raised, { radius: 18 });
    r.rect((VIEW.width - width) / 2, 14, width, 36, r.theme.borderStrong, { radius: 18, stroke: 1.5 });
    r.text(hint, VIEW.width / 2, 32, 15, r.theme.text, { weight: 'bold' });
  }
  drawPad(r, pressed);
}

/** `camera` is the row, possibly fractional, held near the bottom of the view. */
export function drawScene(r: Renderer, world: World, camera: number, pressed: Direction | null): void {
  const p = createPalette(r.theme);
  const frontY = (row: number) => ANCHOR + (camera - row) * ROW_DEPTH;
  const { hog } = world;
  // Drawn with the nearest row it touches: the ball beside a cart rolls onto the edge of the next row.
  const heroRow = hog.hop ? Math.min(hog.hop.fromRow, hog.hop.toRow) : world.end?.cause === 'cart' ? hog.row - 1 : hog.row;
  const far = Math.min(world.rows.length - 1, Math.ceil(camera + ANCHOR / ROW_DEPTH) + 1);
  const near = Math.floor(camera - (FIELD_HEIGHT - ANCHOR) / ROW_DEPTH) - 1;
  r.clear();
  for (let index = far; index >= near; index--) {
    const row = rowAt(world, index);
    const y = frontY(index) - ELEVATION[row.kind];
    const ground = p.ground[row.kind];
    r.rect(0, y - ROW_DEPTH, VIEW.width, ROW_DEPTH, index % 2 === 0 ? ground : p.shade(ground, 0.05));
    // Front face of the bank; a nearer row that is as high hides it.
    r.rect(0, y, VIEW.width, ELEVATION[row.kind], p.shade(ground, 0.32));
    if (row.kind === 'meadow') drawMeadow(r, p, row, index, y);
    else drawLane(r, p, row, y, world.time);
    if (index > 0 && index % 10 === 0) {
      // Small milestone at the side of the row.
      r.rect(4, y - 40, 30, 17, r.theme.raised, { radius: 4 });
      r.rect(4, y - 40, 30, 17, r.theme.borderStrong, { radius: 4, stroke: 1.5 });
      r.text(String(index), 19, y - 31, 12, r.theme.text, { weight: 'bold' });
    }
    if (index === heroRow) drawHero(r, p, world, frontY);
  }
  drawControls(r, world, pressed);
}
