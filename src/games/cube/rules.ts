/**
 * Quart de tour: a cube of three layers on each side. The state is the colour seen at each of the 54 places, always from the same eye: what turns
 * is the cube, never the names of the faces. No DOM, no GL.
 *
 * x goes to the right, y up, z towards the player, as in the scene.
 */
import { randomInt } from '../../core/random';

export type Axis = 0 | 1 | 2;
export type Vec = readonly [x: number, y: number, z: number];
/** Faces by their place: up, right, front, down, left, back. A colour is the number of the face where it was on the cube at the start. */
export const FACES = ['U', 'R', 'F', 'D', 'L', 'B'] as const;
export type Face = 0 | 1 | 2 | 3 | 4 | 5;
export const [U, R, F, D, L, B] = [0, 1, 2, 3, 4, 5] as const;

/** Nine places a face, row by row. */
export type Cube = Uint8Array;

/** Where a face looks, then the way of its columns and of its rows when one looks at it on the flat drawing. */
export const FRAMES: readonly { readonly normal: Vec; readonly across: Vec; readonly down: Vec }[] = [
  { normal: [0, 1, 0], across: [1, 0, 0], down: [0, 0, 1] },
  { normal: [1, 0, 0], across: [0, 0, -1], down: [0, -1, 0] },
  { normal: [0, 0, 1], across: [1, 0, 0], down: [0, -1, 0] },
  { normal: [0, -1, 0], across: [1, 0, 0], down: [0, 0, -1] },
  { normal: [-1, 0, 0], across: [0, 0, 1], down: [0, -1, 0] },
  { normal: [0, 0, -1], across: [-1, 0, 0], down: [0, -1, 0] },
];

export interface Place { readonly face: Face; /** Of the small cube that carries it, each from -1 to 1. */ readonly at: Vec; readonly normal: Vec }

const add = (a: Vec, b: Vec, times = 1): Vec => [a[0] + b[0] * times, a[1] + b[1] * times, a[2] + b[2] * times];
export const PLACES: readonly Place[] = FRAMES.flatMap(({ normal, across, down }, face) => Array.from({ length: 9 }, (_, i): Place => ({
  face: face as Face, at: add(add(normal, across, (i % 3) - 1), down, Math.floor(i / 3) - 1), normal,
})));
const keyOf = (at: Vec, normal: Vec) => at.reduce((sum, v) => sum * 3 + v + 1, 0) * 27 + normal.reduce((sum, v) => sum * 3 + v + 1, 0);
const INDEX = new Map(PLACES.map(({ at, normal }, i) => [keyOf(at, normal), i]));
/** The place of a small cube that looks along `normal`. */
export const placeAt = (at: Vec, normal: Vec): number => INDEX.get(keyOf(at, normal))!;
export const faceTowards = (normal: Vec): Face => FRAMES.findIndex((frame) => frame.normal.every((v, i) => v === normal[i])) as Face;

/** A turn of some layers around an axis. */
export interface Move {
  readonly axis: Axis;
  /** Bits for the layers at -1, 0 and 1. */
  readonly layers: number;
  /** Quarters, counterclockwise when the axis points at the eye: 1 to 3. */
  readonly quarters: number;
}
export const WHOLE = 7;
export const isWhole = (move: Move): boolean => move.layers === WHOLE;
export const inLayers = (at: Vec, axis: Axis, layers: number): boolean => ((layers >> (at[axis] + 1)) & 1) === 1;

const quarter = ([x, y, z]: Vec, axis: Axis): Vec => (axis === 0 ? [x, 0 - z, y] : axis === 1 ? [z, y, 0 - x] : [0 - y, x, z]);
export function rotated(vec: Vec, axis: Axis, quarters: number): Vec {
  let out = vec;
  for (let i = 0; i < quarters; i++) out = quarter(out, axis);
  return out;
}

