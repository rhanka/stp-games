import type { GameShape, Rect } from '../../core/contract';
import { N } from './rules';

export const VIEW = { width: 360, height: 528 } as const;

export type ControlId = 'place' | 'remove' | 'undo' | 'hint' | 'clear' | 'layer0' | 'layer1' | 'layer2';
export type BlueprintId = 'top' | 'front' | 'side';

export const CONTROL_IDS: readonly ControlId[] = ['place', 'remove', 'undo', 'hint', 'clear'];

export interface Layout {
  readonly width: number;
  readonly height: number;
  readonly wide: boolean;
  /** The usable stage of a screen held upright (`meta.upright`): height and buttons follow the screen, not the box. */
  readonly upright: boolean;
  /** CSS pixels per unit of this layout (1 unless the shell gave an upright shape). */
  readonly pixels: number;
  readonly overLeft: number;
  readonly overRight: number;
  readonly stageRect: Rect;
  readonly field: readonly number[];
  readonly boardRect: Rect;
  readonly cellSize: number;
  readonly cellRects: readonly Rect[]; // length 9, indexed z * 3 + x
  readonly blueprints: Readonly<Record<BlueprintId, Rect>>;
  readonly blueprintGrids: Readonly<Record<BlueprintId, Rect>>;
  readonly budgetRect: Rect;
  readonly buttons: Readonly<Record<ControlId, Rect>>;
}

function inside(rect: Rect, x: number, y: number): boolean {
  return x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height;
}

function centerDistSq(rect: Rect, x: number, y: number): number {
  const dx = x - (rect.x + rect.width / 2);
  const dy = y - (rect.y + rect.height / 2);
  return dx * dx + dy * dy;
}

function makeBlueprintGrid(box: Rect): Rect {
  const pad = box.height >= 62
    ? Math.min(8, box.width * 0.1)
    : Math.min(6, box.width * 0.1, Math.max(2, box.height * 0.08));
  const headerH = box.height >= 62
    ? Math.max(16, Math.min(20, box.height * 0.24))
    : box.height >= 30
      ? Math.max(12, Math.min(16, box.height * 0.34))
      : Math.max(8, box.height * 0.38);
  const availW = Math.max(0, box.width - pad * 2);
  const availH = Math.max(0, box.height - headerH - pad);
  const size = Math.max(0, Math.floor(Math.min(availW, availH) / N) * N);
  return {
    x: box.x + Math.round((box.width - size) / 2),
    y: box.y + headerH + Math.round((availH - size) / 2),
    width: size,
    height: size,
  };
}

/**
 * `layers`: a stage with overhangs shows the layer buttons, so their row is reserved under the field. Without them the row
 * would be an empty band: the field takes it instead. The upright box layout does not use it.
 */
