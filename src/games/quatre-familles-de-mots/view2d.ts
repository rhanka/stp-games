import { drawButton, drawUndo, faceOf, inkOf } from '../../gl/ivory';
import type { Color, Renderer } from '../../gl/types';
import { bannerRect, BUTTON_IDS, type ButtonId, type Layout, slotRect } from './layout';
import {
  BOARDS_PER_ROUND, currentBoardStars, hintPairOf, MAX_SEALS, MAX_SELECTED, MAX_STARS,
  type RoundState,
} from './rules';
import { texts } from './texts';

export const hex = (v: number): Color => [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255, 1];
const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const lum = (c: Color) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
export const contrast = (a: Color, b: Color): number => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
export const fontSize = (wanted: number, pixels = 1): number => Math.max(wanted, 12.2 / pixels);

export const P = {
  deskNight: hex(0x16221d), deskDay: hex(0x4b5e54),
  woodNight: hex(0x281a12), woodDay: hex(0x694730),
  woodGrainNight: [0.06, 0.03, 0.02, 0.28] as Color, woodGrainDay: [0.22, 0.13, 0.07, 0.2] as Color,
  baizeNight: hex(0x162f24), baizeDay: hex(0x23523c),
  leatherRimNight: hex(0x0d1c15), leatherRimDay: hex(0x183a2a),
  stitchNight: hex(0x9b8455), stitchDay: hex(0xcfb782),
  trayOuterNight: hex(0x3a2117), trayOuterDay: hex(0x523121),
  trayInnerNight: hex(0x1f120d), trayInnerDay: hex(0x2e1b13),
  trayRimHi: hex(0x7c5035),
  headerNight: hex(0x1f130d), headerDay: hex(0x2d1b12),
  headerInk: hex(0xfaf0dc),
  ivoryNight: hex(0xefe1c4), ivoryDay: hex(0xfaf2e1),
  ivoryBevelNight: hex(0x7a5738), ivoryBevelDay: hex(0x946b45),
  ivoryEdge: hex(0xbba072),
  ivoryInk: hex(0x1e140c),
  selNight: hex(0x4a301d), selDay: hex(0x3f2818),
  selInk: hex(0xfff6e5),
  selRim: hex(0xdcb45c),
  brass: hex(0xc49a47), brassDark: hex(0x6d4f1e), brassHi: hex(0xf0d285),
  sealRed: hex(0x8e2420), sealHi: hex(0xb83a34), sealBroken: hex(0x4a332b),
  lampShadeNight: hex(0x1b6642), lampShadeDay: hex(0x257d52),
  lampShadeDark: hex(0x114029), lampRim: hex(0x4ec082), lampBulb: hex(0xfff1be),
  lampPoolNight: [1.0, 0.93, 0.72, 0.14] as Color, lampPoolDay: [1.0, 0.97, 0.85, 0.12] as Color,
  shadowSoft: [0.04, 0.02, 0.01, 0.24] as Color,
  shadowDeep: [0.04, 0.02, 0.01, 0.42] as Color,
  focusDark: hex(0x1a120a), focusLight: hex(0xfff5d6),
  starEmpty: hex(0x5b4635),
  // 4 distinct solved family inlays (material-inspired tones, each >= 10:1 ink contrast!)
  tier0BgNight: hex(0xd2dcc4), tier0BgDay: hex(0xdce6cf), tier0Ink: hex(0x1a2816),
  tier1BgNight: hex(0xcbd6df), tier1BgDay: hex(0xd5e1ea), tier1Ink: hex(0x152431),
  tier2BgNight: hex(0xead39a), tier2BgDay: hex(0xf4e1b0), tier2Ink: hex(0x2b1c06),
  tier3BgNight: hex(0xdecad9), tier3BgDay: hex(0xe8d8e6), tier3Ink: hex(0x2e152c),
};

export const TIER_COLORS = [
  { bgNight: P.tier0BgNight, bgDay: P.tier0BgDay, ink: P.tier0Ink },
  { bgNight: P.tier1BgNight, bgDay: P.tier1BgDay, ink: P.tier1Ink },
  { bgNight: P.tier2BgNight, bgDay: P.tier2BgDay, ink: P.tier2Ink },
  { bgNight: P.tier3BgNight, bgDay: P.tier3BgDay, ink: P.tier3Ink },
] as const;

