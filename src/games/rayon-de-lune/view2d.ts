import { drawButton, faceOf, inkOf } from '../../gl/ivory';
import type { Color, Renderer } from '../../gl/types';
import { BUTTON_IDS, type ButtonId, type Layout } from './layout';
import { type Board, BOARDS_PER_ROUND, DC, DR, type MirrorVal, type TraceResult } from './rules';
import { formatTime, texts } from './texts';

export type Ink = [number, number, number, number];
export const hex = (v: number): Color => [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255, 1];
const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const lum = (c: Color) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
export const contrast = (a: Color, b: Color): number => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
export const fontSize = (wanted: number, pixels = 1): number => Math.max(wanted, 12.2 / pixels);

export const P = {
  grassDay: hex(0x2f4d3b), grassNight: hex(0x13221c),
  hedgeDay: hex(0x244230), hedgeNight: hex(0x182f22), hedgeHiNight: hex(0x23402e), hedgeHiDay: hex(0x32573f),
  groutDay: hex(0x2c2722), groutNight: hex(0x161412),
  stoneADay: hex(0x4b5968), stoneBDay: hex(0x556474), stoneCDay: hex(0x43515f),
  stoneANight: hex(0x2d3b4d), stoneBNight: hex(0x364558), stoneCNight: hex(0x273444),
  stoneHiNight: hex(0x4d6076), stoneLoNight: hex(0x1c2633), stoneHiDay: hex(0x6e7e90), stoneLoDay: hex(0x343f4c),
  mossDark: hex(0x27452e), mossMid: hex(0x385e37), mossLight: hex(0x4a7340),
  blockDay: hex(0x6a7380), blockNight: hex(0x465161), blockTop: hex(0x8892a1), blockHi: hex(0xa2acb9),
  brass: hex(0x9a7a42), brassOld: hex(0x5e4a2d), brassRim: hex(0x7c6238), brassHi: hex(0xc9a864),
  socketWell: hex(0x1a1714), socketSlot: hex(0x0c0a08),
  mirrorBack: hex(0x4a5563), mirrorSilver: hex(0xcfe0ec), mirrorGlint: hex(0xf2f9ff),
  glassBlue: hex(0x38a6e8), prism: hex(0x9ce8f8),
  rayMoon: hex(0xfff6d2), rayBlue: hex(0x7be8ff),
  rayMoonSpill: [1.0, 0.94, 0.72, 0.14] as Color, rayBlueSpill: [0.35, 0.85, 1.0, 0.16] as Color,
  rayMoonSoft: [1.0, 0.94, 0.74, 0.3] as Color, rayBlueSoft: [0.38, 0.86, 1.0, 0.32] as Color,
  rayMoonTail1: [1.0, 0.94, 0.74, 0.2] as Color, rayMoonTail2: [1.0, 0.94, 0.74, 0.1] as Color, rayMoonTail3: [1.0, 0.94, 0.74, 0.04] as Color,
  rayBlueTail1: [0.38, 0.86, 1.0, 0.22] as Color, rayBlueTail2: [0.38, 0.86, 1.0, 0.11] as Color, rayBlueTail3: [0.38, 0.86, 1.0, 0.04] as Color,
  flowerWhiteOpen: hex(0xfff2cf), flowerWhiteInner: hex(0xfff8e6), flowerWhiteClosed: hex(0xd5dee6), flowerWhiteTip: hex(0xf7fbff),
  flowerBlueOpen: hex(0x72e2ff), flowerBlueInner: hex(0xb3f2ff), flowerBlueClosed: hex(0x94cfff), flowerBlueTip: hex(0xe3f6ff),
  leafDark: hex(0x284a31), leafMid: hex(0x3b663f),
  domeDay: hex(0xe0ddd4), domeNight: hex(0xc2cbd4), domeRim: hex(0x8894a2), domeSlot: hex(0x161b24), core: hex(0xffe696),
  panelDay: hex(0xf8f0dc), panelEdgeDay: hex(0xa26f1f), panelInkDay: hex(0x2c1a0f), panelSubDay: hex(0x5c4228),
  panelNight: hex(0xf2e3c2), panelEdgeNight: hex(0x8d6220), panelInkNight: hex(0x2c1a0f), panelSubNight: hex(0x543b22),
  gold: hex(0xf0be4a), stamen: hex(0xdc9328), ink: hex(0x2c1a0f), hintRing: hex(0x4bd67d),
  haloWarm: [1.0, 0.91, 0.54, 0.36] as Color, haloBlue: [0.42, 0.88, 1.0, 0.38] as Color,
};

