/**
 * Two-layer bone-and-bamboo mahjong tiles in real volume with sunken carved faces, green felt mat,
 * clean straight contact shadows and balanced day/evening lighting.
 * Tile width is one metre, the table lies at y = 0, and the back of the board is at -z.
 *
 * The oblique front-left camera leans height slightly to the right so every stack shows its front and left
 * flank while keeping every tile face an upright rectangle matching `faceAt`.
 */
import { hex, mix, withAlpha } from '../../gl/color';
import { IVORY } from '../../gl/ivory';
import type { Color, Renderer, Theme } from '../../gl/types';
import { bake } from '../../gl3d/bake';
import { createIsometricCamera } from '../../gl3d/camera';
import { DAY, EVENING, type Mood } from '../../gl3d/moods';
import type { Box3, Camera, Lamp, Renderer3D, SceneLook } from '../../gl3d/types';
import { type Ink, type Mark, outline } from './art';
import type { Frame, Look } from './board';
import type { Spot } from './motion';
import { type Board, isFree } from './rules';
import { drawTable3D, drawTableEffects, lampSpot, TABLE_WOOD_COLOR, type TableBounds } from './table3d';
import {
  BED_Y, engravedPlate, flatBar, flatDisc, flatRing, flatTip, type Level, TILE_DEPTH, TILE_HEIGHT, type TileBodyMeshes, tileBodyMeshesOf, TILE_WIDTH,
} from './tileMesh';
import type { Kind } from './tiles';
import {
  ART_SCALE, DIAMONDS, drawOver, frameWidth, type Palette, palette3DOf, paletteOf, type Scene, sortedMarksOf, type Style, styleOf, type TileSkin,
} from './view';

const PITCH = (58 * Math.PI) / 180;
const LEAN = 0.28;
/** Size of a tile cell, including the inter-tile gap. */
export const HEIGHT = TILE_HEIGHT;
export const DEPTH = 1.28;
const SELECT_TILT = 0.061;
const FRAME_X = TILE_WIDTH / 2 - 0.061;
const FRAME_Z = TILE_DEPTH / 2 - 0.061;
const FRAME_Y = 0.005;
const FRAME_H = 0.01;
const GROUND_SHADOW: Color = withAlpha(hex(0x1f140a), 0.3);
const SHADOW_Y_OFFSET = 0.0022;
const SHADOW_SCALES = [1, 0.6, 0.28] as const;
const SHADOW_STOPS: readonly Color[] = [
  [0.18, 0.1, 0.04, 0.065],
  [0.18, 0.1, 0.04, 0.075],
  [0.18, 0.1, 0.04, 0.09],
];

// Key shines gently from front-left so ivory sides stay warm, the upper sunken lip lights up,
// the lower lip shades down, and tile faces never blow out into the tone-mapper shoulder.
const DAY_MOOD: Mood = {
  ...DAY,
  key: { direction: [-0.46, 0.78, 0.42], color: [0.84, 0.8, 0.73], soft: 0.1 },
  shadow: 0,
  pool: { full: 14, end: 28, rest: 0.72 },
  sky: [0.34, 0.34, 0.33],
  bounce: [0.34, 0.27, 0.2],
  rim: { direction: [0.58, 0.36, -0.73], color: [0.22, 0.19, 0.16] },
  window: { direction: [-0.36, 0.68, -0.64], outer: 0.95, inner: 0.985, color: [1.1, 1.08, 1.02] },
  occlusion: { radius: 0.38, strength: 0 },
  exposure: 0.98,
  saturation: 1.08,
  vignette: 0.14,
  shine: 0.5,
  backdrop: {
    top: [0.012, 0.04, 0.024],
    middle: [0.032, 0.098, 0.058],
    bottom: [0.012, 0.038, 0.022],
    horizon: 0.36,
  },
};

// Evening keeps warm lamplight over the dark wood table while tile faces hold ivory hue and chroma.
const EVENING_MOOD: Mood = {
  ...EVENING,
  key: { direction: [-0.46, 0.78, 0.42], color: [0.84, 0.78, 0.68], soft: 0.1 },
  shadow: 0,
  pool: { full: 11, end: 26, rest: 0.58 },
  sky: [0.3, 0.3, 0.31],
  bounce: [0.3, 0.23, 0.17],
  rim: { direction: [0.58, 0.36, -0.73], color: [0.32, 0.26, 0.2] },
  window: { direction: [-0.36, 0.68, -0.64], outer: 0.95, inner: 0.985, color: [1.1, 1.0, 0.88] },
  occlusion: { radius: 0.38, strength: 0 },
  exposure: 0.98,
  saturation: 1.12,
  vignette: 0.24,
  shine: 0.5,
};

const STAGE: Box3 = { min: [-2.6, -0.2, -1.6], max: [9.6, 3.6, 11.6] };
const DEFAULT_LAMP_COLOR: readonly [number, number, number] = [0.95, 0.62, 0.28];

export const LOOK_3D: Look = { depth: DEPTH * Math.sin(PITCH), liftX: LEAN * HEIGHT, liftY: HEIGHT * Math.cos(PITCH) };

/** The camera that draws the faces exactly where `faceAt` says, on any box shape. */
export function createTableCamera(frame: Frame): Camera {
  const { scale, plan } = frame;
  const size = { width: plan.width, height: plan.height };
  const camera = createIsometricCamera(size, {
    show: { width: size.width / scale, height: 0, depth: 0 },
    target: [(size.width / 2 - frame.x) / scale, 0, (size.height / 2 - frame.y) / (scale * Math.sin(PITCH))],
    yaw: 0,
    pitch: PITCH,
  });
  // Height adds to the right on the screen. The camera never moves, so this holds for the whole round.
  camera.views[0].view[4] = LEAN;
  return camera;
}

