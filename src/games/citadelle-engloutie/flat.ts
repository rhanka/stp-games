/** A room in plain blocks, seen from the side, all of it at once. */
import type { Color, Renderer } from '../../gl/types';
import { type State, TILE, tileAt } from '../../platform';
import { type Dive, diverOf, type Landing, seaOf } from './dive';
import { INK } from './theme';
import { PULL, type Thumbs } from './thumbs';

/** Where the room is: its bottom left corner and one tile, in logical units. */
export interface Place { readonly x: number; readonly y: number; readonly tile: number }
const faint = (color: Color, alpha: number): Color => [color[0], color[1], color[2], alpha];

export function drawFlat(r: Renderer, dive: Dive, state: State, place: Place, landing: Landing | null, still: boolean): void {
  const { level, room } = dive;
  const { tile } = place;
  const px = (x: number) => place.x + x * tile;
  const py = (y: number) => place.y - y * tile;
  const rect = (x: number, y: number, w: number, h: number, color: Color, radius = 0) => r.rect(px(x), py(y + h), w * tile, h * tile, color, radius ? { radius: radius * tile } : undefined);
  const line = (x: number, y: number, toX: number, toY: number, wide: number, color: Color) => r.line(px(x), py(y), px(toX), py(toY), wide * tile, color);
  const diver = diverOf(state);
  const time = still ? 0 : state.steps / 60;
  r.clear(INK.deep);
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
  // The tide is read without a movement: ten notches in the left wall, filled up to the height of the sea, and its line in the stone.
  if (dive.tide) {
    const step = (level.height - 2.2) / 10;
    for (let j = 0; j < 10; j++) { const at = 1 + (j + 0.5) * step; rect(0.12, at - 0.2, 0.76, 0.4, INK.outline, 0.12); if (sea >= at) rect(0.2, at - 0.12, 0.6, 0.24, INK.waterLine, 0.08); }
    if (sea > 0) for (const x of [0, level.width - 1]) rect(x, sea - 0.12, 1, 0.12, INK.outline);
  }
  const { door } = room;
  if (door) {
    // The mark in the wall of the basin says how deep the water has to be; the chain says what it lifts.
    const { x, y, w } = room.waters.pools[door.pool];
    const { x: at, y: low } = level.movers![door.mover];
    const lift = Math.min(1, state.own[door.pool] / w / door.deep) * (((diver.broken >> door.mover) & 1) ? 1.8 : 0.15);
    rect(at + 0.1, low + lift, 0.8, 2 - lift * 0.9, INK.outline);
    for (let j = 0; j < 3; j++) rect(at + 0.18, low + lift + 0.1 + (j * (2 - lift * 0.9)) / 3, 0.64, (2 - lift * 0.9) / 3 - 0.16, INK.bronze);
    const float = y + Math.max(0.35, state.own[door.pool] / w);
    line(x + w - 0.35, float, x + w - 0.35, low + 2.4, 0.06, INK.bronze); line(x + w - 0.35, low + 2.4, at + 0.5, low + 2.4, 0.06, INK.bronze); line(at + 0.5, low + 2.4, at + 0.5, low + 2, 0.06, INK.bronze);
    r.circle(px(x + w - 0.35), py(float), 0.22 * tile, INK.outline); r.circle(px(x + w - 0.35), py(float), 0.17 * tile, INK.patina);
    for (const side of [x, x + w - 0.5]) rect(side, y + door.deep - 0.05, 0.5, 0.1, INK.patina);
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
      for (let j = 0; j < 9; j++) { const [across, up] = [Math.cos((j * Math.PI) / 8), Math.sin((j * Math.PI) / 8)]; line(x, y + 0.2, x + 0.5 * across, y + 0.2 + 0.5 * up, 0.13, INK.outline); line(x, y + 0.2, x + 0.46 * across, y + 0.2 + 0.46 * up, 0.06, INK.urchin); }
      r.circle(px(x), py(y + 0.24), 0.28 * tile, INK.outline); r.circle(px(x), py(y + 0.24), 0.22 * tile, INK.urchin);
    }
    if (name === 'wheel') {
      const turned = state.own[room.waters.pools.length + wheels++];
      const turn = turned * 1.05;
      rect(x - 0.08, y, 0.16, 0.9, INK.patina);
      r.circle(px(x), py(y + 1.1), 0.5 * tile, INK.bronze, { stroke: 0.13 * tile });
      for (let j = 0; j < 3; j++) { const angle = turn + (j * Math.PI) / 3; line(x - 0.45 * Math.cos(angle), y + 1.1 - 0.45 * Math.sin(angle), x + 0.45 * Math.cos(angle), y + 1.1 + 0.45 * Math.sin(angle), 0.09, INK.bronze); }
    }
    if (name === 'piece' && !state.taken[i]) { rect(x - 0.3, y + 0.05, 0.6, 0.8, INK.outline, 0.12); rect(x - 0.24, y + 0.1, 0.48, 0.7, INK.ledgeWet, 0.1); line(x - 0.12, y + 0.55, x + 0.12, y + 0.55, 0.07, INK.outline); line(x - 0.12, y + 0.35, x + 0.06, y + 0.35, 0.07, INK.outline); }
    if (name === 'lamp') { const swing = state.taken[i] && !still ? 0.12 * Math.sin(time * 6) : 0; line(x, y + 2, x + swing, y + 1.6, 0.06, INK.bronze); r.poly([px(x - 0.14 + swing), py(y + 1.7), px(x + 0.14 + swing), py(y + 1.7), px(x + 0.32 + swing), py(y + 1.05), px(x - 0.32 + swing), py(y + 1.05)], INK.bronze); if (state.taken[i]) r.circle(px(x + swing), py(y + 1), 0.13 * tile, INK.lantern); }
    if (name === 'exit') { rect(x - 0.5, y, 1.01, 2, INK.outline); for (let j = 0; j < 3; j++) { const at = x - 0.3 + 0.25 * j; r.poly([px(at), py(y + 1.3), px(at + 0.2), py(y + 1), px(at), py(y + 0.7)], INK.lantern); } }
  });
  if (landing) {
    // A full ring: on its feet. Half a ring, open at the bottom: by the hands. A cross: it falls. Drops: into the water.
    const { x, y, end } = landing;
    const [cx, cy, size] = [px(x), py(y), 0.42 * tile];
    const arc = (from: number, to: number) => { for (let j = 0; j < 12; j++) { const [a, b] = [from + ((to - from) * j) / 12, from + ((to - from) * (j + 1)) / 12]; r.line(cx + size * Math.cos(a), cy - size * 0.5 * Math.sin(a), cx + size * Math.cos(b), cy - size * 0.5 * Math.sin(b), 2.5, INK.lantern); } };
    if (end === 'lands') arc(0, Math.PI * 2);
    else if (end === 'hands') arc(0, Math.PI);
    else if (end === 'water') for (const side of [-1, 0, 1]) r.circle(cx + side * size * 0.8, cy - (side ? 0 : size * 0.6), 2.5, INK.lantern);
    else { r.line(cx - size * 0.7, cy - size * 0.7, cx + size * 0.7, cy + size * 0.7, 2.5, INK.lantern); r.line(cx - size * 0.7, cy + size * 0.7, cx + size * 0.7, cy - size * 0.7, 2.5, INK.lantern); }
  }
  drawDiver(state, still, line, (x, y, radius, color) => r.circle(px(x), py(y), radius * tile, color));
}

