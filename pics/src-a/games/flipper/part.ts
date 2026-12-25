import type { FlatTable } from './flat';
import type { Rect, SoundEffect } from '../../core/contract';
import type { Ball, World } from './physics';
import type { createSounds } from './sounds';
import type { Scenery } from './scenes/types';
import type { Table } from './tables/types';
import type { Story } from './texts';
import type { createView2D } from './view2d';

/** The flat view and what is heard, once later.ts is there. */
export const FLAT: { make?: typeof createView2D; sounds?: typeof createSounds } = {};

/** What one story brings to the game: the default export of its file in `parts/`, loaded when the player chooses it. */
export interface TablePart {
  readonly table: Table;
  readonly story: Story;
  readonly scene: (world: World) => Scenery;
  readonly flat: () => FlatTable;
  /** Sounds that only this table has, by part. */
  readonly sounds?: Readonly<Record<string, SoundEffect>>;
  /** For the step of the tutorial that shoots at the first goal, when it is not that of the first table: the ball that waits on a flipper, and what it goes to. */
  readonly aim?: { readonly ball: Partial<Ball>; readonly target: Rect };
}
