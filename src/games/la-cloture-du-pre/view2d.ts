import { drawButton, drawUndo, faceOf, inkOf } from '../../gl/ivory';
import type { Color, Renderer } from '../../gl/types';
import { BUTTON_IDS, type ButtonId, type Layout } from './layout';
import { cellFenceCount, type EdgeState, gridTopo, type LoopOrder, MAX_HINTS, type Puzzle } from './rules';
import { formatTime, texts } from './texts';

export const hex = (v: number): Color => [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255, 1];
const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const lum = (c: Color) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
export const contrast = (a: Color, b: Color): number => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
export const fontSize = (wanted: number, pixels = 1): number => Math.max(wanted, 12.2 / pixels);

export const P = {
  // Golden hour hill meadow
  hillDay: hex(0x4c7432), hillFarDay: hex(0x3f632b), hillRimDay: hex(0x709644),
  grassDayA: hex(0x5f8c3d), grassDayB: hex(0x689643), grassDayC: hex(0x547f36),
  grassWinDayA: hex(0x78aa4d), grassWinDayB: hex(0x83b555), grassWinDayC: hex(0x6e9f45),
  // Blue dusk evening (greens stay green, no pink cast)
  hillNight: hex(0x18292c), hillFarNight: hex(0x132128), hillRimNight: hex(0x21373a),
  grassNightA: hex(0x223a35), grassNightB: hex(0x27433c), grassNightC: hex(0x1d332f),
  grassWinNightA: hex(0x315447), grassWinNightB: hex(0x396150), grassWinNightC: hex(0x2a493e),
  // Meadow seam & weathered chestnut wood
  seamDay: hex(0x40602a), seamNight: hex(0x142423),
  postDark: hex(0x3a271a), postMid: hex(0x5e422e), postCap: hex(0x7b5b42),
  railShadow: [0.1, 0.08, 0.05, 0.34] as Color,
  railDark: hex(0x4d3321), railMid: hex(0x8a6142), railLight: hex(0xb0825d),
  railWave: hex(0xf6cf6f),
  twigDark: hex(0x5f4830), twigLight: hex(0x9a7c5a),
  // Wildflowers
  daisyDay: hex(0xf5f0dc), butterDay: hex(0xe8c448), flowerNight: hex(0x9eb2bf),
  // Enamelled ivory plaques (verified WCAG >= 4.5:1 for dark, error, and pale satisfied inks)
  plaqueDay: hex(0xf7f0df), plaqueRimDay: hex(0x8b7c65),
  plaqueInkDay: hex(0x221c16), plaqueDoneDay: hex(0x6f6556), plaqueErrDay: hex(0xa81e1c),
  plaqueNight: hex(0xdfd4be), plaqueRimNight: hex(0x5e5344),
  plaqueInkNight: hex(0x1f1c18), plaqueDoneNight: hex(0x5f574a), plaqueErrNight: hex(0x9c1b1b),
  plaqueShadow: [0.09, 0.07, 0.04, 0.28] as Color,
  // Lanterns, sheep, highlights, info panel
  lanternGlow: hex(0xffd272), lanternHalo: [1.0, 0.8, 0.36, 0.38] as Color, lanternIron: hex(0x2a2623),
  sheepWool: hex(0xf4efe4), sheepShade: hex(0xd5cbb9), sheepFace: hex(0x3d352e),
  hintGood: hex(0x2fb36c), hintErr: hex(0xd1382e), cursorGold: hex(0xf2be42),
  panelDay: hex(0xf8f1e0), panelEdgeDay: hex(0x8c6d3b), panelInkDay: hex(0x241c13), panelSubDay: hex(0x5c4a32),
  panelNight: hex(0xefe3c8), panelEdgeNight: hex(0x7c5e31), panelInkNight: hex(0x241c13), panelSubNight: hex(0x55432d),
  starFull: hex(0xdc9b25), starEmpty: hex(0xc2b59a), starRim: hex(0x6d5220),
};

export interface SheepSpot {
  r: number;
  c: number;
  phase: number;
  facing: number;
}