export type FocusZone = 'grid' | 'btn';

export interface DrawState {
  round: RoundState;
  remaining: readonly number[];
  solvedOrder: readonly number[];
  boardTag: string;
  submitLabel: string;
  hintLabel: string;
  bannerWords: readonly string[];
  bannerTitles: readonly string[];
  focusZone: FocusZone;
  gridCursor: number;
  btnCursor: number;
  pressedSlot: number;
  pressedBtn: ButtonId | null;
  pressedNext: boolean;
  shakeT: number;
  barShakeT: number;
  shakenSet: readonly number[];
  claspT: number;
  lastClaspFam: number;
}

const optR3 = { radius: 3 }, optR4 = { radius: 4 }, optR6 = { radius: 6 };
const optR8 = { radius: 8 }, optR10 = { radius: 10 };
const optR6S2 = { radius: 6, stroke: 2 }, optR6S25 = { radius: 6, stroke: 2.5 };
const optR6S3 = { radius: 6, stroke: 3 }, optR8S2 = { radius: 8, stroke: 2 };
const optR10S2 = { radius: 10, stroke: 2 };
const optS15 = { stroke: 1.5 };
const optHalo = { halo: true as const };
const optBold = { align: 'center' as const, baseline: 'middle' as const, weight: 'bold' as const };
const optCenter = { align: 'center' as const, baseline: 'middle' as const, weight: 'label' as const };
const optLeft = { align: 'left' as const, baseline: 'middle' as const, weight: 'bold' as const };

const polyDiamond = [0, 0, 0, 0, 0, 0, 0, 0];
const polyStar = [0, 0, 0, 0, 0, 0];
const polyTri = [0, 0, 0, 0, 0, 0];

const hash = (a: number, b: number): number => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

/** Draws the engraved corner crest for family tier 0..3 (circle, diamond, chevron, star). */
export function drawCrest(r: Renderer, tier: number, cx: number, cy: number, rad: number, color: Color): void {
  if (tier === 0) {
    r.circle(cx, cy, rad, color, optS15);
    r.circle(cx, cy, rad * 0.36, color);
  } else if (tier === 1) {
    polyDiamond[0] = cx; polyDiamond[1] = cy - rad;
    polyDiamond[2] = cx + rad; polyDiamond[3] = cy;
    polyDiamond[4] = cx; polyDiamond[5] = cy + rad;
    polyDiamond[6] = cx - rad; polyDiamond[7] = cy;
    r.poly(polyDiamond, color);
  } else if (tier === 2) {
    r.line(cx - rad * 0.9, cy + rad * 0.25, cx, cy - rad * 0.65, 2, color);
    r.line(cx, cy - rad * 0.65, cx + rad * 0.9, cy + rad * 0.25, 2, color);
    r.line(cx - rad * 0.55, cy + rad * 0.72, cx, cy + rad * 0.16, 1.5, color);
    r.line(cx, cy + rad * 0.16, cx + rad * 0.55, cy + rad * 0.72, 1.5, color);
  } else {
    // Crisp 6-point carved star made from two overlapping triangles.
    polyStar[0] = cx; polyStar[1] = cy - rad;
    polyStar[2] = cx + rad * 0.86; polyStar[3] = cy + rad * 0.52;
    polyStar[4] = cx - rad * 0.86; polyStar[5] = cy + rad * 0.52;
    r.poly(polyStar, color);
    polyTri[0] = cx; polyTri[1] = cy + rad;
    polyTri[2] = cx + rad * 0.86; polyTri[3] = cy - rad * 0.52;
    polyTri[4] = cx - rad * 0.86; polyTri[5] = cy - rad * 0.52;
    r.poly(polyTri, color);
  }
}

/** Draws a sculpted 5-point brass star (filled or recessed empty socket). */
function drawStarIcon(r: Renderer, cx: number, cy: number, rad: number, filled: boolean): void {
  if (filled) {
    r.circle(cx, cy + 0.8, rad * 0.92, P.brassDark);
    drawCrest(r, 3, cx, cy, rad * 0.88, P.brass);
    r.circle(cx - rad * 0.18, cy - rad * 0.2, rad * 0.28, P.brassHi);
  } else {
    r.circle(cx, cy, rad * 0.58, P.starEmpty, optS15);
  }
}

