import { hex, withAlpha } from '../../gl/color';
import { drawButton, drawUndo, inkOf } from '../../gl/ivory';
import type { Renderer, TextOptions } from '../../gl/types';
import type { ControlId, Layout } from './layout';
import {
  activeBeamMask,
  CELL_COUNT,
  cellBit,
  cellX,
  cellY,
  GRID,
  hWallBit,
  type RoundPhase,
  type VaultDef,
  vWallBit,
  WALL_COUNT,
} from './rules';
import { texts } from './texts';

export const PALETTE = {
  tableDay: hex(0x6e5a44),
  tableEvening: hex(0x16202e),
  daisDay: hex(0x283c52),
  daisEvening: hex(0x1a283b),
  daisRim: hex(0xbd9547),
  daisRimDark: hex(0x7c5d26),
  floorLitA: hex(0xe7decb),
  floorLitB: hex(0xdcd1ba),
  floorDuskA: hex(0x263850),
  floorDuskB: hex(0x203146),
  floorVisited: hex(0x365070),
  wallLit: hex(0x52657a),
  wallCap: hex(0x8fa0b0),
  wallKnown: hex(0x6a7d91),
  brass: hex(0xd9a74a),
  brassDark: hex(0x8e6620),
  brassBright: hex(0xf6d378),
  chalk: hex(0xf4efe3),
  beamOne: hex(0xf29f3d),
  beamTwo: hex(0xe4624c),
  beamWashOne: withAlpha(hex(0xf29f3d), 0.3),
  beamWashTwo: withAlpha(hex(0xe4624c), 0.3),
  switchOff: hex(0x3d556e),
  switchLit: hex(0x2e7d47),
  switchTextLit: hex(0xfaf4e6),
  exitLocked: hex(0x5b6c80),
  exitOpen: hex(0x37a86b),
  pawnBody: hex(0xf3c65e),
  pawnEdge: hex(0x4b2e0e),
  pawnCore: hex(0x1f3652),
  hintAmber: hex(0xffbf47),
  ripple: withAlpha(hex(0xffe194), 0.55),
  bumpRed: withAlpha(hex(0xe65c4f), 0.45),
  panelDay: hex(0x223347),
  panelEvening: hex(0x142131),
  panelInk: hex(0xf6efe0),
  shade: withAlpha(hex(0x0a1019), 0.42),
} as const;

const CENTER_BOLD: TextOptions = { align: 'center', baseline: 'middle', weight: 'bold' };
const LEFT_BOLD: TextOptions = { align: 'left', baseline: 'middle', weight: 'bold' };
const LABEL_OPTS: TextOptions = { align: 'center', baseline: 'middle', weight: 'label' };
const ROUND_2 = { radius: 2 };
const ROUND_6 = { radius: 6 };
const ROUND_10 = { radius: 10 };
const ROUND_12 = { radius: 12 };
const STROKE_FOCUS = { radius: 8, stroke: 3.5 };
const STROKE_BEAM = { radius: 6, stroke: 2.5 };
const STROKE_EXIT = { stroke: 3 };
const STROKE_RING = { stroke: 2.5 };
const HALO_OPT = { halo: true } as const;
const SHADOW_SOFT = withAlpha(hex(0x0b111b), 0.35);
const GHOST_WALL = withAlpha(PALETTE.wallCap, 0.24);
const TRAIL_DOT = withAlpha(hex(0xf0c969), 0.48);
const SWITCH_LABELS: readonly string[] = ['1', '2', '3', '4'];

function minReadable(r: Renderer, wanted: number): number {
  const px = r.pixels ?? 1;
  return Math.max(wanted, 12.2 / px);
}

function fitText(r: Renderer, value: string, maxW: number, wanted: number): number {
  let size = minReadable(r, wanted);
  const floor = Math.min(size, 12 / (r.pixels ?? 1));
  while (size > floor && r.measureText(value, size, CENTER_BOLD) > maxW) size -= 1;
  return size;
}