type BoardBounds = TableBounds;

/** What can be seen of each tile while the position does not change, plus covered sides for clean shadows. */
interface Sight {
  tile: number;
  slotZ: number;
  free: boolean;
  face: boolean;
  body: boolean;
  shadowLeft: boolean;
  shadowBack: boolean;
  shadowFront: boolean;
  shadowHalfBack: boolean;
  shadowHalfFront: boolean;
}

function look(board: Board): { sight: Sight[]; bounds: BoardBounds } {
  const { slots, above, left } = board.layout;
  const filled = new Set<string>();
  const topZ = new Map<string, number>();
  const cell = (x: number, y: number, z: number) => `${x},${y},${z}`;
  const col = (x: number, y: number) => `${x},${y}`;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const s of slots) {
    minX = Math.min(minX, s.x / 2);
    maxX = Math.max(maxX, s.x / 2 + 1);
    minZ = Math.min(minZ, (s.y / 2) * DEPTH);
    maxZ = Math.max(maxZ, (s.y / 2 + 1) * DEPTH);
  }
  if (!Number.isFinite(minX)) {
    minX = 0;
    maxX = 7;
    minZ = 0;
    maxZ = 7 * DEPTH;
  }

  board.slotOf.forEach((slot) => {
    if (slot < 0) return;
    const { x, y, z } = slots[slot];
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      filled.add(cell(x + i, y + j, z));
      const ck = col(x + i, y + j);
      if (z > (topZ.get(ck) ?? -1)) topZ.set(ck, z);
    }
  });
  const has = (x: number, y: number, z: number) => filled.has(cell(x, y, z));
  const maxAt = (x: number, y: number) => topZ.get(col(x, y)) ?? -1;

  const sight = board.slotOf.flatMap((slot, tile): Sight[] => {
    if (slot < 0) return [];
    const { x, y, z } = slots[slot];
    const face = above[slot].length === 0 || !(has(x, y, z + 1) && has(x + 1, y, z + 1) && has(x, y + 1, z + 1) && has(x + 1, y + 1, z + 1));
    const front = !(has(x, y + 2, z) && has(x + 1, y + 2, z));
    const side = left[slot].length === 0 || !(has(x - 1, y, z) && has(x - 1, y + 1, z));
    const leftCovered = maxAt(x, y) > z && maxAt(x, y + 1) > z;
    const shadowHalfBack = face && (maxAt(x, y) > z || maxAt(x + 1, y) > z);
    const shadowHalfFront = face && (maxAt(x, y + 1) > z || maxAt(x + 1, y + 1) > z);
    const shadowLeft = face && !leftCovered && (maxAt(x - 1, y) > z || maxAt(x - 1, y + 1) > z);
    const shadowBack = face && !shadowHalfBack && (maxAt(x, y - 1) > z || maxAt(x + 1, y - 1) > z);
    const shadowFront = face && !shadowHalfFront && (maxAt(x, y + 2) > z || maxAt(x + 1, y + 2) > z);
    return [{ tile, slotZ: z, free: isFree(board, tile), face, body: face || front || side, shadowLeft, shadowBack, shadowFront, shadowHalfBack, shadowHalfFront }];
  });

  const bounds: BoardBounds = {
    minX,
    maxX,
    minZ,
    maxZ,
    key: `${minX.toFixed(2)},${maxX.toFixed(2)},${minZ.toFixed(2)},${maxZ.toFixed(2)}`,
  };
  return { sight, bounds };
}

// --- Shared baked face models (under 35 draw calls on 144-tile `familles`) -----------------------------------------------

interface StillEntry {
  readonly name: string;
  readonly draw: (sub: Renderer3D) => void;
}

interface SharedPart {
  readonly entry: StillEntry;
  readonly blockedEntry?: StillEntry;
  readonly marks: readonly Mark[];
}

interface CoinUse {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly entry: StillEntry;
  readonly blockedEntry?: StillEntry;
  readonly marks: readonly Mark[];
}

interface StalkUse {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly turn: number;
  readonly entry: StillEntry;
  readonly blockedEntry?: StillEntry;
  readonly marks: readonly Mark[];
}

interface FacePlan {
  readonly entry?: StillEntry;
  readonly blockedEntry?: StillEntry;
  readonly coins?: readonly CoinUse[];
  readonly stalks?: readonly StalkUse[];
  readonly extras?: readonly Mark[];
}

function depthHeight(d: 0 | 1 | 2, rank: number): readonly [y0: number, top: number] {
  if (d === 0) return [BED_Y - 0.001, BED_Y + 0.006 + Math.min(rank * 0.00015, 0.004)];
  if (d === 1) return [BED_Y, BED_Y + 0.014 + Math.min(rank * 0.00015, 0.004)];
  return [BED_Y + 0.012, BED_Y + 0.021 + Math.min(rank * 0.00012, 0.0024)];
}

function setMarkMaterial(r3: Renderer3D, mark: Mark): void {
  if (mark.d === 0) r3.material('matte', 0);
  else if (mark.d === 1) r3.material('enamel', 0);
  // Keep gold inlays enamel rather than mirror metal so they never turn muddy in evening light.
  else r3.material(mark.ink === 'face' ? 'satin' : mark.ink === 'gold' ? 'enamel' : 'ceramic', 0);
}

