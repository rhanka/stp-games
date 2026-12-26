/** Zero-allocation 2D luthier soundboard, approaching visual rings, notched beat ruler, and shared HUD overlay. */
import { hex, withAlpha } from '../../gl/color';
import type { CircleOptions, Color, RectOptions, Renderer, TextOptions } from '../../gl/types';
import type { ControlId, Layout } from './layout';
import {
  accuracyOf,
  APPROACH_BEATS,
  CALIBRATION_TAPS,
  type Calibrator,
  comboMultFor,
  judgedBeatOf,
  type PlayState,
  starsForAccuracy,
} from './rules';
import { texts } from './texts';

export const PALETTE = {
  bgDay: hex(0x2d241e),
  bgEvening: hex(0x141726),
  woodTopDay: hex(0x7c5333),
  woodTopEvening: hex(0x463022),
  woodDeepDay: hex(0x523420),
  woodDeepEvening: hex(0x2b1d16),
  rimWood: hex(0x301e14),
  feltDark: hex(0x1a1f2e),
  brass: hex(0xd4a246),
  brassBright: hex(0xf6cf68),
  brassDark: hex(0x7e5a1d),
  steel: hex(0xb3c0d1),
  steelBright: hex(0xdcf3fa),
  steelDark: hex(0x586678),
  cyan: hex(0x30cce3),
  cyanSoft: withAlpha(hex(0x30cce3), 0.34),
  gold: hex(0xf4c852),
  goldSoft: withAlpha(hex(0xf4c852), 0.34),
  chord: hex(0xf4a261),
  error: hex(0xe76f51),
  ink: hex(0x151314),
  paperDay: hex(0xf7efe0),
  paperEvening: hex(0x20253a),
  inkDay: hex(0x231912),
  inkEvening: hex(0xf4eee0),
  mutedDay: hex(0x5c4738),
  mutedEvening: hex(0xbec6dc),
  tickDim: withAlpha(hex(0xf4eee0), 0.32),
  tickStrong: hex(0xf4c852),
  shadow: withAlpha(hex(0x0c0a0d), 0.38),
  btnActiveBg: hex(0x245c6b),
  btnActiveRim: hex(0x56d8ea),
  fHole: hex(0x18100d),
} as const;

export interface DrawState {
  layout: Layout;
  play: PlayState;
  cal: Calibrator;
  guideOn: boolean;
  pressedBtn: ControlId | null;
  downL: boolean;
  downR: boolean;
  timeSec: number;
  aheadSec: number;
  hudPointsText: string;
  hudStreakText: string;
  hudJudgeText: string;
  hudCalText: string;
}

// Hoisted module-constant option objects (zero per-frame allocations).
const OPT_BTN: RectOptions = { radius: 12 };
const OPT_BTN_STROKE: RectOptions = { radius: 12, stroke: 2.2 };
const OPT_BOARD: RectOptions = { radius: 22 };
const OPT_BOARD_STROKE: RectOptions = { radius: 22, stroke: 3.5 };
const OPT_PILL: RectOptions = { radius: 14 };
const OPT_PILL_STROKE: RectOptions = { radius: 14, stroke: 2 };
const OPT_BAR: RectOptions = { radius: 4 };
const OPT_RING_2: CircleOptions = { stroke: 2.5 };
const OPT_RING_4: CircleOptions = { stroke: 4 };
const OPT_RING_5: CircleOptions = { stroke: 5 };
const OPT_RING_6: CircleOptions = { stroke: 6 };
const OPT_HALO: CircleOptions = { halo: true };
const OPT_TEXT_LABEL: TextOptions = { align: 'center', baseline: 'middle', weight: 'label' };
const OPT_TEXT_BOLD: TextOptions = { align: 'center', baseline: 'middle', weight: 'bold' };
const OPT_TEXT_TITLE: TextOptions = { align: 'center', baseline: 'middle', weight: 'title' };

