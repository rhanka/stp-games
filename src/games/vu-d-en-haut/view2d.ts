import { hex, withAlpha } from '../../gl/color';
import { type ButtonLook, drawButton, drawUndo, EDGE, faceOf, inkOf } from '../../gl/ivory';
import type { Color, RectOptions, Renderer, TextOptions } from '../../gl/types';
import type { BlueprintId, ControlId, Layout } from './layout';
import {
  floatingMask,
  hasBlock,
  type HintAction,
  N,
  offendingMask,
  popCount,
  type Projections,
  type StageDef,
  type ToolMode,
  topFilledY,
  vBit,
} from './rules';
import { texts } from './texts';

export const PALETTE = {
  atelierDay: hex(0xddd4c2),
  atelierEvening: hex(0x1f2833),
  matDay: hex(0xcfc4ae),
  matEvening: hex(0x283340),
  plinthDay: hex(0x3a4959),
  plinthEvening: hex(0x2b3847),
  plinthEdge: hex(0x202b36),
  paperDay: hex(0xf6f0e2),
  paperEvening: hex(0x2f3b49),
  paperBorderDay: hex(0x8e7242),
  paperBorderEvening: hex(0xc6a054),
  inkDay: hex(0x1f2a36),
  inkEvening: hex(0xf1eadb),
  stoneLight: hex(0xe3d8c3),
  stoneMid: hex(0xd4c6ad),
  stoneDark: hex(0xbcae93),
  stoneEdge: hex(0x7a6d59),
  brass: hex(0xc8a256),
  brassBright: hex(0xe6c36d),
  brassDark: hex(0x876729),
  slate: hex(0x364a5e),
  slateMatchedDay: hex(0x2f4356),
  slateMatchedEvening: hex(0x88a9c4),
  fault: hex(0xc03b2b),
  faultFill: withAlpha(hex(0xc03b2b), 0.28),
  faultStroke: hex(0xd94c38),
  amber: hex(0xd98a1f),
  amberFill: withAlpha(hex(0xd98a1f), 0.34),
  cyan: hex(0x25a6b8),
  cyanGhost: withAlpha(hex(0x25a6b8), 0.42),
  gridLineDay: withAlpha(hex(0x2c3e50), 0.22),
  gridLineEvening: withAlpha(hex(0xe8e0cf), 0.22),
  shadow: withAlpha(hex(0x101820), 0.32),
  okGreenDay: hex(0x256936),
  okGreenEvening: hex(0x7fd191),
  focusHalo: hex(0x1b242d),
  focusLine: hex(0xfff6e0),
} as const;

export const STONE_TONES: readonly Color[] = [PALETTE.stoneDark, PALETTE.stoneMid, PALETTE.stoneLight];

// Hoisted option constants so frames allocate zero objects.
const R10: RectOptions = { radius: 10 };
const R8: RectOptions = { radius: 8 };
const R6: RectOptions = { radius: 6 };
const R4: RectOptions = { radius: 4 };
const R2: RectOptions = { radius: 2 };
const BORDER2: RectOptions = { radius: 8, stroke: 2 };
const SWITCH_R: RectOptions = { radius: 10 };
const SWITCH_RING: RectOptions = { radius: 10, stroke: 2 };
const PILL_R: RectOptions = { radius: 8 };
const PILL_RING: RectOptions = { radius: 8, stroke: 2 };
const FOCUS_HALO: RectOptions = { radius: 12, stroke: 5 };
const FOCUS_LINE: RectOptions = { radius: 10, stroke: 2 };
const BORDER_OK: RectOptions = { radius: 8, stroke: 2.5 };
const CELL_STROKE: RectOptions = { radius: 3, stroke: 1.5 };
const CELL_STROKE_DASH: RectOptions = { radius: 3, stroke: 2 };
const CURSOR_HALO: RectOptions = { radius: 6, stroke: 4.5 };
const CURSOR_LINE: RectOptions = { radius: 5, stroke: 2 };
const FAULT_RIM: RectOptions = { radius: 5, stroke: 3 };
const TEXT_LABEL_CENTER: TextOptions = { align: 'center', baseline: 'middle', weight: 'label' };
const TEXT_BOLD_CENTER: TextOptions = { align: 'center', baseline: 'middle', weight: 'bold' };
const COUNT_STAMPS: readonly string[] = ['0', '1', '2', '3'];

