/** A room in plain blocks, seen from the side, all of it at once. */
import type { Color, Renderer } from '../../gl/types';
import { type Level, type State, TILE, tileAt } from '../../platform';
import { type Dive, diverOf, type Landing, seaOf } from './dive';
import { CORD, type Cues } from './cues';
import type { Framing } from './framing';
import { type Point, type Pose, poseOf } from './pose';
import { chance } from './ruin3d';
import { faint, GOAL, INK, tone } from './theme';
import { PULL, type Thumbs } from './thumbs';
import type { Neighbours } from './view3d';

/** Logical units of what is seen. */
export interface Size { readonly width: number; readonly height: number }
/** Where a place of the room is on the screen. */
export const across = ({ x, tile }: Framing, { width }: Size, at: number): number => width / 2 + (at - x) * tile;
export const down = ({ y, tile }: Framing, { height }: Size, at: number): number => height / 2 - (at - y) * tile;

export function drawFlat(r: Renderer, dive: Dive, state: State, framing: Framing, size: Size, landing: Landing | null, still: boolean, { above, below }: Neighbours = {}, cues?: Cues): void {
  const { level, room } = dive;
  const { tile } = framing;
  const px = (x: number) => across(framing, size, x);
  const py = (y: number) => down(framing, size, y);
  const rect = (x: number, y: number, w: number, h: number, color: Color, radius = 0) => r.rect(px(x), py(y + h), w * tile, h * tile, color, radius ? { radius: radius * tile } : undefined);
  const line = (x: number, y: number, toX: number, toY: number, wide: number, color: Color) => r.line(px(x), py(y), px(toX), py(toY), wide * tile, color);
  const diver = diverOf(state);
  const time = still ? 0 : state.steps / 60;
  r.clear(INK.deep);
  // The rock of the citadel goes on around the room.
  for (let y = -8; y < level.height + 6; y++) for (let x = -10; x < level.width + 10; x += 2) if (x < 0 || x >= level.width || y < 0 || y >= level.height) rect(x + (y & 1), y, 1.94, 0.94, tone(INK.wallShade, 0.8 + 0.35 * ((((x * 7 + y * 13) % 5) + 5) % 5) / 5), 0.12);
  // The rooms over and under this one, put out.
  const asleep = (other: Level | undefined, from: number) => {
    if (!other) return;
    rect(0, from, other.width, other.height, INK.deep);
    for (let y = 0; y < other.height; y++) for (let x = 0; x < other.width; x++) if (tileAt(other, x, y) & TILE.solid) rect(x, from + y, 1.01, 1.01, tone(INK.stone, tileAt(other, x, y + 1) & TILE.solid ? 0.26 : 0.34));
  };
  asleep(above, level.height); asleep(below, -(below?.height ?? 0));
  rect(0, 0, level.width, level.height, INK.wall);
  r.circle(px(diver.x), py(diver.y + 1), 3.4 * tile, faint(INK.lit, 0.85), { halo: true });
  room.waters.pools.forEach(({ x, y, w }, i) => {
    const deep = state.own[i] / w;
    if (deep < 0.02) return;
    rect(x, y, w, deep, INK.waterDeep);
    rect(x, y + deep - 0.1, w, 0.1, INK.waterLine);
    for (let j = 0; j < w; j++) rect(x + j + 0.3 + 0.2 * Math.sin(time * 1.4 + j * 2), y + deep - 0.3, 0.4, 0.06, INK.foam);
  });
  const sea = seaOf(dive, state.steps);
  if (sea > 0) {
    rect(0, 0, level.width, sea, faint(INK.waterDeep, 0.92));
    rect(0, sea - 0.12, level.width, 0.12, INK.waterLine);
    for (let j = 0; j < level.width; j++) rect(j + 0.3 + 0.2 * Math.sin(time * 1.4 + j * 2), sea - 0.34, 0.4, 0.06, INK.foam);
  }
  for (let y = 0; y < level.height; y++) for (let x = 0; x < level.width; x++) {
    if (!(tileAt(level, x, y) & TILE.solid)) continue;
    rect(x, y, 1.01, 1.01, INK.stone);
    if (!(tileAt(level, x, y + 1) & TILE.solid) && y < level.height - 1) { rect(x, y + 0.8, 1.01, 0.21, INK.stoneEdge); rect(x, y + 0.75, 1.01, 0.05, INK.outline); }
  }
  // The line of the tide in the stone. Its gauge is drawn over both views.
  if (sea > 0) for (const x of [0, level.width - 1]) rect(x, sea - 0.12, 1, 0.12, INK.outline);
  const { door } = room;
  if (door) {
    // The mark in the wall of the basin says how deep the water has to be; the chain says what it lifts.
    const { x, y, w } = room.waters.pools[door.pool];
    const { x: at, y: low } = level.movers![door.mover];
    const lift = Math.min(1, state.own[door.pool] / w / door.deep) * (((diver.broken >> door.mover) & 1) ? 1.8 : 0.15);
    const shake = still || !cues ? 0 : cues.knock * Math.sin(state.steps * 1.3) * 0.06;
    rect(at + 0.1 + shake / 2, low + lift, 0.8, 2 - lift * 0.9, INK.outline);
    for (let j = 0; j < 3; j++) rect(at + 0.18 + shake / 2, low + lift + 0.1 + (j * (2 - lift * 0.9)) / 3, 0.64, (2 - lift * 0.9) / 3 - 0.16, INK.bronze);
    const float = y + Math.max(0.35, state.own[door.pool] / w);
    line(x + w - 0.35 + shake, float, x + w - 0.35, low + 2.4, 0.06, INK.bronze); line(x + w - 0.35, low + 2.4 + shake, at + 0.5, low + 2.4 - shake, 0.06, INK.bronze);
    if (cues && cues.knock > 0) { const far = still ? 1 : 1 - cues.knock; r.circle(px(at + 0.5 + (x + w - at - 0.85) * Math.min(1, far * 1.6)), py(far < 0.62 ? low + 2.4 : low + 2.4 + ((float - low - 2.4) * (far - 0.62)) / 0.38), 0.13 * tile, INK.lantern); } line(at + 0.5, low + 2.4, at + 0.5, low + 2, 0.06, INK.bronze);
    for (const side of [x, x + w - 0.5]) rect(side, y + door.deep - 0.05, 0.5, 0.1, GOAL);
  }
  // A slab: thinner than the stone, with an open seam; cracks spread while it bears a blow.
  level.movers!.forEach(({ x, y }, i) => {
    if (door?.mover === i || (diver.broken >> i) & 1) return;
    const shake = diver.slab === i && !still ? 0.03 * Math.sin(state.steps * 1.7) : 0;
    rect(x + 0.04 + shake, y + 0.55, 0.92, 0.45, INK.crack);
    r.poly([px(x + 0.45 + shake), py(y + 1), px(x + 0.62 + shake), py(y + 1), px(x + 0.42 + shake), py(y + 0.55), px(x + 0.34 + shake), py(y + 0.55)], INK.outline);
    if (diver.slab === i) { line(x + 0.5, y + 0.8, x + 0.9, y + 0.62, 0.06, INK.outline); line(x + 0.5, y + 0.75, x + 0.1, y + 0.92, 0.06, INK.outline); }
  });
  let wheels = 0;
  level.marks.forEach(({ name, x, y }, i) => {
    if (name === 'urchin') {
      for (let j = 0; j < 9; j++) { const [turn, long] = [((j + 0.7 * (chance(j, x) - 0.5)) * Math.PI) / 8, 0.7 + 0.4 * chance(x, j)]; const [across, up] = [Math.cos(turn) * long, Math.sin(turn) * long]; line(x, y + 0.2, x + 0.5 * across, y + 0.2 + 0.5 * up, 0.13, INK.outline); line(x, y + 0.2, x + 0.46 * across, y + 0.2 + 0.46 * up, 0.06, INK.urchin); }
      r.circle(px(x), py(y + 0.24), 0.28 * tile, INK.outline); r.circle(px(x), py(y + 0.24), 0.22 * tile, INK.urchin);
    }
    if (name === 'wheel') {
      const turned = state.own[room.waters.pools.length + wheels++];
      const turn = turned * 1.05;
      rect(x - 0.08, y, 0.16, 0.9, INK.patina);
      if (cues && cues.knock > 0) r.circle(px(x), py(y + 1.1), 0.72 * tile, INK.lantern, { stroke: 0.08 * tile });
      r.circle(px(x), py(y + 1.1), 0.5 * tile, INK.bronze, { stroke: 0.13 * tile });
      for (let j = 0; j < 3; j++) { const angle = turn + (j * Math.PI) / 3; line(x - 0.45 * Math.cos(angle), y + 1.1 - 0.45 * Math.sin(angle), x + 0.45 * Math.cos(angle), y + 1.1 + 0.45 * Math.sin(angle), 0.09, INK.bronze); }
    }
    if (name === 'piece' && !state.taken[i]) { rect(x - 0.3, y + 0.05, 0.6, 0.8, INK.outline, 0.12); rect(x - 0.24, y + 0.1, 0.48, 0.7, INK.ledgeWet, 0.1); line(x - 0.12, y + 0.55, x + 0.12, y + 0.55, 0.07, INK.outline); line(x - 0.12, y + 0.35, x + 0.06, y + 0.35, 0.07, INK.outline); }
    if (name === 'lamp') { const swing = state.taken[i] && !still ? 0.12 * Math.sin(time * 6) : 0; line(x, y + 2, x + swing, y + 1.6, 0.06, INK.bronze); r.poly([px(x - 0.14 + swing), py(y + 1.7), px(x + 0.14 + swing), py(y + 1.7), px(x + 0.32 + swing), py(y + 1.05), px(x - 0.32 + swing), py(y + 1.05)], INK.bronze); if (state.taken[i]) r.circle(px(x + swing), py(y + 1), 0.13 * tile, INK.lantern); }
    if (name === 'exit') { rect(x - 0.5, y, 1.01, 2, INK.outline); for (let j = 0; j < 3; j++) { const at = x - 0.3 + 0.25 * j; r.poly([px(at), py(y + 1.3), px(at + 0.2), py(y + 1), px(at), py(y + 0.7)], INK.lantern); } }
  });
  // Over the urchins: it is what one follows from the water to the door.
  if (door) {
    const { x, y, w } = room.waters.pools[door.pool];
    const float = py(y + Math.max(0.35, state.own[door.pool] / w));
    r.circle(px(x + w - 0.35), float, 0.27 * tile, INK.outline); r.circle(px(x + w - 0.35), float, 0.21 * tile, INK.patina);
  }
  if (landing) {
    // A full ring: on its feet. Half a ring, open at the bottom: by the hands; open at the top: on bent legs. A cross: it is too high. Drops: into the water.
    const { x, y, end } = landing;
    const [cx, cy, size] = [px(x), py(y), 0.42 * tile];
    const arc = (from: number, to: number) => { for (let j = 0; j < 12; j++) { const [a, b] = [from + ((to - from) * j) / 12, from + ((to - from) * (j + 1)) / 12]; r.line(cx + size * Math.cos(a), cy - size * 0.5 * Math.sin(a), cx + size * Math.cos(b), cy - size * 0.5 * Math.sin(b), 2.5, INK.lantern); } };
    if (end === 'lands') arc(0, Math.PI * 2);
    else if (end === 'hands') arc(0, Math.PI);
    else if (end === 'bends') arc(Math.PI, Math.PI * 2);
    else if (end === 'water') for (const side of [-1, 0, 1]) r.circle(cx + side * size * 0.8, cy - (side ? 0 : size * 0.6), 2.5, INK.lantern);
    else { r.line(cx - size * 0.7, cy - size * 0.7, cx + size * 0.7, cy + size * 0.7, 2.5, INK.lantern); r.line(cx - size * 0.7, cy + size * 0.7, cx + size * 0.7, cy - size * 0.7, 2.5, INK.lantern); }
  }
  if (cues) {
    const { drop, stung, flow } = cues;
    const stroke = (x: number, y: number, toX: number, toY: number, wide: number, color: Color) => { line(x, y, toX, toY, wide + 0.08, INK.outline); line(x, y, toX, toY, wide, color); };
    const cross = (x: number, y: number) => { for (const side of [-1, 1]) stroke(x - 0.2, y - 0.2 * side, x + 0.2, y + 0.2 * side, 0.08, INK.lantern); };
    if (drop) {
      const { x, top, floor, hard } = drop;
      const long = Math.min(CORD, top - floor);
      stroke(x, top, x, top - long, 0.05, INK.scarf);
      for (let k = 1; k <= long; k++) stroke(x - 0.09, top - k, x + 0.09, top - k, 0.09, INK.scarf);
      if (hard) cross(x, Math.max(floor + 0.35, top - long - 0.35));
    }
    if (stung) cross(stung.x, stung.y + 1.25);
    // Arrows: down in the basin that empties, up in the one that fills.
    if (flow) for (const [pool, way] of [[room.waters.pools[flow.out], -1], [room.waters.pools[flow.into], 1]] as const) for (const row of [0, 1]) {
      const [x, y] = [pool.x + pool.w / 2, pool.y + pool.h / 2 + way * (row * 0.42 + 0.1 * Math.sin(time * 4))];
      for (const side of [-1, 1]) stroke(x, y, x + side * 0.38, y - way * 0.36, 0.1, INK.foam);
    }
  }
  if (diver.act === 'hurt' && !still && diver.since % 10 < 4) return;
  const pose = poseOf(diver, still);
  const at = ([x, y]: Point): Point => {
    const [cos, sin] = [Math.cos(pose.spin), Math.sin(pose.spin)];
    return [diver.x + diver.face * (x * cos + (y - 0.42) * sin), diver.y + 0.42 + (y - 0.42) * cos - x * sin];
  };
  drawDiver(pose, (from, to, wide, color) => { const [a, b] = [at(from), at(to)]; line(a[0], a[1], b[0], b[1], wide, color); for (const [x, y] of [a, b]) r.circle(px(x), py(y), (wide * tile) / 2, color); });
}

