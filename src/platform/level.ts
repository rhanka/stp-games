/**
 * A level is data: a table of characters, one for each tile, the first row at the top, and lists of what moves. Lengths are in tiles, times in seconds.
 * In the rules x goes to the right and y goes up; the lower left corner of the table is 0, 0. The place of a body is the middle of its feet.
 */
export const TILE = { solid: 1, ledge: 2, ladder: 4, danger: 8, spring: 16, up: 32, down: 64 } as const;

/** What a character stands for: a tile, a mark, or both. */
export interface Sign {
  /** `ledge`: crossed from below, and stood on. `up` and `down`: slopes of one tile, that rise or go down to the right. */
  readonly tile?: keyof typeof TILE;
  /** A solid tile that carries what stands on it: tiles in a second, to the right. */
  readonly belt?: number;
  /** A place that the hero can touch. `start`, `exit`, `lamp` and `piece` have a meaning here; any other name is only told to the game, each time that it is entered. */
  readonly mark?: string;
}

export const SIGNS: Readonly<Record<string, Sign>> = {
  ' ': {}, '.': {},
  '#': { tile: 'solid' }, '=': { tile: 'ledge' }, H: { tile: 'ladder' }, '^': { tile: 'danger' }, S: { tile: 'spring' },
  '/': { tile: 'up' }, '\\': { tile: 'down' }, '>': { tile: 'solid', belt: 3 }, '<': { tile: 'solid', belt: -3 },
  A: { mark: 'start' }, Z: { mark: 'exit' }, L: { mark: 'lamp' }, '*': { mark: 'piece' },
};

