import type { Color, Renderer } from '../../gl/types';
import { type Layout, PLINTH_PAD, RAIL_W, tableToScreen } from './layout';
import { GOAL_HALF_W, GOAL_QUIET_S, HL, HW, MALLET_R, type MatchState, POST_R, PUCK_R, type TableId, TRAIL_LEN } from './rules';

export const hex = (v: number): Color => [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255, 1];
export const mixColor = (a: Color, b: Color, t: number): Color => [
  a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, 1,
];
export const withAlpha = (c: Color, alpha: number): Color => [c[0], c[1], c[2], alpha];
const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const lum = (c: Color): number => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
export const contrast = (a: Color, b: Color): number => {
  const l1 = lum(a);
  const l2 = lum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
};

// Goal pause lasts GOAL_QUIET_S (1.0 s); glow rises quickly and fades cleanly over 0.8 s.
export function goalGlowAmt(rem: number): number {
  if (rem <= 0) return 0;
  const age = GOAL_QUIET_S - rem;
  if (age < 0 || age >= 0.8) return 0;
  if (age < 0.08) return age / 0.08;
  const t = 1 - (age - 0.08) / 0.72;
  return t * t;
}

export interface Palette {
  room: Color;
  surface: Color;
  surfaceDeep: Color;
  iceVein: Color;
  iceBubble: Color;
  holes: Color;
  lines: Color;
  lineBlur: Color;
  rail: Color;
  railTop: Color;
  plinth: Color;
  trim: Color;
  railLed0: Color;
  railLed1: Color;
  puck: Color;
  puckRing: Color;
  puckTop: Color;
  m0Foot: Color;
  m0: Color;
  m0Groove: Color;
  m0Knob: Color;
  m0Hi: Color;
  m1Foot: Color;
  m1: Color;
  m1Groove: Color;
  m1Knob: Color;
  m1Hi: Color;
  shadow: Color;
  scoreInk: Color;
  slotGlow: Color;
  trail: Color;
  ring: Color;
}

const makePalette = (day: Palette, night: Palette) => ({ day, night });