export interface DrawState {
  puzzle: Puzzle | null;
  size: number;
  edges: readonly EdgeState[];
  edgeDrop: Float32Array;
  inside: Uint8Array;
  loopOrder: LoopOrder;
  sheep: readonly SheepSpot[];
  puzzleIndex: number;
  puzzlesTotal: number;
  hintsLeft: number;
  starsSum: number;
  elapsedMs: number;
  cursor: number;
  btnFocus: ButtonId | null;
  pressed: ButtonId | null;
  hintEdge: number;
  hintIsError: boolean;
  canUndo: boolean;
  won: boolean;
  winT: number;
  waveT: number;
  time: number;
  making: boolean;
}

const optR12 = { radius: 12 };
const optR10 = { radius: 10 };
const optR8 = { radius: 8 };
const optR6 = { radius: 6 };
const optR3 = { radius: 3 };
const optR2 = { radius: 2 };
const optR8S = { radius: 8, stroke: 1.8 };
const optR6S = { radius: 6, stroke: 2 };
const optR6S3 = { radius: 6, stroke: 2.8 };
const optR3S = { radius: 3, stroke: 1.4 };
const optS2 = { stroke: 2 };
const optS3 = { stroke: 3 };
const optHalo = { halo: true as const };
const optNum = { align: 'center' as const, baseline: 'middle' as const, weight: 'title' as const };
const optLbl = { align: 'center' as const, baseline: 'middle' as const, weight: 'label' as const };
const optLeft = { align: 'left' as const, baseline: 'middle' as const, weight: 'label' as const };
const optRight = { align: 'right' as const, baseline: 'middle' as const, weight: 'label' as const };
const NUMS = ['0', '1', '2', '3'] as const;
const GRASS_DAY = [P.grassDayA, P.grassDayB, P.grassDayC] as const;
const GRASS_WIN_DAY = [P.grassWinDayA, P.grassWinDayB, P.grassWinDayC] as const;
const GRASS_NIGHT = [P.grassNightA, P.grassNightB, P.grassNightC] as const;
const GRASS_WIN_NIGHT = [P.grassWinNightA, P.grassWinNightB, P.grassWinNightC] as const;
const starPoly = [0, 0, 0, 0, 0, 0, 0, 0];

const hash = (a: number, b: number) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

function bounceProgress(t: number): number {
  if (t >= 1) return 1;
  if (t <= 0) return 0;
  return 1 - Math.exp(-5.5 * t) * Math.cos(t * Math.PI * 2.1);
}

function drawStar(r: Renderer, cx: number, cy: number, rad: number, filled: boolean) {
  const col = filled ? P.starFull : P.starEmpty;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 - Math.PI / 2;
    starPoly[i * 2] = cx + Math.cos(a) * rad;
    starPoly[i * 2 + 1] = cy + Math.sin(a) * rad;
  }
  r.poly(starPoly, col);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 - Math.PI / 4;
    starPoly[i * 2] = cx + Math.cos(a) * rad * 0.85;
    starPoly[i * 2 + 1] = cy + Math.sin(a) * rad * 0.85;
  }
  r.poly(starPoly, col);
  r.circle(cx, cy, rad * 0.28, P.starRim);
}

function drawSheep2D(r: Renderer, cx: number, cy: number, u: number, facing: number, nod: number) {
  const sc = u * 0.17;
  r.circle(cx + 1, cy + sc * 0.65, sc * 0.95, P.railShadow);
  r.line(cx - sc * 0.45, cy + sc * 0.3, cx - sc * 0.45, cy + sc * 0.85, 2, P.sheepFace);
  r.line(cx + sc * 0.45, cy + sc * 0.3, cx + sc * 0.45, cy + sc * 0.85, 2, P.sheepFace);
  r.circle(cx - sc * 0.35, cy, sc * 0.62, P.sheepShade);
  r.circle(cx + sc * 0.22, cy - sc * 0.08, sc * 0.66, P.sheepWool);
  r.circle(cx - sc * 0.2, cy - sc * 0.28, sc * 0.56, P.sheepWool);
  const hx = cx + facing * sc * 0.95;
  const hy = cy - sc * 0.05 + nod * sc * 0.36;
  r.circle(hx, hy, sc * 0.34, P.sheepFace);
  r.circle(hx - facing * sc * 0.16, hy - sc * 0.28, sc * 0.14, P.sheepFace);
}