/** Draws a wax seal (intact crimson wax stamp or cracked dark remnant). */
function drawWaxSeal(r: Renderer, cx: number, cy: number, rad: number, intact: boolean): void {
  if (intact) {
    r.circle(cx + 0.6, cy + 1.4, rad + 0.8, P.shadowDeep);
    r.circle(cx, cy, rad, P.sealRed);
    r.circle(cx, cy, rad * 0.72, P.sealHi, optS15);
    r.circle(cx - rad * 0.24, cy - rad * 0.26, rad * 0.24, P.brassHi);
  } else {
    r.circle(cx, cy, rad * 0.62, P.sealBroken);
    r.line(cx - rad * 0.4, cy - rad * 0.35, cx + rad * 0.4, cy + rad * 0.35, 1.4, P.headerNight);
    r.line(cx + rad * 0.35, cy - rad * 0.35, cx - rad * 0.35, cy + rad * 0.35, 1.4, P.headerNight);
  }
}

function drawDeskBackdrop2D(r: Renderer, layout: Layout): void {
  const dark = r.theme.dark;
  const W = layout.width;
  const H = layout.height;
  r.clear(dark ? P.woodNight : P.woodDay);
  const grainCol = dark ? P.woodGrainNight : P.woodGrainDay;
  for (let i = 0; i < 8; i++) {
    const gy = (i + 0.5) * (H / 8);
    r.line(0, gy, W, gy + (hash(i, 3) - 0.5) * 4, 2, grainCol);
  }
  const bx = 4;
  const by = 4;
  const bw = W - 8;
  const bh = H - 8;
  r.rect(bx + 1, by + 2, bw, bh, P.shadowSoft, optR10);
  r.rect(bx, by, bw, bh, dark ? P.leatherRimNight : P.leatherRimDay, optR10);
  r.rect(bx + 2.5, by + 2.5, bw - 5, bh - 5, dark ? P.baizeNight : P.baizeDay, optR8);
  const stitch = dark ? P.stitchNight : P.stitchDay;
  for (let x = bx + 12; x < bx + bw - 12; x += 10) {
    r.line(x, by + 8, Math.min(x + 5, bx + bw - 12), by + 8, 1, stitch);
    r.line(x, by + bh - 8, Math.min(x + 5, bx + bw - 12), by + bh - 8, 1, stitch);
  }
  for (let y = by + 12; y < by + bh - 12; y += 10) {
    r.line(bx + 8, y, bx + 8, Math.min(y + 5, by + bh - 12), 1, stitch);
    r.line(bx + bw - 8, y, bx + bw - 8, Math.min(y + 5, by + bh - 12), 1, stitch);
  }
  if (layout.wide && layout.tray.x >= 148) {
    // Banker's lamp on the left blotter above the buttons (evening reading light).
    const bigLeft = layout.tray.x >= 220;
    const cx = bigLeft ? 108 : 74;
    const footY = bigLeft ? 210 : 168;
    const sw = bigLeft ? 74 : 62;
    const sh = 20;
    const sx = cx - sw / 2 + 6;
    const sy = footY - 38;
    r.rect(cx - 24, footY - 2, 48, 8, P.shadowDeep, optR6);
    r.line(cx - 10, footY - 4, sx + 8, sy + 8, 5, P.brassDark);
    r.line(cx - 10, footY - 4, sx + 8, sy + 7, 2.4, P.brassHi);
    r.rect(cx - 20, footY - 5, 40, 7, P.brass, optR4);
    r.circle(sx + sw * 0.55, sy + sh + 16, 38, dark ? P.lampPoolNight : P.lampPoolDay, optHalo);
    r.rect(sx, sy, sw, sh, P.lampShadeDark, optR8);
    r.rect(sx + 1.5, sy + 1.5, sw - 3, sh - 4, dark ? P.lampShadeNight : P.lampShadeDay, optR8);
    r.line(sx + 8, sy + 5, sx + sw - 8, sy + 5, 2.5, P.lampRim);
    r.rect(sx + 8, sy + sh - 5, sw - 16, 4, P.lampBulb, optR3);
  }
}