// Hoisted translucent color variants (zero per-frame allocations in day and evening).
const MUTED_25_DAY = withAlpha(PALETTE.mutedDay, 0.25);
const MUTED_25_EVE = withAlpha(PALETTE.mutedEvening, 0.25);
const MUTED_30_DAY = withAlpha(PALETTE.mutedDay, 0.3);
const MUTED_30_EVE = withAlpha(PALETTE.mutedEvening, 0.3);
const MUTED_35_DAY = withAlpha(PALETTE.mutedDay, 0.35);
const MUTED_35_EVE = withAlpha(PALETTE.mutedEvening, 0.35);
const MUTED_45_DAY = withAlpha(PALETTE.mutedDay, 0.45);
const MUTED_45_EVE = withAlpha(PALETTE.mutedEvening, 0.45);
const MUTED_50_DAY = withAlpha(PALETTE.mutedDay, 0.5);
const MUTED_50_EVE = withAlpha(PALETTE.mutedEvening, 0.5);
const MUTED_55_DAY = withAlpha(PALETTE.mutedDay, 0.55);
const MUTED_55_EVE = withAlpha(PALETTE.mutedEvening, 0.55);
const CYAN_55 = withAlpha(PALETTE.cyan, 0.55);
const GOLD_55 = withAlpha(PALETTE.gold, 0.55);
const CHORD_55 = withAlpha(PALETTE.chord, 0.55);

// Pre-allocated polygon vertex arrays and dynamic alpha colors (zero per-frame allocations).
const OCT_PTS = new Array<number>(16);
const DIA_PTS = new Array<number>(8);
const HALO_CYAN: [number, number, number, number] = [PALETTE.cyan[0], PALETTE.cyan[1], PALETTE.cyan[2], 0];
const HALO_GOLD: [number, number, number, number] = [PALETTE.gold[0], PALETTE.gold[1], PALETTE.gold[2], 0];

function writeOctagon(cx: number, cy: number, r: number, out: number[]): void {
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    out[i * 2] = cx + Math.cos(a) * r;
    out[i * 2 + 1] = cy + Math.sin(a) * r;
  }
}

function writeDiamond(cx: number, cy: number, r: number, out: number[]): void {
  out[0] = cx;
  out[1] = cy - r;
  out[2] = cx + r;
  out[3] = cy;
  out[4] = cx;
  out[5] = cy + r;
  out[6] = cx - r;
  out[7] = cy;
}

function fontSize(r: Renderer, wanted: number): number {
  return Math.max(wanted, 12.2 / (r.pixels ?? 1));
}

function drawPolygonStroke(r: Renderer, pts: readonly number[], width: number, color: Color): void {
  const n = pts.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    r.line(pts[i * 2], pts[i * 2 + 1], pts[j * 2], pts[j * 2 + 1], width, color);
  }
}

function drawResonator2D(
  r: Renderer,
  cx: number,
  cy: number,
  radius: number,
  isLeft: boolean,
  pressed: boolean,
  flare: number,
  mashFlare: number,
  holdActive: boolean,
  still: boolean,
  label: string,
  inkColor: Color,
): void {
  const scale = pressed && !still ? 0.94 : 1 + flare * (still ? 0 : 0.06);
  const rad = radius * scale;
  r.circle(cx, cy + 5, rad + 6, PALETTE.shadow);

  if (isLeft) {
    writeOctagon(cx, cy, rad + 6, OCT_PTS);
    r.poly(OCT_PTS, PALETTE.brassDark);
    writeOctagon(cx, cy, rad, OCT_PTS);
    r.poly(OCT_PTS, flare > 0.1 ? PALETTE.brassBright : mashFlare > 0.1 ? PALETTE.error : PALETTE.brass);
    writeOctagon(cx, cy, rad * 0.72, OCT_PTS);
    r.poly(OCT_PTS, holdActive ? PALETTE.cyan : PALETTE.feltDark);
    r.circle(cx, cy, rad * 0.34, flare > 0.1 ? PALETTE.gold : PALETTE.brass);
    r.circle(cx, cy, rad * 0.34, PALETTE.ink, OPT_RING_2);
  } else {
    writeDiamond(cx, cy, rad + 7, DIA_PTS);
    r.poly(DIA_PTS, PALETTE.steelDark);
    writeDiamond(cx, cy, rad, DIA_PTS);
    r.poly(DIA_PTS, flare > 0.1 ? PALETTE.steelBright : mashFlare > 0.1 ? PALETTE.error : PALETTE.steel);
    writeDiamond(cx, cy, rad * 0.68, DIA_PTS);
    r.poly(DIA_PTS, holdActive ? PALETTE.gold : PALETTE.feltDark);
    r.circle(cx, cy, rad * 0.3, flare > 0.1 ? PALETTE.cyan : PALETTE.steel);
    r.circle(cx, cy, rad * 0.3, PALETTE.ink, OPT_RING_2);
  }

  if (flare > 0.05 && !still) {
    const halo = isLeft ? HALO_CYAN : HALO_GOLD;
    halo[3] = flare * 0.45;
    r.circle(cx, cy, rad * 1.45, halo, OPT_HALO);
  }

  const labelY = cy + radius + 20;
  r.text(label, cx, labelY, fontSize(r, 13), inkColor, OPT_TEXT_LABEL);
}

