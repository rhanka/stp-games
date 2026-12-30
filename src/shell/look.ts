// What the shell reads of the look of a game: src/core/look.ts. The build has put it on its card, so nothing here names a game.
import { AGES, type Age } from '../core/ages';
import type { GameLook, MusicId } from '../core/look';

type Looked = { readonly look?: GameLook };

/** Where a game is played. */
export const placeOf = ({ look }: Looked) => look?.place ?? 'table';

/** Who stands for the three levels. */
export const charactersOf = ({ look }: Looked) => look?.characters ?? 'pawns';

/** Something is to be heard in this game, its music or its sounds: the player can then silence it. */
export const isHeardIn = ({ look }: Looked): boolean => look?.music !== undefined || look?.effects === true;

/** The music of a game. `place`: where the round takes place, as the game says it. Without a music of its own, it has that of the game.
 *  `age`: the band chosen on the device; the places' own music is heard from `musicFrom` up, and the younger bands keep the music of the game. */
export function worldOf({ look }: Looked, place?: string, age?: Age): MusicId | undefined {
  const own = look?.musicAt;
  const young = look?.musicFrom !== undefined && age !== undefined && AGES.indexOf(age) < AGES.indexOf(look.musicFrom);
  return own && place !== undefined && !young && Object.hasOwn(own, place) ? own[place] : look?.music;
}
