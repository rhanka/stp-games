// What the shell shows of a game around its own code. Each game says it in src/games/<id>/look.ts: only the build reads that file.
import type { WorldId } from '../audio/worlds';

/** Every field is optional, and so is the file. */
export interface GameLook {
  /** The colour of the band under the picture of its box, `#rrggbb`. White has to read on it at 7:1 or more. Without it, one of the colours of the house, always the same. */
  band?: string;
  /** Where the game is played: in the garden, or without it at the table of the living room. */
  place?: 'garden';
  /** Who stands for the three levels: a pawn, a knight and a king, or without it the three pawns of the house. */
  characters?: 'men';
  /** Its music. Without it, the game is silent, and shows no button for the sound. */
  music?: WorldId;
  /** The places of the game that have a music of their own, by the name that a round gives to its place. */
  musicAt?: Readonly<Record<string, WorldId>>;
}
