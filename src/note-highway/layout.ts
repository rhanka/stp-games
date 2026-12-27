import type { GameShape } from '../core/contract';

export const VIEW = { width: 360, height: 488 };
export const PORTRAIT: GameShape = { ...VIEW, wide: false, over: { left: 0, right: 0 } };

export function highwayLayout(shape: GameShape) {
  const width = shape.wide ? shape.width * 0.59 : shape.width - 8;
  const left = (shape.width - width) / 2;
  const top = shape.wide ? 16 : 78;
  const bottom = shape.height - 8;
  const line = bottom - 105;
  return { left, width, top, bottom, line, wide: shape.wide, sideY: Math.max(165, shape.over.left + 12) };
}

export type Layout = ReturnType<typeof highwayLayout>;
