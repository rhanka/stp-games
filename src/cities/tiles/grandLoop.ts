import type { Point } from './grid';
import { offset, toward } from './plan';

export interface AlignmentPiece {
  readonly from: number;
  readonly length: number;
  readonly a: Point;
  readonly b: Point;
  readonly arc?: { readonly centre: Point; readonly radius: number; readonly sweep: number };
}

export interface Alignment {
  readonly id: string;
  readonly length: number;
  readonly alignment: readonly AlignmentPiece[];
}

export function positionOn(piece: AlignmentPiece, at: number) {
  const { from, a, b, arc } = piece;
  const along = at - from;
  if (!arc) {
    const way = toward(a, b);
    return { point: offset(a, way, along), way, radius: null };
  }
  const { centre, radius, sweep } = arc;
  const sign = Math.sign(sweep);
  const angle = Math.atan2(a[1] - centre[1], a[0] - centre[0]) + sign * along / radius;
  const unit: Point = [Math.cos(angle), Math.sin(angle)];
  const way: Point = [-sign * unit[1], sign * unit[0]];
  return { point: offset(centre, unit, radius), way, radius };
}

export function loopPosition(route: Alignment, metres: number) {
  const at = (metres % route.length + route.length) % route.length;
  const piece = route.alignment.find(({ from, length }) => at < from + length) ?? route.alignment.at(-1)!;
  return positionOn(piece, at);
}