function drawMark3D(sub: Renderer3D, mark: Mark, rank: number, half: number, inks: Readonly<Record<Ink, Color>>, level: Level, compact: boolean): void {
  const [y0, top] = depthHeight(mark.d, rank);
  const thick = top - y0;
  const midY = (y0 + top) / 2;
  const color = inks[mark.ink];
  const plain = level === 'plain';
  const flat = plain || compact || mark.d !== 1;
  const discSides = plain ? 6 : compact || ('r' in mark && mark.r < 0.25) ? 8 : 10;
  const shapeSides = plain ? 6 : mark.d === 2 ? 6 : level === 'high' ? 8 : 6;
  setMarkMaterial(sub, mark);

  if (mark.shape === 'disc') {
    if (flat) sub.mesh(flatDisc(mark.x, mark.y, mark.r, top, half, discSides), 0, 0, 0, color);
    else sub.mesh(engravedPlate(outline(mark, discSides), y0, top, half, false), 0, 0, 0, color);
    return;
  }
  if (mark.shape === 'ring') {
    if (flat || mark.r < 0.35) sub.mesh(flatRing(mark.x, mark.y, mark.r, mark.w, top, half, discSides), 0, 0, 0, color);
    else sub.mesh(engravedPlate(outline(mark, discSides), y0, top, half, false), 0, 0, 0, color);
    return;
  }
  if (mark.shape === 'bar') {
    if (flat) sub.mesh(flatBar(mark.x, mark.y, mark.w, mark.h, mark.turn, top, half), 0, 0, 0, color);
    else if (mark.turn === 0) sub.box(mark.x * half, midY, mark.y * half, mark.w * half, thick, mark.h * half, color, 0);
    else {
      sub.push();
      sub.translate(mark.x * half, midY, mark.y * half);
      sub.rotateY(-mark.turn);
      sub.box(0, 0, 0, mark.w * half, thick, mark.h * half, color, 0);
      sub.pop();
    }
    return;
  }
  if (mark.shape === 'tip') {
    if (flat) sub.mesh(flatTip(mark.x, mark.y, mark.w, mark.h, mark.turn, top, half), 0, 0, 0, color);
    else sub.mesh(engravedPlate(outline(mark, 6), y0, top, half, false), 0, 0, 0, color);
    return;
  }

  sub.mesh(engravedPlate(outline(mark, shapeSides), y0, top, half, flat), 0, 0, 0, color);
  if (mark.shape === 'arc' && mark.cap === 'round') {
    const capR = mark.w / 2;
    const x0 = mark.x + mark.rx * Math.sin(mark.from);
    const yStart = mark.y - mark.ry * Math.cos(mark.from);
    const x1 = mark.x + mark.rx * Math.sin(mark.to);
    const yEnd = mark.y - mark.ry * Math.cos(mark.to);
    sub.mesh(flatDisc(x0, yStart, capR, top, half, 6), 0, 0, 0, color);
    sub.mesh(flatDisc(x1, yEnd, capR, top, half, 6), 0, 0, 0, color);
  }
}

function drawMarksBatch(
  sub: Renderer3D,
  marks: readonly Mark[],
  half: number,
  inks: Readonly<Record<Ink, Color>>,
  level: Level,
  compact = false,
): void {
  const ranks = [0, 0, 0];
  for (let i = 0; i < marks.length; i++) {
    const mark = marks[i];
    drawMark3D(sub, mark, ranks[mark.d]++, half, inks, level, compact);
  }
}

/** Draws residual divider bars/studs on `galet-2/6/8` using the unit box batch (0 extra draw calls). */
function drawExtraMark(r3: Renderer3D, mark: Mark, half: number, inks: Readonly<Record<Ink, Color>>): void {
  const [y0, top] = depthHeight(mark.d, 0);
  const thick = top - y0;
  const midY = (y0 + top) / 2;
  const color = inks[mark.ink];
  setMarkMaterial(r3, mark);
  if (mark.shape === 'disc') {
    const d = mark.r * 1.7 * half;
    r3.push();
    r3.translate(mark.x * half, midY, mark.y * half);
    r3.rotateY(Math.PI / 4);
    r3.box(0, 0, 0, d, thick, d, color, 0);
    r3.pop();
  } else if (mark.shape === 'bar') {
    if (mark.turn === 0) r3.box(mark.x * half, midY, mark.y * half, mark.w * half, thick, mark.h * half, color, 0);
    else {
      r3.push();
      r3.translate(mark.x * half, midY, mark.y * half);
      r3.rotateY(-mark.turn);
      r3.box(0, 0, 0, mark.w * half, thick, mark.h * half, color, 0);
      r3.pop();
    }
  }
}

function normalizeCoin(group: readonly Mark[], r: number): Mark[] {
  return group.map((m): Mark => {
    if (m.shape === 'disc') return { ...m, x: 0, y: 0, r: m.r / r };
    if (m.shape === 'ring') return { ...m, x: 0, y: 0, r: m.r / r, w: m.w / r };
    if (m.shape === 'bar') return { ...m, x: 0, y: 0, w: m.w / r, h: m.h / r };
    return m;
  });
}