function renderJudgedBeat(ds: DrawState): number {
  return judgedBeatOf(ds.play) + (ds.aheadSec * ds.play.chart.tempo) / 60;
}

function drawApproachingRings(r: Renderer, ds: DrawState): void {
  const { play, layout } = ds;
  const judgedBeat = renderJudgedBeat(ds);
  const cues = play.chart.cues;
  const still = r.reducedMotion;

  for (let i = play.cursor; i < cues.length; i++) {
    const cue = cues[i];
    const ahead = cue.beat - judgedBeat;
    if (ahead > APPROACH_BEATS) break;
    const rt = play.cues[i];
    if (rt.status === 3) continue;

    // Ribbon tail drawn for held-bow notes until cue endBeat passes.
    const isLeft = cue.lane === 0;
    const isRight = cue.lane === 1;
    const isChord = cue.lane === 2;
    const holdRatio = cue.holdBeats > 0 ? Math.max(0, Math.min(1, (cue.beat + cue.holdBeats - judgedBeat) / cue.holdBeats)) : 0;

    const progress = 1 - Math.max(0, ahead) / APPROACH_BEATS;
    if (ahead < -0.25 && cue.holdBeats === 0) continue;

    if ((isLeft || isChord) && rt.status !== 1) {
      const g = layout.left;
      const ringR = g.ringStartRadius - progress * (g.ringStartRadius - g.radius);
      const col = isChord ? PALETTE.chord : PALETTE.cyan;
      writeOctagon(g.cx, g.cy, ringR, OCT_PTS);
      drawPolygonStroke(r, OCT_PTS, isChord ? 5.5 : 4.2, col);
      if (progress > 0.86) {
        r.circle(g.cx, g.cy, g.radius + 5, col, OPT_RING_4);
      }
      if (cue.holdBeats > 0 && holdRatio > 0) {
        const tailW = g.radius * 0.92 * holdRatio;
        r.circle(g.cx, g.cy, Math.max(8, tailW), PALETTE.cyanSoft, OPT_RING_6);
      }
    }
    if ((isRight || isChord) && rt.status !== 2) {
      const g = layout.right;
      const ringR = g.ringStartRadius - progress * (g.ringStartRadius - g.radius);
      const col = isChord ? PALETTE.chord : PALETTE.gold;
      writeDiamond(g.cx, g.cy, ringR, DIA_PTS);
      drawPolygonStroke(r, DIA_PTS, isChord ? 5.5 : 4.2, col);
      if (progress > 0.86) {
        r.circle(g.cx, g.cy, g.radius + 5, col, OPT_RING_4);
      }
      if (cue.holdBeats > 0 && holdRatio > 0) {
        const tailW = g.radius * 0.92 * holdRatio;
        r.circle(g.cx, g.cy, Math.max(8, tailW), PALETTE.goldSoft, OPT_RING_6);
      }
    }
    if (isChord && rt.status === 0 && !still) {
      r.line(layout.left.cx + layout.left.radius, layout.left.cy, layout.right.cx - layout.right.radius, layout.right.cy, 3.5, withAlpha(PALETTE.chord, 0.35 + progress * 0.65));
    }
  }

}