const fs = (r: Renderer, wanted: number): number => Math.max(wanted, 12.2 / (r.pixels ?? 1));

export interface DrawState {
  layout: Layout;
  stage: StageDef;
  mask: number;
  proj: Projections;
  tool: ToolMode;
  layer: number;
  canUndo: boolean;
  canHint: boolean;
  hint: HintAction | null;
  focusedBtn: ControlId | null;
  focusedCell: { x: number; z: number } | null;
  pressed: ControlId | null;
  budgetText: string;
  screenOk: { top: boolean; front: boolean; side: boolean };
  winSweep: number;
  time: number;
}

function drawBlueprint(
  r: Renderer,
  id: BlueprintId,
  box: { x: number; y: number; width: number; height: number },
  grid: { x: number; y: number; width: number; height: number },
  title: string,
  targetMask: number,
  targetCounts: readonly number[],
  curMask: number,
  curCounts: readonly number[],
  matched: boolean,
  pixels = 1,
  upright = false,
): void {
  const dark = r.theme.dark;
  const paper = dark ? PALETTE.paperEvening : PALETTE.paperDay;
  const ink = dark ? PALETTE.inkEvening : PALETTE.inkDay;
  const border = matched
    ? (dark ? PALETTE.okGreenEvening : PALETTE.okGreenDay)
    : (dark ? PALETTE.paperBorderEvening : PALETTE.paperBorderDay);
  const okColor = dark ? PALETTE.okGreenEvening : PALETTE.okGreenDay;
  const matchFill = dark ? PALETTE.slateMatchedEvening : PALETTE.slateMatchedDay;

  r.rect(box.x, box.y + 2, box.width, box.height, PALETTE.shadow, R8);
  r.rect(box.x, box.y, box.width, box.height, paper, R8);
  r.rect(box.x, box.y, box.width, box.height, border, matched ? BORDER_OK : BORDER2);

  const titleY = box.y + (box.height < 52 ? 7.5 : box.height < 64 ? 9 : 10.5);
  // Upright: the title is 12 CSS px at least, like the words of the buttons.
  const labelSize = Math.max(Math.min(13, fs(r, 12) * 0.72 + 3.2), upright ? 12.2 / pixels : 0);
  r.text(title, box.x + box.width / 2, titleY, labelSize, ink, TEXT_LABEL_CENTER);
  if (matched) {
    const cx = box.x + box.width - 11;
    const cy = box.y + (box.height < 52 ? 7 : box.height < 64 ? 9 : 10);
    r.line(cx - 4, cy, cx - 1, cy + 3, 2, okColor);
    r.line(cx - 1, cy + 3, cx + 4, cy - 3, 2, okColor);
  }

  const cs = grid.width / N;
  const pad = 1.5;
  // Upright: the counts are 12 CSS px at least where the cell allows it (the layout grows the plans until it does).
  const stampBase = Math.max(10, Math.min(cs - 2, 13));
  const stampSize = upright ? Math.min(Math.max(stampBase, 12.2 / pixels), Math.max(stampBase, cs - 2)) : stampBase;
  for (let row = 0; row < N; row++) {
    // Top screen: row = z (0..2). Front/Side screens: row = 2 - y (top row is y = 2).
    // Side screen faces +x so left-to-right shows z = 2..0, matching the 3D wall and side camera.
    const dataRow = id === 'top' ? row : N - 1 - row;
    for (let col = 0; col < N; col++) {
      const dataCol = id === 'side' ? N - 1 - col : col;
      const i = dataRow * N + dataCol;
      const expect = ((targetMask >> i) & 1) === 1;
      const have = ((curMask >> i) & 1) === 1;
      const stamp = targetCounts[i];
      const count = curCounts[i];
      const countBad = stamp >= 0 && count !== stamp;
      const x = grid.x + col * cs + pad;
      const y = grid.y + row * cs + pad;
      const sz = cs - pad * 2;

      if (expect && have && !countBad) {
        r.rect(x, y, sz, sz, matchFill, R2);
      } else if ((!expect && have) || (expect && have && countBad && count > stamp)) {
        r.rect(x, y, sz, sz, PALETTE.faultFill, R2);
        r.rect(x, y, sz, sz, PALETTE.faultStroke, CELL_STROKE);
        r.line(x + 2, y + 2, x + sz - 2, y + sz - 2, 1.8, PALETTE.faultStroke);
      } else if (expect && !have) {
        r.rect(x, y, sz, sz, PALETTE.brass, CELL_STROKE_DASH);
      } else if (expect && have && countBad && count < stamp) {
        r.rect(x, y, sz, sz, PALETTE.amberFill, R2);
        r.rect(x, y, sz, sz, PALETTE.amber, CELL_STROKE_DASH);
      } else {
        r.rect(x, y, sz, sz, dark ? PALETTE.gridLineEvening : PALETTE.gridLineDay, CELL_STROKE);
      }

      if (stamp >= 1 && stamp <= 3) {
        const textCol = expect && have && !countBad
          ? (dark ? PALETTE.inkDay : PALETTE.paperDay)
          : ink;
        r.text(COUNT_STAMPS[stamp], x + sz / 2, y + sz / 2, stampSize, textCol, TEXT_BOLD_CENTER);
      }
    }
  }
}