/** For each place, the one whose colour comes there. Made once for each of the 84 turns. */
const tables = new Map<number, Uint8Array>();
function tableOf({ axis, layers, quarters }: Move): Uint8Array {
  const key = axis * 32 + layers * 4 + quarters;
  let table = tables.get(key);
  if (!table) {
    table = Uint8Array.from(PLACES, (_, i) => i);
    for (const [i, { at, normal }] of PLACES.entries()) {
      if (inLayers(at, axis, layers)) table[placeAt(rotated(at, axis, quarters), rotated(normal, axis, quarters))] = i;
    }
    tables.set(key, table);
  }
  return table;
}

export const SOLVED: Cube = Uint8Array.from(PLACES, ({ face }) => face);
export function turned(cube: Cube, move: Move): Cube {
  const table = tableOf(move);
  const next = new Uint8Array(54);
  for (let i = 0; i < 54; i++) next[i] = cube[table[i]];
  return next;
}
export const turnedBy = (cube: Cube, moves: readonly Move[]): Cube => moves.reduce(turned, cube);
export const inverse = (move: Move): Move => ({ ...move, quarters: 4 - move.quarters });
export const undoing = (moves: readonly Move[]): Move[] => [...moves].reverse().map(inverse);
export const sameMove = (a: Move, b: Move): boolean => a.axis === b.axis && a.layers === b.layers && a.quarters === b.quarters;
export const sameCube = (a: Cube, b: Cube): boolean => a.every((color, i) => color === b[i]);
export const isSolved = (cube: Cube): boolean => cube.every((color, i) => color === cube[i - (i % 9)]);

/** Clockwise, seen from in front of the face. The three middle layers follow L, D and F, and the whole cube follows R, U and F. */
const LETTERS: Readonly<Record<string, Move>> = {
  U: { axis: 1, layers: 4, quarters: 3 }, R: { axis: 0, layers: 4, quarters: 3 }, F: { axis: 2, layers: 4, quarters: 3 },
  D: { axis: 1, layers: 1, quarters: 1 }, L: { axis: 0, layers: 1, quarters: 1 }, B: { axis: 2, layers: 1, quarters: 1 },
  M: { axis: 0, layers: 2, quarters: 1 }, E: { axis: 1, layers: 2, quarters: 1 }, S: { axis: 2, layers: 2, quarters: 3 },
  x: { axis: 0, layers: WHOLE, quarters: 3 }, y: { axis: 1, layers: WHOLE, quarters: 3 }, z: { axis: 2, layers: WHOLE, quarters: 3 },
};
/** "R U2 F'": a letter, then 2 for half a turn or ' for the other way. */
export function moveOf(name: string): Move {
  const move = LETTERS[name[0]];
  return name[1] === '2' ? { ...move, quarters: 2 } : name[1] === '\'' ? inverse(move) : move;
}
export const movesOf = (names: string): Move[] => names.split(' ').filter(Boolean).map(moveOf);
/** The letter of a layer. */
export const letterOf = ({ axis, layers }: Pick<Move, 'axis' | 'layers'>): string => Object.keys(LETTERS).find((letter) => LETTERS[letter].axis === axis && LETTERS[letter].layers === layers)!;
export function nameOf(move: Move): string {
  const letter = letterOf(move);
  return letter + (move.quarters === 2 ? '2' : move.quarters === LETTERS[letter].quarters ? '' : '\'');
}
/** In turns of a face: a middle layer is the two others, turned the other way. The whole cube costs nothing. */
export const costOf = ({ layers }: Move): number => (layers === WHOLE ? 0 : layers === 2 ? 2 : 1);

/** What a row of turns costs: the same layer turned several times in a row is one turn, or none when it is back. */
export function costOfAll(moves: readonly Move[]): number {
  const kept: Move[] = [];
  for (const move of moves) {
    if (isWhole(move)) {
      kept.push(move); // costs nothing, and gives other places to the layers
      continue;
    }
    const last = kept[kept.length - 1];
    if (!last || last.axis !== move.axis || last.layers !== move.layers) kept.push(move);
    else {
      kept.pop();
      const quarters = (last.quarters + move.quarters) % 4;
      if (quarters > 0) kept.push({ ...move, quarters });
    }
  }
  return kept.reduce((sum, move) => sum + costOf(move), 0);
}