/** Full 2D library desk + mahogany tray + ivory/walnut plaques (replaced by `view3d.ts` in 3D). */
export function drawDesk2D(r: Renderer, layout: Layout, s: DrawState): void {
  const dark = r.theme.dark;
  const barShake = s.barShakeT > 0 && !r.reducedMotion ? Math.sin(s.barShakeT * 34) * 3.5 * s.barShakeT : 0;
  drawDeskBackdrop2D(r, layout);

  const tr = layout.tray;
  const tx = tr.x + barShake;
  // Mahogany outer tray frame and dark velvet recessed inner floor.
  r.rect(tx + 2, tr.y + 4, tr.width, tr.height, P.shadowDeep, optR10);
  r.rect(tx, tr.y, tr.width, tr.height, dark ? P.trayOuterNight : P.trayOuterDay, optR10);
  r.rect(tx, tr.y, tr.width, tr.height, P.trayRimHi, optR10S2);
  r.rect(tx + 4, tr.y + 4, tr.width - 8, tr.height - 8, dark ? P.trayInnerNight : P.trayInnerDay, optR8);
  // Four corner brass mounts on the tray frame.
  r.circle(tx + 8, tr.y + 8, 2.4, P.brass);
  r.circle(tx + tr.width - 8, tr.y + 8, 2.4, P.brass);
  r.circle(tx + 8, tr.y + tr.height - 8, 2.4, P.brass);
  r.circle(tx + tr.width - 8, tr.y + tr.height - 8, 2.4, P.brass);

  // Header & seal nameplate backgrounds (drawn in 2D; in 3D they live in the baked scene).
  const hb = layout.headerBar;
  const sb = layout.sealBar;
  r.rect(hb.x, hb.y, hb.width, hb.height, dark ? P.headerNight : P.headerDay, optR6);
  r.rect(hb.x, hb.y, hb.width, hb.height, P.brassDark, optR6S2);
  r.rect(sb.x, sb.y, sb.width, sb.height, dark ? P.headerNight : P.headerDay, optR6);
  r.rect(sb.x, sb.y, sb.width, sb.height, P.brassDark, optR6S2);

  // Solved family banners (bevelled inlaid bars with brass clasp bands).
  for (let row = 0; row < s.solvedOrder.length; row++) {
    const famIdx = s.solvedOrder[row];
    const fam = s.round.board.families[famIdx];
    const tc = TIER_COLORS[fam.tier];
    const b = bannerRect(layout, row);
    const bx = b.x + barShake;
    r.rect(bx + 1, b.y + 2.5, b.width, b.height, P.shadowSoft, optR6);
    r.rect(bx, b.y + 2, b.width, b.height - 1, P.brassDark, optR6);
    r.rect(bx, b.y, b.width, b.height - 2, dark ? tc.bgNight : tc.bgDay, optR6);
    r.rect(bx, b.y, b.width, b.height - 2, P.brass, optR6S2);
    // Sculpted brass clasp bar locking the banner edges.
    r.rect(bx + 6, b.y + b.height * 0.5 - 8, 7, 14, P.brass, optR3);
    r.rect(bx + b.width - 13, b.y + b.height * 0.5 - 8, 7, 14, P.brass, optR3);
  }

  // Unsolved ivory & walnut bevelled word plaques.
  const solvedRows = s.solvedOrder.length;
  const wrongShake = s.shakeT > 0 && !r.reducedMotion ? Math.sin(s.shakeT * 38) * 4 * s.shakeT : 0;
  for (let i = 0; i < s.remaining.length; i++) {
    const wIdx = s.remaining[i];
    const isSel = s.round.selected.includes(wIdx);
    const isPressed = s.pressedSlot === i;
    const isShaken = s.shakenSet.includes(wIdx);
    const pr = slotRect(layout, solvedRows, i);
    const px = pr.x + barShake + (isShaken ? wrongShake : 0);
    const py = pr.y + (isPressed ? 2 : isSel ? -2 : 0);

    // Contact shadow + walnut bevel skirt + ivory ceramic face.
    r.rect(px + 1, pr.y + 3.5, pr.width, pr.height - 1, P.shadowDeep, optR6);
    r.rect(px, py + 3, pr.width, pr.height - 3, dark ? P.ivoryBevelNight : P.ivoryBevelDay, optR6);
    r.rect(px, py, pr.width, pr.height - 4, isSel ? (dark ? P.selNight : P.selDay) : (dark ? P.ivoryNight : P.ivoryDay), optR6);
    r.rect(px, py, pr.width, pr.height - 4, isSel ? P.selRim : P.ivoryEdge, isSel ? optR6S25 : optR6S2);
  }
}