export interface DrawState {
  board: Board; mirrors: readonly MirrorVal[]; trace: TraceResult;
  mirrorsLeft: number; cursor: number; btnFocus: ButtonId | null; pressed: ButtonId | null;
  dragFrom: number; dragOver: number; dragX: number; dragY: number;
  hintCell: number; hintsUsed: number; elapsedMs: number;
  bloom: Float32Array; animT: number; openT: number; time: number; won: boolean;
}

const optR2 = { radius: 2 }, optR3 = { radius: 3 }, optR4 = { radius: 4 }, optR6 = { radius: 6 }, optR10 = { radius: 10 }, optR14 = { radius: 14 };
const optR8S = { radius: 8, stroke: 1.8 }, optR3S = { radius: 3, stroke: 2 };
const optS15 = { stroke: 1.5 }, optS2 = { stroke: 2 }, optS25 = { stroke: 2.5 }, optS3 = { stroke: 3 };
const optHalo = { halo: true as const };
const optLbl = { align: 'center' as const, baseline: 'middle' as const, weight: 'label' as const };
const optLeft = { align: 'left' as const, baseline: 'middle' as const, weight: 'label' as const };
const optRight = { align: 'right' as const, baseline: 'middle' as const, weight: 'label' as const };
const poly6 = [0, 0, 0, 0, 0, 0];
const poly8 = [0, 0, 0, 0, 0, 0, 0, 0];
const STONES_NIGHT = [P.stoneANight, P.stoneBNight, P.stoneCNight] as const;
const STONES_DAY = [P.stoneADay, P.stoneBDay, P.stoneCDay] as const;
const MOSS = [P.mossDark, P.mossMid, P.mossLight] as const;
const TAIL_WARM = [P.rayMoonTail1, P.rayMoonTail2, P.rayMoonTail3] as const;
const TAIL_BLUE = [P.rayBlueTail1, P.rayBlueTail2, P.rayBlueTail3] as const;

const hash = (a: number, b: number) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

function drawLeaf(r: Renderer, bx: number, by: number, ang: number, len: number, wid: number, color: Color) {
  const ca = Math.cos(ang), sa = Math.sin(ang), px = -sa, py = ca;
  poly8[0] = bx; poly8[1] = by;
  poly8[2] = bx + ca * len * 0.45 + px * wid; poly8[3] = by + sa * len * 0.45 + py * wid;
  poly8[4] = bx + ca * len; poly8[5] = by + sa * len;
  poly8[6] = bx + ca * len * 0.45 - px * wid; poly8[7] = by + sa * len * 0.45 - py * wid;
  r.poly(poly8, color);
}

function drawPetal(r: Renderer, cx: number, cy: number, ang: number, innerR: number, len: number, wid: number, pointed: boolean, color: Color) {
  const ca = Math.cos(ang), sa = Math.sin(ang), px = -sa, py = ca;
  const bx = cx + ca * innerR, by = cy + sa * innerR;
  const mid = pointed ? len * 0.36 : len * 0.62;
  poly8[0] = bx; poly8[1] = by;
  poly8[2] = bx + ca * mid + px * wid; poly8[3] = by + sa * mid + py * wid;
  poly8[4] = bx + ca * len; poly8[5] = by + sa * len;
  poly8[6] = bx + ca * mid - px * wid; poly8[7] = by + sa * mid - py * wid;
  r.poly(poly8, color);
  if (!pointed) r.circle(bx + ca * (len * 0.68), by + sa * (len * 0.68), wid * 0.86, color);
}

