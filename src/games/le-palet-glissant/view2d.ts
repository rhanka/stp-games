import type { Color, Renderer } from '../../gl/types';
import { type Layout, tableToScreen } from './layout';
import { GOAL_HALF_W, HL, HW, MALLET_R, type MatchState, PUCK_R, type TableId, TRAIL_LEN } from './rules';

export const hex = (v: number): Color => [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255, 1];
const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const lum = (c: Color): number => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
export const contrast = (a: Color, b: Color): number => {
  const l1 = lum(a), l2 = lum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
};

export interface Palette {
  room: Color; roomAlt: Color;
  surface: Color; holes: Color; lines: Color;
  rail: Color; railTop: Color; plinth: Color; trim: Color;
  puck: Color; puckTop: Color;
  m0Foot: Color; m0: Color; m0Knob: Color;
  m1Foot: Color; m1: Color; m1Knob: Color;
  shadow: Color; scoreInk: Color; slotGlow: Color;
  trail: Color; ring: Color;
}

const makePalette = (day: Palette, night: Palette) => ({ day, night });

export const PALETTES: Readonly<Record<TableId, { day: Palette; night: Palette }>> = {
  glace: makePalette(
    {
      room: hex(0xd8cdb8), roomAlt: hex(0xc9bca4),
      surface: hex(0xcfe5f0), holes: hex(0x88b0c4), lines: hex(0x2a5d7c),
      rail: hex(0x7a5130), railTop: hex(0x966942), plinth: hex(0x4d321c), trim: hex(0xb58c5d),
      puck: hex(0x19242e), puckTop: hex(0x2e4152),
      m0Foot: hex(0x4a1012), m0: hex(0x8e1e20), m0Knob: hex(0xb83739),
      m1Foot: hex(0x0a353e), m1: hex(0x0f4f5c), m1Knob: hex(0x257482),
      shadow: [0.08, 0.14, 0.2, 0.26], scoreInk: hex(0x1d4760), slotGlow: hex(0x26a87a),
      trail: [0.18, 0.45, 0.62, 0.28], ring: hex(0x2c8fb8),
    },
    {
      room: hex(0x1f2838), roomAlt: hex(0x171f2c),
      surface: hex(0x9dbccf), holes: hex(0x63889c), lines: hex(0x1d455e),
      rail: hex(0x614027), railTop: hex(0x7d5536), plinth: hex(0x3a2515), trim: hex(0x9e7a4f),
      puck: hex(0x19242e), puckTop: hex(0x2d3f50),
      m0Foot: hex(0x4a1012), m0: hex(0x8e1e20), m0Knob: hex(0xb53538),
      m1Foot: hex(0x0a353e), m1: hex(0x0f4f5c), m1Knob: hex(0x226c7a),
      shadow: [0.03, 0.06, 0.1, 0.34], scoreInk: hex(0x122c3c), slotGlow: hex(0x42d69f),
      trail: [0.12, 0.32, 0.46, 0.32], ring: hex(0x45bce0),
    },
  ),
  laiton: makePalette(
    {
      room: hex(0xcbbca2), roomAlt: hex(0xbba98d),
      surface: hex(0x2b211a), holes: hex(0x17100c), lines: hex(0xd4a84f),
      rail: hex(0x3b281c), railTop: hex(0x523926), plinth: hex(0x22160f), trim: hex(0xd4a84f),
      puck: hex(0xf2e8d0), puckTop: hex(0xd6c7a0),
      m0Foot: hex(0x6b4b16), m0: hex(0xd49b35), m0Knob: hex(0xe8bc64),
      m1Foot: hex(0x586662), m1: hex(0xb8c4c0), m1Knob: hex(0xdbe3e0),
      shadow: [0, 0, 0, 0.42], scoreInk: hex(0xdcb460), slotGlow: hex(0xf5c85b),
      trail: [0.95, 0.85, 0.65, 0.25], ring: hex(0xebb84e),
    },
    {
      room: hex(0x1d1714), roomAlt: hex(0x15100e),
      surface: hex(0x221914), holes: hex(0x120c09), lines: hex(0xcf9f46),
      rail: hex(0x332217), railTop: hex(0x493221), plinth: hex(0x1a110b), trim: hex(0xcfa047),
      puck: hex(0xf2e8d0), puckTop: hex(0xd4c59e),
      m0Foot: hex(0x6b4b16), m0: hex(0xd49b35), m0Knob: hex(0xe8bc64),
      m1Foot: hex(0x586662), m1: hex(0xb8c4c0), m1Knob: hex(0xdbe3e0),
      shadow: [0, 0, 0, 0.48], scoreInk: hex(0xe0b968), slotGlow: hex(0xf7cd68),
      trail: [0.95, 0.85, 0.65, 0.26], ring: hex(0xf2c258),
    },
  ),
  neon: makePalette(
    {
      room: hex(0x2e3647), roomAlt: hex(0x242b3a),
      surface: hex(0x141b2b), holes: hex(0x22304a), lines: hex(0x38e4d4),
      rail: hex(0x232b3d), railTop: hex(0x323e57), plinth: hex(0x121724), trim: hex(0x6674f2),
      puck: hex(0xfff2cc), puckTop: hex(0xffc95c),
      m0Foot: hex(0x8c2444), m0: hex(0xff5c8a), m0Knob: hex(0xff94b2),
      m1Foot: hex(0x166e66), m1: hex(0x3ee6d8), m1Knob: hex(0x8cf2e8),
      shadow: [0.01, 0.02, 0.06, 0.44], scoreInk: hex(0x66f0e4), slotGlow: hex(0x4bf5e6),
      trail: [1, 0.9, 0.55, 0.28], ring: hex(0x5df2e6),
    },
    {
      room: hex(0x0c101b), roomAlt: hex(0x080b13),
      surface: hex(0x0e1320), holes: hex(0x1a253a), lines: hex(0x38e4d4),
      rail: hex(0x1d2434), railTop: hex(0x2c364d), plinth: hex(0x090d16), trim: hex(0x7068f0),
      puck: hex(0xfff2cc), puckTop: hex(0xffc95c),
      m0Foot: hex(0x8c2444), m0: hex(0xff5c8a), m0Knob: hex(0xff94b2),
      m1Foot: hex(0x166e66), m1: hex(0x3ee6d8), m1Knob: hex(0x8cf2e8),
      shadow: [0, 0, 0, 0.52], scoreInk: hex(0x70f5ea), slotGlow: hex(0x57f7e9),
      trail: [1, 0.9, 0.55, 0.3], ring: hex(0x6bf7eb),
    },
  ),
};