export const PALETTES: Readonly<Record<TableId, { day: Palette; night: Palette }>> = {
  glace: makePalette(
    {
      room: hex(0x283542),
      surface: hex(0xd1e7f2), surfaceDeep: hex(0xb3d3e3),
      iceVein: hex(0xf0f8fc), iceBubble: hex(0xe7f4fa),
      holes: hex(0x8bb1c5), lines: hex(0x1f5273), lineBlur: hex(0x80aec5),
      rail: hex(0x7c5130), railTop: hex(0xa2744a), plinth: hex(0x402917), trim: hex(0xc9a052),
      railLed0: hex(0x46c8d8), railLed1: hex(0x46c8d8),
      puck: hex(0x192530), puckRing: hex(0x4c6f8c), puckTop: hex(0x253747),
      m0Foot: hex(0x4d1014), m0: hex(0x942024), m0Groove: hex(0xc89e50), m0Knob: hex(0xc2383b), m0Hi: hex(0xe88082),
      m1Foot: hex(0x0b353e), m1: hex(0x135966), m1Groove: hex(0xc89e50), m1Knob: hex(0x248292), m1Hi: hex(0x6ac0cd),
      shadow: [0.06, 0.11, 0.16, 0.12], scoreInk: hex(0x1a4966), slotGlow: hex(0x3ad6b0),
      trail: [0.18, 0.48, 0.66, 0.24], ring: hex(0x2b9bc2),
    },
    {
      room: hex(0x141d28),
      surface: hex(0x96b8cc), surfaceDeep: hex(0x759ab0),
      iceVein: hex(0xcde2ee), iceBubble: hex(0xbcd6e5),
      holes: hex(0x5e8397), lines: hex(0x153c56), lineBlur: hex(0x567f99),
      rail: hex(0x664328), railTop: hex(0x8c603c), plinth: hex(0x321f12), trim: hex(0xc2994c),
      railLed0: hex(0x44d8b8), railLed1: hex(0x44d8b8),
      puck: hex(0x18232e), puckRing: hex(0x466680), puckTop: hex(0x243442),
      m0Foot: hex(0x491014), m0: hex(0x8f2024), m0Groove: hex(0xc2984b), m0Knob: hex(0xbd3639), m0Hi: hex(0xe0787a),
      m1Foot: hex(0x0a323a), m1: hex(0x125461), m1Groove: hex(0xc2984b), m1Knob: hex(0x217a8a), m1Hi: hex(0x60b4c2),
      shadow: [0.03, 0.05, 0.09, 0.15], scoreInk: hex(0x123247), slotGlow: hex(0x4ce0bc),
      trail: [0.14, 0.38, 0.54, 0.28], ring: hex(0x48c2e6),
    },
  ),
  laiton: makePalette(
    {
      room: hex(0x261d17),
      surface: hex(0x3c281c), surfaceDeep: hex(0x322016),
      iceVein: hex(0x462f21), iceBubble: hex(0x362419),
      holes: hex(0x1a110c), lines: hex(0xd9b15c), lineBlur: hex(0x22160f),
      rail: hex(0x2e1e14), railTop: hex(0x523826), plinth: hex(0x1a100b), trim: hex(0xd2a854),
      railLed0: hex(0xe2b85c), railLed1: hex(0xe2b85c),
      puck: hex(0xf2e7cd), puckRing: hex(0xc99f4f), puckTop: hex(0xe2d4b0),
      m0Foot: hex(0x4a2a10), m0: hex(0xc28b30), m0Groove: hex(0x2b1c12), m0Knob: hex(0xe4b659), m0Hi: hex(0xf7dc9b),
      m1Foot: hex(0x273230), m1: hex(0x7f908c), m1Groove: hex(0x2b3230), m1Knob: hex(0xc5d2ce), m1Hi: hex(0xe8efed),
      shadow: [0.02, 0.01, 0, 0.17], scoreInk: hex(0xdcb460), slotGlow: hex(0xf5cb62),
      trail: [0.94, 0.84, 0.62, 0.22], ring: hex(0xebb84e),
    },
    {
      room: hex(0x15100c),
      surface: hex(0x302016), surfaceDeep: hex(0x271911),
      iceVein: hex(0x3a261a), iceBubble: hex(0x2a1b13),
      holes: hex(0x140d09), lines: hex(0xd4ac56), lineBlur: hex(0x1a100b),
      rail: hex(0x261810), railTop: hex(0x483121), plinth: hex(0x130c08), trim: hex(0xcca24e),
      railLed0: hex(0xe8be62), railLed1: hex(0xe8be62),
      puck: hex(0xeee2c6), puckRing: hex(0xc59a4a), puckTop: hex(0xd9c9a2),
      m0Foot: hex(0x45260e), m0: hex(0xb8842c), m0Groove: hex(0x261810), m0Knob: hex(0xdead52), m0Hi: hex(0xf3d48f),
      m1Foot: hex(0x222c2a), m1: hex(0x768884), m1Groove: hex(0x232a28), m1Knob: hex(0xbccac6), m1Hi: hex(0xe0e8e6),
      shadow: [0, 0, 0, 0.2], scoreInk: hex(0xdab25c), slotGlow: hex(0xf7cf6c),
      trail: [0.92, 0.8, 0.56, 0.24], ring: hex(0xf0c258),
    },
  ),
  neon: makePalette(
    {
      room: hex(0x181f2b),
      surface: hex(0x0c111b), surfaceDeep: hex(0x080c14),
      iceVein: hex(0x141d2e), iceBubble: hex(0x111928),
      holes: hex(0x19263d), lines: hex(0x38ece0), lineBlur: hex(0x174854),
      rail: hex(0x1b2230), railTop: hex(0x2e3950), plinth: hex(0x0d111a), trim: hex(0x72829c),
      railLed0: hex(0xff4a88), railLed1: hex(0x35ece0),
      puck: hex(0xf4ebd2), puckRing: hex(0xffbf47), puckTop: hex(0xe3d6b4),
      m0Foot: hex(0x5c142e), m0: hex(0xc92a60), m0Groove: hex(0xff98bc), m0Knob: hex(0xff5a90), m0Hi: hex(0xffc2d6),
      m1Foot: hex(0x0d4a47), m1: hex(0x198f88), m1Groove: hex(0x9cf5ee), m1Knob: hex(0x38e8da), m1Hi: hex(0xb6fbf5),
      shadow: [0, 0.01, 0.03, 0.18], scoreInk: hex(0x63f5ea), slotGlow: hex(0x4bf5e6),
      trail: [1, 0.88, 0.52, 0.24], ring: hex(0x5cf2e6),
    },
    {
      room: hex(0x090d14),
      surface: hex(0x070a10), surfaceDeep: hex(0x05070c),
      iceVein: hex(0x0f1624), iceBubble: hex(0x0d1320),
      holes: hex(0x152034), lines: hex(0x3ef0e4), lineBlur: hex(0x14424e),
      rail: hex(0x151b27), railTop: hex(0x273145), plinth: hex(0x090c13), trim: hex(0x667690),
      railLed0: hex(0xff4f8d), railLed1: hex(0x3ef0e4),
      puck: hex(0xf2e8ce), puckRing: hex(0xffc24d), puckTop: hex(0xdfd1ae),
      m0Foot: hex(0x57122b), m0: hex(0xc4285c), m0Groove: hex(0xff9ec0), m0Knob: hex(0xff5e94), m0Hi: hex(0xffc8da),
      m1Foot: hex(0x0b4542), m1: hex(0x178780), m1Groove: hex(0xa2f7f0), m1Knob: hex(0x3df0e2), m1Hi: hex(0xbcfcf7),
      shadow: [0, 0, 0.02, 0.22], scoreInk: hex(0x6bf7ec), slotGlow: hex(0x52f7e8),
      trail: [1, 0.9, 0.55, 0.26], ring: hex(0x66f7eb),
    },
  ),
};