function extractCoins(
  marks: readonly Mark[],
  half: number,
  inks: Readonly<Record<Ink, Color>>,
  inksBlocked: Readonly<Record<Ink, Color>>,
  level: Level,
  shared: Map<string, SharedPart>,
  separateBlocked: boolean,
): { coins: CoinUse[]; extras: Mark[] } | null {
  const groups = new Map<string, Mark[]>();
  for (const m of marks) {
    if (m.shape === 'taper') return null; // no face of coins has one
    const key = `${Math.round(m.x * 100)},${Math.round(m.y * 100)}`;
    const list = groups.get(key);
    if (list) list.push(m);
    else groups.set(key, [m]);
  }
  const coins: CoinUse[] = [];
  const extras: Mark[] = [];
  for (const group of groups.values()) {
    const base = group.find((m) => m.shape === 'disc' && m.d === 0 && m.ink === 'ink');
    const rim = group.find((m) => m.shape === 'ring' && m.d === 1);
    const core = group.find((m) => m.shape === 'bar' && m.d === 2);
    const bars1 = group.filter((m) => m.shape === 'bar' && m.d === 1).length;
    const bead = group.find((m) => m.shape === 'ring' && m.d === 2 && m.ink === 'pale');
    if (group.length === 6 && base?.shape === 'disc' && rim?.shape === 'ring' && core?.shape === 'bar' && bars1 === 2 && bead) {
      const name = `coin:${rim.ink}:${core.ink}`;
      let part = shared.get(name);
      if (!part) {
        const normalized = normalizeCoin(group, base.r);
        part = {
          entry: { name, draw: (sub) => drawMarksBatch(sub, normalized, half, inks, level, true) },
          blockedEntry: separateBlocked
            ? { name: `coin-b:${rim.ink}:${core.ink}`, draw: (sub) => drawMarksBatch(sub, normalized, half, inksBlocked, level, true) }
            : undefined,
          marks: normalized,
        };
        shared.set(name, part);
      }
      coins.push({ x: base.x, y: base.y, r: base.r, entry: part.entry, blockedEntry: part.blockedEntry, marks: part.marks });
    } else if (group.every((m) => m.shape === 'disc' || m.shape === 'bar')) {
      for (const m of group) extras.push(m);
    } else {
      return null;
    }
  }
  return coins.length > 0 ? { coins, extras } : null;
}

function extractStalks(
  marks: readonly Mark[],
  half: number,
  inks: Readonly<Record<Ink, Color>>,
  inksBlocked: Readonly<Record<Ink, Color>>,
  level: Level,
  shared: Map<string, SharedPart>,
  separateBlocked: boolean,
): StalkUse[] | null {
  const anchors = marks.filter((m): m is Extract<Mark, { shape: 'bar' }> => m.shape === 'bar' && m.d === 0 && m.ink === 'ink');
  if (anchors.length === 0 || marks.length !== anchors.length * 8) return null;
  const assigned = anchors.map(() => [] as Mark[]);
  for (const m of marks) {
    if (m.shape !== 'bar') return null;
    let best = -1;
    let bestDist = Infinity;
    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      const sw = a.w / 0.8;
      const sh = a.h - 0.04;
      const dx = m.x - a.x;
      const dy = m.y - a.y;
      const cos = Math.cos(a.turn);
      const sin = Math.sin(a.turn);
      const lx = (dx * cos + dy * sin) / sw;
      const ly = (-dx * sin + dy * cos) / sh;
      const dist = Math.max(Math.abs(lx) / 0.75, Math.abs(ly) / 0.6);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    }
    if (best < 0 || bestDist > 1.05) return null;
    assigned[best].push(m);
  }
  const stalks: StalkUse[] = [];
  for (let i = 0; i < anchors.length; i++) {
    const group = assigned[i];
    if (group.length !== 8) return null;
    const a = anchors[i];
    const sw = a.w / 0.8;
    const sh = a.h - 0.04;
    const shaft = group.find((m) => m.d === 1);
    const node = group.find((m) => m.d === 2 && m.ink !== 'pale');
    if (!shaft || !node) return null;
    const name = `stalk:${shaft.ink}:${node.ink}`;
    let part = shared.get(name);
    if (!part) {
      const cos = Math.cos(a.turn);
      const sin = Math.sin(a.turn);
      const normalized: Mark[] = group.map((m) => {
        const bar = m as Extract<Mark, { shape: 'bar' }>;
        const dx = bar.x - a.x;
        const dy = bar.y - a.y;
        return { ...bar, x: (dx * cos + dy * sin) / sw, y: (-dx * sin + dy * cos) / sh, w: bar.w / sw, h: bar.h / sh, turn: 0 };
      });
      part = {
        entry: { name, draw: (sub) => drawMarksBatch(sub, normalized, half, inks, level, true) },
        blockedEntry: separateBlocked
          ? { name: `stalk-b:${shaft.ink}:${node.ink}`, draw: (sub) => drawMarksBatch(sub, normalized, half, inksBlocked, level, true) }
          : undefined,
        marks: normalized,
      };
      shared.set(name, part);
    }
    stalks.push({ x: a.x, y: a.y, w: sw, h: sh, turn: a.turn, entry: part.entry, blockedEntry: part.blockedEntry, marks: part.marks });
  }
  return stalks;
}