export const paletteOf = (table: TableId, dark: boolean): Palette => dark ? PALETTES[table].night : PALETTES[table].day;

const HEAT_RING: readonly Color[] = [
  [0, 0, 0, 0], hex(0xf5a623), hex(0xf58220), hex(0xe85a1c), hex(0xd93829), hex(0xc92042), hex(0xff3864),
];
const SEG_MASKS = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f];
const optR = { radius: 0 }, optRS = { radius: 0, stroke: 0 }, optS = { stroke: 0 };
const optNum = { align: 'center' as const, baseline: 'middle' as const, weight: 'title' as const };
const optTrail = { halo: true as const };

function drawDigitFlipped(r: Renderer, n: number, cx: number, cy: number, h: number, color: Color): void {
  const mask = SEG_MASKS[Math.max(0, Math.min(9, n))];
  const w = h * 0.52, hh = h * 0.44, sw = Math.max(3, h * 0.14);
  const x0 = cx + w / 2, x1 = cx - w / 2, y0 = cy + hh, ym = cy, y1 = cy - hh;
  if (mask & 1) r.line(x0, y0, x1, y0, sw, color);
  if (mask & 2) r.line(x1, y0, x1, ym, sw, color);
  if (mask & 4) r.line(x1, ym, x1, y1, sw, color);
  if (mask & 8) r.line(x1, y1, x0, y1, sw, color);
  if (mask & 16) r.line(x0, y1, x0, ym, sw, color);
  if (mask & 32) r.line(x0, ym, x0, y0, sw, color);
  if (mask & 64) r.line(x0, ym, x1, ym, sw, color);
}