/** Of the last turns, `limit` or fewer that solve it, or null. Quick up to four: about fifty thousand positions. */
export function shortest(cube: Cube, limit: number, last = -1): Move[] | null {
  if (isSolved(cube)) return [];
  if (limit === 0) return null;
  for (let face = 0; face < 6; face++) {
    // Never the same face twice, and two faces that look away from each other in one order only.
    if (face === last || (face + 3 === last)) continue;
    const { axis, layers } = LETTERS[FACES[face]];
    for (let quarters = 1; quarters < 4; quarters++) {
      const move = { axis, layers, quarters };
      const rest = shortest(turned(cube, move), limit - 1, face);
      if (rest) return [move, ...rest];
    }
  }
  return null;
}

export type Depth = 'facile' | 'moyen' | 'difficile';
export const TURNS: Readonly<Record<Depth, number>> = { facile: 4, moyen: 9, difficile: 25 };

/** Turns of faces, never two in a row on the same axis: none of them takes another one back. */
export function scramble(random: () => number, count: number): Move[] {
  const moves: Move[] = [];
  let last = -1;
  while (moves.length < count) {
    // One of the four faces that are not on the axis of the last turn: nothing is drawn twice.
    const faces = [0, 1, 2, 3, 4, 5].filter((one) => one % 3 !== last);
    const face = faces[randomInt(random, faces.length)];
    last = face % 3;
    const { axis, layers } = LETTERS[FACES[face]];
    moves.push({ axis, layers, quarters: 1 + randomInt(random, 3) });
  }
  return moves;
}
/** Mixes that need as many turns as they have. The first ones of these are the puzzles of a chance that would never give any. */
const SURE = 'R U F L\'';
/** Mixes that are tried. */
const TRIES = 60;
/** Exactly `count` turns away from the end, four at most: no shorter way exists. */
export function puzzle(random: () => number, count: number): Cube {
  for (let i = 0; i < TRIES; i++) {
    const cube = turnedBy(SOLVED, scramble(random, count));
    if (!shortest(cube, count - 1)) return cube;
  }
  return turnedBy(SOLVED, movesOf(SURE).slice(0, count));
}

export const written = (cube: Cube): string => cube.join('');
/** A text that is not a cube gives null. Whether it can be solved is for the method to say. */
export function read(text: unknown): Cube | null {
  if (typeof text !== 'string' || !/^[0-5]{54}$/.test(text)) return null;
  const cube = Uint8Array.from(text, Number);
  const whole = [0, 1, 2, 3, 4, 5].every((color) => cube.filter((one) => one === color).length === 9 && [4, 13, 22, 31, 40, 49].some((centre) => cube[centre] === color));
  return whole ? cube : null;
}
export const writtenMoves = (moves: readonly Move[]): string => moves.map(nameOf).join(' ');
export const readMoves = (text: unknown): Move[] => (typeof text === 'string' && /^([UDLRFBMESxyz][2']?( |$))*$/.test(text) ? movesOf(text) : []);

/** The small cubes that can be seen: six centres, twelve edges and eight corners. */
export const CUBIES: readonly Vec[] = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z): Vec => [x, y, z]))).filter((at) => at.some(Boolean));
export const sidesOf = (at: Vec): number => at.filter(Boolean).length;
const numberOf = ([x, y, z]: Vec) => (x + 1) * 9 + (y + 1) * 3 + z + 1;
const HELD: readonly number[][] = Array.from({ length: 27 }, (_, number) => PLACES.flatMap(({ at }, i) => (numberOf(at) === number ? [i] : [])));
/** The places of a small cube, one for each of its colours. */
export const placesOf = (at: Vec): readonly number[] => HELD[numberOf(at)];