type Bone = (from: Point, to: Point, wide: number, color: Color) => void;
/** The same joints as in 3D, first as a dark line around her, then in her colours. */
function drawDiver({ hip, chest, head, knees, feet, elbows, hands, wind }: Pose, bone: Bone): void {
  for (const [more, dark] of [[0.1, true], [0, false]] as const) {
    const ink = (color: Color) => (dark ? INK.outline : color);
    for (const i of [1, 0] as const) {
      bone(hip, knees[i], 0.17 + more, ink(tone(INK.stone, 0.84)));
      bone(knees[i], feet[i], 0.13 + more, ink(INK.boots));
      bone(feet[i], [feet[i][0] + 0.14, feet[i][1] - 0.02], 0.1 + more, ink(INK.boots));
    }
    bone([hip[0], hip[1] - 0.16], chest, 0.25 + more, ink(INK.coat));
    bone([hip[0], hip[1]], [hip[0] - 0.04 - 0.14 * wind, hip[1] - 0.2 + 0.06 * wind], 0.25 + more, ink(INK.coat));
    bone([head[0] + 0.01, head[1] - 0.06], [head[0] + 0.01, head[1]], 0.16 + more, ink(INK.skin));
    bone([head[0] - 0.02, head[1] + 0.05], [head[0], head[1] + 0.06], 0.19 + more, ink(INK.scarf));
    bone(chest, elbows[0], 0.11 + more, ink(tone(INK.coat, 0.85)));
    bone(elbows[0], hands[0], 0.09 + more, ink(tone(INK.coat, 0.85)));
    bone(hands[0], hands[0], 0.1 + more, ink(INK.skin));
  }
  bone([hip[0] - 0.18, hip[1] - 0.04], [hip[0] - 0.18, hip[1] - 0.12], 0.1, INK.lantern);
}

