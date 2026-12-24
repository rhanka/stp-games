/** How a tart is cut: it always has 24 strawberries, in two rows of 12, and the smallest piece has one. What a knife leaves is what is drawn. */
import { type Food, LEAST, type Piece, WHOLE } from './rules';

/** One strawberry of each row. */
export const COLUMN = 2 * LEAST;
export const COLUMNS = WHOLE / COLUMN;
/** What a piece takes of the depth. One that would be thinner than a column is cut the other way too: one part is behind, the next one in front. */
export type Side = 'all' | 'back' | 'front';
/** How many pieces as long as this one lie on its left. */
const rankOf = ({ from, length }: Piece): number => Math.round(from / length);
const isThin = (food: Food, { length }: Piece): boolean => food === 'tarte' && length < COLUMN;

/** On the counter. An odd number of parts has no two halves: they stay side by side. */
export function sideOf(food: Food, piece: Piece): Side {
  const parts = piece.path.at(-1) ?? 1;
  if (!isThin(food, piece) || parts % 2 > 0) return 'all';
  return (rankOf(piece) % parts) % 2 ? 'front' : 'back';
}
/** What it takes of the length: half of the depth, twice the length. */
export const longOf = ({ length }: Piece, side: Side): number => (side === 'all' ? length : 2 * length);
/** Its left end in the food that it comes from. */
export const leftOf = (food: Food, piece: Piece): number => piece.from - (sideOf(food, piece) === 'front' ? piece.length : 0);

/** `flip`: its first strawberry is in front, not beside that of a thin neighbour. `before`: units on its left. */
export interface Laid { readonly piece: Piece; readonly side: Side; readonly flip: boolean; readonly before: number }
export const laidOn = (food: Food, piece: Piece): Laid => {
  const side = sideOf(food, piece);
  return { piece, side, flip: side === 'all' && isThin(food, piece) && rankOf(piece) % 2 > 0, before: leftOf(food, piece) };
};
/**
 * Side by side on a plate: a half goes in front of another one of its size. `exact`: the length is compared or measured, so that a half that is alone is
 * turned, to be as long as it says. It is also turned when there would be no room.
 */
export function lay(food: Food, plate: readonly Piece[], room: number, exact: boolean): Laid[] {
  const counts = new Map<number, number>();
  for (const piece of plate) if (sideOf(food, piece) !== 'all') counts.set(piece.length, (counts.get(piece.length) ?? 0) + 1);
  const met = new Map<number, { count: number; before: number }>();
  const laid: Laid[] = [];
  let [end, thin] = [0, 0];
  for (const piece of plate) {
    const { length } = piece;
    const half = sideOf(food, piece) !== 'all';
    const { count, before } = met.get(length) ?? { count: 0, before: 0 };
    const isFront = half && count % 2 > 0;
    const side: Side = !half || (exact && !isFront && count + 1 === counts.get(length)) ? 'all' : isFront ? 'front' : 'back';
    laid.push({ piece, side, flip: side === 'all' && isThin(food, piece) && thin++ % 2 > 0, before: isFront ? before : end });
    if (half) met.set(length, { count: count + 1, before: end });
    if (!isFront) end += longOf(piece, side);
  }
  return end > room && !exact ? lay(food, plate, room, true) : laid;
}

/** `x`: its middle, in columns from the left end of the piece. `line`: 0 behind, 1 in front. `part`: what a knife left of its width, 1 for a whole one. */
export interface Berry { readonly x: number; readonly line: number; readonly part: number }
/** Of a strawberry, in columns: the same for every piece, so that those of thin neighbours do not touch. */
export const RADIUS = 0.31;
const EDGE = 0.03;
/** The width that leaves this share of a disc. */
const widthFor = (share: number): number => {
  const u = 1 - 2 * share;
  return (1 - 0.785 * u - 0.215 * u ** 3) / 2;
};
function row(count: number, width: number, line: number): Berry[] {
  const whole = Math.floor(count);
  const part = count > whole ? widthFor(count - whole) : 0;
  const free = width - 2 * RADIUS * part;
  const berries = Array.from({ length: whole }, (_, i): Berry => ({ x: ((i + 0.5) * free) / whole, line, part: 1 }));
  return part > 0 ? [...berries, { x: free - EDGE + RADIUS, line, part }] : berries;
}
/** As many as the piece is worth. The last one is cut by the knife when the count is not whole. */
export function berriesOf({ length }: Piece, side: Side, flip: boolean): Berry[] {
  const count = length / LEAST;
  if (side !== 'all') return row(count, count, side === 'back' ? 0 : 1);
  const first = Math.ceil(Math.floor(count) / 2);
  return [...row(first, count / 2, flip ? 1 : 0), ...row(count - first, count / 2, flip ? 0 : 1)];
}
