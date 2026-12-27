import type { GameShape, Rect } from '../../core/contract';

export const VIEW = { width: 360, height: 560 };
export const WIDE = { height: 360 };
export const CONTROL_IDS = ['left', 'right', 'thrust'] as const;
export type ControlId = (typeof CONTROL_IDS)[number];

export interface Layout {
  readonly width: number;
  readonly height: number;
  readonly wide: boolean;
  readonly playArea: Rect;
  readonly hud: Rect;
  readonly buttons: Readonly<Record<ControlId, Rect>>;
}

export const inside = (r: Rect, x: number, y: number): boolean =>
  x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;

export function layoutOf(shape: Pick<GameShape, 'width' | 'height' | 'wide' | 'over'>): Layout {
  const W = shape.width;
  const H = shape.height;

  if (!shape.wide) {
    const btnH = 72;
    const btnY = H - btnH - 10;
    const hudH = 70;
    const hudY = btnY - hudH - 8;
    const buttons: Record<ControlId, Rect> = {
      left: { x: 12, y: btnY, width: 72, height: btnH },
      right: { x: 94, y: btnY, width: 72, height: btnH },
      thrust: { x: W - 96, y: btnY, width: 84, height: btnH },
    };
    return {
      width: W,
      height: H,
      wide: false,
      playArea: { x: 0, y: 0, width: W, height: hudY - 4 },
      hud: { x: 10, y: hudY, width: W - 20, height: hudH },
      buttons,
    };
  }

  // Flat phones (568x320 -> ~639-662, 740x360 -> ~740-767) and 16:9 desktop (1280x720 -> ~650):
  // buttons >= 80 logical units stay >= 64 CSS px even on 568x320.
  if (W >= 600) {
    const btnH = 80;
    const btnW = 80;
    const thrustW = 84;
    const btnY = H - btnH - 8;
    const buttons: Record<ControlId, Rect> = {
      left: { x: 8, y: btnY, width: btnW, height: btnH },
      right: { x: 96, y: btnY, width: btnW, height: btnH },
      thrust: { x: W - thrustW - 8, y: btnY, width: thrustW, height: btnH },
    };
    const hudX = 186;
    const hudW = W - hudX - thrustW - 18;
    const hudY = H - 84;
    return {
      width: W,
      height: H,
      wide: true,
      playArea: { x: 0, y: 0, width: W, height: hudY - 4 },
      hud: { x: hudX, y: hudY, width: hudW, height: 76 },
      buttons,
    };
  }

  // 16:10 desktop (1280x800 -> ~582) and 4:3 tablet (1024x768 -> ~483).
  const btnH = 68;
  const btnW = 68;
  const thrustW = 72;
  const btnY = H - btnH - 10;
  const buttons: Record<ControlId, Rect> = {
    left: { x: 10, y: btnY, width: btnW, height: btnH },
    right: { x: 86, y: btnY, width: btnW, height: btnH },
    thrust: { x: W - thrustW - 10, y: btnY, width: thrustW, height: btnH },
  };
  const hudX = 164;
  const hudW = W - hudX - thrustW - 18;
  const hudY = H - 78;
  return {
    width: W,
    height: H,
    wide: true,
    playArea: { x: 0, y: 0, width: W, height: hudY - 4 },
    hud: { x: hudX, y: hudY, width: hudW, height: 68 },
    buttons,
  };
}

export const upright = layoutOf({ width: VIEW.width, height: VIEW.height, wide: false, over: { left: 0, right: 0 } });