function drawBudgetBadge(r: Renderer, state: DrawState): void {
  const { stage, mask, budgetText } = state;
  const { budgetRect } = state.layout;
  const dark = r.theme.dark;
  const placed = popCount(mask);
  const exact = placed === stage.budget;
  const over = placed > stage.budget;
  const bg = dark ? PALETTE.paperEvening : PALETTE.paperDay;
  const border = over
    ? PALETTE.fault
    : exact
      ? (dark ? PALETTE.okGreenEvening : PALETTE.okGreenDay)
      : (dark ? PALETTE.paperBorderEvening : PALETTE.paperBorderDay);
  const ink = over ? PALETTE.fault : (dark ? PALETTE.inkEvening : PALETTE.inkDay);

  r.rect(budgetRect.x, budgetRect.y + 2, budgetRect.width, budgetRect.height, PALETTE.shadow, R8);
  r.rect(budgetRect.x, budgetRect.y, budgetRect.width, budgetRect.height, bg, R8);
  r.rect(budgetRect.x, budgetRect.y, budgetRect.width, budgetRect.height, border, BORDER2);

  const sz = Math.min(18, fs(r, 14));
  r.text(budgetText, budgetRect.x + budgetRect.width / 2, budgetRect.y + budgetRect.height / 2, sz, ink, TEXT_LABEL_CENTER);
}

