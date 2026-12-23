// What the shell reads of the look of a game: src/core/look.ts. The build has put it on its card, so nothing here names a game.
import type { WorldId } from '../audio/worlds';
import type { GameLook } from '../core/look';

type Looked = { readonly look?: GameLook };

/** Where a game is played. */
export const placeOf = ({ look }: Looked) => look?.place ?? 'table';

/** Who stands for the three levels. */
export const charactersOf = ({ look }: Looked) => look?.characters ?? 'pawns';

/** The music of a game. `place`: where the round takes place, as the game says it. Without a music of its own, it has that of the game. */
export function worldOf({ look }: Looked, place?: string): WorldId | undefined {
  const own = look?.musicAt;
  return own && place !== undefined && Object.hasOwn(own, place) ? own[place] : look?.music;
}