export interface DrawState {
  layout: Layout;
  vault: VaultDef;
  pos: number;
  nextSwitch: number;
  sentryPhase: 0 | 1;
  phase: RoundPhase;
  flashLeft: number;
  relight: boolean;
  knownWallsLo: number;
  knownWallsHi: number;
  knownSentries: number;
  chalksMask: number;
  visitedMask: number;
  flintsLeft: number;
  chalksLeft: number;
  totalStars: number;
  canUndo: boolean;
  hintCell: number;
  focusedBtn: ControlId | null;
  focusedCell: number;
  pressedBtn: ControlId | null;
  bumpCell: number;
  bumpTimer: number;
  rippleCell: number;
  rippleTimer: number;
  time: number;
  flintText: string;
  chalkText: string;
  badgeFlints: string;
  badgeChalks: string;
  badgeSwitches: string;
  badgeStars: string;
  /** Projected 3D cell centers (cx, cy, unitSize, valid) for crisp 2D overlays on top of 3D. */
  projected: Float32Array;
}

function drawChalkStar(r: Renderer, cx: number, cy: number, rad: number): void {
  r.line(cx - rad, cy, cx + rad, cy, 2.5, PALETTE.chalk);
  r.line(cx, cy - rad, cx, cy + rad, 2.5, PALETTE.chalk);
  const d = rad * 0.62;
  r.line(cx - d, cy - d, cx + d, cy + d, 2, PALETTE.chalk);
  r.line(cx - d, cy + d, cx + d, cy - d, 2, PALETTE.chalk);
  r.circle(cx, cy, rad * 0.25, PALETTE.daisEvening);
}

function drawExitGate(r: Renderer, cx: number, cy: number, rad: number, open: boolean): void {
  const color = open ? PALETTE.exitOpen : PALETTE.exitLocked;
  if (open) {
    r.circle(cx, cy, rad * 1.35, withAlpha(PALETTE.exitOpen, 0.38), HALO_OPT);
  }
  r.circle(cx, cy, rad, color, STROKE_EXIT);
  const inner = rad * 0.52;
  r.line(cx, cy - inner, cx, cy + inner, 2.5, color);
  r.line(cx - inner, cy, cx + inner, cy, 2.5, color);
  if (open) {
    r.circle(cx, cy, rad * 0.28, PALETTE.brassBright);
  } else {
    r.rect(cx - rad * 0.32, cy - rad * 0.2, rad * 0.64, rad * 0.5, PALETTE.exitLocked, ROUND_2);
    r.circle(cx, cy - rad * 0.22, rad * 0.22, PALETTE.exitLocked, STROKE_RING);
  }
}

function drawPawn(r: Renderer, cx: number, cy: number, rad: number): void {
  r.circle(cx, cy + 3, rad * 0.96, SHADOW_SOFT);
  r.circle(cx, cy, rad, PALETTE.pawnEdge);
  r.circle(cx, cy, rad * 0.84, PALETTE.pawnBody);
  r.circle(cx, cy, rad * 0.42, PALETTE.pawnCore);
  r.circle(cx, cy - rad * 0.14, rad * 0.16, PALETTE.brassBright);
}

function drawButtons(r: Renderer, ds: DrawState): void {
  const { layout } = ds;
  const ids: readonly ControlId[] = ['flint', 'chalk', 'hint', 'undo'];
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    const box = layout.buttons[id];
    const focused = ds.focusedBtn === id;
    const pressed = ds.pressedBtn === id;
    if (id === 'undo') {
      const look = ds.canUndo ? 'ready' : 'flat';
      const uSize = fitText(r, texts.btn.undo, box.width - 30, layout.wide ? 18 : 13);
      drawUndo(r, box, look, pressed, focused, uSize, 12, texts.btn.undo);
      continue;
    }
    const label = id === 'flint' ? ds.flintText : id === 'chalk' ? ds.chalkText : texts.btn.hint;
    const look =
      id === 'flint'
        ? ds.flintsLeft > 0 ? (ds.relight ? 'strong' : 'ready') : 'flat'
        : id === 'chalk'
          ? ds.chalksLeft > 0 ? 'ready' : 'flat'
          : 'ready';
    const midY = drawButton(r, box, look, pressed, focused, 12);
    const size = fitText(r, label, box.width - 14, layout.wide ? 18 : 13);
    r.text(label, box.x + box.width / 2, midY, size, inkOf(r.theme, look), CENTER_BOLD);
  }
}