function drawActiveHoldRings(r: Renderer, ds: DrawState): void {
  const { play, layout } = ds;
  if (!play.holdL && !play.holdR) return;
  const judgedBeat = renderJudgedBeat(ds);
  const cues = play.chart.cues;

  // Active holds keep their shrinking release cue visible on top of the resonator pad.
  if (play.holdL) {
    const cue = cues[play.holdL.cueIndex];
    if (cue && cue.holdBeats > 0) {
      const ratio = Math.max(0, Math.min(1, (play.holdL.endBeat - judgedBeat) / cue.holdBeats));
      if (ratio > 0) {
        const g = layout.left;
        const tailR = Math.max(8, g.radius * 0.92 * ratio);
        r.circle(g.cx, g.cy, tailR, PALETTE.cyanSoft, OPT_RING_6);
        r.circle(g.cx, g.cy, tailR, PALETTE.cyan, OPT_RING_2);
      }
    }
  }
  if (play.holdR) {
    const cue = cues[play.holdR.cueIndex];
    if (cue && cue.holdBeats > 0) {
      const ratio = Math.max(0, Math.min(1, (play.holdR.endBeat - judgedBeat) / cue.holdBeats));
      if (ratio > 0) {
        const g = layout.right;
        const tailR = Math.max(8, g.radius * 0.92 * ratio);
        r.circle(g.cx, g.cy, tailR, PALETTE.goldSoft, OPT_RING_6);
        r.circle(g.cx, g.cy, tailR, PALETTE.gold, OPT_RING_2);
      }
    }
  }
}

