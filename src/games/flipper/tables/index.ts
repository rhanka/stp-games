/** The thirteen tables, for the tests: the game carries those of `ready.ts` only. A name is the one of the file, of its story in `texts.ts` and of its reference; `id` is the value of the option. */
import alice from './alice';
import arabianNights from './arabian-nights';
import earthToMoon from './earth-to-moon';
import eightyDays from './eighty-days';
import hanselAndGretel from './hansel-and-gretel';
import jungleBook from './jungle-book';
import norseMyths from './norse-myths';
import odyssey from './odyssey';
import sleepingBeauty from './sleeping-beauty';
import tales from './tales';
import jack from './jack-et-le-haricot';
import oz from './magicien-d-oz';
import momotaro from './momotaro';
import theseus from './theseus';
import treasureIsland from './treasure-island';
import twentyThousandLeagues from './twenty-thousand-leagues';
import type { Table } from './types';

export type TableName =
  | 'treasure-island' | 'twenty-thousand-leagues' | 'eighty-days' | 'odyssey' | 'arabian-nights'
  | 'tales' | 'norse-myths' | 'earth-to-moon' | 'alice' | 'jungle-book' | 'hansel-and-gretel' | 'sleeping-beauty' | 'theseus' | 'momotaro' | 'jack-et-le-haricot' | 'magicien-d-oz';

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
  'hansel-and-gretel': hanselAndGretel,
  'sleeping-beauty': sleepingBeauty,
  theseus,
  momotaro,
  'jack-et-le-haricot': jack,
  'magicien-d-oz': oz,
};
export const TABLE_NAMES = Object.keys(TABLES) as readonly TableName[];