function buildFacePlan(
  kind: Kind,
  half: number,
  inks: Readonly<Record<Ink, Color>>,
  inksBlocked: Readonly<Record<Ink, Color>>,
  level: Level,
  shared: Map<string, SharedPart>,
  separateBlocked: boolean,
): FacePlan {
  const marks = sortedMarksOf(kind);
  if (kind.startsWith('galet-') && kind !== 'galet-1') {
    const coins = extractCoins(marks, half, inks, inksBlocked, level, shared, separateBlocked);
    if (coins) return coins;
  }
  if (kind.startsWith('roseau-') && kind !== 'roseau-1') {
    const stalks = extractStalks(marks, half, inks, inksBlocked, level, shared, separateBlocked);
    if (stalks) return { stalks };
  }
  const hasFaceCutout = marks.some((m) => m.ink === 'face');
  return {
    entry: { name: `face:${kind}`, draw: (sub) => drawMarksBatch(sub, marks, half, inks, level) },
    blockedEntry:
      separateBlocked || hasFaceCutout
        ? { name: `face-b:${kind}`, draw: (sub) => drawMarksBatch(sub, marks, half, inksBlocked, level) }
        : undefined,
  };
}

/** Baked two-layer tile body with look-specific materials, joint trim, and subtle continuous rim line. */
function drawBodyStill(sub: Renderer3D, meshes: TileBodyMeshes, c: Palette, free: boolean, plain: boolean, skin?: TileSkin): void {
  const back = free ? c.back : c.backBlocked;
  sub.material(skin ? skin.backMaterial : 'wood', 0);
  sub.mesh(meshes.back, 0, 0, 0, back);
  if (!plain && !skin) {
    sub.mesh(meshes.fibreLight, 0, 0, 0, mix(back, IVORY.day.dark, 0.16));
    sub.mesh(meshes.fibreDark, 0, 0, 0, mix(back, IVORY.day.text, 0.14));
    sub.mesh(meshes.node, 0, 0, 0, mix(back, IVORY.day.text, 0.3));
  } else if (!plain && c.jointTrim) {
    sub.material('brass', 0);
    sub.mesh(meshes.fibreDark, 0, 0, 0, c.jointTrim);
  }
  sub.material(skin ? skin.jointMaterial : 'matte', 0);
  sub.mesh(meshes.joint, 0, 0, 0, c.joint);
  sub.material(free ? (skin ? skin.faceMaterial : 'enamel') : 'satin', 0);
  sub.mesh(meshes.face, 0, 0, 0, free ? c.face : c.faceBlocked);
  if (free) {
    sub.material('matte', 0);
    sub.mesh(meshes.freeFrame, 0, 0, 0, mix(c.face, c.frames.free, 0.45));
  }
}

/** Draws one clean, soft, straight warm-brown contact shadow strip from three nested alpha layers. */
function drawShadowStrip(
  r3: Renderer3D,
  mesh: TileBodyMeshes['shadowQuad'],
  wx: number,
  wy: number,
  wz: number,
  reach: number,
  span: number,
  turn: number,
): void {
  for (let i = 0; i < SHADOW_STOPS.length; i++) {
    r3.push();
    r3.translate(wx, wy, wz);
    if (turn !== 0) r3.rotateY(turn);
    r3.scale(reach * SHADOW_SCALES[i], 1, span);
    r3.mesh(mesh, 0, 0, 0, SHADOW_STOPS[i]);
    r3.pop();
  }
}

// --- View ----------------------------------------------------------------------------------------------------------------

export interface View3D {
  draw(r3: Renderer3D, scene: Scene): void;
  drawOver(r: Renderer, scene: Scene): void;
  resize(frame: Frame): void;
}

