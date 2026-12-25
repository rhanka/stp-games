/** A screen read once: its ledges, its ladders and its things, in metres. x goes to the right, y goes down from the top of the table. */
import { type LevelData, type Level, type Mover, readLevel, type Rope } from '../../platform';
import { COLUMNS, ROWS, type Screen, type Spot, spots } from './screens';

export interface Ledge { readonly row: number; readonly left: number; readonly right: number; /** Height of its two ends. */ readonly from: number; readonly to: number; readonly tilts: boolean }
export interface Ladder { readonly column: number; readonly x: number; readonly top: number; readonly bottom: number; /** Row of the ledge at its foot. */ readonly row: number }
export interface Place {
  readonly screen: Screen;
  readonly level: Level;
  readonly ledges: readonly Ledge[];
  readonly ladders: readonly Ladder[];
  /** To be lit, from the lowest; then the one that burns from the start. */
  readonly lamps: readonly Spot[];
  readonly first: Spot;
  readonly start: Spot;
  readonly oil: readonly Spot[];
  /** Openings where a wave rises: first and last column. */
  readonly waves: readonly (readonly [number, number])[];
}

export const heightOn = ({ left, right, from, to }: Ledge, x: number): number => from + ((to - from) * Math.min(1, Math.max(0, (x - left) / (right - left))));

/** What moves by the clock alone, for each screen that has some. */
const MOVERS: Partial<Record<Screen['id'], readonly Mover[]>> = {
  crane: [
    { x: 4, y: 1.4, w: 2, h: 0.3, path: [[0, 8.4]], every: 9 },
    { x: 11, y: 7.4, w: 2, h: 0.3, path: [[0, 6.4]], every: 8 },
    { x: 4, y: 12.9, w: 2, h: 0.3, path: [[6, 0]], every: 8 },
  ],
};
const ROPES: Partial<Record<Screen['id'], readonly Rope[]>> = { crane: [{ x: 6.6, y: 19.6, length: 5, swing: 0.07, every: 3.4 }] };

const levelOf = ({ id, rows }: Screen, ladders: readonly Ladder[]): Level => {
  const nothing = {};
  const data: LevelData = {
    // The table of the engine wants an exit: here a screen ends when its lamps burn, so that one is out of reach.
    id, rows: rows.map((row, i) => (i === 0 ? `Z${row.slice(1)}` : row)),
    signs: { S: { mark: 'start' }, F: { mark: 'lamp' }, '*': { mark: 'piece' }, M: { mark: 'piece' }, o: { mark: 'piece' }, t: { tile: 'ledge' }, L: nothing, w: nothing, '^': nothing, v: nothing, '<': nothing, '>': nothing, '-': nothing, r: nothing },
    movers: MOVERS[id] ?? [], ropes: ROPES[id] ?? [],
    gates: ladders.map(({ column, top, bottom }) => ({ x: column, y: ROWS - bottom, w: 1, h: bottom - top })),
    kinds: { float: { w: 0.84, h: 0.84, speed: 2.3, bounce: 0.82, top: 'lifts', harmless: true } },
  };
  return readLevel(data);
};

const kept = new Map<Screen, Place>();
export function readPlace(screen: Screen): Place {
  const known = kept.get(screen);
  if (known) return known;
  const { rows } = screen;
  const ledges: Ledge[] = [];
  const ladders: Ladder[] = [];
  const top = (row: number, column: number) => rows[row]?.[column] === 'H' && rows[row - 1]?.[column] !== 'H';
  /** The first row of a ladder is a part of its ledge. */
  const sign = (row: number, column: number) => (top(row, column) ? '=' : rows[row][column]);
  for (let row = 0; row < ROWS; row++) for (let left = 0; left < COLUMNS; ) {
    const one = sign(row, left);
    let right = left + 1;
    while (one !== '/' && right < COLUMNS && sign(row, right) === one) right++;
    if (one === '=' || one === '/' || one === 't') ledges.push({ row, left, right, from: row + Number(one === '/'), to: row, tilts: one === 't' });
    left = right;
  }
  for (let column = 0; column < COLUMNS; column++) for (let row = 1; row < ROWS; row++) if (top(row, column)) {
    let foot = row;
    while (rows[foot][column] === 'H') foot++;
    ladders.push({ column, x: column + 0.5, top: row, bottom: foot, row: foot });
  }
  const waves: [number, number][] = [];
  for (const { column } of spots(screen, 'w')) {
    const last = waves.at(-1);
    if (last && last[1] === column - 1) last[1] = column;
    else waves.push([column, column]);
  }
  const place = { screen, level: levelOf(screen, ladders), ledges, ladders, lamps: spots(screen, '*M'), first: spots(screen, 'F')[0], start: spots(screen, 'S')[0], oil: spots(screen, 'o'), waves };
  kept.set(screen, place);
  return place;
}
