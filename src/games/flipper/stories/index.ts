/** The thirteen stories in both languages, for the tests: a part of the game imports one file, and says the language of the page. The name is that of the table. */
import type { TableName } from '../tables';
import type { Lang, Story } from '../texts';
import * as alice from './alice';
import * as arabianNights from './arabian-nights';
import * as earthToMoon from './earth-to-moon';
import * as eightyDays from './eighty-days';
import * as hanselAndGretel from './hansel-and-gretel';
import * as jungleBook from './jungle-book';
import * as norseMyths from './norse-myths';
import * as odyssey from './odyssey';
import * as sleepingBeauty from './sleeping-beauty';
import * as tales from './tales';
import * as jack from './jack-et-le-haricot';
import * as oz from './magicien-d-oz';
import * as momotaro from './momotaro';
import * as theseus from './theseus';
import * as treasureIsland from './treasure-island';
import * as twentyThousandLeagues from './twenty-thousand-leagues';

const both = ({ fr, en }: { fr: Story; en: Story }) => ({ fr, en });

/** For each table: title, source, then for each step of the data its name, its goal and what is said when it is done. */
export const STORIES: Readonly<Record<TableName, Readonly<Record<Lang, Story>>>> = {
  'treasure-island': both(treasureIsland),
  'twenty-thousand-leagues': both(twentyThousandLeagues),
  'eighty-days': both(eightyDays),
  odyssey: both(odyssey),
  'arabian-nights': both(arabianNights),
  tales: both(tales),
  'norse-myths': both(norseMyths),
  'earth-to-moon': both(earthToMoon),
  alice: both(alice),
  'jungle-book': both(jungleBook),
  'hansel-and-gretel': both(hanselAndGretel),
  'sleeping-beauty': both(sleepingBeauty),
  theseus: both(theseus),
  momotaro: both(momotaro),
  'jack-et-le-haricot': both(jack),
  'magicien-d-oz': both(oz),
};
