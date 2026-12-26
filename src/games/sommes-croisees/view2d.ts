import { hex, withAlpha } from '../../gl/color';
import { drawButton, drawUndo, faceOf, inkOf } from '../../gl/ivory';
import type { RectOptions, Renderer, TextOptions } from '../../gl/types';
import { bit } from '../../grids/logic';
import { type ControlId, DIGIT_CONTROLS, type Layout } from './layout';
import { type CrossHint, type CrossPuzzle, isRunSatisfied, type RunFault } from './rules';
import { texts } from './texts';

export const PALETTE = {
  deskDay: hex(0x6e543a),
  deskEvening: hex(0x28211b),
  blotterDay: hex(0x4b5c54),
  blotterEvening: hex(0x26312d),
  frameDay: hex(0x8a6b48),
  frameEvening: hex(0x4a3b2c),
  basalt: hex(0x2c241e),
  basaltAlt: hex(0x372d26),
  brass: hex(0xc8a256),
  brassDark: hex(0x8a6a2a),
  brassBright: hex(0xefd07a),
  ivory: hex(0xf2e8d4),
  ivoryAlt: hex(0xe7dbc2),
  ivoryEvening: hex(0xe2d6be),
  ink: hex(0x241910),
  clueInk: hex(0xf8f1e2),
  noteInk: hex(0x4d3f31),
  selectedFill: hex(0xf8ecc0),
  runFill: hex(0xe5e9c8),
  runClueFill: hex(0x4e4326),
  faultFill: hex(0x9e2a20),
  faultInk: hex(0xfff6e8),
  doneRim: hex(0x4e8c54),
  hintRim: hex(0x2299ad),
  cursorGold: hex(0xf0c95a),
  shadow: withAlpha(hex(0x160f09), 0.34),
};

