/** The garden of the end: a place on the shelves for everything that was written, however much it is, and for its word under them. */
import type { Rect } from '../../core/contract';
import type { Toy } from '../../gl3d/toys/toy';
import { VIEW } from './layout';

/** Metres between two things of a row, at most, and the width that a row can take. */
const PITCH = 1.42;
const WIDTH = 7;
/** Every thing stands at this depth. */
export const SHELF_Z = -1.9;
const LARGEST = 0.75;
export const rowsFor = (count: number): number => (count <= 5 ? 1 : count <= 10 ? 2 : 3);
/** Metres from a shelf to the next one. */
export const stepFor = (count: number): number => (rowsFor(count) === 3 ? 1.15 : 1.5);

/** Measures each toy once. */
export function measured<T>(measure: (toy: Toy) => T): (toy: Toy) => T {
  const known = new Map<Toy, T>();
  return (toy) => {
    if (!known.has(toy)) known.set(toy, measure(toy));
    return known.get(toy)!;
  };
}
/** From the middle of a toy to its sides, and its height. */
export const sizeOf = measured(({ parts }): { readonly left: number; readonly right: number; readonly height: number } => ({
  left: Math.max(0.1, ...parts.map(({ x, width }) => width / 2 - x)),
  right: Math.max(0.1, ...parts.map(({ x, width }) => width / 2 + x)),
  height: Math.max(0.1, ...parts.map(({ y, height }) => y + height / 2)),
}));

const spot = { x: 0, lift: 0, scale: 0 };
/** Place of a thing, from the left to the right and from the top to the bottom, and its size there. The same object at each call: read it at once. */
export function gardenSpot(index: number, count: number, toy: Toy): typeof spot {
  const rows = rowsFor(count);
  const most = Math.ceil(count / rows);
  const row = Math.floor(index / most);
  const here = Math.min(most, count - row * most);
  const pitch = Math.min(PITCH, WIDTH / most);
  const { left, right, height } = sizeOf(toy);
  spot.scale = Math.min(LARGEST, (pitch * 0.96) / (left + right), (stepFor(count) - 0.24) / height);
  spot.x = ((index % most) - (here - 1) / 2) * pitch + ((left - right) / 2) * spot.scale;
  spot.lift = (rows - 1 - row) * stepFor(count);
  return spot;
}
/** The snails, in front of the things. */
export const GUESTS = { x: [-2.4, 2.1], z: 0.8, scale: 0.75 } as const;

/** Seconds before a thing starts to grow: all are there after `GROWN`, whatever their number. */
export const growsAt = (index: number, count: number): number => 0.15 + index * Math.min(0.07, 1 / count);
export const GROWN = 1.55;

const LIST = { x: 12, y: 326, width: 312, row: 25, margin: 9 };
const cell = { x: 0, y: 0, width: 0, size: 0 };
const columnsFor = (count: number) => (count <= 15 ? 3 : 4);
/** Place of a word on the paper: its middle, and the width it can take. The same object at each call. */
export function wordCell(index: number, count: number): typeof cell {
  const columns = columnsFor(count);
  const row = Math.floor(index / columns);
  const here = Math.min(columns, count - row * columns);
  cell.width = LIST.width / columns;
  cell.x = VIEW.width / 2 + ((index % columns) - (here - 1) / 2) * cell.width;
  cell.y = LIST.y + LIST.margin + LIST.row * (row + 0.5);
  cell.size = columns === 3 ? 18 : 15;
  return cell;
}
export const wordPaper = (count: number): Rect =>
  ({ x: LIST.x, y: LIST.y, width: LIST.width, height: Math.ceil(count / columnsFor(count)) * LIST.row + LIST.margin * 2 });
