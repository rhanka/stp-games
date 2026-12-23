/**
 * The tables that players can choose: the only ones that the game carries, with their French texts. A table comes in when its scenery is done:
 * docs/PINBALL_BUILD.md.
 */
import { type Story, TREASURE_ISLAND_FR } from '../texts';
import treasureIsland from './treasure-island';
import type { Table } from './types';

export const READY: readonly { readonly table: Table; readonly story: Story }[] = [{ table: treasureIsland, story: TREASURE_ISLAND_FR }];