/** Seconds of a whole turn, and those by which it is ahead. */
export interface Timed { readonly every: number; readonly ahead?: number }
export interface Area { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

/** A box that moves and carries. `x`, `y`: its lower left corner at rest. One way to move at most: `path` or `turn`. */
export interface Mover extends Timed, Area {
  /** A solid one pushes, and crushes what cannot leave. Else it is a ledge. */
  readonly solid?: boolean;
  /** Goes to these places, from the corner at rest, one after the other, then back in the same way; `round`: from the last one straight to the first. */
  readonly path?: readonly (readonly [number, number])[]; readonly round?: boolean;
  /** Its middle stays on a circle of this radius, and `x`, `y` are the middle of the circle. Below 0: the other way round. */
  readonly turn?: number;
  /** With `turn`: the height of that circle, when it is seen from the side. */
  readonly high?: number;
  /** A piston: shares of the turn that it takes to wait, to strike and to stay out; what is left brings it back. It strikes along `path[0]`. */
  readonly strike?: readonly [wait: number, out: number, stay: number];
  /** Who stands on it when it strikes upwards is thrown as from a spring. */
  readonly throws?: boolean;
  /** A gangway: its floor leans, one side then the other, up to this many tiles for one tile of its width. Not a solid one. */
  readonly lean?: number;
  /** The top of a drum: its floor is round, with this radius. Not a solid one. */
  readonly dome?: number;
  /** What stands on it goes to the right by this many tiles in a second, as on a belt. */
  readonly spin?: number;
  /** Who lands on it is thrown up by so many tiles, as from a spring. */
  readonly bounce?: number;
  /** It goes only when the game says it. `state.own[runs]`: the steps that it has gone; the next number is 1 in a step where it goes, else 0. */
  readonly runs?: number;
}

/** A rope that swings from a point: the hero holds it, climbs along it and leaves it with its speed. `swing`: the widest angle, in turns. */
export interface Rope extends Timed { readonly x: number; readonly y: number; readonly length: number; readonly swing: number }

/** Air that pushes: tiles in a second to the right, and tiles in a second, each second, upwards: over 62 it takes the usual hero off the ground. With `every`, it blows during the share `on` of that time. */
export interface Wind extends Area, Partial<Timed> { readonly push?: number; readonly lift?: number; readonly on?: number }
/** The ladders of this area are closed during the share `on` of each turn; without `every`, when the game says it: `state.shut`. */
export interface Gate extends Area, Partial<Timed> { readonly on?: number }

/** What lives or rolls. */
export interface Kind {
  readonly w: number; readonly h: number;
  /** Tiles in a second along the ground. */
  readonly speed: number;
  /** It turns back at the edge of its floor. Else it falls to the one below. */
  readonly careful?: boolean;
  /** Share of the speed of a fall that is given back. */
  readonly bounce?: number;
  /** It goes down the slopes, whatever the side where it was going. */
  readonly rolls?: boolean;
  /** Chance to go down each ladder that it meets. */
  readonly climbs?: number;
  /** It never touches a wall nor the ground, and goes straight. */
  readonly flies?: boolean;
  /** Who lands on it jumps again: that `ends` it, or it only `lifts`. Else it hurts from every side. */
  readonly top?: 'ends' | 'lifts';
  readonly harmless?: boolean;
  /** Seconds that it lasts. */
  readonly life?: number;
}
export interface Placed { readonly kind: string; readonly x: number; readonly y: number; readonly side?: 1 | -1 }
/** Sends one of a kind again and again. `up`: the speed at which it is thrown upwards. */
export interface Thrower extends Placed, Timed { readonly up?: number }

export interface LevelData {
  readonly id: string;
  readonly rows: readonly string[];
  readonly signs?: Readonly<Record<string, Sign>>;
  readonly movers?: readonly Mover[];
  readonly ropes?: readonly Rope[];
  readonly winds?: readonly Wind[];
  readonly gates?: readonly Gate[];
  readonly kinds?: Readonly<Record<string, Kind>>;
  readonly things?: readonly Placed[];
  readonly throwers?: readonly Thrower[];
  /** Water that comes up, `speed` tiles in a second, up to `to`. After a fall it starts again `below` tiles under the last lamp. */
  readonly water?: { readonly from: number; readonly to: number; readonly speed: number; readonly below?: number };
}

export interface Mark { readonly name: string; readonly x: number; readonly y: number }
export interface Level extends LevelData {
  readonly width: number; readonly height: number;
  /** By row from the bottom, then by column. */
  readonly tiles: Uint8Array; readonly belts: Float64Array;
  readonly start: Mark;
  /** Everything else that can be touched, by columns from the left. */
  readonly marks: readonly Mark[];
}

/** Reads a level, and says in one error everything that is wrong with it. */
export function readLevel(data: LevelData): Level {
  const wrong: string[] = [];
  const signs = { ...SIGNS, ...data.signs };
  const height = data.rows.length;
  const width = Math.max(0, ...data.rows.map((row) => row.length));
  const tiles = new Uint8Array(width * height);
  const belts = new Float64Array(width * height);
  const marks: Mark[] = [];
  data.rows.forEach((row, from) => {
    const y = height - 1 - from;
    if (row.length !== width) wrong.push(`row ${from + 1} has ${row.length} tiles, not ${width}`);
    [...row].forEach((letter, x) => {
      const sign = signs[letter];
      if (!sign) return void wrong.push(`row ${from + 1}, column ${x + 1}: "${letter}" stands for nothing`);
      if (sign.tile) tiles[y * width + x] = TILE[sign.tile];
      if (sign.belt) belts[y * width + x] = sign.belt;
      if (sign.mark) marks.push({ name: sign.mark, x: x + 0.5, y });
    });
  });
  // The top of a ladder is a ledge.
  for (let i = 0; i < tiles.length; i++) if (tiles[i] === TILE.ladder && !((tiles[i + width] ?? 0) & (TILE.ladder | TILE.solid))) tiles[i] |= TILE.ledge;
  marks.sort((a, b) => a.x - b.x || a.y - b.y);
  const starts = marks.filter(({ name }) => name === 'start');
  if (starts.length !== 1) wrong.push(`${starts.length} starts`);
  if (!marks.some(({ name }) => name === 'exit')) wrong.push('no exit');
  for (const { kind } of [...(data.things ?? []), ...(data.throwers ?? [])]) if (!data.kinds?.[kind]) wrong.push(`no kind "${kind}"`);
  (data.movers ?? []).forEach(({ w, path, turn, strike, every, lean, dome, solid }, i) => {
    if (!(every > 0) || (path && turn) || (path && path.length === 0)) wrong.push(`mover ${i + 1} cannot move in this way`);
    if (strike && (!path || strike.reduce((sum, one) => sum + one, 0) >= 1)) wrong.push(`mover ${i + 1} has no time to come back`);
    if ((lean || dome) && solid) wrong.push(`mover ${i + 1} leans: it cannot be solid`);
    if (dome && dome < w / 2) wrong.push(`mover ${i + 1} is wider than its dome`);
  });
  if (wrong.length) throw new Error(`${data.id}: ${wrong.join('; ')}`);
  return { ...data, width, height, tiles, belts, start: starts[0], marks: marks.filter(({ name }) => name !== 'start') };
}

/** Beyond the two sides, a wall; above and below, nothing. */
export const tileAt = (level: Level, x: number, y: number): number => (x < 0 || x >= level.width ? TILE.solid : y < 0 || y >= level.height ? 0 : level.tiles[y * level.width + x]);