function drawControls(r: Renderer, state: DrawState, showLayers: boolean): void {
  const { layout, tool, canUndo, canHint, hint, focusedBtn, pressed, stage, layer } = state;
  const compact = layout.buttons.undo.width < 100;
  // Upright: 12 CSS px at least, with the same floor as the rest (`fs`), turned into units with the pixels of the shape.
  const labelSz = layout.upright ? fs(r, 12 / layout.pixels) : Math.min(compact ? 13 : 14, fs(r, compact ? 12 : 13));
  const smallSz = layout.upright ? fs(r, 12 / layout.pixels) : Math.min(13, fs(r, 12));

  const placeLook: ButtonLook = tool === 'place' ? 'strong' : 'ready';
  const removeLook: ButtonLook = tool === 'remove' ? 'strong' : 'ready';
  const undoLook: ButtonLook = canUndo ? 'ready' : 'flat';
  const hintLook: ButtonLook = hint !== null ? 'strong' : canHint ? 'ready' : 'flat';

  if (layout.upright) {
    // Place / Remove as one switch: a track, and the chosen half standing out as a pill.
    const place = layout.buttons.place;
    const remove = layout.buttons.remove;
    const track = faceOf(r.theme, 'ready');
    const strong = faceOf(r.theme, 'strong');
    // Same line as the other buttons of the row: the face starts at the box, its edge below it, as in drawButton.
    const tall = place.height - EDGE;
    const top = place.y;
    const width = remove.x + remove.width - place.x;
    r.rect(place.x, place.y + EDGE, width, tall, track.edge, SWITCH_R);
    r.rect(place.x, top, width, tall, track.face, SWITCH_R);
    r.rect(place.x, top, width, tall, track.ring, SWITCH_RING);
    const active = tool === 'place' ? place : remove;
    // A hair of inset only: with 3 units the word had barely a pixel beside its pill on a narrow phone.
    // The words are fitted below with 4 CSS px to spare inside the pill, inset included.
    const pillInset = 0.5;
    r.rect(active.x + pillInset, top + 3, active.width - 2 * pillInset, tall - 6, strong.face, PILL_R);
    r.rect(active.x + pillInset, top + 3, active.width - 2 * pillInset, tall - 6, strong.ring, PILL_RING);
    if (pressed === 'place' || pressed === 'remove') {
      const half = pressed === 'place' ? place : remove;
      const face = pressed === tool ? strong : track;
      r.rect(half.x + 1, top + 1, half.width - 2, tall - 2, face.wash, SWITCH_R);
    }
    if (focusedBtn === 'place' || focusedBtn === 'remove') {
      const half = focusedBtn === 'place' ? place : remove;
      r.rect(half.x, half.y, half.width, half.height, PALETTE.focusHalo, FOCUS_HALO);
      r.rect(half.x + 1.5, half.y + 1.5, half.width - 3, half.height - 3, PALETTE.focusLine, FOCUS_LINE);
    }
    const midY = top + tall / 2;
    const fitSz = (text: string, w: number) => labelSz * Math.min(1, (w - 8 / layout.pixels - 2 * pillInset) / Math.max(1, r.measureText(text, labelSz, TEXT_BOLD_CENTER)));
    r.text(texts.buttons.place, place.x + place.width / 2, midY, fitSz(texts.buttons.place, place.width), tool === 'place' ? strong.ink : track.ink, TEXT_BOLD_CENTER);
    r.text(texts.buttons.remove, remove.x + remove.width / 2, midY, fitSz(texts.buttons.remove, remove.width), tool === 'remove' ? strong.ink : track.ink, TEXT_BOLD_CENTER);
  } else {
    const py = drawButton(r, layout.buttons.place, placeLook, pressed === 'place', focusedBtn === 'place', 12);
    r.text(texts.buttons.place, layout.buttons.place.x + layout.buttons.place.width / 2, py, labelSz, inkOf(r.theme, placeLook), TEXT_BOLD_CENTER);

    const ry = drawButton(r, layout.buttons.remove, removeLook, pressed === 'remove', focusedBtn === 'remove', 12);
    r.text(texts.buttons.remove, layout.buttons.remove.x + layout.buttons.remove.width / 2, ry, labelSz, inkOf(r.theme, removeLook), TEXT_BOLD_CENTER);
  }

  // One row, one line: a flat button of the upright row is drawn on the same top and height as its neighbours.
  const aligned = (box: Layout['buttons']['undo'], look: ButtonLook) =>
    layout.upright && look === 'flat' ? { ...box, y: box.y - EDGE, height: box.height + EDGE } : box;
  const undoBox = aligned(layout.buttons.undo, undoLook);
  let undoSize = labelSz;
  if (layout.upright) {
    const need = (12 / 14) * labelSz + (7 / 14) * labelSz + r.measureText(texts.buttons.undo, labelSz, TEXT_BOLD_CENTER);
    undoSize = labelSz * Math.min(1, (undoBox.width - 8 / layout.pixels) / need);
  }
  drawUndo(r, undoBox, undoLook, pressed === 'undo', focusedBtn === 'undo', undoSize, 12, layout.upright ? texts.buttons.undo : undefined);

  const hintBox = aligned(layout.buttons.hint, hintLook);
  const hy = drawButton(r, hintBox, hintLook, pressed === 'hint', focusedBtn === 'hint', 12);
  r.text(texts.buttons.hint, layout.buttons.hint.x + layout.buttons.hint.width / 2, hy, labelSz, inkOf(r.theme, hintLook), TEXT_BOLD_CENTER);

  const cy = drawButton(r, aligned(layout.buttons.clear, canUndo ? 'ready' : 'flat'), canUndo ? 'ready' : 'flat', pressed === 'clear', focusedBtn === 'clear', 12);
  r.text(texts.buttons.clear, layout.buttons.clear.x + layout.buttons.clear.width / 2, cy, labelSz, inkOf(r.theme, canUndo ? 'ready' : 'flat'), TEXT_BOLD_CENTER);

  if (showLayers && stage.overhangs) {
    const ids: readonly ControlId[] = ['layer0', 'layer1', 'layer2'];
    for (let y = 0; y < N; y++) {
      const id = ids[y];
      const box = layout.buttons[id];
      const look: ButtonLook = layer === y ? 'strong' : 'ready';
      const ly = drawButton(r, box, look, pressed === id, focusedBtn === id, 10);
      r.text(texts.layerLabel(y), box.x + box.width / 2, ly, smallSz, inkOf(r.theme, look), TEXT_BOLD_CENTER);
    }
  }
}

