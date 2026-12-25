import type { Level } from '../../platform';
import type { Renderer3D } from '../../gl3d/types';
import type { drawFlat } from './flat';
import type { Room } from './rooms';
import type { Moving } from './waterworks3d';
import type { Jet } from './breath';
import type { DeeperTexts } from './words';

/** What later.ts brings: the rooms under the first one with all that is only in them, and the flat view. */
export interface Later {
  readonly rooms: readonly Room[];
  readonly words: DeeperTexts;
  readonly flat: typeof drawFlat;
  urchins(r: Renderer3D, level: Level, detail: boolean): void;
  vents(r: Renderer3D, jets: readonly Jet[]): void;
  asleep(r: Renderer3D, level: Level): void;
  waterworks(r: Renderer3D, moving: Moving): void;
}
/** `file`: once it is there. */
export const LATER: { file?: Later } = {};