/** Shared crisp overlay for both 2D and 3D views (never calls `r.clear`). */
export function drawOverlay(r: Renderer, layout: Layout, s: DrawState, _is3D: boolean): void {
  const dark = r.theme.dark;
  const px = r.pixels ?? 1;
  const barShake = s.barShakeT > 0 && !r.reducedMotion ? Math.sin(s.barShakeT * 34) * 3.5 * s.barShakeT : 0;
  const wrongShake = s.shakeT > 0 && !r.reducedMotion ? Math.sin(s.shakeT * 38) * 4 * s.shakeT : 0;

  // Nameplate bar: board counter (1/2) + 3 brass stars.
  const hb = layout.headerBar;
  const tagSz = fontSize(12.6, px);
  const starsLeft = currentBoardStars(s.round.sealsLeft, s.round.hintsUsed);
  r.text(s.boardTag, hb.x + 28, hb.y + hb.height * 0.5, tagSz, P.headerInk, optBold);
  const starSpacing = layout.wide ? 20 : 28;
  const starStartX = hb.x + hb.width - starSpacing * (MAX_STARS - 0.5) - 10;
  const starY = hb.y + hb.height * 0.5;
  for (let i = 0; i < MAX_STARS; i++) {
    drawStarIcon(r, starStartX + i * starSpacing, starY, layout.wide ? 7 : 9, i < starsLeft);
  }

  // Seal rack: 4 wax seals representing remaining tries.
  const sb = layout.sealBar;
  const sealSpacing = layout.wide ? Math.min(28, (sb.width - 16) / MAX_SEALS) : 52;
  const sealStartX = sb.x + (sb.width - (MAX_SEALS - 1) * sealSpacing) * 0.5;
  const sealY = sb.y + sb.height * 0.5;
  for (let i = 0; i < MAX_SEALS; i++) {
    drawWaxSeal(r, sealStartX + i * sealSpacing, sealY, layout.wide ? 7.5 : 11, i < s.round.sealsLeft);
  }

  // Solved family banners: crest, brass clasp highlight, title, and 4 words.
  const titleSz = fontSize(layout.wide ? 12.4 : 13.5, px);
  const wordsSz = fontSize(12.2, px);
  for (let row = 0; row < s.solvedOrder.length; row++) {
    const famIdx = s.solvedOrder[row];
    const fam = s.round.board.families[famIdx];
    const tc = TIER_COLORS[fam.tier];
    const b = bannerRect(layout, row);
    const bx = b.x + barShake;
    const isFresh = famIdx === s.lastClaspFam && s.claspT < 1 && !r.reducedMotion;
    const claspW = isFresh ? 12 + (1 - s.claspT) * (b.width * 0.4) : 0;
    if (claspW > 0) {
      r.rect(bx + b.width * 0.5 - claspW * 0.5, b.y + 1, claspW, b.height - 4, P.brassHi, optR4);
    }
    drawCrest(r, fam.tier, bx + 24, b.y + (b.height - 2) * 0.36, 7.5, tc.ink);
    r.text(s.bannerTitles[row], bx + b.width * 0.5 + 4, b.y + (b.height - 2) * 0.34, titleSz, tc.ink, optBold);
    r.text(s.bannerWords[row], bx + b.width * 0.5, b.y + (b.height - 2) * 0.72, wordsSz, tc.ink, optCenter);
  }

  // Unsolved plaque text, keyboard focus ring, and brass hint link-pin crest.
  const solvedRows = s.solvedOrder.length;
  const wordSz = fontSize(layout.wide ? 12.2 : 13.2, px);
  for (let i = 0; i < s.remaining.length; i++) {
    const wIdx = s.remaining[i];
    const item = s.round.words[wIdx];
    const isSel = s.round.selected.includes(wIdx);
    const isPressed = s.pressedSlot === i;
    const isShaken = s.shakenSet.includes(wIdx);
    const isFocused = s.focusZone === 'grid' && s.gridCursor === i && !s.round.boardWon && !s.round.boardLost;
    const pr = slotRect(layout, solvedRows, i);
    const x = pr.x + barShake + (isShaken ? wrongShake : 0);
    const y = pr.y + (isPressed ? 2 : isSel ? -2 : 0);
    const faceH = pr.height - 4;

    if (isFocused) {
      r.rect(x - 1.5, y - 1.5, pr.width + 3, faceH + 3, P.focusDark, optR6S3);
      r.rect(x, y, pr.width, faceH, P.focusLight, optR6S2);
    }

    // Hint link-pin: small engraved family crest + brass rivet in upper-left corner.
    if ((s.round.hintMask & (1 << item.family)) !== 0) {
      const [hA, hB] = hintPairOf(item.family);
      if (wIdx === hA || wIdx === hB) {
        r.circle(x + 11, y + 11, 7, P.brass);
        drawCrest(r, item.tier, x + 11, y + 11, 4.5, P.ivoryInk);
      }
    }

    // Selected corner checkmark bar (non-colour cue for selected state).
    if (isSel) {
      r.rect(x + pr.width - 13, y + 6, 7, 3, P.selRim, optR3);
    }

    // Fit word cleanly inside plaque width without dropping below 12.2 CSS px.
    const maxW = pr.width - 8;
    const measured = r.measureText(item.text, wordSz, optBold);
    const drawSz = measured > maxW ? Math.max(12.0 / px, (wordSz * maxW) / measured) : wordSz;
    const ink = isSel ? P.selInk : P.ivoryInk;
    r.text(item.text, x + pr.width * 0.5, y + faceH * 0.52, drawSz, ink, optBold);
  }

  // Action buttons or Next Board button.
  if (s.round.boardWon && s.round.boardIndex + 1 < BOARDS_PER_ROUND) {
    const nb = layout.nextBtn;
    const midY = drawButton(r, nb, 'strong', s.pressedNext, s.focusZone === 'btn', 10);
    r.text(texts.nextBtn, nb.x + nb.width * 0.5, midY, fontSize(13.2, px), inkOf(r.theme, 'strong'), optBold);
    return;
  }

  const readyFace = faceOf(r.theme, 'ready');
  const over = s.round.boardWon || s.round.boardLost;
  for (let i = 0; i < BUTTON_IDS.length; i++) {
    const id = BUTTON_IDS[i];
    const btn = layout.buttons[id];
    const focused = s.focusZone === 'btn' && s.btnCursor === i && !over;
    const held = s.pressedBtn === id;
    const bFont = fontSize(btn.width < 90 ? 12.2 : 12.8, px);
    if (id === 'undo') {
      drawUndo(
        r, btn,
        !over && s.round.selected.length > 0 ? 'ready' : 'flat',
        held, focused, bFont, 10, texts.buttons.undo,
      );
      continue;
    }
    const disabled =
      over ||
      (id === 'submit' && s.round.selected.length !== MAX_SELECTED) ||
      (id === 'hint' && starsLeft <= 0);
    const look = id === 'submit' && !disabled ? 'strong' : focused && !disabled ? 'strong' : disabled ? 'flat' : 'ready';
    const midY = drawButton(r, btn, look, held, focused, 10);
    const ink = look === 'strong' ? inkOf(r.theme, 'strong') : disabled ? inkOf(r.theme, 'flat') : readyFace.ink;
    const label = id === 'submit' ? s.submitLabel : id === 'hint' ? s.hintLabel : texts.buttons[id];
    r.text(label, btn.x + btn.width * 0.5, midY, bFont, ink, optBold);
  }
  // Suppress unused warning on dark while keeping option ready for future subtle contrast tuning.
  if (dark && false) r.text('', 0, 0, tagSz, P.headerInk, optLeft);
}
