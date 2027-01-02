import type { FlatTable, FlatTools } from './flat';
import type { Rect, SoundEffect } from '../../core/contract';
import type { createLamps, hold } from './lamps';
import type { Ball, World } from './physics';
import type { caveVeil, createDust, createShow, railLamps, smoke, snow, stars } from './show';
import type { createSounds } from './sounds';
import type { Scenery } from './scenes/types';
import type { Table } from './tables/types';
import type { Story } from './texts';
import type { createView2D } from './view2d';

/** The flat view, what is heard, the dust, what floats over the round, the lamps and the place of their lights, once later.ts is there. */
export const FLAT: {
  make?: typeof createView2D;
  sounds?: typeof createSounds;
  dust?: typeof createDust;
  show?: typeof createShow;
  lamps?: typeof createLamps;
  hold?: typeof hold;
  railLamps?: typeof railLamps;
  caveVeil?: typeof caveVeil;
  smoke?: typeof smoke;
  snow?: typeof snow;
  stars?: typeof stars;
} = {};

/** What one story brings to the game: the default export of its file in `parts/`, loaded when the player chooses it. */
export interface TablePart {
  readonly table: Table;
  readonly story: Story;
  readonly scene: (world: World) => Scenery;
  readonly flat: (tools: FlatTools) => Partial<FlatTable>;
  /** Sounds that only this table has, by part. */
  readonly sounds?: Readonly<Record<string, SoundEffect>>;
  /** For the step of the tutorial that shoots at the first goal, when it is not that of the first table: the ball that waits on a flipper, and what it goes to. */
  readonly aim?: { readonly ball: Partial<Ball>; readonly target: Rect };
}