export function makeLayout(shape?: GameShape, layers = true): Layout {
  const width = shape?.width ?? VIEW.width;
  const height = shape?.height ?? VIEW.height;
  const wide = shape?.wide ?? false;
  const overLeft = shape?.over.left ?? 0;
  const overRight = shape?.over.right ?? 0;

  if (shape?.upright) {
    // The usable stage: plans on top, the sculpture or board in the middle, one row of buttons at the foot.
    // Button heights are CSS pixels turned into units with `pixels`, so they stay 48 to 56 px high (44 at the least on a
    // very short screen) whatever the phone; the layer row is reserved under the field only on a stage that shows it.
    const pixels = shape.pixels ?? 1;
    const pad = 12;
    const innerW = width - pad * 2;
    const btnCss = Math.max(44, Math.min(52, height * pixels * 0.22));
    const btnH = btnCss / pixels;
    const layersH = layers ? btnH : 0;
    const bottomPad = 10;
    const buttonsY = height - bottomPad - btnH;
    const layersY = buttonsY - 8 - layersH;
    const fieldBottom = layers ? layersY - 8 : buttonsY - 8;
    let planH = Math.max(40, Math.min(80, 56 / pixels));
    planH = Math.min(planH, Math.max(24, height * 0.24));
    let fieldY = 10 + planH + 10;
    if (fieldBottom - fieldY < 56) {
      planH = Math.max(24, planH - (56 - (fieldBottom - fieldY)));
      fieldY = 10 + planH + 10;
    }
    const stageRect: Rect = { x: pad, y: fieldY, width: innerW, height: Math.max(20, fieldBottom - fieldY) };

    const cardW = (innerW - 24) / 4;
    const bpTop: Rect = { x: pad, y: 10, width: cardW, height: planH };
    const bpFront: Rect = { x: pad + cardW + 8, y: 10, width: cardW, height: planH };
    const bpSide: Rect = { x: pad + (cardW + 8) * 2, y: 10, width: cardW, height: planH };
    const budgetRect: Rect = { x: pad + (cardW + 8) * 3, y: 10, width: cardW, height: planH };

    // Place / Remove as one switch, then Undo and Hint, then Clear: rare, smaller and apart.
    const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
    const clearW = clamp(46 / pixels, 40, 60);
    const hintW = clamp(60 / pixels, 50, 84);
    // Annuler is wide enough for its word, but never at the expense of the switch: it keeps 81 CSS px.
    const undoW = Math.min(clamp(82 / pixels, 58, 100), Math.max(58, innerW - 22 - clearW - hintW - 81 / pixels));
    const switchW = innerW - clearW - undoW - hintW - 22;
    const placeW = Math.round(switchW * 0.46);
    const undoX = pad + switchW + 6;
    const hintX = undoX + undoW + 6;
    const buttons: Record<ControlId, Rect> = {
      place: { x: pad, y: buttonsY, width: placeW, height: btnH },
      remove: { x: pad + placeW, y: buttonsY, width: switchW - placeW, height: btnH },
      undo: { x: undoX, y: buttonsY, width: undoW, height: btnH },
      hint: { x: hintX, y: buttonsY, width: hintW, height: btnH },
      clear: { x: hintX + hintW + 10, y: buttonsY, width: clearW, height: btnH },
      layer0: { x: pad, y: layersY, width: (innerW - 12) / 3, height: layersH },
      layer1: { x: pad + (innerW - 12) / 3 + 6, y: layersY, width: (innerW - 12) / 3, height: layersH },
      layer2: { x: pad + ((innerW - 12) / 3 + 6) * 2, y: layersY, width: (innerW - 12) / 3, height: layersH },
    };

    const cellSize = Math.max(8, Math.min(112, Math.floor(Math.min(stageRect.width - 28, stageRect.height - 28) / N)));
    const gridPx = cellSize * N;
    const boardRect: Rect = {
      x: stageRect.x + Math.round((stageRect.width - gridPx) / 2),
      y: stageRect.y + Math.round((stageRect.height - gridPx) / 2),
      width: gridPx,
      height: gridPx,
    };
    const cellRects: Rect[] = [];
    for (let z = 0; z < N; z++) {
      for (let x = 0; x < N; x++) {
        cellRects.push({
          x: boardRect.x + x * cellSize,
          y: boardRect.y + z * cellSize,
          width: cellSize,
          height: cellSize,
        });
      }
    }

    const field = [
      stageRect.x, stageRect.y,
      stageRect.x + stageRect.width, stageRect.y,
      stageRect.x + stageRect.width, stageRect.y + stageRect.height,
      stageRect.x, stageRect.y + stageRect.height,
    ];

    return {
      width,
      height,
      wide: false,
      upright: true,
      pixels,
      overLeft,
      overRight,
      stageRect,
      field,
      boardRect,
      cellSize,
      cellRects,
      blueprints: { top: bpTop, front: bpFront, side: bpSide },
      blueprintGrids: {
        top: makeBlueprintGrid(bpTop),
        front: makeBlueprintGrid(bpFront),
        side: makeBlueprintGrid(bpSide),
      },
      budgetRect,
      buttons,
    };
  }

  if (!wide) {
    // Upright phone layout (360 x 528): 2x4 grid of 90x92 controls stays >= 44x44 CSS px down to 336x344.
    const bpW = 76;
    const bpH = 52;
    const bpY = 94;
    const gap = 8;
    const bpTop: Rect = { x: 12, y: bpY, width: bpW, height: bpH };
    const bpFront: Rect = { x: 12 + bpW + gap, y: bpY, width: bpW, height: bpH };
    const bpSide: Rect = { x: 12 + (bpW + gap) * 2, y: bpY, width: bpW, height: bpH };
    const budgetRect: Rect = { x: 12 + (bpW + gap) * 3, y: bpY, width: width - 12 - (12 + (bpW + gap) * 3), height: bpH };

    const stageRect: Rect = { x: 10, y: 152, width: width - 20, height: 184 };
    const cellSize = 56;
    const gridPx = cellSize * N;
    const boardRect: Rect = {
      x: Math.round((width - gridPx) / 2),
      y: stageRect.y + Math.round((stageRect.height - gridPx) / 2),
      width: gridPx,
      height: gridPx,
    };
    const cellRects: Rect[] = [];
    for (let z = 0; z < N; z++) {
      for (let x = 0; x < N; x++) {
        cellRects.push({
          x: boardRect.x + x * cellSize,
          y: boardRect.y + z * cellSize,
          width: cellSize,
          height: cellSize,
        });
      }
    }

    const btnW = 90;
    const btnH = 92;
    const row0Y = 340;
    const row1Y = 434;

    const buttons: Record<ControlId, Rect> = {
      place: { x: 0, y: row0Y, width: btnW, height: btnH },
      remove: { x: btnW, y: row0Y, width: btnW, height: btnH },
      undo: { x: btnW * 2, y: row0Y, width: btnW, height: btnH },
      hint: { x: btnW * 3, y: row0Y, width: btnW, height: btnH },
      clear: { x: 0, y: row1Y, width: btnW, height: btnH },
      layer0: { x: btnW, y: row1Y, width: btnW, height: btnH },
      layer1: { x: btnW * 2, y: row1Y, width: btnW, height: btnH },
      layer2: { x: btnW * 3, y: row1Y, width: btnW, height: btnH },
    };

    const field = [
      stageRect.x, stageRect.y,
      stageRect.x + stageRect.width, stageRect.y,
      stageRect.x + stageRect.width, stageRect.y + stageRect.height,
      stageRect.x, stageRect.y + stageRect.height,
    ];

    return {
      width,
      height,
      wide: false,
      upright: false,
      pixels: 1,
      overLeft,
      overRight,
      stageRect,
      field,
      boardRect,
      cellSize,
      cellRects,
      blueprints: { top: bpTop, front: bpFront, side: bpSide },
      blueprintGrids: {
        top: makeBlueprintGrid(bpTop),
        front: makeBlueprintGrid(bpFront),
        side: makeBlueprintGrid(bpSide),
      },
      budgetRect,
      buttons,
    };
  }

  // Wide layout (height 528..540, width varies: ~726 on 1024x768, ~874 on 1280x800, ~974 on 1280x720, ~1013..1163 on flat phones)
  const flatPhone = width / height >= 1.82;
  const stageH = Math.min(500, height - 28);
  const stageY = Math.round((height - stageH) / 2);
  let stageW: number;
  let stageX: number;
  if (flatPhone) {
    // Keep clear of the flat-phone status toast on the left and reserve a 2x4 grid of >= 80x80 controls on the right.
    const minLeft = width >= 1060 ? 364 : 430;
    const rightReserve = 202; // 10 + 88 + 6 + 88 + 10
    const maxStageW = Math.min(532, width - minLeft - rightReserve);
    stageW = Math.max(320, maxStageW);
    stageX = Math.min(Math.max(Math.round((width - stageW) / 2), minLeft), width - stageW - rightReserve);
  } else {
    const sideMin = 112;
    const maxStageW = Math.min(532, width - sideMin * 2 - 20);
    stageW = Math.max(468, maxStageW);
    stageX = Math.round((width - stageW) / 2);
  }
  const stageRect: Rect = { x: stageX, y: stageY, width: stageW, height: stageH };

  // Left column: 3 mini-blueprints stacked below over.left, or in a row when height runs short.
  const leftAvailW = Math.max(88, stageX - 20);
  const leftStartY = Math.max(overLeft + 10, flatPhone ? 320 : 120);
  const leftAvailH = height - leftStartY - (flatPhone ? 8 : 18);
  let bpTop: Rect;
  let bpFront: Rect;
  let bpSide: Rect;
  if ((leftAvailH < 202 && leftAvailW >= 144) || leftAvailH < 100) {
    const rowGap = leftAvailW >= 240 ? 8 : 4;
    const bpW = Math.min(112, Math.floor((leftAvailW - rowGap * 2) / 3));
    const bpH = Math.min(92, Math.max(0, leftAvailH));
    const rowW = bpW * 3 + rowGap * 2;
    const startX = Math.max(10, Math.round((stageX - rowW) / 2));
    bpTop = { x: startX, y: leftStartY, width: bpW, height: bpH };
    bpFront = { x: startX + bpW + rowGap, y: leftStartY, width: bpW, height: bpH };
    bpSide = { x: startX + (bpW + rowGap) * 2, y: leftStartY, width: bpW, height: bpH };
  } else {
    const bpW = Math.min(112, leftAvailW);
    const bpGap = leftAvailH < 202 ? 4 : 8;
    const bpH = Math.max(0, Math.min(92, Math.floor((leftAvailH - bpGap * 2) / 3)));
    const bpX = Math.max(10, Math.round((stageX - bpW) / 2));
    bpTop = { x: bpX, y: leftStartY, width: bpW, height: bpH };
    bpFront = { x: bpX, y: leftStartY + bpH + bpGap, width: bpW, height: bpH };
    bpSide = { x: bpX, y: leftStartY + (bpH + bpGap) * 2, width: bpW, height: bpH };
  }

  // Right column: budget badge + controls below over.right.
  const rightStartX = stageX + stageW + 10;
  const rightAvailW = Math.max(96, width - rightStartX - 10);
  const rightStartY = Math.max(overRight + 10, 108);
  let budgetRect: Rect;
  let buttons: Record<ControlId, Rect>;

  if (flatPhone) {
    // 2x4 grid keeps every button >= 80x80 logical units (>= 44x44 CSS px on 568x320 and 740x360).
    const colGap = 6;
    const btnW = Math.max(80, Math.min(108, Math.floor((rightAvailW - colGap) / 2)));
    const gridW = btnW * 2 + colGap;
    const gridX = rightStartX + Math.round((rightAvailW - gridW) / 2);
    const availH = height - rightStartY - 6;
    const rowGap = availH >= 398 ? 6 : availH >= 382 ? 4 : 2;
    const budgetH = availH >= 396 ? 48 : availH >= 382 ? 44 : 36;
    const budgetGap = availH >= 396 ? 8 : availH >= 382 ? 6 : 4;
    const rawBtnH = Math.floor((availH - budgetH - budgetGap - rowGap * 3) / 4);
    const btnH = Math.min(86, Math.max(80, rawBtnH));
    const maxStartY = height - 4 - (budgetH + budgetGap + btnH * 4 + rowGap * 3);
    const startY = Math.min(rightStartY, maxStartY);
    budgetRect = { x: gridX, y: startY, width: gridW, height: budgetH };

    const r0 = startY + budgetH + budgetGap;
    const r1 = r0 + btnH + rowGap;
    const r2 = r1 + btnH + rowGap;
    const r3 = r2 + btnH + rowGap;
    const c1 = gridX + btnW + colGap;
    buttons = {
      place: { x: gridX, y: r0, width: btnW, height: btnH },
      remove: { x: c1, y: r0, width: btnW, height: btnH },
      undo: { x: gridX, y: r1, width: btnW, height: btnH },
      hint: { x: c1, y: r1, width: btnW, height: btnH },
      clear: { x: gridX, y: r2, width: btnW, height: btnH },
      layer0: { x: c1, y: r2, width: btnW, height: btnH },
      layer1: { x: gridX, y: r3, width: btnW, height: btnH },
      layer2: { x: c1, y: r3, width: btnW, height: btnH },
    };
  } else {
    const btnW = Math.min(148, rightAvailW);
    const btnX = rightStartX + Math.round((rightAvailW - btnW) / 2);
    budgetRect = { x: btnX, y: rightStartY, width: btnW, height: 48 };

    const btnH = 48;
    const btnGap = 7;
    let by = rightStartY + 58;
    const place: Rect = { x: btnX, y: by, width: btnW, height: btnH }; by += btnH + btnGap;
    const remove: Rect = { x: btnX, y: by, width: btnW, height: btnH }; by += btnH + btnGap;
    const undo: Rect = { x: btnX, y: by, width: btnW, height: btnH }; by += btnH + btnGap;
    const hint: Rect = { x: btnX, y: by, width: btnW, height: btnH }; by += btnH + btnGap;
    const clear: Rect = { x: btnX, y: by, width: btnW, height: btnH }; by += btnH + btnGap;

    const layerGap = 6;
    const layerW = Math.floor((btnW - layerGap * 2) / 3);
    const layerH = 46;
    const layerY = Math.min(height - layerH - 8, by + 2);
    buttons = {
      place,
      remove,
      undo,
      hint,
      clear,
      layer0: { x: btnX, y: layerY, width: layerW, height: layerH },
      layer1: { x: btnX + layerW + layerGap, y: layerY, width: layerW, height: layerH },
      layer2: { x: btnX + (layerW + layerGap) * 2, y: layerY, width: layerW, height: layerH },
    };
  }

  // Interactive 2D matrix centered inside stageRect
  const cellSize = Math.floor(Math.min(stageRect.width - 36, stageRect.height - 36) / N);
  const gridPx = cellSize * N;
  const boardRect: Rect = {
    x: stageRect.x + Math.round((stageRect.width - gridPx) / 2),
    y: stageRect.y + Math.round((stageRect.height - gridPx) / 2),
    width: gridPx,
    height: gridPx,
  };
  const cellRects: Rect[] = [];
  for (let z = 0; z < N; z++) {
    for (let x = 0; x < N; x++) {
      cellRects.push({
        x: boardRect.x + x * cellSize,
        y: boardRect.y + z * cellSize,
        width: cellSize,
        height: cellSize,
      });
    }
  }

  const field = [
    stageRect.x, stageRect.y,
    stageRect.x + stageRect.width, stageRect.y,
    stageRect.x + stageRect.width, stageRect.y + stageRect.height,
    stageRect.x, stageRect.y + stageRect.height,
  ];

  return {
    width,
    height,
    wide: true,
    upright: false,
    pixels: 1,
    overLeft,
    overRight,
    stageRect,
    field,
    boardRect,
    cellSize,
    cellRects,
    blueprints: { top: bpTop, front: bpFront, side: bpSide },
    blueprintGrids: {
      top: makeBlueprintGrid(bpTop),
      front: makeBlueprintGrid(bpFront),
      side: makeBlueprintGrid(bpSide),
    },
    budgetRect,
    buttons,
  };
}