function drawPlinth2d(r: Renderer, state: DrawState): void {
  const { layout, stage, mask, layer, hint, focusedCell } = state;
  const dark = r.theme.dark;
  const plinth = dark ? PALETTE.plinthEvening : PALETTE.plinthDay;
  const badMask = offendingMask(stage, mask);
  const floatMask = floatingMask(mask);

  // Outer carved drafting mat & stepped plinth base
  r.rect(layout.stageRect.x, layout.stageRect.y, layout.stageRect.width, layout.stageRect.height, dark ? PALETTE.matEvening : PALETTE.matDay, R10);
  r.rect(layout.boardRect.x - 10, layout.boardRect.y - 6, layout.boardRect.width + 20, layout.boardRect.height + 20, PALETTE.shadow, R10);
  r.rect(layout.boardRect.x - 8, layout.boardRect.y - 8, layout.boardRect.width + 16, layout.boardRect.height + 16, PALETTE.plinthEdge, R10);
  r.rect(layout.boardRect.x - 4, layout.boardRect.y - 4, layout.boardRect.width + 8, layout.boardRect.height + 8, plinth, R8);

  const cs = layout.cellSize;
  const pad = 4;
  for (let z = 0; z < N; z++) {
    for (let x = 0; x < N; x++) {
      const idx = z * N + x;
      const cell = layout.cellRects[idx];
      const expectTop = ((stage.top >> idx) & 1) === 1;
      const colTopY = topFilledY(mask, x, z);

      // Base slate square + Top target inlay
      r.rect(cell.x + 2, cell.y + 2, cs - 4, cs - 4, dark ? PALETTE.gridLineEvening : PALETTE.gridLineDay, R6);
      if (expectTop && colTopY < 0) {
        r.rect(cell.x + 5, cell.y + 5, cs - 10, cs - 10, PALETTE.brass, CELL_STROKE_DASH);
      } else if (!expectTop && colTopY >= 0) {
        r.rect(cell.x + 5, cell.y + 5, cs - 10, cs - 10, PALETTE.faultFill, R4);
      }

      if (!stage.overhangs) {
        // Grounded column stack visualization (shows exact height bevels + count badge)
        if (colTopY >= 0) {
          const inset = Math.max(0, (2 - colTopY) * 2.5);
          const bx = cell.x + pad + inset;
          const by = cell.y + pad + inset;
          const bw = cs - (pad + inset) * 2;
          const bh = cs - (pad + inset) * 2;
          r.rect(bx + 1, by + 3, bw, bh, PALETTE.stoneEdge, R6);
          r.rect(bx, by, bw, bh, STONE_TONES[colTopY], R6);
          r.rect(bx + 4, by + 4, bw - 8, bh - 8, PALETTE.stoneEdge, CELL_STROKE);
          r.text(COUNT_STAMPS[colTopY + 1], cell.x + cs / 2, cell.y + cs / 2, Math.min(20, fs(r, 18)), PALETTE.inkDay, TEXT_LABEL_CENTER);
        }
        // Highlight any bad block in this column
        for (let y = 0; y < N; y++) {
          if ((badMask & vBit(x, y, z)) !== 0) {
            r.rect(cell.x + 3, cell.y + 3, cs - 6, cs - 6, PALETTE.faultStroke, FAULT_RIM);
            break;
          }
        }
      } else {
        // Hard mode: active slice layer editor with faint shadow of lower layer
        const below = layer > 0 && hasBlock(mask, x, layer - 1, z);
        const present = hasBlock(mask, x, layer, z);
        if (below && !present) {
          r.rect(cell.x + 8, cell.y + 8, cs - 16, cs - 16, withAlpha(PALETTE.stoneDark, 0.35), R4);
        }
        if (present) {
          const bx = cell.x + pad;
          const by = cell.y + pad;
          const bw = cs - pad * 2;
          const bh = cs - pad * 2;
          r.rect(bx + 1, by + 3, bw, bh, PALETTE.stoneEdge, R6);
          r.rect(bx, by, bw, bh, STONE_TONES[layer], R6);
          r.rect(bx + 4, by + 4, bw - 8, bh - 8, PALETTE.stoneEdge, CELL_STROKE);
          r.text(COUNT_STAMPS[layer + 1], cell.x + cs / 2, cell.y + cs / 2, Math.min(18, fs(r, 16)), PALETTE.inkDay, TEXT_LABEL_CENTER);
          if ((badMask & vBit(x, layer, z)) !== 0) {
            r.rect(cell.x + 3, cell.y + 3, cs - 6, cs - 6, PALETTE.faultStroke, FAULT_RIM);
          } else if ((floatMask & vBit(x, layer, z)) !== 0) {
            r.rect(cell.x + 3, cell.y + 3, cs - 6, cs - 6, PALETTE.amber, FAULT_RIM);
          }
        }
      }

      // Hint marker
      if (hint && hint.kind !== 'none' && hint.x === x && hint.z === z && (!stage.overhangs || hint.y === layer)) {
        const col = hint.kind === 'add' ? PALETTE.cyan : PALETTE.amber;
        r.rect(cell.x + 4, cell.y + 4, cs - 8, cs - 8, hint.kind === 'add' ? PALETTE.cyanGhost : PALETTE.amberFill, R6);
        r.rect(cell.x + 4, cell.y + 4, cs - 8, cs - 8, col, FAULT_RIM);
      }

      // Keyboard cursor
      if (focusedCell && focusedCell.x === x && focusedCell.z === z) {
        r.rect(cell.x + 1, cell.y + 1, cs - 2, cs - 2, PALETTE.focusHalo, CURSOR_HALO);
        r.rect(cell.x + 2, cell.y + 2, cs - 4, cs - 4, PALETTE.focusLine, CURSOR_LINE);
      }
    }
  }
}

export function drawView2D(r: Renderer, state: DrawState, drawFlatBoard: boolean, showLayers = drawFlatBoard): void {
  if (drawFlatBoard) {
    r.clear(r.theme.dark ? PALETTE.atelierEvening : PALETTE.atelierDay);
    drawPlinth2d(r, state);
  }
  const { layout, stage, proj, screenOk } = state;
  drawBlueprint(
    r, 'top',
    layout.blueprints.top, layout.blueprintGrids.top,
    texts.screens.top,
    stage.top, stage.topCounts, proj.top, proj.topCounts, screenOk.top, layout.pixels, layout.upright,
  );
  drawBlueprint(
    r, 'front',
    layout.blueprints.front, layout.blueprintGrids.front,
    texts.screens.front,
    stage.front, stage.frontCounts, proj.front, proj.frontCounts, screenOk.front, layout.pixels, layout.upright,
  );
  drawBlueprint(
    r, 'side',
    layout.blueprints.side, layout.blueprintGrids.side,
    texts.screens.side,
    stage.right, stage.rightCounts, proj.right, proj.rightCounts, screenOk.side, layout.pixels, layout.upright,
  );
  drawBudgetBadge(r, state);
  drawControls(r, state, showLayers);
}