export const paletteOf = (table: TableId, dark: boolean): Palette => (dark ? PALETTES[table].night : PALETTES[table].day);

const HEAT_RING: readonly Color[] = [
  [0, 0, 0, 0], hex(0xf5a623), hex(0xf58220), hex(0xe85a1c), hex(0xd93829), hex(0xc92042), hex(0xff3864),
];
const DIGIT_TEXTS: readonly string[] = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const SCORE_Z = 0.36;
const SCORE_SCALE = 0.215;
const SCORE_TEXT_OPT = { align: 'center' as const, baseline: 'middle' as const, weight: 'label' as const };
const SCORE_INLAY: Readonly<Record<TableId, { day: Color; night: Color }>> = {
  glace: {
    day: withAlpha(PALETTES.glace.day.scoreInk, 0.45),
    night: withAlpha(PALETTES.glace.night.scoreInk, 0.45),
  },
  laiton: {
    day: withAlpha(PALETTES.laiton.day.scoreInk, 0.45),
    night: withAlpha(PALETTES.laiton.night.scoreInk, 0.45),
  },
  neon: {
    day: withAlpha(PALETTES.neon.day.scoreInk, 0.45),
    night: withAlpha(PALETTES.neon.night.scoreInk, 0.45),
  },
};
const ICE_VEIN_2D = {
  day: mixColor(PALETTES.glace.day.surface, PALETTES.glace.day.iceVein, 0.30),
  night: mixColor(PALETTES.glace.night.surface, PALETTES.glace.night.iceVein, 0.30),
};
// Quadratic curves [x0, z0, cx, cz, x1, z1, width] for faint curved veins under the ice.
const ICE_VEINS_2D: readonly (readonly [number, number, number, number, number, number, number])[] = [
  [-0.36, -0.66, -0.22, -0.44, -0.08, -0.34, 0.0032],
  [0.16, -0.70, 0.32, -0.52, 0.39, -0.28, 0.0028],
  [-0.41, -0.14, -0.26, 0.04, -0.14, 0.16, 0.0030],
  [0.14, -0.06, 0.28, 0.08, 0.42, 0.16, 0.0026],
  [-0.33, 0.34, -0.18, 0.50, 0.02, 0.56, 0.0032],
];
const ICE_BUBBLES_2D: readonly (readonly [number, number, number])[] = [
  [-0.31, -0.46, 0.012], [-0.28, -0.44, 0.006], [0.29, -0.54, 0.010],
  [-0.36, 0.08, 0.009], [0.33, -0.08, 0.011], [0.36, -0.06, 0.005],
  [-0.24, 0.44, 0.011], [0.22, 0.58, 0.008], [0.25, 0.56, 0.005],
  [-0.08, -0.68, 0.007], [0.11, 0.22, 0.008], [-0.14, -0.18, 0.006],
];
const SIGNS: readonly number[] = [-1, 1];
const SHADOW_MULTS: readonly number[] = [1.34, 1.14, 0.96];
const SHEEN_COL: Color = [1, 1, 1, 0.075];
const GLASS_SHEEN: Color = [0.7, 0.9, 1, 0.045];
const ROOM_POOL: Color = [1, 1, 1, 0.045];

