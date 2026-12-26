import { describe, expect, it } from 'vitest';
import type { GameShape, Rect } from '../../core/contract';
import {
  CONTROL_IDS,
  effectiveGridSize,
  makeLayout,
  pickBoardCell,
  pickControl,
  VIEW,
  WIDE_HEIGHT,
} from './layout';
import { SHAPES } from './puzzles';

function overlaps(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width - 0.01 &&
    a.x + a.width > b.x + 0.01 &&
    a.y < b.y + b.height - 0.01 &&
    a.y + a.height > b.y + 0.01
  );
}

function insideBounds(r: Rect, width: number, height: number): boolean {
  return r.x >= -0.01 && r.y >= -0.01 && r.x + r.width <= width + 0.01 && r.y + r.height <= height + 0.01;
}

function checkLayout(
  label: string,
  shape: GameShape,
  requestedSize: 4 | 5,
  scale: number,
  checkOverlays = false,
): void {
  const layout = makeLayout(shape, requestedSize);
  expect(layout.cellRects.length, `${label} cell count`).toBe(layout.size * layout.size);

  if (checkOverlays) {
    const stageW = shape.width * scale;
    expect(layout.boardFrame.x * scale, `${label} board left`).toBeGreaterThanOrEqual(240 - 0.01);
    expect((layout.boardFrame.x + layout.boardFrame.width) * scale, `${label} board right`).toBeLessThanOrEqual(stageW - 48 + 0.01);
  }

  const allBoxes: Rect[] = [layout.boardFrame];
  for (const id of CONTROL_IDS) {
    const b = layout.buttons[id];
    expect(insideBounds(b, shape.width, shape.height), `${label} ${id}`).toBe(true);
    expect(b.width * scale, `${label} ${id} w`).toBeGreaterThanOrEqual(44);
    expect(b.height * scale, `${label} ${id} h`).toBeGreaterThanOrEqual(44);
    expect(pickControl(layout, b.x + b.width / 2, b.y + b.height / 2), `${label} pick ${id}`).toBe(id);
    if (checkOverlays) {
      const clearOfStatus = b.x * scale >= 240 - 0.01 || b.y * scale >= 174 - 0.01;
      expect(clearOfStatus, `${label} ${id} clear of status band`).toBe(true);
    }
    allBoxes.push(b);
  }
  for (let i = 0; i < layout.cellRects.length; i++) {
    const c = layout.cellRects[i];
    expect(insideBounds(c, shape.width, shape.height), `${label} cell ${i}`).toBe(true);
    expect(c.width * scale, `${label} cell ${i} w`).toBeGreaterThanOrEqual(44);
    expect(c.height * scale, `${label} cell ${i} h`).toBeGreaterThanOrEqual(44);
    expect(pickBoardCell(layout, c.x + c.width / 2, c.y + c.height / 2), `${label} pick cell ${i}`).toBe(i);
  }
  for (let i = 0; i < allBoxes.length; i++) {
    for (let j = i + 1; j < allBoxes.length; j++) {
      expect(overlaps(allBoxes[i], allBoxes[j]), `${label} overlap ${i}/${j}`).toBe(false);
    }
  }
}

describe('Sommes croisées responsive layout', () => {
  it('keeps every cell and button >= 44 CSS px over the four target stages for every grid shape', () => {
    const stages = [
      { label: '336x260', w: 336, h: 260, wide: false, overlays: false, expectsShrink: true },
      { label: '568x236', w: 568, h: 236, wide: true, overlays: false, expectsShrink: false },
      { label: '360x500', w: 360, h: 500, wide: false, overlays: false, expectsShrink: false },
      { label: '740x276', w: 740, h: 276, wide: true, overlays: false, expectsShrink: false },
      { label: '568x236-overlay', w: 568, h: 236, wide: true, overlays: true, expectsShrink: false },
      { label: '740x276-overlay', w: 740, h: 276, wide: true, overlays: true, expectsShrink: false },
    ] as const;

    for (const st of stages) {
      const shape: GameShape = {
        width: st.w,
        height: st.h,
        wide: st.wide,
        over: st.overlays ? { left: 174, right: 56 } : { left: 0, right: 0 },
      };
      for (const gridShape of SHAPES) {
        const tag = `${st.label} shape#${gridShape.nameIndex}(${gridShape.size}x${gridShape.size})`;
        const eff = effectiveGridSize(shape, gridShape.size);
        if (st.expectsShrink && gridShape.size === 5) {
          expect(eff, `${tag} shrinks to 4x4`).toBe(4);
        } else {
          expect(eff, `${tag} keeps size`).toBe(gridShape.size);
        }
        checkLayout(tag, shape, gridShape.size, 1, st.overlays);
      }

      if (st.overlays) {
        const scale = st.h / WIDE_HEIGHT;
        const scaledShape: GameShape = {
          width: st.w / scale,
          height: WIDE_HEIGHT,
          wide: true,
          over: { left: 174 / scale, right: 56 / scale },
        };
        for (const gridShape of SHAPES) {
          const tag = `${st.label}-scaled shape#${gridShape.nameIndex}(${gridShape.size}x${gridShape.size})`;
          checkLayout(tag, scaledShape, gridShape.size, scale, true);
        }
      }
    }
  });

  it('keeps every cell and button >= 44 CSS px and non-overlapping at 336x260, 336x344, 360x344, and 360x640', () => {
    const cases = [
      { label: '336x260', width: VIEW.width, height: VIEW.height, scale: 1 },
      { label: '336x344', width: 336, height: 344, scale: 1 },
      { label: '360x344', width: 360, height: 344, scale: 336 / 360 },
      { label: '360x640', width: VIEW.width, height: VIEW.height, scale: Math.min(336 / VIEW.width, 504 / VIEW.height) },
    ] as const;

    for (const { label, width, height, scale } of cases) {
      for (const size of [4, 5] as const) {
        checkLayout(`${label} ${size}x${size}`, { width, height, wide: false, over: { left: 0, right: 0 } }, size, scale, false);
      }
    }
  });

  it('keeps the grid and controls clear of the 240 CSS px status band with >= 44 CSS px targets on flat phones', () => {
    const screens = [
      { label: '568x236', stageW: 568, stageH: 236 },
      { label: '568x320', stageW: 544, stageH: 296 },
      { label: '640x360', stageW: 616, stageH: 336 },
      { label: '740x276', stageW: 740, stageH: 276 },
      { label: '740x360', stageW: 716, stageH: 336 },
    ] as const;

    for (const { label, stageW, stageH } of screens) {
      const scale = stageH / WIDE_HEIGHT;
      const shape: GameShape = {
        width: stageW / scale,
        height: WIDE_HEIGHT,
        wide: true,
        over: { left: 174 / scale, right: 56 / scale },
      };
      for (const size of [4, 5] as const) {
        checkLayout(`${label} ${size}x${size}`, shape, size, scale, true);
      }
    }
  });

  it('keeps wide tablet board coverage above the 45% floor', () => {
    for (const [w, h] of [[1280, 800], [1280, 720], [1024, 768]] as const) {
      const stageW = w - 24;
      const stageH = h - 24;
      const scale = stageH / WIDE_HEIGHT;
      const shape: GameShape = {
        width: stageW / scale,
        height: WIDE_HEIGHT,
        wide: true,
        over: { left: 174 / scale, right: 56 / scale },
      };
      const layout = makeLayout(shape, 5);
      const share = (layout.boardFrame.width * layout.boardFrame.height) / (shape.width * shape.height);
      expect(share, `${w}x${h}`).toBeGreaterThanOrEqual(0.45);
    }
  });
});