const BOLD: TextOptions = { weight: 'bold' };
const LABEL: TextOptions = { weight: 'label' };
const R2: RectOptions = { radius: 2 };
const R4: RectOptions = { radius: 4 };
const R8: RectOptions = { radius: 8 };
const S2_R3: RectOptions = { radius: 3, stroke: 2 };
const S3_R4: RectOptions = { radius: 4, stroke: 3 };
const S4_R5: RectOptions = { radius: 5, stroke: 4 };
const DIGIT_LABELS: readonly string[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export interface DrawState {
  layout: Layout;
  puzzle: CrossPuzzle;
  values: Int8Array;
  without: Uint16Array;
  selectedCell: number;
  selectedRun: number;
  noteMode: boolean;
  canUndo: boolean;
  canHint: boolean;
  hint: CrossHint | null;
  fault: RunFault | null;
  focusedBtn: ControlId | null;
  pressedBtn: ControlId | null;
  winShimmer: number;
  time: number;
  /** Projected 3D cell centers when overlaid on the 3D scene. */
  projected: Float32Array;
}

function minFont(wanted: number, pixels: number): number {
  return Math.max(wanted, 12.2 / pixels);
}

function isCellInRun(puzzle: CrossPuzzle, runId: number, cell: number): boolean {
  if (runId < 0 || runId >= puzzle.runs.length) return false;
  const cells = puzzle.runs[runId].cells;
  for (let i = 0; i < cells.length; i++) {
    if (cells[i] === cell) return true;
  }
  return false;
}

function isCellInFault(fault: RunFault | null, cell: number): boolean {
  if (!fault) return false;
  if (fault.clueCell === cell) return true;
  for (let i = 0; i < fault.cells.length; i++) {
    if (fault.cells[i] === cell) return true;
  }
  return false;
}

function isClueInHint(hint: CrossHint | null, cell: number): boolean {
  if (!hint) return false;
  for (let i = 0; i < hint.clueCells.length; i++) {
    if (hint.clueCells[i] === cell) return true;
  }
  return false;
}

function drawClueSplit(
  r: Renderer,
  x: number,
  y: number,
  s: number,
  downVal: number,
  acrossVal: number,
  highlighted: boolean,
  completed: boolean,
  faulted: boolean,
  pixels: number,
): void {
  const fill = faulted ? PALETTE.faultFill : highlighted ? PALETTE.runClueFill : PALETTE.basalt;
  r.rect(x + 1, y + 1, s - 2, s - 2, fill, R4);
  if (completed && !faulted) {
    r.rect(x + 2, y + 2, s - 4, s - 4, PALETTE.brass, S2_R3);
  }
  // Subtle diagonal brass divider from top-left to bottom-right
  r.line(x + 4, y + 4, x + s - 4, y + s - 4, Math.max(1.5, s * 0.032), completed ? PALETTE.brassBright : PALETTE.brass);
  const fSize = minFont(Math.min(18, s * 0.28), pixels);
  if (downVal > 0) {
    r.text(String(downVal), x + s * 0.28, y + s * 0.72, fSize, PALETTE.clueInk, BOLD);
  }
  if (acrossVal > 0) {
    r.text(String(acrossVal), x + s * 0.72, y + s * 0.28, fSize, PALETTE.clueInk, BOLD);
  }
}

function drawControls(r: Renderer, s: DrawState, pixels: number): void {
  const { layout, noteMode, canUndo, canHint, focusedBtn, pressedBtn } = s;
  const digitSize = minFont(layout.buttons.d1.height >= 64 ? 22 : 18, pixels);
  const actionSize = minFont(layout.buttons.erase.width < 90 ? 12.5 : 14.5, pixels);
  const radius = 12;

  for (let i = 0; i < 9; i++) {
    const id = DIGIT_CONTROLS[i];
    const box = layout.buttons[id];
    const look = noteMode ? 'ready' : 'ready';
    const y = drawButton(r, box, look, pressedBtn === id, focusedBtn === id, radius);
    r.text(DIGIT_LABELS[i], box.x + box.width / 2, y, digitSize, inkOf(r.theme, look), BOLD);
  }

  // Pencil mode toggle
  const noteBox = layout.buttons.note;
  const noteLook = noteMode ? 'strong' : 'ready';
  const ny = drawButton(r, noteBox, noteLook, pressedBtn === 'note', focusedBtn === 'note', radius);
  const noteCompact = noteBox.width * pixels < 92;
  const noteText = noteCompact ? '✎' : texts.buttons.pencil;
  r.text(noteText, noteBox.x + noteBox.width / 2, ny, minFont(noteCompact ? 18 : 13.5, pixels), faceOf(r.theme, noteLook).ink, BOLD);

  // Erase button
  const eraseBox = layout.buttons.erase;
  const ey = drawButton(r, eraseBox, 'ready', pressedBtn === 'erase', focusedBtn === 'erase', radius);
  const eraseCompact = eraseBox.width * pixels < 68;
  r.text(eraseCompact ? '×' : texts.buttons.erase, eraseBox.x + eraseBox.width / 2, ey, eraseCompact ? minFont(20, pixels) : actionSize, inkOf(r.theme, 'ready'), BOLD);

  // Mandatory shared Undo button (src/gl/ivory.ts)
  const undoBox = layout.buttons.undo;
  drawUndo(
    r,
    undoBox,
    canUndo ? 'ready' : 'flat',
    pressedBtn === 'undo',
    focusedBtn === 'undo',
    actionSize,
    radius,
    undoBox.width * pixels < 76 ? '' : undefined,
  );

  // Hint button
  const hintBox = layout.buttons.hint;
  const hintLook = canHint ? 'ready' : 'flat';
  const hy = drawButton(r, hintBox, hintLook, pressedBtn === 'hint', focusedBtn === 'hint', radius);
  const hintCompact = hintBox.width * pixels < 68;
  r.text(hintCompact ? '?' : texts.buttons.hint, hintBox.x + hintBox.width / 2, hy, hintCompact ? minFont(18, pixels) : actionSize, inkOf(r.theme, hintLook), BOLD);
}

function drawBoard2D(r: Renderer, s: DrawState, pixels: number): void {
  const { layout, puzzle, values, without, selectedCell, selectedRun, fault, hint, winShimmer } = s;
  const dark = r.theme.dark;
  r.clear(dark ? PALETTE.deskEvening : PALETTE.deskDay);

  // Soft shadow and bevelled wood/brass frame
  const f = layout.boardFrame;
  r.rect(f.x + 2, f.y + 5, f.width, f.height, PALETTE.shadow, R8);
  r.rect(f.x, f.y, f.width, f.height, dark ? PALETTE.frameEvening : PALETTE.frameDay, R8);
  r.rect(f.x + 3, f.y + 3, f.width - 6, f.height - 6, PALETTE.brass, R8);

  const b = layout.boardRect;
  r.rect(b.x - 2, b.y - 2, b.width + 4, b.height + 4, PALETTE.basalt, R4);

  const n = puzzle.size;
  const cs = layout.cellSize;
  const digitSize = minFont(Math.min(28, cs * 0.44), pixels);
  const noteSize = minFont(Math.min(13, cs * 0.19), pixels);

  for (let i = 0; i < n * n; i++) {
    const rect = layout.cellRects[i];
    const x = rect.x;
    const y = rect.y;

    if (puzzle.given[i] === 1) {
      const dc = puzzle.downClue[i];
      const ac = puzzle.acrossClue[i];
      if (dc === 0 && ac === 0) {
        r.rect(x + 1, y + 1, cs - 2, cs - 2, PALETTE.basaltAlt, R4);
        continue;
      }
      const dRunId = dc > 0 ? puzzle.downRunOf[i + n] : -1;
      const aRunId = ac > 0 ? puzzle.acrossRunOf[i + 1] : -1;
      const activeClue =
        (selectedRun >= 0 && (selectedRun === dRunId || selectedRun === aRunId)) ||
        isClueInHint(hint, i);
      const doneClue =
        (dRunId >= 0 && isRunSatisfied(puzzle.runs[dRunId], values)) ||
        (aRunId >= 0 && isRunSatisfied(puzzle.runs[aRunId], values));
      const faultClue = fault !== null && fault.clueCell === i;
      drawClueSplit(r, x, y, cs, dc, ac, activeClue, doneClue, faultClue, pixels);
      continue;
    }

    const isSelected = i === selectedCell;
    const inRun = isCellInRun(puzzle, selectedRun, i);
    const inFault = isCellInFault(fault, i);
    const isHint = hint !== null && hint.cell === i;
    const wellColor = inFault
      ? PALETTE.faultFill
      : isSelected
        ? PALETTE.selectedFill
        : inRun
          ? PALETTE.runFill
          : dark
            ? PALETTE.ivoryEvening
            : PALETTE.ivory;

    r.rect(x + 1, y + 1, cs - 2, cs - 2, wellColor, R4);
    if (winShimmer > 0) {
      r.rect(x + 2, y + 2, cs - 4, cs - 4, PALETTE.brassBright, S2_R3);
    } else if (isSelected) {
      r.rect(x + 1.5, y + 1.5, cs - 3, cs - 3, PALETTE.cursorGold, S3_R4);
    } else if (isHint) {
      r.rect(x + 1.5, y + 1.5, cs - 3, cs - 3, PALETTE.hintRim, S4_R5);
    }

    const v = values[i];
    if (v >= 0) {
      r.text(
        String(v + 1),
        x + cs / 2,
        y + cs / 2 + 1,
        digitSize,
        inFault ? PALETTE.faultInk : PALETTE.ink,
        LABEL,
      );
    } else if (without[i] !== 0) {
      const m = without[i];
      for (let d = 0; d < 9; d++) {
        if ((m & bit(d)) === 0) continue;
        const col = d % 3;
        const row = (d - col) / 3;
        r.text(
          String(d + 1),
          x + cs * (0.22 + col * 0.28),
          y + cs * (0.22 + row * 0.28),
          noteSize,
          PALETTE.noteInk,
          BOLD,
        );
      }
    }
  }
}

function drawOverlay3D(r: Renderer, s: DrawState, pixels: number): void {
  const { puzzle, values, without, projected } = s;
  const n = puzzle.size;
  const total = n * n;
  // projected stores 4 floats per cell: cx, cy, unitSize, valid(1|0)
  for (let i = 0; i < total; i++) {
    const base = i * 4;
    if (projected[base + 3] < 0.5) continue;
    const cx = projected[base];
    const cy = projected[base + 1];
    const unit = projected[base + 2];

    if (puzzle.given[i] === 1) {
      const dc = puzzle.downClue[i];
      const ac = puzzle.acrossClue[i];
      if (dc === 0 && ac === 0) continue;
      const fSize = minFont(Math.min(18, unit * 0.27), pixels);
      if (dc > 0) {
        r.text(String(dc), cx - unit * 0.23, cy + unit * 0.23, fSize, PALETTE.clueInk, BOLD);
      }
      if (ac > 0) {
        r.text(String(ac), cx + unit * 0.23, cy - unit * 0.23, fSize, PALETTE.clueInk, BOLD);
      }
      continue;
    }

    const v = values[i];
    if (v >= 0) {
      const dSize = minFont(Math.min(28, unit * 0.44), pixels);
      r.text(String(v + 1), cx, cy, dSize, PALETTE.ink, LABEL);
    } else if (without[i] !== 0) {
      const noteSize = minFont(Math.min(12.5, unit * 0.18), pixels);
      const m = without[i];
      for (let d = 0; d < 9; d++) {
        if ((m & bit(d)) === 0) continue;
        const col = d % 3;
        const row = (d - col) / 3;
        r.text(
          String(d + 1),
          cx + (col - 1) * unit * 0.26,
          cy + (row - 1) * unit * 0.26,
          noteSize,
          PALETTE.noteInk,
          BOLD,
        );
      }
    }
  }
}

export function drawView2D(r: Renderer, state: DrawState, isFlat: boolean): void {
  const pixels = r.pixels ?? 1;
  if (isFlat) {
    drawBoard2D(r, state, pixels);
  } else {
    drawOverlay3D(r, state, pixels);
  }
  drawControls(r, state, pixels);
  void R2;
}