type Draw = (x: number, y: number, toX: number, toY: number, wide: number, color: Color) => void;
type Dot = (x: number, y: number, radius: number, color: Color) => void;
/** Bones only: the angles tell the movement, the look comes later. */
function drawDiver(state: State, still: boolean, line: Draw, dot: Dot): void {
  const diver = diverOf(state);
  const { x, y, face, act, vx, since } = diver;
  if (act === 'hurt' && !still && since % 10 < 4) return;
  const speed = Math.min(1, Math.abs(vx) / 5.2);
  // The legs follow the way that was made: no foot slides.
  const pace = diver.ground ? Math.sin(x * (speed > 0.5 ? 2.3 : 3.6)) * (0.18 + 0.3 * speed) * (Math.abs(vx) > 0.2 ? 1 : 0.35) : 0.3;
  const shut = act === 'bend' ? 0.25 : act === 'land' ? 0.3 * (1 - since / 12) : act === 'low' || act === 'knee' || act === 'hurt' ? 0.75 : act === 'roll' ? 0.9 : 0;
  const lean = face * (act === 'low' ? 0.55 : act === 'swim' ? 0.35 : 0.06 + 0.2 * speed + shut * 0.25);
  const hip = 0.85 * (1 - shut * 0.6);
  const [chestX, chestY] = [x + lean, y + hip + 0.6 * (1 - shut * 0.4)];
  const hangs = act === 'hang' || act === 'catch' || (act === 'pull' && since < 20) || (act === 'lower' && since > 20);
  const hand = hangs ? [x + face * 0.36, y + 2.1] : act === 'swim' ? [x + face * (0.7 + 0.2 * Math.sin(since / 8)), y + 1.25] : [chestX + face * 0.3 - pace * 0.6 * face, y + hip + 0.05];
  const parts = (grow: number, colors: readonly [Color, Color, Color, Color]) => {
    const [coat, boot, skin, scarf] = colors;
    for (const side of [1, -1]) {
      const foot = act === 'swim' ? side * 0.2 * Math.sin(since / 7) - face * 0.3 : hangs ? side * 0.08 : side * pace;
      line(x, y + hip, x + foot * 0.5 + face * 0.12 * (1 + shut * 2), y + hip * 0.5, 0.2 + grow, boot);
      line(x + foot * 0.5 + face * 0.12 * (1 + shut * 2), y + hip * 0.5, x + foot, y + 0.1 + (hangs ? 0.1 : Math.max(0, side * pace * 0.3)), 0.2 + grow, boot);
    }
    line(x, y + hip - 0.15, chestX, chestY, 0.42 + grow, coat);
    line(chestX, chestY - 0.08, hand[0], hand[1], 0.15 + grow, coat);
    dot(hand[0], hand[1], 0.09 + grow / 2, skin);
    dot(chestX + face * 0.05, chestY + 0.24, 0.19 + grow / 2, skin);
    line(chestX - face * 0.02, chestY + 0.07, chestX - face * (0.35 + 0.25 * speed), chestY + 0.02, 0.1 + grow, scarf);
  };
  parts(0.12, [INK.outline, INK.outline, INK.outline, INK.outline]);
  parts(0, [INK.coat, INK.bronze, INK.skin, INK.scarf]);
  dot(x - face * 0.24, y + hip, 0.12, INK.lantern);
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