export function drawMeadow2D(r: Renderer, layout: Layout, s: DrawState) {
  const dark = r.theme.dark;
  const { board: b } = layout;
  const size = s.size;
  const u = b.width / size;
  r.clear(dark ? P.hillFarNight : P.hillFarDay);
  // Layered hill curves framing the meadow.
  r.rect(0, b.y + b.height * 0.18, layout.width, layout.height, dark ? P.hillNight : P.hillDay);
  r.rect(b.x - 14, b.y - 14, b.width + 28, b.height + 28, dark ? P.hillRimNight : P.hillRimDay, optR12);
  r.rect(b.x - 6, b.y - 6, b.width + 12, b.height + 12, dark ? P.seamNight : P.seamDay, optR8);

  const pal = dark ? GRASS_NIGHT : GRASS_DAY;
  const winPal = dark ? GRASS_WIN_NIGHT : GRASS_WIN_DAY;
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const idx = row * size + col;
      const x = b.x + col * u;
      const y = b.y + row * u;
      const stripe = (col & 1) === 0 ? 0 : 1;
      const toneIdx = (stripe + ((hash(col, row) > 0.65 ? 1 : 0))) % 3;
      const isIn = s.won && s.inside[idx] === 1;
      r.rect(x + 1, y + 1, u - 2, u - 2, isIn ? winPal[toneIdx] : pal[toneIdx], optR2);
      // Tiny meadow flowers on un-clued corners.
      if (hash(col + 19, row + 11) > 0.42) {
        const fx = x + u * (0.2 + hash(row, col) * 0.18);
        const fy = y + u * (0.74 + hash(col + 3, row + 5) * 0.14);
        r.circle(fx, fy, Math.max(1.4, u * 0.032), dark ? P.flowerNight : (idx % 2 === 0 ? P.daisyDay : P.butterDay));
      }
    }
  }
}

function drawFenceRail2D(r: Renderer, x0: number, y0: number, x1: number, y1: number, horiz: boolean, drop: number, waveGlow: number) {
  const b1 = bounceProgress(Math.min(1, drop * 1.35));
  const b2 = bounceProgress(Math.max(0, Math.min(1, (drop - 0.12) * 1.35)));
  const railW = 4.6;
  const off1 = (1 - b1) * 7;
  const off2 = (1 - b2) * 9;
  const col = waveGlow > 0.1 ? P.railWave : P.railMid;
  // Soft shadow on grass
  r.line(x0 + 1.5, y0 + 2.5, x1 + 1.5, y1 + 2.5, 7, P.railShadow);
  if (horiz) {
    r.line(x0, y0 - 2.2 - off1, x1, y1 - 2.2 - off1, railW, P.railDark);
    r.line(x0, y0 - 2.2 - off1, x1, y1 - 2.2 - off1, railW * 0.62, col);
    if (drop > 0.12) {
      r.line(x0, y0 + 2.6 - off2, x1, y1 + 2.6 - off2, railW * 0.9, P.railDark);
      r.line(x0, y0 + 2.6 - off2, x1, y1 + 2.6 - off2, railW * 0.56, waveGlow > 0.1 ? P.railWave : P.railLight);
    }
  } else {
    r.line(x0 - 2.2 - off1 * 0.4, y0, x1 - 2.2 - off1 * 0.4, y1, railW, P.railDark);
    r.line(x0 - 2.2 - off1 * 0.4, y0, x1 - 2.2 - off1 * 0.4, y1, railW * 0.62, col);
    if (drop > 0.12) {
      r.line(x0 + 2.6 - off2 * 0.4, y0, x1 + 2.6 - off2 * 0.4, y1, railW * 0.9, P.railDark);
      r.line(x0 + 2.6 - off2 * 0.4, y0, x1 + 2.6 - off2 * 0.4, y1, railW * 0.56, waveGlow > 0.1 ? P.railWave : P.railLight);
    }
  }
}