function drawRuler(r: Renderer, ds: DrawState, paper: Color, ink: Color, muted: Color): void {
  const { layout, play, guideOn, cal } = ds;
  const dark = r.theme.dark;
  const { x, y, width, height } = layout.rulerRect;
  r.rect(x, y, width, height, paper, OPT_PILL);
  r.rect(x, y, width, height, muted, OPT_PILL_STROKE);

  const trackY = y + height * 0.56;
  const pad = 16;
  const trackW = width - pad * 2;
  const strikeX = x + pad + trackW * 0.16;

  // Overall progress bar along the top edge of the ruler.
  const pct = Math.max(0, Math.min(1, play.beat / play.chart.totalBeats));
  r.rect(x + pad, y + 6, trackW, 5, dark ? MUTED_25_EVE : MUTED_25_DAY, OPT_BAR);
  r.rect(x + pad, y + 6, Math.max(4, trackW * pct), 5, PALETTE.brass, OPT_BAR);

  // Calibrator mode shows 4 large visual pulse pips right on the ruler.
  if (cal.active) {
    const flash = cal.lastFlashAge < 0.16 ? 1 - cal.lastFlashAge / 0.16 : 0;
    for (let i = 0; i < CALIBRATION_TAPS; i++) {
      const px = x + width * (0.2 + i * 0.2);
      const done = i < cal.taps;
      const lit = i === cal.taps && flash > 0.1;
      r.circle(px, trackY, lit ? 13 : 9, done ? PALETTE.cyan : lit ? PALETTE.gold : dark ? MUTED_35_EVE : MUTED_35_DAY);
      r.circle(px, trackY, 10, ink, OPT_RING_2);
    }
    return;
  }

  // Beat line and quarter/eighth subdivision ticks (brightened when Guide or recovery is active).
  r.line(x + pad, trackY, x + pad + trackW, trackY, 2, dark ? MUTED_50_EVE : MUTED_50_DAY);
  const judgedBeat = renderJudgedBeat(ds);
  const showTicks = guideOn || play.recoveryBeats > 0;
  const firstBeat = Math.floor(judgedBeat);
  const lastBeat = Math.ceil(judgedBeat + APPROACH_BEATS + 0.5);
  for (let b = firstBeat; b <= lastBeat; b++) {
    const dist = b - judgedBeat;
    const bx = strikeX + (dist / APPROACH_BEATS) * (trackW * 0.82);
    if (bx >= x + pad && bx <= x + pad + trackW) {
      const isBar = b % play.chart.barBeats === 0;
      r.line(bx, trackY - (isBar ? 11 : 7), bx, trackY + (isBar ? 11 : 7), isBar ? 3 : 2, showTicks ? (isBar ? PALETTE.tickStrong : ink) : dark ? MUTED_45_EVE : MUTED_45_DAY);
    }
    if (showTicks) {
      const halfX = strikeX + ((dist + 0.5) / APPROACH_BEATS) * (trackW * 0.82);
      if (halfX >= x + pad && halfX <= x + pad + trackW) {
        r.line(halfX, trackY - 4, halfX, trackY + 4, 1.5, dark ? MUTED_55_EVE : MUTED_55_DAY);
      }
    }
  }

  // Travelling beads for upcoming cues.
  const cues = play.chart.cues;
  for (let i = play.cursor; i < cues.length; i++) {
    const cue = cues[i];
    const dist = cue.beat - judgedBeat;
    if (dist > APPROACH_BEATS) break;
    if (dist < -0.2 || play.cues[i].status === 3) continue;
    const bx = strikeX + (dist / APPROACH_BEATS) * (trackW * 0.82);
    const col = cue.lane === 0 ? PALETTE.cyan : cue.lane === 1 ? PALETTE.gold : PALETTE.chord;
    if (cue.holdBeats > 0) {
      const endX = Math.min(x + pad + trackW, strikeX + ((dist + cue.holdBeats) / APPROACH_BEATS) * (trackW * 0.82));
      r.line(bx, trackY, endX, trackY, 6, cue.lane === 0 ? CYAN_55 : cue.lane === 1 ? GOLD_55 : CHORD_55);
    }
    if (cue.lane === 0) {
      writeOctagon(bx, trackY, 7.5, OCT_PTS);
      r.poly(OCT_PTS, col);
    } else if (cue.lane === 1) {
      writeDiamond(bx, trackY, 8.5, DIA_PTS);
      r.poly(DIA_PTS, col);
    } else {
      r.circle(bx, trackY, 7.5, col);
      r.circle(bx, trackY, 4, ink);
    }
  }

  // Active holds keep their remaining ribbon visible on the ruler until their end beat passes.
  if (play.holdL) {
    const rem = play.holdL.endBeat - judgedBeat;
    if (rem > 0) {
      const endX = Math.min(x + pad + trackW, strikeX + (rem / APPROACH_BEATS) * (trackW * 0.82));
      if (endX > strikeX) {
        r.line(strikeX, trackY, endX, trackY, 6, CYAN_55);
        r.circle(endX, trackY, 5.5, PALETTE.cyan);
      }
    }
  }
  if (play.holdR) {
    const rem = play.holdR.endBeat - judgedBeat;
    if (rem > 0) {
      const endX = Math.min(x + pad + trackW, strikeX + (rem / APPROACH_BEATS) * (trackW * 0.82));
      if (endX > strikeX) {
        r.line(strikeX, trackY, endX, trackY, 6, GOLD_55);
        r.circle(endX, trackY, 5.5, PALETTE.gold);
      }
    }
  }

  // Fixed strike marker line + early/late timing needle when Guide is on.
  r.line(strikeX, y + 14, strikeX, y + height - 6, 3.2, PALETTE.brassBright);
  if (showTicks && play.lastJudgeAge < 0.7 && play.lastErrMs !== 0) {
    const clamp = Math.max(-1, Math.min(1, play.lastErrMs / 120));
    const nx = strikeX + clamp * 24;
    r.circle(nx, y + height - 8, 4.5, Math.abs(play.lastErrMs) <= 45 ? PALETTE.cyan : PALETTE.error);
  }
}

function drawButton(
  r: Renderer,
  rect: { readonly x: number; readonly y: number; readonly width: number; readonly height: number },
  label: string,
  active: boolean,
  pressed: boolean,
  paper: Color,
  ink: Color,
  rim: Color,
): void {
  const bg = active ? PALETTE.btnActiveBg : paper;
  const fg = active ? PALETTE.inkEvening : ink;
  const border = active ? PALETTE.btnActiveRim : rim;
  r.rect(rect.x, rect.y + (pressed ? 2 : 4), rect.width, rect.height, PALETTE.shadow, OPT_BTN);
  r.rect(rect.x, rect.y + (pressed ? 2 : 0), rect.width, rect.height, bg, OPT_BTN);
  r.rect(rect.x, rect.y + (pressed ? 2 : 0), rect.width, rect.height, border, OPT_BTN_STROKE);
  r.text(label, rect.x + rect.width / 2, rect.y + (pressed ? 2 : 0) + rect.height / 2, fontSize(r, 13.5), fg, OPT_TEXT_LABEL);
}