function drawFlower2D(r: Renderer, cx: number, cy: number, u: number, blue: boolean, openRaw: number) {
  const t = Math.max(0, Math.min(1, openRaw));
  const ease = 1 - (1 - t) * (1 - t) * (1 - t);
  // Leaves and slender stem show for both bud and open flower.
  drawLeaf(r, cx - u * 0.02, cy + u * 0.08, 2.55, u * 0.28, u * 0.075, P.leafMid);
  drawLeaf(r, cx + u * 0.02, cy + u * 0.08, 0.58, u * 0.28, u * 0.075, P.leafDark);
  if (ease < 0.05) {
    r.line(cx, cy + u * 0.14, cx, cy - u * 0.04, Math.max(2, u * 0.055), P.leafDark);
    const w = u * (blue ? 0.11 : 0.125), h = u * (blue ? 0.24 : 0.2);
    poly8[0] = cx; poly8[1] = cy + u * 0.05;
    poly8[2] = cx + w; poly8[3] = cy - h * 0.35;
    poly8[4] = cx; poly8[5] = cy - h * 1.15;
    poly8[6] = cx - w; poly8[7] = cy - h * 0.35;
    r.poly(poly8, blue ? P.flowerBlueClosed : P.flowerWhiteClosed);
    r.circle(cx, cy - h * 0.88, w * (blue ? 0.42 : 0.58), blue ? P.flowerBlueTip : P.flowerWhiteTip);
    if (blue) r.line(cx - w * 0.72, cy - h * 0.05, cx + w * 0.72, cy - h * 0.05, 2.4, P.brassRim);
    return;
  }
  r.circle(cx, cy, u * 0.46 * (0.5 + 0.5 * ease), blue ? P.haloBlue : P.haloWarm, optHalo);
  const outer = blue ? 6 : 8, inner = 6;
  const oLen = u * (blue ? 0.36 : 0.31) * (0.45 + 0.55 * ease);
  const oWid = u * (blue ? 0.085 : 0.092) * (0.6 + 0.4 * ease);
  const iLen = u * (blue ? 0.24 : 0.21) * (0.3 + 0.7 * ease);
  const iWid = u * (blue ? 0.062 : 0.07) * (0.5 + 0.5 * ease);
  for (let k = 0; k < outer; k++) {
    drawPetal(r, cx, cy, (k * Math.PI * 2) / outer - Math.PI / 2, u * 0.06, oLen, oWid, blue, blue ? P.flowerBlueOpen : P.flowerWhiteOpen);
  }
  for (let k = 0; k < inner; k++) {
    drawPetal(r, cx, cy, (k * Math.PI * 2) / inner - Math.PI / 2 + Math.PI / outer, u * 0.04, iLen, iWid, blue, blue ? P.flowerBlueInner : P.flowerWhiteInner);
  }
  const heartR = u * (0.095 + 0.03 * ease);
  r.circle(cx, cy, heartR, blue ? P.rayMoon : P.gold);
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    r.circle(cx + Math.cos(a) * heartR * 0.68, cy + Math.sin(a) * heartR * 0.68, Math.max(1.2, u * 0.018), blue ? P.flowerBlueTip : P.stamen);
  }
}

export function drawMirror2D(r: Renderer, cx: number, cy: number, u: number, mv: MirrorVal, fixed: boolean) {
  const d = u * 0.31, dx = d, dy = mv === 1 ? -d : d;
  r.circle(cx + 1.5, cy + 2.5, u * 0.12, P.socketSlot);
  r.line(cx - dx, cy - dy + 2, cx + dx, cy + dy + 2, u * 0.15, fixed ? P.stoneLoNight : P.brassOld);
  r.line(cx - dx, cy - dy, cx + dx, cy + dy, u * 0.125, fixed ? P.mirrorBack : P.brass);
  r.line(cx - dx * 0.88, cy - dy * 0.88, cx + dx * 0.88, cy + dy * 0.88, u * 0.068, P.mirrorSilver);
  r.line(cx - dx * 0.62, cy - dy * 0.62, cx + dx * 0.18, cy + dy * 0.18, u * 0.034, P.mirrorGlint);
  r.circle(cx, cy, u * 0.075, fixed ? P.blockTop : P.brassHi);
  r.circle(cx, cy, u * 0.04, fixed ? P.socketWell : P.brassOld, optS15);
}

function drawMossClump(r: Renderer, x: number, y: number, u: number, seed: number) {
  for (let k = 0; k < 3; k++) {
    const ox = (hash(seed, k * 3 + 1) - 0.5) * u * 0.14;
    const oy = (hash(seed, k * 3 + 2) - 0.5) * u * 0.08;
    const rad = u * (0.04 + hash(seed, k * 3 + 3) * 0.035);
    r.circle(x + ox, y + oy, rad, MOSS[k]);
  }
}