function drawTwigCross2D(r: Renderer, mx: number, my: number, u: number) {
  const d = u * 0.11;
  r.line(mx - d, my - d + 1.5, mx + d, my + d + 1.5, 3.2, P.railShadow);
  r.line(mx - d, my + d + 1.5, mx + d, my - d + 1.5, 3.2, P.railShadow);
  r.line(mx - d, my - d, mx + d, my + d, 2.8, P.twigDark);
  r.line(mx - d, my - d, mx + d, my + d, 1.4, P.twigLight);
  r.line(mx - d, my + d, mx + d, my - d, 2.8, P.twigDark);
  r.line(mx - d, my + d, mx + d, my - d, 1.4, P.twigLight);
}

function drawPlaque(r: Renderer, cx: number, cy: number, u: number, clue: number, onCount: number, dark: boolean, px: number, is3D: boolean) {
  const sz = Math.max(12.2 / px, u * 0.44);
  const pw = u * 0.56;
  const ph = u * 0.56;
  const x = cx - pw / 2;
  const y = cy - ph / 2;
  const tooMany = onCount > clue;
  const done = onCount === clue;
  const fill = dark ? P.plaqueNight : P.plaqueDay;
  const rim = tooMany
    ? (dark ? P.plaqueErrNight : P.plaqueErrDay)
    : (dark ? P.plaqueRimNight : P.plaqueRimDay);
  const ink = tooMany
    ? (dark ? P.plaqueErrNight : P.plaqueErrDay)
    : done
      ? (dark ? P.plaqueDoneNight : P.plaqueDoneDay)
      : (dark ? P.plaqueInkNight : P.plaqueInkDay);

  if (!is3D) {
    r.rect(x + 1, y + 2, pw, ph, P.plaqueShadow, optR6);
    r.rect(x, y, pw, ph, fill, optR6);
    r.rect(x, y, pw, ph, rim, tooMany ? optR6S3 : optR6S);
  } else if (tooMany) {
    r.rect(x, y, pw, ph, rim, optR6S3);
  } else if (done) {
    r.rect(x + 2, y + 2, pw - 4, ph - 4, rim, optR3S);
  }
  r.text(NUMS[clue] ?? String(clue), cx, cy + (tooMany ? -1 : 0.5), sz, ink, optNum);
  // Second non-colour mark for overflow clues (red double bar + exclamation mark)
  if (tooMany) {
    const bx0 = cx - pw * 0.28;
    const bx1 = cx + pw * 0.28;
    const by = y + ph - 5;
    r.line(bx0, by, bx1, by, 2.2, rim);
    r.circle(x + pw - 5.5, y + 5.5, 2.4, rim);
  }
}

function drawButtonIcon(r: Renderer, id: ButtonId, cx: number, cy: number, size: number, ink: Color) {
  const half = size * 0.46;
  if (id === 'reset') {
    r.circle(cx, cy, half * 0.72, ink, optS2);
    r.line(cx + half * 0.4, cy - half * 0.52, cx + half * 0.85, cy - half * 0.12, 2, ink);
  } else {
    r.circle(cx, cy - half * 0.16, half * 0.56, ink, optS2);
    r.line(cx - half * 0.28, cy + half * 0.68, cx + half * 0.28, cy + half * 0.68, 2, ink);
    r.line(cx, cy - half * 1.05, cx, cy - half * 0.82, 1.8, ink);
  }
}