function drawSharedHud(r: Renderer, ds: DrawState): void {
  const dark = r.theme.dark;
  const { layout, play, cal, guideOn, pressedBtn } = ds;
  const paper = dark ? PALETTE.paperEvening : PALETTE.paperDay;
  const ink = dark ? PALETTE.inkEvening : PALETTE.inkDay;
  const muted = dark ? PALETTE.mutedEvening : PALETTE.mutedDay;

  drawRuler(r, ds, paper, ink, muted);

  // Centre score multiplier & streak pill.
  const b = layout.badgeRect;
  r.rect(b.x, b.y, b.width, b.height, paper, OPT_PILL);
  r.rect(b.x, b.y, b.width, b.height, PALETTE.brass, OPT_PILL_STROKE);
  const mult = comboMultFor(play.combo);
  const multStr = `×${mult}`;
  r.text(multStr, b.x + b.width * 0.28, b.y + b.height * 0.38, fontSize(r, 19), mult >= 3 ? PALETTE.gold : ink, OPT_TEXT_TITLE);
  r.text(ds.hudStreakText, b.x + b.width * 0.68, b.y + b.height * 0.38, fontSize(r, 13), muted, OPT_TEXT_LABEL);
  r.text(ds.hudPointsText, b.x + b.width * 0.5, b.y + b.height * 0.74, fontSize(r, 13.5), ink, OPT_TEXT_BOLD);

  // Guide and Calibrate buttons (>= 44 CSS px on every target viewport).
  drawButton(r, layout.buttons.guide, guideOn ? texts.hudGuideOn : texts.hudGuide, guideOn, pressedBtn === 'guide', paper, ink, PALETTE.brass);
  drawButton(r, layout.buttons.calibrate, cal.active ? ds.hudCalText : texts.hudCalibrate, cal.active, pressedBtn === 'calibrate', paper, ink, PALETTE.brass);

  // Transient timing feedback banner above the soundboard bridge (no overlap with buttons).
  if (play.lastJudge && play.lastJudgeAge < 0.65 && ds.hudJudgeText.length > 0) {
    const cx = layout.width / 2;
    const fy = layout.wide ? 364 : layout.boardRect.y + 24;
    const col = play.lastJudge === 'exact' || play.lastJudge === 'hold' ? PALETTE.cyan : play.lastJudge === 'miss' || play.lastJudge === 'mash' ? PALETTE.error : PALETTE.gold;
    r.text(ds.hudJudgeText, cx, fy, fontSize(r, 16), col, OPT_TEXT_TITLE);
  }

  // Brief star tally shimmer after final cadence chord.
  if (play.cadenceLeft >= 0) {
    const stars = starsForAccuracy(accuracyOf(play));
    const sy = layout.wide ? 372 : layout.boardRect.y + 38;
    for (let i = 0; i < 3; i++) {
      const sx = layout.width / 2 + (i - 1) * 44;
      r.circle(sx, sy, 14, i < stars ? PALETTE.gold : dark ? MUTED_30_EVE : MUTED_30_DAY);
      r.circle(sx, sy, 14, PALETTE.ink, OPT_RING_2);
    }
  }
}