/** Ten notches, from the floor of the room to its vault, filled up to the sea: the tide is read without any movement, on both views, and when the sea is out all of them are empty. */
export const gaugeOf = (framing: Framing, size: Size, wide: boolean, pixels: number, level: Dive['level']) => {
  const width = 20 / pixels;
  // On a wide screen, on the rock beside the room; else always at the left edge, over the wall where the eye may be.
  const edge = across(framing, size, level.width);
  return { x: wide ? Math.min(size.width - width - 6 / pixels, edge + 34 / pixels) : 4 / pixels, width, top: down(framing, size, level.height - 1.2), bottom: down(framing, size, 1) };
};
/** How dark its plate is over the stone. */
export const PLATE = 0.55;
export function drawGauge(r: Renderer, dive: Dive, state: State, { x, width, top, bottom }: ReturnType<typeof gaugeOf>, asks = false): void {
  const sea = seaOf(dive, state.steps);
  const step = (bottom - top) / 10;
  r.rect(x, top - 4, width, bottom - top + 8, faint(INK.outline, PLATE), { radius: width * 0.3 });
  if (asks) r.rect(x - 2, top - 6, width + 4, bottom - top + 12, INK.lantern, { radius: width * 0.4, stroke: 2.5 });
  for (let i = 0; i < 10; i++) {
    const full = sea >= 1 + ((i + 0.5) * (dive.level.height - 2.2)) / 10;
    const [left, y, w, h] = [x + width * 0.2, bottom - (i + 0.8) * step, width * 0.6, step * 0.6];
    if (full) r.rect(left, y, w, h, INK.waterLine, { radius: 2 });
    else r.rect(left, y + h / 2 - 1, w, 2, INK.foam);
  }
}

