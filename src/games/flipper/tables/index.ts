/** The ten tables. A name is the one of the file, of its story in `texts.ts` and of its reference; `id` is the value of the option. */
import alice from './alice';
import arabianNights from './arabian-nights';
import earthToMoon from './earth-to-moon';
import eightyDays from './eighty-days';
import jungleBook from './jungle-book';
import norseMyths from './norse-myths';
import odyssey from './odyssey';
import tales from './tales';
import treasureIsland from './treasure-island';
import twentyThousandLeagues from './twenty-thousand-leagues';
import type { Table } from './types';

export type TableName =
  | 'treasure-island' | 'twenty-thousand-leagues' | 'eighty-days' | 'odyssey' | 'arabian-nights'
  | 'tales' | 'norse-myths' | 'earth-to-moon' | 'alice' | 'jungle-book';

export const TABLES: Readonly<Record<TableName, Table>> = {
  'treasure-island': treasureIsland,
  'twenty-thousand-leagues': twentyThousandLeagues,
  'eighty-days': eightyDays,
  odyssey,
  'arabian-nights': arabianNights,
  tales,
  'norse-myths': norseMyths,
  'earth-to-moon': earthToMoon,
  alice,
  'jungle-book': jungleBook,
};
export const TABLE_NAMES = Object.keys(TABLES) as readonly TableName[];

/** The tables that players can choose. A table comes in when its scenery is done: docs/PINBALL_BUILD.md. */
export const READY: readonly TableName[] = ['treasure-island'];
