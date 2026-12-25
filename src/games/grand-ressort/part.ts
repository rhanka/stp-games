import type { Renderer } from '../../gl/types';
import type { Renderer3D } from '../../gl3d/types';
import type { LevelData, Mover, State } from '../../platform';
import { LEVELS } from './levels';
import type { ToyLevel } from './toy';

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
