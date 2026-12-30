import type { Point } from './grid';
import { distance, offset, toward } from './plan';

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

export function assertAlignment(route: Alignment): void {
  const finitePoint = (p: Point) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
  if (!(route.length > 0) || !Number.isFinite(route.length) || !Array.isArray(route.alignment) ||
      !route.alignment.length || !route.alignment.every((piece: AlignmentPiece) => piece &&
        Number.isFinite(piece.from) && piece.length > 0 && Number.isFinite(piece.length) &&
        finitePoint(piece.a) && finitePoint(piece.b) && (piece.arc
          ? finitePoint(piece.arc.centre) && piece.arc.radius > 0 && Number.isFinite(piece.arc.radius) &&
            Number.isFinite(piece.arc.sweep) && piece.arc.sweep !== 0
          : distance(piece.a, piece.b) > 0))) throw new RangeError('Invalid Paris alignment');
}

export function positionOn(piece: AlignmentPiece, at: number) {
  const { from, a, b, arc } = piece;
  const along = at - from;
  if (!arc) {
    if (distance(a, b) === 0) throw new RangeError('Zero-length alignment straight');
    const way = toward(a, b);
    return { point: offset(a, way, along), way, radius: null };
  }
  const { centre, radius, sweep } = arc;
  if (!(radius > 0) || !Number.isFinite(radius) || !Number.isFinite(sweep) || sweep === 0) {
    throw new RangeError('Invalid alignment arc');
  }
  const sign = Math.sign(sweep);
  const angle = Math.atan2(a[1] - centre[1], a[0] - centre[0]) + sign * along / radius;
  const unit: Point = [Math.cos(angle), Math.sin(angle)];
  const way: Point = [-sign * unit[1], sign * unit[0]];
  return { point: offset(centre, unit, radius), way, radius };
}

export function loopPosition(route: Alignment, metres: number) {
  if (!Number.isFinite(metres) || !Number.isFinite(route.length) || !(route.length > 0) || !route.alignment.length) {
    throw new RangeError('Invalid alignment or station');
  }
  const at = (metres % route.length + route.length) % route.length;
  const piece = route.alignment.find(({ from, length }) => at < from + length) ?? route.alignment.at(-1)!;
  return positionOn(piece, at);
}

/** Widths of the connected carriageway on the normal through a station. */
export function sectionWidths(section: readonly [number, number] | undefined) {
  const [lo, hi] = section ?? [0, 0];
  return { fullStreetWidth: hi - lo, symmetricCorridorWidth: 2 * Math.max(0, Math.min(-lo, hi)) };
}

/** First try the desired arc, then rounder arcs, then tighter arcs to the floor. */
export function selectRadius(preferred: number, floor: number, limit: number, penalty: (radius: number) => number, fitted = preferred) {
  if (limit < floor) throw new Error('Tangents too short for the minimum radius');
  const target = Math.max(floor, Math.min(preferred, limit));
  let best = target, score = penalty(target);
  if (score === 0) return best;
  const candidates = [limit, floor];
  if (fitted >= floor && fitted <= limit) candidates.push(fitted);
  for (let radius = Math.ceil(floor * 2) / 2; radius < limit; radius += 0.5) candidates.push(radius);
  candidates.sort((a, b) => Number(a < target) - Number(b < target) || Math.abs(a - target) - Math.abs(b - target));
  for (const radius of candidates) {
    if (radius === target) continue;
    const cost = penalty(radius);
    if (cost < score) { best = radius; score = cost; }
    if (score === 0) break;
  }
  return best;
}
