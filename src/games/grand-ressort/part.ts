import type { Renderer } from '../../gl/types';
import type { Renderer3D } from '../../gl3d/types';
import type { Level, LevelData, Mover, State } from '../../platform';
import { LEVELS } from './levels';
import type { WorldId } from './manifest';
import type { ToyLevel } from './toy';

/** Horizontal camera reveal bounds in world tiles, used for wide/upright parity. */
export type RevealBounds = readonly [left: number, right: number];

/** Localised copy carried inside a world part (extracted per language by the build). */
export interface WorldTexts {
  readonly world: string;
  readonly courses: Readonly<Record<string, string>>;
  readonly beats: readonly [entry: string, mid: string, end: string];
}

export interface WorldSlot {
  readonly slot: number;
  readonly id: string;
  readonly revision: number;
  readonly level: () => ToyLevel;
}

/** Typed default export of `parts/<id>.ts`: carries no mutable global registration. */
export interface WorldPart {
  readonly id: WorldId;
  readonly revision: number;
  readonly slots: readonly WorldSlot[];
  readonly texts: WorldTexts;
  readonly flat?: (r: Renderer, level: Level, state: State, px: (x: number) => number, py: (y: number) => number, tile: number, bounds?: RevealBounds) => void;
  readonly solid?: (r: Renderer3D, level: Level, state: State, eye: number, half: number, bounds?: RevealBounds) => void;
}

/** Narrows an untrusted `ctx.part` against the expected world id and revision. Returns null on mismatch. */
export function narrowPart(part: unknown, id: WorldId, revision: number): WorldPart | null {
  if (!part || typeof part !== 'object') return null;
  const candidate = part as Partial<WorldPart>;
  if (candidate.id !== id || candidate.revision !== revision || !Array.isArray(candidate.slots) || !candidate.texts) return null;
  return candidate as WorldPart;
}

/** The last level comes in a file of its own, later.ts, asked for with the game: its data, and how it looks. */
export interface Later {
  readonly level: ToyLevel;
  /** What stands still, and what is behind it. */
  room(r: Renderer3D, level: LevelData, state: State, x: number, half: number, detail: number): void;
  /** False: this one is drawn as in the other levels. */
  mover(r: Renderer3D, level: LevelData, state: State, one: Mover): boolean;
  /** How far behind the picture the toy is, below 0, or before it; and the light that shows where it is while something hides it. */
  depth(level: LevelData, state: State): number;
  hidden(r: Renderer3D, level: LevelData, state: State, depth: number, eye: readonly [x: number, y: number, z: number]): void;
  over(r: Renderer, level: LevelData, state: State, px: (x: number) => number, py: (y: number) => number, tile: number): void;
  flat(r: Renderer, level: LevelData, state: State, one: Mover, box: ArrayLike<number>, px: (x: number) => number, py: (y: number) => number, tile: number): boolean;
}
/** `file`: once it is there. */
export const LATER: { file?: Later } = {};
/** Its name, and its gears: they are read before the file. */
export const LAST = { id: 'boite', gears: 102 } as const;
export const ROAD: readonly string[] = [...LEVELS.map(({ id }) => id), LAST.id];
/** Those that are here now. */
export const levelsNow = (): readonly LevelData[] => (LATER.file ? [...LEVELS, LATER.file.level] : LEVELS);