export function drawGarden2D(r: Renderer, layout: Layout, s: DrawState) {
  const dark = r.theme.dark;
  const { board: b } = layout;
  const { size, cells, entryRow, entryCol, entryDir, prismDir } = s.board;
  const u = b.width / size;
  r.clear(dark ? P.grassNight : P.grassDay);
  // Clipped hedge framing the garden.
  r.rect(b.x - 14, b.y - 14, b.width + 28, b.height + 28, dark ? P.hedgeNight : P.hedgeDay, optR14);
  r.rect(b.x - 9, b.y - 9, b.width + 18, b.height + 18, dark ? P.hedgeHiNight : P.hedgeHiDay, optR10);
  // Dark earth bed showing cleanly through joints between stones.
  r.rect(b.x - 3, b.y - 3, b.width + 6, b.height + 6, dark ? P.groutNight : P.groutDay, optR6);
  const stones = dark ? STONES_NIGHT : STONES_DAY;
  for (let i = 0; i < size * size; i++) {
    const row = Math.floor(i / size), col = i % size, x = b.x + col * u, y = b.y + row * u;
    const tone = stones[Math.floor(hash(col, row) * 3) % 3];
    r.rect(x + 2, y + 2, u - 4, u - 4, tone, optR3);
    // Top-left moonlight bevel and bottom-right shadow bevel.
    r.line(x + 4, y + 3.2, x + u - 5, y + 3.2, 1.5, dark ? P.stoneHiNight : P.stoneHiDay);
    r.line(x + 4, y + u - 3.2, x + u - 4, y + u - 3.2, 1.8, dark ? P.stoneLoNight : P.stoneLoDay);
    const k = cells[i], cx = x + u / 2, cy = y + u / 2;
    if (k === 1) {
      // Quiet sunken old-brass socket with dark slot.
      r.circle(cx, cy, u * 0.24, P.brassOld);
      r.circle(cx, cy, u * 0.19, P.socketWell);
      r.circle(cx, cy, u * 0.23, P.brassRim, optS2);
      r.line(cx - u * 0.11, cy, cx + u * 0.11, cy, Math.max(2.5, u * 0.055), P.socketSlot);
      r.line(cx, cy - u * 0.11, cx, cy + u * 0.11, Math.max(2.5, u * 0.055), P.socketSlot);
    } else if (k === 4) {
      r.rect(x + u * 0.13, y + u * 0.18, u * 0.74, u * 0.68, dark ? P.blockNight : P.blockDay, optR4);
      r.rect(x + u * 0.19, y + u * 0.12, u * 0.62, u * 0.58, P.blockTop, optR3);
      r.line(x + u * 0.22, y + u * 0.145, x + u * 0.76, y + u * 0.145, 2, P.blockHi);
    } else if (k === 7) {
      poly6[0] = cx; poly6[1] = cy - u * 0.27; poly6[2] = cx + u * 0.25; poly6[3] = cy + u * 0.22;
      poly6[4] = cx - u * 0.25; poly6[5] = cy + u * 0.22;
      r.circle(cx, cy, u * 0.26, P.brassOld);
      r.poly(poly6, P.prism);
      r.line(cx, cy, cx + DC[prismDir] * u * 0.34, cy + DR[prismDir] * u * 0.34, 3, P.brassHi);
    } else if (k === 8) {
      r.rect(cx - u * 0.3, cy - u * 0.3, u * 0.6, u * 0.6, P.glassBlue, optR3);
      r.rect(cx - u * 0.3, cy - u * 0.3, u * 0.6, u * 0.6, P.brassRim, optR3S);
    }
  }
  // Irregular soft moss clumps tucked inside select joints and along the rim.
  for (let row = 0; row <= size; row++) {
    for (let col = 0; col <= size; col++) {
      if (hash(col + 17, row + 29) > 0.26) continue;
      const mx = b.x + col * u + (col === 0 ? 2 : col === size ? -2 : 0);
      const my = b.y + row * u + (row === 0 ? 2 : row === size ? -2 : 0);
      drawMossClump(r, mx, my, u, col * 11 + row * 31);
    }
  }
  // Stone arch with glowing moon disc at the entry edge.
  const ex = b.x + (entryCol + 0.5 - DC[entryDir] * 0.56) * u, ey = b.y + (entryRow + 0.5 - DR[entryDir] * 0.56) * u;
  const rx = -DR[entryDir], ry = DC[entryDir];
  r.line(ex - rx * u * 0.3, ey - ry * u * 0.3, ex + rx * u * 0.3, ey + ry * u * 0.3, u * 0.22, dark ? P.blockNight : P.blockDay);
  r.circle(ex, ey, u * 0.16, P.brassRim);
  r.circle(ex, ey, u * 0.125, P.rayMoon);
}