/** 2D-only rendering (calls `r.clear`). */
export function drawView2D(r: Renderer, ds: DrawState): void {
  const dark = r.theme.dark;
  const { layout, play, downL, downR, cal } = ds;
  const still = r.reducedMotion;
  const inkOnWood = PALETTE.inkEvening;

  r.clear(dark ? PALETTE.bgEvening : PALETTE.bgDay);

  // Warm wooden soundboard deck behind resonators.
  const b = layout.boardRect;
  r.rect(b.x + 4, b.y + 8, b.width - 8, b.height - 6, PALETTE.shadow, OPT_BOARD);
  r.rect(b.x + 4, b.y + 4, b.width - 8, b.height - 8, dark ? PALETTE.woodTopEvening : PALETTE.woodTopDay, OPT_BOARD);
  r.rect(b.x + 4, b.y + 4, b.width - 8, b.height - 8, PALETTE.brassDark, OPT_BOARD_STROKE);

  // Subtle decorative soundboard f-holes & horizontal luthier strings.
  const strLeft = layout.left.cx;
  const strRight = layout.right.cx;
  const midY = layout.left.cy;
  for (let s = -2; s <= 2; s++) {
    const sy = midY + s * 12;
    const hitAge = s < 0 ? play.beat - play.hitBeatL : play.beat - play.hitBeatR;
    const vib = !still && hitAge >= 0 && hitAge < 0.8 ? Math.sin(ds.timeSec * 42 + s) * (1 - hitAge / 0.8) * 3 : 0;
    r.line(strLeft, sy + vib, strRight, sy - vib, s === 0 ? 2.4 : 1.5, s % 2 === 0 ? PALETTE.brass : PALETTE.steel);
  }
  r.circle(layout.width / 2, midY - (layout.wide ? 0 : 72), 20, PALETTE.fHole);
  r.circle(layout.width / 2, midY - (layout.wide ? 0 : 72), 22, PALETTE.brassDark, OPT_RING_2);

  // Concentric visual approach rings (100% playable without sound).
  drawApproachingRings(r, ds);

  // Calibrator pulse ring on both resonators when active.
  if (cal.active && cal.lastFlashAge < 0.22) {
    const strength = 1 - cal.lastFlashAge / 0.22;
    r.circle(layout.left.cx, layout.left.cy, layout.left.radius + 16, withAlpha(PALETTE.gold, strength * 0.9), OPT_RING_5);
    r.circle(layout.right.cx, layout.right.cy, layout.right.radius + 16, withAlpha(PALETTE.gold, strength * 0.9), OPT_RING_5);
  }

  const ageL = play.beat - play.hitBeatL;
  const ageR = play.beat - play.hitBeatR;
  const flareL = ageL >= 0 && ageL < 0.45 ? 1 - ageL / 0.45 : 0;
  const flareR = ageR >= 0 && ageR < 0.45 ? 1 - ageR / 0.45 : 0;
  const mashL = play.beat - play.mashBeatL >= 0 && play.beat - play.mashBeatL < 0.3 ? 1 - (play.beat - play.mashBeatL) / 0.3 : 0;
  const mashR = play.beat - play.mashBeatR >= 0 && play.beat - play.mashBeatR < 0.3 ? 1 - (play.beat - play.mashBeatR) / 0.3 : 0;

  drawResonator2D(r, layout.left.cx, layout.left.cy, layout.left.radius, true, downL, flareL, mashL, play.holdL !== null && !play.holdL.needsRegrip, still, texts.hudLeft, inkOnWood);
  drawResonator2D(r, layout.right.cx, layout.right.cy, layout.right.radius, false, downR, flareR, mashR, play.holdR !== null && !play.holdR.needsRegrip, still, texts.hudRight, inkOnWood);
  drawActiveHoldRings(r, ds);

  drawSharedHud(r, ds);
}

/** 3D HUD overlay (never calls `r.clear`). Draws ruler, badge, buttons, feedback, and ring-precision cues. */
export function drawOverlay3D(r: Renderer, ds: DrawState): void {
  const { layout, cal } = ds;
  drawApproachingRings(r, ds);
  drawActiveHoldRings(r, ds);
  if (cal.active && cal.lastFlashAge < 0.22) {
    const strength = 1 - cal.lastFlashAge / 0.22;
    r.circle(layout.left.cx, layout.left.cy, layout.left.radius + 14, withAlpha(PALETTE.gold, strength * 0.9), OPT_RING_5);
    r.circle(layout.right.cx, layout.right.cy, layout.right.radius + 14, withAlpha(PALETTE.gold, strength * 0.9), OPT_RING_5);
  }
  drawSharedHud(r, ds);
}
