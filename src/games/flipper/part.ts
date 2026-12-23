import type { FlatTable } from './flat';
import type { World } from './physics';
import type { Scenery } from './scenes/types';
import type { Table } from './tables/types';
import type { Story } from './texts';

/** What one story brings to the game: the default export of its file in `parts/`, loaded when the player chooses it. */
export interface TablePart {
  readonly table: Table;
  readonly story: Story;
  readonly scene: (world: World) => Scenery;
  readonly flat: () => FlatTable;
}