export function drawTable2D(r: Renderer, l: Layout, s: MatchState): void {
  const pal = paletteOf(s.table, r.theme.dark);
  const { board: b, scale2d: sc } = l;
  r.clear(pal.room);
  const band = l.wide ? 32 : 42;
  for (let i = 0; i < (l.wide ? l.width : l.height) + band; i += band * 2) {
    if (l.wide) r.rect(i, 0, band, l.height, pal.roomAlt);
    else r.rect(0, i, l.width, band, pal.roomAlt);
  }
  optR.radius = 22;
  r.rect(b.x - 16, b.y - 12, b.width + 32, b.height + 32, pal.plinth, optR);
  optR.radius = 20;
  r.rect(b.x - 14, b.y - 14, b.width + 28, b.height + 28, pal.rail, optR);
  optRS.radius = 20; optRS.stroke = 5;
  r.rect(b.x - 14, b.y - 14, b.width + 28, b.height + 28, pal.railTop, optRS);
  optR.radius = 16;
  r.rect(b.x, b.y, b.width, b.height, pal.surface, optR);
  optRS.radius = 16; optRS.stroke = 2;
  r.rect(b.x, b.y, b.width, b.height, pal.trim, optRS);

  const hR = Math.max(1.2, sc * 0.008);
  for (let rz = -5; rz <= 5; rz++) for (let cx = -3; cx <= 3; cx++) {
    const [sx, sy] = tableToScreen(l, cx * 0.13, rz * 0.14, false);
    r.circle(sx, sy, hR, pal.holes);
  }
  const [m0x, m0y] = tableToScreen(l, -HW + 0.02, 0, false);
  const [m1x, m1y] = tableToScreen(l, HW - 0.02, 0, false);
  r.line(m0x, m0y, m1x, m1y, 2.5, pal.lines);
  optS.stroke = 2.5;
  r.circle(l.cx, l.cy, sc * 0.14, pal.lines, optS);
  const [g1a, g1b] = tableToScreen(l, -GOAL_HALF_W, -HL, false);
  const [g1c, g1d] = tableToScreen(l, GOAL_HALF_W, -HL, false);
  const [g0a, g0b] = tableToScreen(l, -GOAL_HALF_W, HL, false);
  const [g0c, g0d] = tableToScreen(l, GOAL_HALF_W, HL, false);
  r.line(g1a, g1b, g1c, g1d, 7, s.goalGlow1 > 0 ? pal.slotGlow : pal.plinth);
  r.line(g0a, g0b, g0c, g0d, 7, s.goalGlow0 > 0 ? pal.slotGlow : pal.plinth);

  if (!r.reducedMotion && Math.hypot(s.pvx, s.pvz) > 0.7) {
    for (let i = 0; i < TRAIL_LEN; i++) {
      const idx = (s.trailHead - i + TRAIL_LEN) % TRAIL_LEN;
      const [tx, ty] = tableToScreen(l, s.trailX[idx], s.trailZ[idx], false);
      const frac = 1 - i / TRAIL_LEN;
      r.circle(tx, ty, sc * PUCK_R * (0.45 + 0.5 * frac), pal.trail, optTrail);
    }
  }
  if (!r.reducedMotion && s.ringTimer > 0) {
    const [rx, ry] = tableToScreen(l, s.ringX, s.ringZ, false);
    const t = 1 - s.ringTimer / 0.28;
    optS.stroke = 3 * (1 - t);
    r.circle(rx, ry, sc * (0.04 + 0.14 * t), pal.ring, optS);
  }
  const [px, py] = tableToScreen(l, s.px, s.pz, false);
  r.circle(px + 2, py + 3, sc * PUCK_R * 1.04, pal.shadow);
  if (s.heat > 0) { optS.stroke = 3.5; r.circle(px, py, sc * (PUCK_R + 0.016), HEAT_RING[s.heat], optS); }
  r.circle(px, py, sc * PUCK_R, pal.puck);
  r.circle(px, py, sc * PUCK_R * 0.72, pal.puckTop);

  for (let side = 0; side < 2; side++) {
    const m = s.m[side];
    const [mx, my] = tableToScreen(l, m.x, m.z, false);
    r.circle(mx + 2, my + 4, sc * MALLET_R * 1.06, pal.shadow);
    r.circle(mx, my, sc * MALLET_R, side === 0 ? pal.m0Foot : pal.m1Foot);
    r.circle(mx, my - 1, sc * MALLET_R * 0.9, side === 0 ? pal.m0 : pal.m1);
    r.circle(mx, my - 2, sc * MALLET_R * 0.45, side === 0 ? pal.m0Knob : pal.m1Knob);
    if (side === 1) { optS.stroke = 2; r.circle(mx, my - 1, sc * MALLET_R * 0.68, pal.m1Knob, optS); }
  }
}

export function drawOverlay(r: Renderer, l: Layout, s: MatchState, is3D: boolean): void {
  const pal = paletteOf(s.table, r.theme.dark);
  const px = r.pixels ?? 1;
  const size = Math.max(32, 12.2 / px);
  const [s0x, s0y] = tableToScreen(l, 0, 0.25, is3D);
  const [s1x, s1y] = tableToScreen(l, 0, -0.25, is3D);
  r.text(String(s.score0), s0x, s0y, size, pal.scoreInk, optNum);
  if (!l.wide && s.players === 2) drawDigitFlipped(r, s.score1, s1x, s1y, size * 0.86, pal.scoreInk);
  else r.text(String(s.score1), s1x, s1y, size, pal.scoreInk, optNum);
}
