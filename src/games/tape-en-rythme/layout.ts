/** Pure layout geometry for upright (360x540) and wide (height 540) boxes. Zero DOM/GL. */
import type { GameShape, Rect } from '../../core/contract';

export const VIEW = { width: 360, height: 540 } as const;
export const WIDE = { height: 540 } as const;

export type ControlId = 'guide' | 'calibrate';

export interface ResonatorGeom {
  readonly cx: number;
  readonly cy: number;
  readonly radius: number;
  readonly ringStartRadius: number;
}

export interface Layout {
  readonly width: number;
  readonly height: number;
  readonly wide: boolean;
  readonly field: readonly number[];
  readonly boardRect: Rect;
  readonly rulerRect: Rect;
  readonly badgeRect: Rect;
  readonly buttons: Readonly<Record<ControlId, Rect>>;
  readonly leftZone: Rect;
  readonly rightZone: Rect;
  readonly left: ResonatorGeom;
  readonly right: ResonatorGeom;
  readonly overLeft: number;
  readonly overRight: number;
}

export function pointInRect(r: Rect, x: number, y: number): boolean {
  return x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;
}

export function makeLayout(shape?: GameShape): Layout {
  const width = shape ? shape.width : VIEW.width;
  const height = shape ? shape.height : VIEW.height;
  const wide = shape ? shape.wide : false;
  const overLeft = shape ? shape.over.left : 0;
  const overRight = shape ? shape.over.right : 0;

  if (!wide) {
    // Upright 360x540: y = 0..124 stays clear for the shell top bar and status toast.
    // GameShape has no CSS scale, so 115x116 guarantees >= 44 CSS px even at 336x344 (~0.386x scale).
    const guide: Rect = { x: 6, y: 128, width: 115, height: 116 };
    const badgeRect: Rect = { x: 127, y: 128, width: 106, height: 116 };
    const calibrate: Rect = { x: 239, y: 128, width: 115, height: 116 };
    const rulerRect: Rect = { x: 18, y: 250, width: 324, height: 42 };
    const boardRect: Rect = { x: 0, y: 298, width: 360, height: 242 };
    const left: ResonatorGeom = { cx: 92, cy: 434, radius: 60, ringStartRadius: 100 };
    const right: ResonatorGeom = { cx: 268, cy: 434, radius: 60, ringStartRadius: 100 };
    return {
      width,
      height,
      wide: false,
      field: [0, 248, 360, 248, 360, 540, 0, 540],
      boardRect,
      rulerRect,
      badgeRect,
      buttons: { guide, calibrate },
      leftZone: { x: 0, y: 248, width: 180, height: 292 },
      rightZone: { x: 180, y: 248, width: 180, height: 292 },
      left,
      right,
      overLeft,
      overRight,
    };
  }

  // Wide mode (568x320, 740x360, 1024x768, 1280x720, 1280x800).
  // field covers 0.88 * width * (336 / 540) = 54.8% of the stage on every screen.
  const fieldLeft = Math.round(width * 0.06);
  const fieldRight = Math.round(width * 0.94);
  const fieldTop = 188;
  const fieldBottom = 524;
  const fieldW = fieldRight - fieldLeft;

  const leftCx = Math.round(Math.max(fieldLeft + 92, width * 0.22));
  const rightCx = Math.round(Math.min(fieldRight - 92, width * 0.78));
  const resCy = 416;
  const resRadius = 66;
  const left: ResonatorGeom = { cx: leftCx, cy: resCy, radius: resRadius, ringStartRadius: 120 };
  const right: ResonatorGeom = { cx: rightCx, cy: resCy, radius: resRadius, ringStartRadius: 120 };

  // Ruler sits clear of the flat-phone left status zone (x >= 200..225 CSS px on 568/740).
  const rulerLeft = Math.round(Math.max(fieldLeft + 24, width * 0.34));
  const rulerRight = Math.round(fieldRight - 24);
  const rulerRect: Rect = { x: rulerLeft, y: 204, width: Math.max(220, rulerRight - rulerLeft), height: 48 };

  // Streak & multiplier pill centred above the bridge.
  const badgeW = Math.min(200, Math.round(rulerRect.width * 0.56));
  const badgeRect: Rect = {
    x: Math.round(rulerRect.x + (rulerRect.width - badgeW) / 2),
    y: 262,
    width: badgeW,
    height: 62,
  };

  // Buttons anchored in the bridge gap between the two resonators, height 84 => 46 CSS px on 568x320.
  const midLeft = leftCx + resRadius + 14;
  const midRight = rightCx - resRadius - 14;
  const midGap = Math.max(200, midRight - midLeft);
  const btnGap = 12;
  const btnW = Math.min(132, Math.floor((midGap - btnGap) / 2));
  const btnH = 84;
  const btnStartX = Math.round((width - (btnW * 2 + btnGap)) / 2);
  const btnY = 432;
  const guide: Rect = { x: btnStartX, y: btnY, width: btnW, height: btnH };
  const calibrate: Rect = { x: btnStartX + btnW + btnGap, y: btnY, width: btnW, height: btnH };

  return {
    width,
    height,
    wide: true,
    field: [fieldLeft, fieldTop, fieldRight, fieldTop, fieldRight, fieldBottom, fieldLeft, fieldBottom],
    boardRect: { x: fieldLeft, y: fieldTop, width: fieldW, height: fieldBottom - fieldTop },
    rulerRect,
    badgeRect,
    buttons: { guide, calibrate },
    leftZone: { x: 0, y: 188, width: Math.floor(width / 2), height: height - 188 },
    rightZone: { x: Math.floor(width / 2), y: 188, width: Math.ceil(width / 2), height: height - 188 },
    left,
    right,
    overLeft,
    overRight,
  };
}

export type PickResult =
  | { readonly kind: 'button'; readonly id: ControlId }
  | { readonly kind: 'lane'; readonly lane: 0 | 1 }
  | null;

export function pickTarget(layout: Layout, x: number, y: number): PickResult {
  // Exact buttons tested first.
  if (pointInRect(layout.buttons.guide, x, y)) return { kind: 'button', id: 'guide' };
  if (pointInRect(layout.buttons.calibrate, x, y)) return { kind: 'button', id: 'calibrate' };
  // Whole left/right lower thumb zones so players looking up at the beat track never miss.
  if (pointInRect(layout.leftZone, x, y)) return { kind: 'lane', lane: 0 };
  if (pointInRect(layout.rightZone, x, y)) return { kind: 'lane', lane: 1 };
  return null;
}

export const UPRIGHT_LAYOUT = makeLayout();