export function createView3D(frame: Frame, skin?: TileSkin): View3D {
  let camera = createTableCamera(frame);
  let isWide = frame.plan.wide;
  const half = ART_SCALE / 2;
  let theme: Theme | null = null;
  let level: Level | null = null;
  let sizeChanged = false;
  let activeSkin: TileSkin | null = skin ?? null;
  let separateBlocked = false;
  let colors!: Palette;
  let litColors!: Palette;
  let bodyColors!: Palette;
  let plain = false;
  let meshes!: TileBodyMeshes;
  let sceneLook!: SceneLook;
  const eveningLamp: Lamp = { at: [-1.53, 1.38, 5.25], color: DEFAULT_LAMP_COLOR, reach: 5.2 };
  let stillState = '';
  let tableKey = '';
  let haloSelected: Color = [1, 1, 1, 0];
  let haloHinted: Color = [1, 1, 1, 0];
  let sight: Sight[] = [];
  let bounds: BoardBounds = { minX: 0, maxX: 7, minZ: 0, maxZ: 7 * DEPTH, key: '' };
  let version = -1;
  let shadowedVersion = -1;
  let shadowTick = 0;
  const spot: Spot = { x: 0, y: 0, z: 0 };
  const faceCache = new Map<Kind, FacePlan>();
  const sharedModels = new Map<string, SharedPart>();
  const blockedStatic: BlockedFaceDraw[] = [];
  let blockedInStatic = new Uint8Array(0);
  let blockedStaticKey = '';
  let blockedDirty = true;

  const planOf = (kind: Kind): FacePlan => {
    let plan = faceCache.get(kind);
    if (!plan) {
      const inks = level === 'plain' ? colors.inks : litColors.inks;
      const inksBlocked = level === 'plain' ? colors.inksBlocked : litColors.inksBlocked;
      plan = buildFacePlan(kind, half, inks, inksBlocked, level!, sharedModels, separateBlocked);
      faceCache.set(kind, plan);
    }
    return plan;
  };
  const drawFreeBody = (sub: Renderer3D) => drawBodyStill(sub, meshes, bodyColors, true, plain, activeSkin ?? undefined);
  const drawBlockedBody = (sub: Renderer3D) => drawBodyStill(sub, meshes, bodyColors, false, plain, activeSkin ?? undefined);
  const drawTable = (sub: Renderer3D) => drawTable3D(sub, bounds, !!theme?.dark, level!, isWide, activeSkin ?? undefined);
  const drawBlockedStatic = (sub: Renderer3D) => drawBlockedFacesBatch(sub, blockedStatic, planOf, half, bodyColors.inksBlocked, level!);

  return {
    resize(next) {
      camera = createTableCamera(next);
      isWide = next.plan.wide;
      sizeChanged = true;
      blockedDirty = true;
    },
    draw(r3, scene) {
      const nextSkin = scene.skin ?? skin ?? null;
      const lookChanged = r3.theme !== theme || r3.level !== level || nextSkin !== activeSkin;
      if (lookChanged) {
        theme = r3.theme;
        level = r3.level;
        activeSkin = nextSkin;
        separateBlocked = Boolean(activeSkin?.day.freeInkGround);
        colors = paletteOf(theme, activeSkin ?? undefined);
        litColors = palette3DOf(theme, activeSkin ?? undefined);
        bodyColors = level === 'plain' ? colors : litColors;
        plain = level === 'plain';
        meshes = tileBodyMeshesOf(level, activeSkin?.shape);
        stillState = `${activeSkin?.id ?? 's'}:${theme.dark ? 'e' : 'd'}:${level}`;
        haloSelected = withAlpha(litColors.spark, 0.28);
        haloHinted = withAlpha(litColors.frames.hinted, 0.22);
        eveningLamp.color = activeSkin?.lampColor ?? DEFAULT_LAMP_COLOR;
        sceneLook = {
          background: activeSkin ? (theme.dark ? activeSkin.evening.wood : activeSkin.day.wood) : TABLE_WOOD_COLOR,
          mood: theme.dark ? (activeSkin?.moodEvening ?? EVENING_MOOD) : (activeSkin?.moodDay ?? DAY_MOOD),
          lamp: theme.dark ? eveningLamp : undefined,
          whole: true,
          shadow: GROUND_SHADOW,
          stage: STAGE,
          shadows: shadowTick,
          set: 'mahjong',
          ambient: 0.52,
        };
        faceCache.clear();
        sharedModels.clear();
        blockedDirty = true;
      }
      const { round: { board, selected, hint }, motion } = scene;
      const boardChanged = board.version !== version;
      if (boardChanged) {
        version = board.version;
        const looked = look(board);
        sight = looked.sight;
        bounds = looked.bounds;
        const [lx, lz] = lampSpot(bounds);
        eveningLamp.at = [lx, 1.38, lz];
        if (blockedInStatic.length < sight.length) blockedInStatic = new Uint8Array(sight.length);
        blockedDirty = true;
      }
      if (lookChanged || boardChanged || sizeChanged) {
        sizeChanged = false;
        tableKey = `${stillState}:${isWide ? 'w' : 'u'}:${bounds.key}`;
      }
      if (motion.settled && board.version !== shadowedVersion) {
        shadowedVersion = board.version;
        sceneLook.shadows = ++shadowTick;
      }
      const still = r3.reducedMotion;

      r3.begin(camera, sceneLook);
      // Drawn outside any group so the table, tray and props stay fixed and baked once.
      r3.still('mahjong-table', bake, drawTable, tableKey);
      drawTableEffects(r3, bounds, !!theme?.dark, level!, isWide, meshes.shadowQuad, activeSkin ?? undefined);

      // While a tile comes down, those under it are seen, and it has no shadow on them yet.
      let falling = false;
      if (!still) for (let i = 0; i < sight.length; i++) if (motion.moves(sight[i].tile)) { falling = true; break; }
      let blockedChanged = false;
      for (let i = 0; i < sight.length; i++) {
        const { tile, slotZ, free, face, body } = sight[i];
        const moves = !still && motion.moves(tile);
        if (!body && !falling) {
          if (separateBlocked && blockedInStatic[i] !== 0) {
            blockedInStatic[i] = 0;
            blockedChanged = true;
          }
          continue;
        }
        const style = styleOf(scene, tile, free);
        const { x, y, z } = motion.pose(tile, tile === selected, hint?.includes(tile) ?? false, still, spot);
        const cx = x / 2 + 0.5;
        const cz = (y / 2 + 0.5) * DEPTH;
        if (slotZ === 0 && !moves) r3.shadow(cx + 0.06, 0.003, cz + 0.05, 1.06, DEPTH * 1.05);
        if (style === 'selected') r3.halo(cx, slotZ * HEIGHT + 0.008, cz, 1.26, haloSelected, true);
        else if (style === 'hinted' && !still) r3.halo(cx, slotZ * HEIGHT + 0.008, cz, 1.22, haloHinted, true);

        const zAdj = style === 'blocked' ? -0.026 : style === 'pressed' ? -0.06 : 0;
        const tilt = style === 'selected' ? SELECT_TILT : 0;
        const glow = style === 'selected' ? 0.16 : style === 'pressed' || style === 'hinted' ? 0.1 : style === 'marked' ? 0.08 : 0;
        let inStatic = false;
        if (separateBlocked && !free) {
          const slot = board.layout.slots[board.slotOf[tile]];
          inStatic = face && style === 'blocked' && !moves && (still || (x === slot.x && y === slot.y && z === slot.z));
          const nextFlag = inStatic ? 1 : 0;
          if (blockedInStatic[i] !== nextFlag) {
            blockedInStatic[i] = nextFlag;
            blockedChanged = true;
          }
        } else if (separateBlocked && blockedInStatic[i] !== 0) {
          blockedInStatic[i] = 0;
          blockedChanged = true;
        }
        drawTile(
          r3,
          bodyColors,
          planOf(board.kinds[tile]),
          style,
          free,
          face || falling,
          x,
          y,
          z + zAdj,
          1,
          tilt,
          0,
          glow,
          half,
          stillState,
          drawFreeBody,
          drawBlockedBody,
          inStatic,
          separateBlocked,
        );
      }
      if (separateBlocked) {
        if (blockedDirty || blockedChanged) {
          blockedDirty = false;
          blockedStatic.length = 0;
          let faces = ''; // what is drawn, and where: the same key never stands for two deals
          for (let i = 0; i < sight.length; i++) {
            const s = sight[i];
            if (s.free || !s.face) continue;
            if (blockedInStatic[i] === 1) {
              const slot = board.layout.slots[board.slotOf[s.tile]];
              blockedStatic.push({ kind: board.kinds[s.tile], x: slot.x, y: slot.y, z: slot.z, zAdj: -0.026 });
              faces += `${slot.x},${slot.y},${slot.z}=${board.kinds[s.tile]};`;
            }
          }
          blockedStaticKey = blockedStatic.length > 0 ? `${stillState}:b:${faces}` : '';
        }
        if (blockedStatic.length > 0) {
          r3.still('faces:blocked', bake, drawBlockedStatic, blockedStaticKey);
        }
      } else if (blockedDirty) {
        blockedDirty = false;
        blockedStatic.length = 0;
        blockedStaticKey = '';
      }

      // Clean straight warm-brown contact shadow quads along sides covered by higher tiles.
      r3.push();
      r3.material('matte', 0);
      r3.glow(0);
      const spanX = TILE_WIDTH - 0.08;
      const spanZ = TILE_DEPTH - 0.08;
      if (!falling) for (let i = 0; i < sight.length; i++) {
        const s = sight[i];
        if (!s.face || (!s.shadowLeft && !s.shadowBack && !s.shadowFront && !s.shadowHalfBack && !s.shadowHalfFront)) continue;
        const style = styleOf(scene, s.tile, s.free);
        const { x, y, z } = motion.pose(s.tile, s.tile === selected, hint?.includes(s.tile) ?? false, still, spot);
        const zAdj = style === 'blocked' ? -0.026 : style === 'pressed' ? -0.06 : 0;
        const cx = x / 2 + 0.5;
        const cz = (y / 2 + 0.5) * DEPTH;
        const wy = (z + zAdj + 1) * HEIGHT + SHADOW_Y_OFFSET;
        if (s.shadowLeft) drawShadowStrip(r3, meshes.shadowQuad, cx - TILE_WIDTH / 2, wy, cz, 0.22, spanZ, 0);
        if (s.shadowBack) drawShadowStrip(r3, meshes.shadowQuad, cx, wy, cz - TILE_DEPTH / 2, 0.18, spanX, -Math.PI / 2);
        if (s.shadowFront) drawShadowStrip(r3, meshes.shadowQuad, cx, wy, cz + TILE_DEPTH / 2, 0.16, spanX, Math.PI / 2);
        if (s.shadowHalfBack) drawShadowStrip(r3, meshes.shadowQuad, cx, wy, cz, 0.18, spanX, -Math.PI / 2);
        if (s.shadowHalfFront) drawShadowStrip(r3, meshes.shadowQuad, cx, wy, cz, 0.16, spanX, Math.PI / 2);
      }
      r3.pop();

      if (still) return;
      for (const leaving of motion.leaving) {
        const size = motion.flight(leaving, spot);
        if (size <= 0.02) continue;
        drawTile(
          r3,
          bodyColors,
          planOf(board.kinds[leaving.tile]),
          'free',
          true,
          true,
          spot.x,
          spot.y,
          spot.z,
          size,
          0,
          motion.bank(leaving),
          motion.clack(leaving),
          half,
          stillState,
          drawFreeBody,
          drawBlockedBody,
        );
      }
    },
    drawOver,
  };
}