function drawSideBadge(r: Renderer, ds: DrawState): void {
  const rect = ds.layout.badgeRect;
  if (!rect) return;
  const bg = r.theme.dark ? PALETTE.panelEvening : PALETTE.panelDay;
  r.rect(rect.x, rect.y + 3, rect.width, rect.height, PALETTE.shade, ROUND_12);
  r.rect(rect.x, rect.y, rect.width, rect.height, bg, ROUND_12);
  r.rect(rect.x, rect.y, rect.width, rect.height, PALETTE.daisRim, { radius: 12, stroke: 2 });

  const size = fitText(r, ds.badgeSwitches, rect.width - 24, 16);
  if (rect.height < 100) {
    const row1 = rect.y + rect.height * 0.34;
    const row2 = rect.y + rect.height * 0.7;
    const half = rect.x + rect.width * 0.5;
    r.text(ds.badgeFlints, rect.x + 14, row1, size, PALETTE.panelInk, LEFT_BOLD);
    r.text(ds.badgeChalks, half + 4, row1, size, PALETTE.panelInk, LEFT_BOLD);
    r.text(ds.badgeSwitches, rect.x + 14, row2, size, PALETTE.brassBright, LEFT_BOLD);
    r.text(ds.badgeStars, half + 4, row2, size, PALETTE.brassBright, LEFT_BOLD);
  } else {
    const step = rect.height / 4;
    r.text(ds.badgeFlints, rect.x + 14, rect.y + step * 0.55, size, PALETTE.panelInk, LEFT_BOLD);
    r.text(ds.badgeChalks, rect.x + 14, rect.y + step * 1.5, size, PALETTE.panelInk, LEFT_BOLD);
    r.text(ds.badgeSwitches, rect.x + 14, rect.y + step * 2.45, size, PALETTE.brassBright, LEFT_BOLD);
    r.text(ds.badgeStars, rect.x + 14, rect.y + step * 3.4, size, PALETTE.brassBright, LEFT_BOLD);
  }
}

function drawOverlay3D(r: Renderer, ds: DrawState): void {
  const { vault, projected, nextSwitch, sentryPhase, phase, pos, knownSentries } = ds;
  const lit = phase === 'flash';
  const px = cellX(pos);
  const py = cellY(pos);
  const nextBeat = (1 - sentryPhase) as 0 | 1;
  const b0 = activeBeamMask(vault, 0);
  const b1 = activeBeamMask(vault, 1);

  for (let s = 0; s < vault.switches.length; s++) {
    const idx = vault.switches[s];
    const done = s < nextSwitch;
    const near = Math.abs(cellX(idx) - px) + Math.abs(cellY(idx) - py) <= 1;
    if (!lit && !done && !near) continue;
    const base = idx * 4;
    if (projected[base + 3] < 0.5) continue;
    const cx = projected[base];
    const cy = projected[base + 1];
    const unit = projected[base + 2];
    r.text(SWITCH_LABELS[s] ?? String(s + 1), cx, cy, minReadable(r, unit * 0.3), PALETTE.switchTextLit, CENTER_BOLD);
  }

  for (let i = 0; i < CELL_COUNT; i++) {
    const showS0 = (b0 & cellBit(i)) !== 0 && (lit || ((knownSentries & 1) !== 0 && nextBeat === 0));
    const showS1 = (b1 & cellBit(i)) !== 0 && (lit || ((knownSentries & 2) !== 0 && nextBeat === 1));
    if (!showS0 && !showS1) continue;
    const base = i * 4;
    if (projected[base + 3] < 0.5) continue;
    const cx = projected[base];
    const cy = projected[base + 1];
    const unit = projected[base + 2];
    const pip = showS1 ? texts.hud.phaseTwo : texts.hud.phaseOne;
    const pipSize = minReadable(r, Math.max(12, unit * 0.18));
    r.text(pip, cx + unit * 0.3, cy - unit * 0.28, pipSize, lit ? PALETTE.pawnEdge : PALETTE.switchTextLit, LABEL_OPTS);
  }
}