export function drawOverlay(r: Renderer, layout: Layout, s: DrawState, is3D: boolean) {
  const { board: b } = layout;
  const { size, cells } = s.board;
  const u = b.width / size;
  const px = r.pixels ?? 1;
  const reached = r.reducedMotion ? s.trace.maxDist : s.animT * s.trace.maxDist;

  if (!is3D) {
    for (const seg of s.trace.segments) {
      if (seg.t0 >= reached) continue;
      const frac = Math.min(1, (reached - seg.t0) / seg.len);
      const ax = b.x + seg.x0 * u, ay = b.y + seg.y0 * u;
      const bx = b.x + (seg.x0 + (seg.x1 - seg.x0) * frac) * u, by = b.y + (seg.y0 + (seg.y1 - seg.y0) * frac) * u;
      r.line(ax, ay, bx, by, u * 0.48, seg.color ? P.rayBlueSpill : P.rayMoonSpill);
      r.line(ax, ay, bx, by, u * 0.22, seg.color ? P.rayBlueSoft : P.rayMoonSoft);
      r.line(ax, ay, bx, by, u * 0.075, seg.color ? P.rayBlue : P.rayMoon);
      // Softly fade beam tail exiting the board.
      const atEdge = seg.t0 > 0 && frac >= 1 && (seg.x1 <= 0.001 || seg.x1 >= size - 0.001 || seg.y1 <= 0.001 || seg.y1 >= size - 0.001);
      if (atEdge) {
        const tails = seg.color ? TAIL_BLUE : TAIL_WARM;
        for (let k = 0; k < 3; k++) {
          const sx = bx + DC[seg.dir] * u * 0.14 * k, sy = by + DR[seg.dir] * u * 0.14 * k;
          r.line(sx, sy, sx + DC[seg.dir] * u * 0.14, sy + DR[seg.dir] * u * 0.14, u * (0.19 - k * 0.05), tails[k]);
        }
      }
    }
    for (const st of s.trace.stars) {
      if (st.t0 > reached) continue;
      const sx = b.x + st.x * u, sy = b.y + st.y * u, sr = u * 0.17, col = st.color ? P.rayBlue : P.rayMoon;
      r.circle(sx, sy, u * 0.24, st.color ? P.haloBlue : P.haloWarm, optHalo);
      r.line(sx - sr, sy, sx + sr, sy, 2.2, col);
      r.line(sx, sy - sr, sx, sy + sr, 2.2, col);
      r.circle(sx, sy, u * 0.06, col);
    }
    for (let i = 0; i < size * size; i++) {
      const k = cells[i], cx = b.x + ((i % size) + 0.5) * u, cy = b.y + (Math.floor(i / size) + 0.5) * u;
      if (k === 2 || k === 3) drawMirror2D(r, cx, cy, u, k === 2 ? 1 : 2, true);
      else if (k === 1 && s.mirrors[i] !== 0 && i !== s.dragFrom) drawMirror2D(r, cx, cy, u, s.mirrors[i], false);
      else if (k === 5 || k === 6) {
        const ft = s.trace.flowerTime[i];
        const open = r.reducedMotion ? (ft >= 0 && ft <= reached ? 1 : 0) : s.bloom[i];
        drawFlower2D(r, cx, cy, u, k === 6, open);
      }
    }
  }

  if (s.dragFrom >= 0 && s.mirrors[s.dragFrom] !== 0) drawMirror2D(r, s.dragX, s.dragY, u, s.mirrors[s.dragFrom], false);
  for (let i = 0; i < size * size; i++) {
    const cx = b.x + ((i % size) + 0.5) * u, cy = b.y + (Math.floor(i / size) + 0.5) * u;
    if (i === s.hintCell || i === s.dragOver) r.circle(cx, cy, u * 0.42, i === s.hintCell ? P.hintRing : P.gold, optS3);
    if (i === s.cursor && !s.btnFocus) {
      const e = u * 0.44, a = u * 0.15;
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        r.line(cx + sx * e, cy + sy * e, cx + sx * (e - a), cy + sy * e, 3, P.gold);
        r.line(cx + sx * e, cy + sy * e, cx + sx * e, cy + sy * (e - a), 3, P.gold);
      }
    }
  }
  if (s.won && !r.reducedMotion) {
    for (let k = 0; k < 10; k++) {
      const fx = b.x + ((k * 0.1 + 0.05 + Math.sin(s.time * 1.5 + k * 1.3) * 0.03) * b.width);
      const fy = b.y + b.height - ((s.time * 52 + k * 37) % (b.height * 0.92));
      r.circle(fx, fy, 8, P.haloWarm, optHalo);
      r.circle(fx, fy, 2.8, P.rayMoon);
    }
  }
  drawPanels(r, layout, s, px);
}