export function pickControl(layout: Layout, x: number, y: number, showLayers: boolean): ControlId | null {
  for (let i = 0; i < CONTROL_IDS.length; i++) {
    const id = CONTROL_IDS[i];
    if (inside(layout.buttons[id], x, y)) return id;
  }
  if (showLayers) {
    if (inside(layout.buttons.layer0, x, y)) return 'layer0';
    if (inside(layout.buttons.layer1, x, y)) return 'layer1';
    if (inside(layout.buttons.layer2, x, y)) return 'layer2';
  }
  return null;
}

export function pickBlueprint(layout: Layout, x: number, y: number): BlueprintId | null {
  if (inside(layout.blueprints.top, x, y)) return 'top';
  if (inside(layout.blueprints.front, x, y)) return 'front';
  if (inside(layout.blueprints.side, x, y)) return 'side';
  return null;
}

/** Exact cell first, then nearest cell within a small gap reach (same helper for touch). */
export function pickBoardCell(layout: Layout, x: number, y: number): { x: number; z: number } | null {
  for (let i = 0; i < 9; i++) {
    if (inside(layout.cellRects[i], x, y)) {
      return { x: i % N, z: (i - (i % N)) / N };
    }
  }
  if (!inside(layout.boardRect, x, y)) return null;
  let best = -1;
  let bestDist = (layout.cellSize * 0.72) ** 2;
  for (let i = 0; i < 9; i++) {
    const d = centerDistSq(layout.cellRects[i], x, y);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  if (best < 0) return null;
  return { x: best % N, z: (best - (best % N)) / N };
}