/** On which side the way out is when the eye is too near to see it, or 0. */
export function awayOf(framing: Framing, size: Size, level: Level): -1 | 0 | 1 {
  const x = across(framing, size, level.marks.find(({ name }) => name === 'exit')!.x);
  return x < 0 ? -1 : x > size.width ? 1 : 0;
}
/** A small arrow at the edge, at the height of the way out. */
export function drawAway(r: Renderer, framing: Framing, size: Size, level: Level, pixels: number): void {
  const side = awayOf(framing, size, level);
  if (!side) return;
  const unit = 1 / pixels;
  // At the left it leaves room for the gauge.
  const [x, y] = [side < 0 ? 40 * unit : size.width - 14 * unit, down(framing, size, level.marks.find(({ name }) => name === 'exit')!.y + 1)];
  r.circle(x, y, 12 * unit, faint(INK.outline, 0.7));
  for (const up of [-1, 1]) r.line(x + side * 4 * unit, y, x - side * 3 * unit, y + up * 7 * unit, 3 * unit, INK.lantern);
}

/** The pad under the left thumb, with the ring inside which she walks with care; and the second button beside a wheel. */
export function drawThumbs(r: Renderer, { pad, travel, button }: Thumbs, uses: boolean, touch: boolean): void {
  if (pad) {
    r.circle(pad.x, pad.y, travel, faint(INK.ink, 0.14));
    r.circle(pad.x, pad.y, travel, faint(INK.ink, 0.5), { stroke: 2 });
    r.circle(pad.x, pad.y, travel * PULL.run, faint(INK.ink, 0.4), { stroke: 1.5 });
    r.circle(pad.x + pad.pullX * travel, pad.y + pad.pullY * travel, travel * 0.4, faint(INK.ink, 0.65));
  }
  if (!uses || !touch) return;
  const { x, y, radius } = button;
  r.circle(x, y, radius, faint(INK.outline, 0.85));
  r.circle(x, y, radius, INK.bronze, { stroke: 3 });
  r.circle(x, y, radius * 0.5, INK.bronze, { stroke: 3 });
  for (let j = 0; j < 3; j++) { const angle = (j * Math.PI) / 3; r.line(x - radius * 0.5 * Math.cos(angle), y - radius * 0.5 * Math.sin(angle), x + radius * 0.5 * Math.cos(angle), y + radius * 0.5 * Math.sin(angle), 2.5, INK.bronze); }
}