interface BlockedFaceDraw {
  readonly kind: Kind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly zAdj: number;
}

/** Bakes blocked tile faces (coins, stalks, extras, and full faces) with `inksBlocked` in one draw call. */
function drawBlockedFacesBatch(
  sub: Renderer3D,
  items: readonly BlockedFaceDraw[],
  planOf: (kind: Kind) => FacePlan,
  half: number,
  inksBlocked: Readonly<Record<Ink, Color>>,
  level: Level,
): void {
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const plan = planOf(item.kind);
    sub.push();
    sub.translate(item.x / 2 + 0.5, (item.z + item.zAdj + 1) * HEIGHT, (item.y / 2 + 0.5) * DEPTH);
    if (plan.coins) {
      for (const coin of plan.coins) {
        sub.push();
        sub.translate(coin.x * half, 0, coin.y * half);
        sub.scale(coin.r, 1, coin.r);
        drawMarksBatch(sub, coin.marks, half, inksBlocked, level, true);
        sub.pop();
      }
      if (plan.extras) for (const mark of plan.extras) drawExtraMark(sub, mark, half, inksBlocked);
    } else if (plan.stalks) {
      for (const stalk of plan.stalks) {
        sub.push();
        sub.translate(stalk.x * half, 0, stalk.y * half);
        sub.rotateY(-stalk.turn);
        sub.scale(stalk.w, 1, stalk.h);
        drawMarksBatch(sub, stalk.marks, half, inksBlocked, level, true);
        sub.pop();
      }
    } else {
      drawMarksBatch(sub, sortedMarksOf(item.kind), half, inksBlocked, level);
    }
    sub.pop();
  }
}