function drawPanels(r: Renderer, layout: Layout, s: DrawState, px: number) {
  const dark = r.theme.dark;
  const fill = dark ? P.panelNight : P.panelDay;
  const edge = dark ? P.panelEdgeNight : P.panelEdgeDay;
  const ink = dark ? P.panelInkNight : P.panelInkDay;
  const sub = dark ? P.panelSubNight : P.panelSubDay;
  const sz = fontSize(12.2, px);
  const tr = layout.tray;
  r.rect(tr.x, tr.y, tr.width, tr.height, fill, optR8);
  r.rect(tr.x, tr.y, tr.width, tr.height, edge, optR8S);

  const starEarned = Math.min(3, Math.max(0, 3 - Math.max(0, MAX_HINTS - s.hintsLeft)));
  if (!layout.wide || tr.height < 60) {
    const cy = tr.y + tr.height / 2;
    r.text(`${texts.puzzleLabel} ${s.puzzleIndex + 1}/${s.puzzlesTotal}`, tr.x + 10, cy, sz, sub, optLeft);
    const midX = tr.x + tr.width * 0.5;
    for (let k = 0; k < 3; k++) drawStar(r, midX + (k - 1) * 16, cy, 5.5, k < starEarned);
    r.text(formatTime(s.elapsedMs), tr.x + tr.width - 10, cy, sz, ink, optRight);
  } else {
    const cx = tr.x + tr.width / 2;
    r.text(`${texts.puzzleLabel} ${s.puzzleIndex + 1}/${s.puzzlesTotal}`, cx, tr.y + 22, sz, sub, optLbl);
    const sy = tr.y + tr.height * 0.52;
    for (let k = 0; k < 3; k++) drawStar(r, cx + (k - 1) * 20, sy, 6.5, k < starEarned);
    r.text(formatTime(s.elapsedMs), cx, tr.y + tr.height - 20, fontSize(14, px), ink, optLbl);
  }

  const readyLook = faceOf(r.theme, 'ready');
  for (let i = 0; i < BUTTON_IDS.length; i++) {
    const id = BUTTON_IDS[i];
    const btn = layout.buttons[id];
    const focused = s.btnFocus === id;
    const held = s.pressed === id;
    if (id === 'undo') {
      drawUndo(r, btn, s.canUndo ? 'ready' : 'flat', held, focused, fontSize(12.2, px), 10, texts.buttons.undo);
      continue;
    }
    const look = focused ? 'strong' : 'ready';
    const midY = drawButton(r, btn, look, held, focused, 10);
    const btnInk = focused ? inkOf(r.theme, 'strong') : readyLook.ink;
    const word = id === 'hint' ? `${texts.buttons.hint} (${s.hintsLeft})` : texts.buttons.reset;
    const bsz = fontSize(btn.width < 108 ? 12.2 : 13, px);
    const iconSize = btn.width < 108 ? 9 : 11;
    const iconGap = btn.width < 108 ? 3 : 5;
    const tw = r.measureText(word, bsz, optLbl);
    const startX = btn.x + Math.max(4, (btn.width - (iconSize + iconGap + tw)) / 2);
    drawButtonIcon(r, id, startX + iconSize / 2, midY, iconSize, btnInk);
    r.text(word, startX + iconSize + iconGap, midY, bsz, btnInk, optLeft);
  }
}