function drawButtonIcon(r: Renderer, id: ButtonId, cx: number, cy: number, size: number, ink: Color) {
  const half = size * 0.46;
  if (id === 'undo') {
    r.line(cx - half, cy, cx + half * 0.65, cy, 2, ink);
    r.line(cx - half, cy, cx - half * 0.15, cy - half * 0.68, 2, ink);
    r.line(cx - half, cy, cx - half * 0.15, cy + half * 0.68, 2, ink);
    r.line(cx + half * 0.65, cy, cx + half * 0.65, cy + half * 0.48, 2, ink);
  } else if (id === 'reset') {
    r.line(cx - half * 0.72, cy - half * 0.72, cx + half * 0.72, cy + half * 0.72, 2.2, ink);
    r.line(cx + half * 0.72, cy - half * 0.72, cx - half * 0.72, cy + half * 0.72, 2.2, ink);
  } else {
    r.circle(cx, cy - half * 0.18, half * 0.56, ink, optS15);
    r.line(cx - half * 0.28, cy + half * 0.68, cx + half * 0.28, cy + half * 0.68, 2, ink);
    r.line(cx, cy - half * 1.08, cx, cy - half * 0.85, 1.7, ink);
  }
}

function drawPanels(r: Renderer, layout: Layout, s: DrawState, px: number) {
  const dark = r.theme.dark;
  const fill = dark ? P.panelNight : P.panelDay, edge = dark ? P.panelEdgeNight : P.panelEdgeDay;
  const ink = dark ? P.panelInkNight : P.panelInkDay, sub = dark ? P.panelSubNight : P.panelSubDay;
  const sz = fontSize(12.2, px);
  const tr = layout.tray;
  r.rect(tr.x, tr.y, tr.width, tr.height, fill, optR2);
  r.rect(tr.x, tr.y, tr.width, tr.height, edge, optR8S);
  if (!layout.wide) {
    const cy = tr.y + tr.height / 2;
    r.text(`${texts.trayLabel} ${s.mirrorsLeft}/${s.board.mirrorsTotal}`, tr.x + 12, cy, sz, ink, optLeft);
    r.text(`${texts.nightLabel} ${s.board.boardIndex + 1}/${BOARDS_PER_ROUND}`, tr.x + tr.width * 0.56, cy, sz, sub, optLbl);
    r.text(formatTime(s.elapsedMs), tr.x + tr.width - 12, cy, sz, ink, optRight);
  } else {
    r.text(texts.trayLabel, tr.x + tr.width / 2, tr.y + 18, sz, sub, optLbl);
    r.text(`${s.mirrorsLeft}/${s.board.mirrorsTotal}`, tr.x + tr.width / 2, tr.y + 40, fontSize(16, px), ink, optLbl);
    const e = layout.edge;
    r.rect(e.x, e.y, e.width, e.height, fill, optR2);
    r.rect(e.x, e.y, e.width, e.height, edge, optR8S);
    const cx = e.x + e.width / 2;
    r.text(`${texts.nightLabel} ${s.board.boardIndex + 1}/${BOARDS_PER_ROUND}`, cx, e.y + 20, sz, sub, optLbl);
    r.text(`${texts.flowersLabel} ${s.trace.woken}/${s.board.flowers.length}`, cx, e.y + 44, sz, ink, optLbl);
    r.text(formatTime(s.elapsedMs), cx, e.y + 68, sz, ink, optLbl);
  }
  const btnLookReady = faceOf(r.theme, 'ready');
  for (const id of BUTTON_IDS) {
    const btn = layout.buttons[id], focused = s.btnFocus === id, held = s.pressed === id;
    const look = focused ? 'strong' : 'ready';
    const midY = drawButton(r, btn, look, held, focused, 11);
    const btnInk = focused ? inkOf(r.theme, 'strong') : btnLookReady.ink;
    const word = texts.buttons[id];
    const bsz = fontSize(layout.wide ? 12.2 : 13.5, px);
    const iconSize = btn.width < 104 ? 10 : 12;
    const iconGap = btn.width < 104 ? 4 : 5;
    const tw = r.measureText(word, bsz, optLbl);
    const startX = btn.x + (btn.width - (iconSize + iconGap + tw)) / 2;
    drawButtonIcon(r, id, startX + iconSize / 2, midY, iconSize, btnInk);
    r.text(word, startX + iconSize + iconGap, midY, bsz, btnInk, optLeft);
  }
}