export function drawView2D(r: Renderer, ds: DrawState, drawBg: boolean): void {
  const { layout, vault } = ds;
  const lit = ds.phase === 'flash';
  const nextBeat = (1 - ds.sentryPhase) as 0 | 1;
  const beamPhase0 = activeBeamMask(vault, 0);
  const beamPhase1 = activeBeamMask(vault, 1);

  if (drawBg) {
    r.clear(r.theme.dark ? PALETTE.tableEvening : PALETTE.tableDay);
    const cx = layout.boardRect.x + layout.boardRect.width / 2;
    const cy = layout.boardRect.y + layout.boardRect.height / 2;
    r.circle(cx, cy, layout.boardRect.width * 0.72, withAlpha(PALETTE.daisRim, 0.14), STROKE_RING);
    r.circle(cx, cy, layout.boardRect.width * 0.9, withAlpha(PALETTE.daisRim, 0.08), STROKE_RING);

    const { boardRect } = layout;
    r.rect(boardRect.x - 2, boardRect.y + 5, boardRect.width + 4, boardRect.height + 2, PALETTE.shade, ROUND_12);
    r.rect(boardRect.x - 2, boardRect.y - 2, boardRect.width + 4, boardRect.height + 4, PALETTE.daisRimDark, ROUND_12);
    r.rect(boardRect.x, boardRect.y, boardRect.width, boardRect.height, r.theme.dark ? PALETTE.daisEvening : PALETTE.daisDay, ROUND_10);

    const px = cellX(ds.pos);
    const py = cellY(ds.pos);

    for (let i = 0; i < CELL_COUNT; i++) {
      const rect = layout.cellRects[i];
      const cxCell = rect.x + rect.width / 2;
      const cyCell = rect.y + rect.height / 2;
      const x = cellX(i);
      const y = cellY(i);
      const checker = (x + y) % 2 === 0;
      const near = Math.abs(x - px) + Math.abs(y - py) <= 1;
      const visited = (ds.visitedMask & cellBit(i)) !== 0;

      const tileColor = lit
        ? checker ? PALETTE.floorLitA : PALETTE.floorLitB
        : near
          ? checker ? withAlpha(PALETTE.floorLitA, 0.28) : withAlpha(PALETTE.floorLitB, 0.22)
          : visited
            ? PALETTE.floorVisited
            : checker ? PALETTE.floorDuskA : PALETTE.floorDuskB;

      r.rect(rect.x + 1.5, rect.y + 1.5, rect.width - 3, rect.height - 3, tileColor, ROUND_6);

      if (!lit && near) {
        r.circle(cxCell, cyCell, rect.width * 0.42, withAlpha(PALETTE.brassBright, x === px && y === py ? 0.2 : 0.08), HALO_OPT);
      }

      if (visited && i !== ds.pos && i !== vault.exit) {
        r.circle(cxCell, cyCell, Math.max(3, rect.width * 0.07), TRAIL_DOT);
      }

      // Sentry beams visible during flash, or remembered for the upcoming beat (the step that will be refused).
      const showS0 = (beamPhase0 & cellBit(i)) !== 0 && (lit || ((ds.knownSentries & 1) !== 0 && nextBeat === 0));
      const showS1 = (beamPhase1 & cellBit(i)) !== 0 && (lit || ((ds.knownSentries & 2) !== 0 && nextBeat === 1));
      if (showS0 || showS1) {
        const isTwo = showS1;
        r.rect(rect.x + 4, rect.y + 4, rect.width - 8, rect.height - 8, isTwo ? PALETTE.beamWashTwo : PALETTE.beamWashOne, ROUND_6);
        r.rect(rect.x + 4, rect.y + 4, rect.width - 8, rect.height - 8, isTwo ? PALETTE.beamTwo : PALETTE.beamOne, STROKE_BEAM);
        const pip = isTwo ? texts.hud.phaseTwo : texts.hud.phaseOne;
        const pipSize = minReadable(r, Math.max(12, rect.width * 0.18));
        r.text(pip, rect.x + rect.width - pipSize * 0.65, rect.y + pipSize * 0.68, pipSize, isTwo ? PALETTE.beamTwo : PALETTE.beamOne, LABEL_OPTS);
      }

      for (let s = 0; s < vault.switches.length; s++) {
        if (vault.switches[s] !== i) continue;
        const done = s < ds.nextSwitch;
        if (lit || done || near) {
          const swRad = rect.width * 0.3;
          r.circle(cxCell, cyCell, swRad + 2, PALETTE.brassDark);
          r.circle(cxCell, cyCell, swRad, done ? PALETTE.switchLit : PALETTE.switchOff);
          r.text(SWITCH_LABELS[s] ?? String(s + 1), cxCell, cyCell, minReadable(r, rect.width * 0.28), PALETTE.switchTextLit, CENTER_BOLD);
        }
      }

      if (i === vault.exit) {
        const open = ds.nextSwitch >= vault.switches.length;
        drawExitGate(r, cxCell, cyCell, rect.width * 0.28, open);
      }

      if ((ds.chalksMask & cellBit(i)) !== 0) {
        drawChalkStar(r, cxCell - rect.width * 0.24, cyCell - rect.height * 0.24, Math.max(6, rect.width * 0.13));
      }

      if (ds.hintCell === i) {
        r.rect(rect.x + 3, rect.y + 3, rect.width - 6, rect.height - 6, PALETTE.hintAmber, STROKE_FOCUS);
      }

      if (ds.bumpCell === i && ds.bumpTimer > 0) {
        r.rect(rect.x + 2, rect.y + 2, rect.width - 4, rect.height - 4, PALETTE.bumpRed, ROUND_6);
      }

      if (ds.rippleCell === i && ds.rippleTimer > 0 && !r.reducedMotion) {
        const t = 1 - ds.rippleTimer / 0.28;
        r.circle(cxCell, cyCell, rect.width * (0.15 + 0.32 * t), PALETTE.ripple, STROKE_RING);
      }

      if (ds.focusedCell === i && ds.focusedBtn === null) {
        r.rect(rect.x + 2, rect.y + 2, rect.width - 4, rect.height - 4, PALETTE.brassBright, STROKE_FOCUS);
      }
    }

    const wallT = Math.max(5, Math.round(layout.cellSize * 0.1));
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID - 1; x++) {
        if (vault.vWalls[y][x] !== '#') continue;
        const known = (ds.knownWallsLo & (1 << vWallBit(x, y))) !== 0;
        if (!lit && !known) continue;
        const left = layout.cellRects[y * GRID + x];
        const wx = left.x + left.width - wallT / 2;
        const wy = left.y + 2;
        const wh = left.height - 4;
        r.rect(wx, wy, wallT, wh, lit ? PALETTE.wallLit : GHOST_WALL, ROUND_2);
        r.rect(wx + 1.5, wy + 1, wallT - 3, wh - 2, lit ? PALETTE.wallCap : PALETTE.wallKnown, ROUND_2);
      }
    }
    for (let y = 0; y < GRID - 1; y++) {
      for (let x = 0; x < GRID; x++) {
        if (vault.hWalls[y][x] !== '#') continue;
        const known = (ds.knownWallsHi & (1 << (hWallBit(x, y) - WALL_COUNT))) !== 0;
        if (!lit && !known) continue;
        const top = layout.cellRects[y * GRID + x];
        const wx = top.x + 2;
        const wy = top.y + top.height - wallT / 2;
        const ww = top.width - 4;
        r.rect(wx, wy, ww, wallT, lit ? PALETTE.wallLit : GHOST_WALL, ROUND_2);
        r.rect(wx + 1, wy + 1.5, ww - 2, wallT - 3, lit ? PALETTE.wallCap : PALETTE.wallKnown, ROUND_2);
      }
    }

    const pRect = layout.cellRects[ds.pos];
    drawPawn(r, pRect.x + pRect.width / 2, pRect.y + pRect.height / 2, pRect.width * 0.27);
  } else {
    drawOverlay3D(r, ds);
  }

  drawSideBadge(r, ds);
  drawButtons(r, ds);
}