export function drawOverlay(r: Renderer, layout: Layout, s: DrawState, is3D: boolean) {
  const dark = r.theme.dark;
  const { board: b } = layout;
  const size = s.size;
  const topo = gridTopo(size);
  const u = b.width / size;
  const px = r.pixels ?? 1;

  if (!is3D) {
    // Draw fences and twigs before posts so posts cleanly join corners.
    const wavePos = s.won && !r.reducedMotion && s.waveT < 1 ? s.waveT * s.loopOrder.edges.length : -10;
    for (let e = 0; e < topo.numEdges; e++) {
      const st = s.edges[e];
      if (st === 0) continue;
      const info = topo.edgeInfo[e];
      const x0 = b.x + info.c * u;
      const y0 = b.y + info.r * u;
      const x1 = info.horiz ? x0 + u : x0;
      const y1 = info.horiz ? y0 : y0 + u;
      if (st === 1) {
        let waveGlow = 0;
        if (wavePos >= 0) {
          const idx = s.loopOrder.edges.indexOf(e);
          if (idx >= 0) waveGlow = Math.max(0, 1 - Math.abs(idx - wavePos) / 2.2);
        }
        drawFenceRail2D(r, x0, y0, x1, y1, info.horiz, r.reducedMotion ? 1 : s.edgeDrop[e], waveGlow);
      } else {
        drawTwigCross2D(r, (x0 + x1) / 2, (y0 + y1) / 2, u);
      }
    }
    // Weathered chestnut posts at every vertex.
    const pr = Math.max(3.6, u * 0.085);
    for (let row = 0; row <= size; row++) {
      for (let col = 0; col <= size; col++) {
        const vx = b.x + col * u;
        const vy = b.y + row * u;
        r.circle(vx + 1, vy + 1.5, pr * 1.15, P.railShadow);
        r.circle(vx, vy, pr, P.postDark);
        r.circle(vx, vy - 0.5, pr * 0.72, P.postMid);
        r.circle(vx - 0.4, vy - 0.9, pr * 0.35, P.postCap);
      }
    }
    // Dusk lanterns on every 4th post of the closed loop.
    if (s.won && dark) {
      const posts = s.loopOrder.posts;
      for (let i = 0; i < posts.length; i += 4) {
        const p = posts[i];
        const pr2 = (p / (size + 1)) | 0;
        const pc2 = p % (size + 1);
        const lx = b.x + pc2 * u;
        const ly = b.y + pr2 * u;
        r.circle(lx, ly, u * 0.24, P.lanternHalo, optHalo);
        r.circle(lx, ly, Math.max(3, u * 0.07), P.lanternGlow);
      }
    }
    // Three sheep grazing strictly inside the closed meadow.
    if (s.won) {
      for (let i = 0; i < s.sheep.length; i++) {
        const sh = s.sheep[i];
        const nod = r.reducedMotion ? 0.5 : 0.45 + 0.45 * Math.sin(s.time * 2.1 + sh.phase);
        drawSheep2D(r, b.x + (sh.c + 0.5) * u, b.y + (sh.r + 0.5) * u, u, sh.facing, nod);
      }
    }
  }

  // Enamelled ivory clue plaques (numbers always drawn crisp in 2D over both 2D and 3D views).
  if (s.puzzle && !s.making) {
    for (let c = 0; c < topo.numCells; c++) {
      const clue = s.puzzle.clues[c];
      if (clue < 0) continue;
      const row = (c / size) | 0;
      const col = c % size;
      const onCount = cellFenceCount(topo, s.edges, c);
      drawPlaque(r, b.x + (col + 0.5) * u, b.y + (row + 0.5) * u, u, clue, onCount, dark, px, is3D);
    }
  }

  // Hint frame (green for forced edge, red for error edge).
  if (s.hintEdge >= 0 && !s.making) {
    const info = topo.edgeInfo[s.hintEdge];
    const col = s.hintIsError ? P.hintErr : P.hintGood;
    const thick = Math.max(12, u * 0.28);
    const hx = info.horiz ? b.x + info.c * u : b.x + info.c * u - thick / 2;
    const hy = info.horiz ? b.y + info.r * u - thick / 2 : b.y + info.r * u;
    const hw = info.horiz ? u : thick;
    const hh = info.horiz ? thick : u;
    r.rect(hx, hy, hw, hh, col, optR6S3);
  }

  // Keyboard cursor frame.
  if (s.cursor >= 0 && !s.btnFocus && !s.making) {
    const info = topo.edgeInfo[s.cursor];
    const thick = Math.max(14, u * 0.34);
    const cx = info.horiz ? b.x + info.c * u : b.x + info.c * u - thick / 2;
    const cy = info.horiz ? b.y + info.r * u - thick / 2 : b.y + info.r * u;
    const cw = info.horiz ? u : thick;
    const ch = info.horiz ? thick : u;
    r.rect(cx, cy, cw, ch, P.cursorGold, optR10);
    r.rect(cx + 2, cy + 2, cw - 4, ch - 4, dark ? P.seamNight : P.seamDay, optS3);
  }

  drawPanels(r, layout, s, px);
}