const optR = { radius: 0 };
const optRS = { radius: 0, stroke: 0 };
const optS = { stroke: 0 };
const optTrail = { halo: true as const };


function drawLineLayered(
  r: Renderer, l: Layout, x0: number, z0: number, x1: number, z1: number, w: number,
  color: Color, blur: Color, neon: boolean,
): void {
  const [a, b] = tableToScreen(l, x0, z0, false);
  const [c, d] = tableToScreen(l, x1, z1, false);
  r.line(a, b, c, d, w * (neon ? 2.6 : 2.3), blur);
  r.line(a, b, c, d, w, color);
}

function drawRoundShadow2D(r: Renderer, x: number, y: number, radius: number, color: Color): void {
  for (let i = 0; i < SHADOW_MULTS.length; i++) {
    r.circle(x + 2, y + 3, radius * SHADOW_MULTS[i], color);
  }
}

export function drawTable2D(r: Renderer, l: Layout, s: MatchState): void {
  const pal = paletteOf(s.table, r.theme.dark);
  const { board: b, scale2d: sc } = l;
  const railPx = RAIL_W * sc;
  const padPx = (RAIL_W + PLINTH_PAD) * sc;
  const neon = s.table === 'neon';
  const glace = s.table === 'glace';
  const laiton = s.table === 'laiton';

  // Single quiet room surface with a gentle central light pool (no stripes).
  r.clear(pal.room);
  r.circle(l.cx, l.cy, Math.max(b.width, b.height) * 0.78, ROOM_POOL, optTrail);

  // Soft table drop shadow and outer bevelled frame.
  optR.radius = 22;
  r.rect(b.x - padPx - 4, b.y - padPx + 2, b.width + padPx * 2 + 12, b.height + padPx * 2 + 14, pal.shadow, optR);
  r.rect(b.x - padPx - 1, b.y - padPx, b.width + padPx * 2 + 6, b.height + padPx * 2 + 8, pal.shadow, optR);
  optR.radius = 18;
  r.rect(b.x - padPx, b.y - padPx, b.width + padPx * 2, b.height + padPx * 2, pal.plinth, optR);
  optR.radius = 16;
  r.rect(b.x - railPx, b.y - railPx, b.width + railPx * 2, b.height + railPx * 2, pal.rail, optR);
  // Lighter upper bevelled edge of the rail.
  optRS.radius = 16;
  optRS.stroke = Math.max(3, railPx * 0.44);
  r.rect(b.x - railPx * 0.65, b.y - railPx * 0.65, b.width + railPx * 1.3, b.height + railPx * 1.3, pal.railTop, optRS);

  // Inner playing surface.
  optR.radius = 12;
  r.rect(b.x, b.y, b.width, b.height, pal.surface, optR);
  if (laiton) {
    // Book-matched dark walnut plank depth.
    for (let i = -2; i <= 2; i += 2) {
      const [px0, py0] = tableToScreen(l, i * 0.2 - 0.1, -HL, false);
      const [px1, py1] = tableToScreen(l, i * 0.2 + 0.1, HL, false);
      r.rect(Math.min(px0, px1), Math.min(py0, py1), Math.abs(px1 - px0), Math.abs(py1 - py0), pal.surfaceDeep);
    }
  }
  if (glace) {
    // Faint thin curved veins and deep air bubbles under the surface.
    const veinCol = r.theme.dark ? ICE_VEIN_2D.night : ICE_VEIN_2D.day;
    for (let i = 0; i < ICE_VEINS_2D.length; i++) {
      const [x0, z0, cx0, cz0, x1, z1, vw] = ICE_VEINS_2D[i];
      const lineW = Math.max(0.8, vw * sc);
      let [px, py] = tableToScreen(l, x0, z0, false);
      for (let k = 1; k <= 6; k++) {
        const t = k / 6;
        const mt = 1 - t;
        const qx = mt * mt * x0 + 2 * mt * t * cx0 + t * t * x1;
        const qz = mt * mt * z0 + 2 * mt * t * cz0 + t * t * z1;
        const [nx, ny] = tableToScreen(l, qx, qz, false);
        r.line(px, py, nx, ny, lineW, veinCol);
        px = nx;
        py = ny;
      }
    }
    for (let i = 0; i < ICE_BUBBLES_2D.length; i++) {
      const bb = ICE_BUBBLES_2D[i];
      const [bx2, by2] = tableToScreen(l, bb[0], bb[1], false);
      r.circle(bx2, by2, Math.max(1.2, bb[2] * sc), pal.iceBubble);
    }
  }

  // Brass or chrome corner brackets and rivets.
  const cSize = railPx * 1.15;
  optR.radius = 5;
  for (let i = 0; i < SIGNS.length; i++) {
    const sx = SIGNS[i];
    for (let j = 0; j < SIGNS.length; j++) {
      const sz = SIGNS[j];
      const [cx2, cy2] = tableToScreen(l, sx * (HW + RAIL_W * 0.45), sz * (HL + RAIL_W * 0.45), false);
      r.rect(cx2 - cSize / 2, cy2 - cSize / 2, cSize, cSize, pal.trim, optR);
      r.circle(cx2, cy2, Math.max(1.4, cSize * 0.14), pal.plinth);
    }
  }

  // Thin inner rail contact shadow or Neon LED rim light.
  const glow0 = goalGlowAmt(s.goalGlow0);
  const glow1 = goalGlowAmt(s.goalGlow1);
  const glowMax = Math.max(glow0, glow1);
  if (neon) {
    const [la, lb] = tableToScreen(l, -HW, HL, false);
    const [lc, ld] = tableToScreen(l, -HW, 0, false);
    const [le, lf] = tableToScreen(l, -HW, -HL, false);
    const [ra, rb] = tableToScreen(l, HW, HL, false);
    const [rc, rd] = tableToScreen(l, HW, 0, false);
    const [re, rf] = tableToScreen(l, HW, -HL, false);
    r.line(la, lb, lc, ld, 3.2, pal.railLed0);
    r.line(lc, ld, le, lf, 3.2, pal.railLed1);
    r.line(ra, rb, rc, rd, 3.2, pal.railLed0);
    r.line(rc, rd, re, rf, 3.2, pal.railLed1);
  } else {
    optRS.radius = 12;
    optRS.stroke = 4;
    r.rect(b.x, b.y, b.width, b.height, pal.shadow, optRS);
  }
  if (glowMax > 0) {
    optRS.radius = 12;
    optRS.stroke = 3 + glowMax * 3;
    r.rect(b.x, b.y, b.width, b.height, withAlpha(pal.slotGlow, 0.35 + 0.55 * glowMax), optRS);
  }

  // Field lines (blurred under ice on Glace, brass inlay on Laiton, thin glowing on Neon).
  const lw = neon ? 1.8 : 2.6;
  const blurCol = pal.lineBlur;
  drawLineLayered(r, l, -HW + 0.015, 0, HW - 0.015, 0, lw, pal.lines, blurCol, neon);
  drawLineLayered(r, l, -0.28, -0.58, 0.28, -0.58, lw * 0.85, pal.lines, blurCol, neon);
  drawLineLayered(r, l, -0.28, 0.58, 0.28, 0.58, lw * 0.85, pal.lines, blurCol, neon);
  drawLineLayered(r, l, -0.28, -HL, -0.28, -0.58, lw * 0.85, pal.lines, blurCol, neon);
  drawLineLayered(r, l, 0.28, -HL, 0.28, -0.58, lw * 0.85, pal.lines, blurCol, neon);
  drawLineLayered(r, l, -0.28, 0.58, -0.28, HL, lw * 0.85, pal.lines, blurCol, neon);
  drawLineLayered(r, l, 0.28, 0.58, 0.28, HL, lw * 0.85, pal.lines, blurCol, neon);
  optS.stroke = lw * 2.2;
  r.circle(l.cx, l.cy, sc * 0.14, blurCol, optS);
  optS.stroke = lw;
  r.circle(l.cx, l.cy, sc * 0.14, pal.lines, optS);

  // Subtle air holes.
  const hR = Math.max(1, sc * 0.005);
  for (let rz = -5; rz <= 5; rz++) {
    for (let cx = -3; cx <= 3; cx++) {
      const [sx, sy] = tableToScreen(l, cx * 0.13, rz * 0.14, false);
      r.circle(sx, sy, hR, pal.holes);
    }
  }

  // Inlaid score numerals centred in each half in the game label font at 45 % strength.
  const [s0x, s0y] = tableToScreen(l, 0, SCORE_Z, false);
  const [s1x, s1y] = tableToScreen(l, 0, -SCORE_Z, false);
  const scoreCol = r.theme.dark ? SCORE_INLAY[s.table].night : SCORE_INLAY[s.table].day;
  const scoreSize = sc * SCORE_SCALE;
  r.text(DIGIT_TEXTS[Math.max(0, Math.min(9, s.score0))], s0x, s0y, scoreSize, scoreCol, SCORE_TEXT_OPT);
  r.text(DIGIT_TEXTS[Math.max(0, Math.min(9, s.score1))], s1x, s1y, scoreSize, scoreCol, SCORE_TEXT_OPT);

  // Subtle glass/ice reflection ribbon.
  if (glace || neon) {
    const [sx0, sy0] = tableToScreen(l, -0.42, -0.35, false);
    const [sx1, sy1] = tableToScreen(l, 0.26, -0.78, false);
    r.line(sx0, sy0, sx1, sy1, sc * 0.14, glace ? SHEEN_COL : GLASS_SHEEN);
  }

  // Goal slots, brass posts, and smooth 0.8 s goal glow halo (no green block).
  const [g1a, g1b] = tableToScreen(l, -GOAL_HALF_W, -HL, false);
  const [g1c, g1d] = tableToScreen(l, GOAL_HALF_W, -HL, false);
  const [g0a, g0b] = tableToScreen(l, -GOAL_HALF_W, HL, false);
  const [g0c, g0d] = tableToScreen(l, GOAL_HALF_W, HL, false);
  r.line(g1a, g1b, g1c, g1d, Math.max(6, railPx * 0.55), pal.plinth);
  r.line(g0a, g0b, g0c, g0d, Math.max(6, railPx * 0.55), pal.plinth);
  if (glow1 > 0) {
    r.line(g1a, g1b, g1c, g1d, 3, withAlpha(pal.slotGlow, glow1));
    r.circle((g1a + g1c) / 2, (g1b + g1d) / 2, sc * 0.28, withAlpha(pal.slotGlow, glow1 * 0.35), optTrail);
  }
  if (glow0 > 0) {
    r.line(g0a, g0b, g0c, g0d, 3, withAlpha(pal.slotGlow, glow0));
    r.circle((g0a + g0c) / 2, (g0b + g0d) / 2, sc * 0.28, withAlpha(pal.slotGlow, glow0 * 0.35), optTrail);
  }
  const postR = Math.max(2, POST_R * sc);
  r.circle(g1a, g1b, postR, pal.trim);
  r.circle(g1c, g1d, postR, pal.trim);
  r.circle(g0a, g0b, postR, pal.trim);
  r.circle(g0c, g0d, postR, pal.trim);

  // Trail and rail bounce ring.
  if (!r.reducedMotion && Math.hypot(s.pvx, s.pvz) > 0.7) {
    for (let i = 0; i < TRAIL_LEN; i++) {
      const idx = (s.trailHead - i + TRAIL_LEN) % TRAIL_LEN;
      const [tx, ty] = tableToScreen(l, s.trailX[idx], s.trailZ[idx], false);
      const frac = 1 - i / TRAIL_LEN;
      r.circle(tx, ty, sc * PUCK_R * (0.4 + 0.5 * frac), pal.trail, optTrail);
    }
  }
  if (!r.reducedMotion && s.ringTimer > 0) {
    const [rx, ry] = tableToScreen(l, s.ringX, s.ringZ, false);
    const t = 1 - s.ringTimer / 0.28;
    optS.stroke = 2.6 * (1 - t);
    r.circle(rx, ry, sc * (0.04 + 0.14 * t), pal.ring, optS);
  }

  // Bevelled puck with contrasting inlay ring.
  const [px, py] = tableToScreen(l, s.px, s.pz, false);
  drawRoundShadow2D(r, px, py, sc * PUCK_R, pal.shadow);
  if (s.heat > 0) {
    optS.stroke = 3;
    r.circle(px, py, sc * (PUCK_R + 0.015), HEAT_RING[s.heat], optS);
  }
  r.circle(px, py, sc * PUCK_R, pal.puck);
  r.circle(px, py, sc * PUCK_R * 0.78, pal.puckRing);
  r.circle(px, py, sc * PUCK_R * 0.50, pal.puckTop);

  // Turned-look mallets: wide felt foot, two-tone dome, groove ring, rounded knob and crown highlight.
  for (let side = 0; side < 2; side++) {
    const m = s.m[side];
    const [mx, my] = tableToScreen(l, m.x, m.z, false);
    const foot = side === 0 ? pal.m0Foot : pal.m1Foot;
    const body = side === 0 ? pal.m0 : pal.m1;
    const groove = side === 0 ? pal.m0Groove : pal.m1Groove;
    const knob = side === 0 ? pal.m0Knob : pal.m1Knob;
    const hi = side === 0 ? pal.m0Hi : pal.m1Hi;
    drawRoundShadow2D(r, mx, my, sc * MALLET_R, pal.shadow);
    r.circle(mx, my, sc * MALLET_R, foot);
    r.circle(mx, my - 1, sc * MALLET_R * 0.92, body);
    optS.stroke = Math.max(1.5, sc * 0.006);
    r.circle(mx, my - 1.5, sc * MALLET_R * 0.62, groove, optS);
    r.circle(mx, my - 2, sc * MALLET_R * 0.48, knob);
    r.circle(mx - sc * 0.009, my - 2 - sc * 0.011, sc * MALLET_R * 0.17, hi);
  }
}

export function drawOverlay(r: Renderer, l: Layout, s: MatchState, is3D: boolean): void {
  // In 2D the numerals are drawn underneath puck and mallets inside drawTable2D.
  if (!is3D) return;
  const [s0x, s0y] = tableToScreen(l, 0, SCORE_Z, true);
  const [s1x, s1y] = tableToScreen(l, 0, -SCORE_Z, true);
  const scoreCol = r.theme.dark ? SCORE_INLAY[s.table].night : SCORE_INLAY[s.table].day;
  const scoreSize = l.scale3d * SCORE_SCALE;
  r.text(DIGIT_TEXTS[Math.max(0, Math.min(9, s.score0))], s0x, s0y, scoreSize, scoreCol, SCORE_TEXT_OPT);
  r.text(DIGIT_TEXTS[Math.max(0, Math.min(9, s.score1))], s1x, s1y, scoreSize, scoreCol, SCORE_TEXT_OPT);
}
