import type { GameShape, Rect } from '../../core/contract';
import { QUAY_HALF_D, QUAY_HALF_W } from './rules';

export const VIEW = { width: 360, height: 540 } as const;

export type ControlId = 'left' | 'right' | 'reverse' | 'forward' | 'undo' | 'hint' | 'reset';

export interface Layout {
  readonly width: number;
  readonly height: number;
  readonly wide: boolean;
  readonly quay: Rect;
  readonly worldScale: number;
  readonly worldOx: number;
  readonly worldOz: number;
  readonly hudY: number;
  readonly buttons: Readonly<Record<ControlId, Rect>>;
  readonly field: readonly number[];
  readonly key: string;
}

const BUTTON_ORDER: readonly ControlId[] = ['left', 'right', 'reverse', 'forward', 'undo', 'hint', 'reset'];
export const CONTROL_ORDER = BUTTON_ORDER;

export function makeLayout(shape?: GameShape): Layout {
  const wide = !!shape?.wide;
  const width = wide ? shape.width : VIEW.width;
  const height = wide ? shape.height : VIEW.height;

  let quay: Rect;
  let buttons: Record<ControlId, Rect>;
  let hudY: number;

  if (wide) {
    // Full-width quay above bottom touch clusters: >= 64% of stage on 1280x720, 1280x800, 1024x768.
    const top = Math.max(62, Math.min(72, shape!.over.right + 10));
    const quayBottom = height - 120;
    quay = { x: 12, y: top, width: width - 24, height: quayBottom - top };
    const bh = 96;
    const bw = 100;
    const by = height - 108;
    const leftEdge = 12 + bw * 2 + 8;
    const rightEdge = width - leftEdge;
    const utilGap = 6;
    const utilPad = 8;
    const gapWidth = rightEdge - leftEdge - utilPad * 2;
    const uw = Math.min(88, Math.max(0, Math.floor((gapWidth - utilGap * 2) / 3)));
    const uh = 48;
    const mid = width / 2;
    buttons = {
      left: { x: 12, y: by, width: bw, height: bh },
      right: { x: 12 + bw + 8, y: by, width: bw, height: bh },
      reverse: { x: width - 12 - bw * 2 - 8, y: by, width: bw, height: bh },
      forward: { x: width - 12 - bw, y: by, width: bw, height: bh },
      undo: { x: mid - uw * 1.5 - utilGap, y: height - uh - 12, width: uw, height: uh },
      hint: { x: mid - uw * 0.5, y: height - uh - 12, width: uw, height: uh },
      reset: { x: mid + uw * 0.5 + utilGap, y: height - uh - 12, width: uw, height: uh },
    };
    hudY = by + 18;
  } else {
    // Upright 360x540: quay takes 95.6% of width, utility row >= 46 px, drive/steer >= 78x84 px.
    quay = { x: 8, y: 58, width: 344, height: 318 };
    const by = 442;
    const bh = 84;
    const bw = 78;
    const uy = 386;
    const uh = 46;
    const uw = 108;
    buttons = {
      left: { x: 10, y: by, width: bw, height: bh },
      right: { x: 96, y: by, width: bw, height: bh },
      reverse: { x: 186, y: by, width: bw, height: bh },
      forward: { x: 272, y: by, width: bw, height: bh },
      undo: { x: 10, y: uy, width: uw, height: uh },
      hint: { x: 126, y: uy, width: uw, height: uh },
      reset: { x: 242, y: uy, width: uw, height: uh },
    };
    hudY = 30;
  }

  const worldW = (QUAY_HALF_W + 0.65) * 2;
  const worldD = (QUAY_HALF_D + 0.65) * 2;
  const worldScale = Math.min(quay.width / worldW, quay.height / worldD);
  const worldOx = quay.x + quay.width / 2;
  const worldOz = quay.y + quay.height / 2;

  const field = [
    quay.x, quay.y,
    quay.x + quay.width, quay.y,
    quay.x + quay.width, quay.y + quay.height,
    quay.x, quay.y + quay.height,
  ];
  const key = `${Math.round(width)}x${Math.round(height)}:${wide ? 1 : 0}:${Math.round(quay.x)},${Math.round(quay.y)},${Math.round(quay.width)},${Math.round(quay.height)}`;
  return { width, height, wide, quay, worldScale, worldOx, worldOz, hudY, buttons, field, key };
}

export function insideRect(rect: Rect, x: number, y: number): boolean {
  return x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height;
}

export function pickControl(layout: Layout, x: number, y: number): ControlId | null {
  for (let i = 0; i < BUTTON_ORDER.length; i++) {
    const id = BUTTON_ORDER[i];
    if (insideRect(layout.buttons[id], x, y)) return id;
  }
  return null;
}

export function worldToScreenX(layout: Layout, wx: number): number {
  return layout.worldOx + wx * layout.worldScale;
}

export function worldToScreenY(layout: Layout, wz: number): number {
  return layout.worldOz + wz * layout.worldScale;
}