/** Origin of the tile group sits at the centre of the top rim plane (y = 0). */
function drawTile(
  r3: Renderer3D,
  c: Palette,
  plan: FacePlan,
  style: Style,
  free: boolean,
  face: boolean,
  x: number,
  y: number,
  z: number,
  size: number,
  tiltX: number,
  bankZ: number,
  glow: number,
  half: number,
  stillState: string,
  drawFreeBody: (sub: Renderer3D) => void,
  drawBlockedBody: (sub: Renderer3D) => void,
  skipMarks = false,
  blockedInks = false,
): void {
  r3.push();
  r3.translate(x / 2 + 0.5, (z + 1) * HEIGHT, (y / 2 + 0.5) * DEPTH);
  if (tiltX !== 0) r3.rotateX(tiltX);
  if (bankZ !== 0) r3.rotateZ(bankZ);
  if (size !== 1) r3.scale(size);
  if (glow > 0) r3.glow(glow);

  r3.still(free ? 'tile:free' : 'tile:blocked', bake, free ? drawFreeBody : drawBlockedBody, stillState);

  if (face) {
    if (!skipMarks) {
      if (plan.coins) {
        for (const coin of plan.coins) {
          r3.push();
          r3.translate(coin.x * half, 0, coin.y * half);
          r3.scale(coin.r, 1, coin.r);
          const entry = !free && coin.blockedEntry ? coin.blockedEntry : coin.entry;
          r3.still(entry.name, bake, entry.draw, stillState);
          r3.pop();
        }
        if (plan.extras) {
          const extraInks = !free && blockedInks ? c.inksBlocked : c.inks;
          for (const mark of plan.extras) drawExtraMark(r3, mark, half, extraInks);
        }
      } else if (plan.stalks) {
        for (const stalk of plan.stalks) {
          r3.push();
          r3.translate(stalk.x * half, 0, stalk.y * half);
          r3.rotateY(-stalk.turn);
          r3.scale(stalk.w, 1, stalk.h);
          const entry = !free && stalk.blockedEntry ? stalk.blockedEntry : stalk.entry;
          r3.still(entry.name, bake, entry.draw, stillState);
          r3.pop();
        }
      } else {
        const entry = !free && plan.blockedEntry ? plan.blockedEntry : plan.entry!;
        r3.still(entry.name, bake, entry.draw, stillState);
      }
    }

    if (style !== 'blocked' && style !== 'free') {
      const line = frameWidth(style) * TILE_WIDTH;
      drawFrame(r3, style, Math.min(line, 0.052), c.frames[style], style === 'selected' ? c.selectedLight : undefined);
    }
  }
  r3.pop();
}

const CORNERS: readonly (readonly [number, number])[] = [[-1, -1], [1, -1], [-1, 1], [1, 1]];

/** State border for pressed, selected, hinted and marked tiles (free tiles use the thin baked rim line). */
function drawFrame(
  r3: Renderer3D,
  style: Exclude<Style, 'blocked' | 'free'>,
  line: number,
  color: Color,
  outerLight?: Color,
): void {
  const fx = outerLight ? FRAME_X - 0.014 : FRAME_X;
  const fz = outerLight ? FRAME_Z - 0.014 : FRAME_Z;
  r3.material(style === 'selected' && !outerLight ? 'brass' : 'enamel', 0);
  if (outerLight) {
    const outLine = line * 0.85;
    const outX = fx + (line + outLine) / 2;
    const outZ = fz + (line + outLine) / 2;
    for (let side = -1; side <= 1; side += 2) {
      r3.box(side * outX, FRAME_Y, 0, outLine, FRAME_H, 2 * outZ + outLine, outerLight, 0);
      r3.box(0, FRAME_Y, side * outZ, 2 * outX - outLine, FRAME_H, outLine, outerLight, 0);
    }
  }
  for (let side = -1; side <= 1; side += 2) {
    r3.box(side * fx, FRAME_Y, 0, line, FRAME_H, 2 * fz, color, 0);
    r3.box(0, FRAME_Y, side * fz, 2 * fx, FRAME_H, line, color, 0);
  }
  if (style === 'selected') {
    const arm = 0.17 * TILE_WIDTH;
    const thick = 0.055 * TILE_WIDTH;
    for (const [si, sj] of CORNERS) {
      r3.box(si * (fx - arm / 2 + thick / 2), 0.009, sj * fz, arm, 0.018, thick, color, 0);
      r3.box(si * fx, 0.009, sj * (fz - arm / 2 + thick / 2), thick, 0.018, arm, color, 0);
    }
  } else if (style === 'hinted' || style === 'marked') {
    const size = 0.18 * TILE_WIDTH;
    for (const [i, j] of DIAMONDS[style]) {
      r3.push();
      r3.translate(i * (FRAME_X - 0.02), 0.009, j * (FRAME_Z - 0.02));
      r3.rotateY(Math.PI / 4);
      r3.box(0, 0, 0, size, 0.018, size, color, 0);
      r3.pop();
    }
  }
}
