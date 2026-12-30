// What the shell shows of a game around its own code. Each game says it in src/games/<id>/look.ts: only the build reads that file.
import type { RecordedId } from '../audio/recorded-ids';
import type { WorldId } from '../audio/worlds';
import type { Age } from './ages';

/** The music of a round: a score world, or a recorded loop of `src/audio/recorded.ts`. */
export type MusicId = WorldId | RecordedId;

/** Every field is optional, and so is the file. */
export interface GameLook {
  /**
   * The version of the site it arrived in, as package.json writes it: '0.2.17'. The latest ones are on the shelf of the new games. Those of the first numbering, 0.3.0 to
   * 0.24.5, say '0.2.1', the version that came after it.
   */
  since?: string;
  /** The day it arrived, '2026-12-23', about: its box no longer says that it is new a month later. Without it, that lasts until its first round, or until eight games have come after it. */
  on?: string;
  /** The bands of age that it suits, side by side, from the youngest. Every game says them: docs/AGES.md. */
  ages?: readonly Age[];
  /** Those of its ages for which its box also looks right: it stands among the first ones on the shelf of the age and on those of the categories. */
  looksFor?: readonly Age[];
  /** Bands of age it is not made for: with one of them chosen, it leaves the first page, unless it is pinned. The search still finds it, and its address opens it. */
  notFor?: readonly Age[];
  /** Its place on the shelf of an age that has an order, from 0. The build writes it, from src/core/ageOrder.ts: never in a look.ts. */
  places?: Partial<Record<Age, number>>;
  /** The age it starts from, when that is not the one of its first band: 13 for a story that is written for thirteen and over. */
  from?: number;
  /** The colour of the band under the picture of its box, `#rrggbb`. White has to read on it at 7:1 or more. Without it, one of the colours of the house, always the same. */
  band?: string;
  /** Where the game is played: in the garden, or without it at the table of the living room. */
  place?: 'garden';
  /** The thing drawn on its box stands before its place on the start page, for a game without three characters there. Its `cover.box` can leave out what is `behind`. */
  figure?: true;
  /** Who stands for the three levels: a pawn, a knight and a king, or without it the three pawns of the house. */
  characters?: 'men';
  /** Its music. Without it, and without `effects`, the game is silent, and shows no button for the sound. */
  music?: MusicId;
  /** It has no music and makes sounds of its own with `ctx.sound`: they are heard, and the button for the sound is there. */
  effects?: true;
  /** The places of the game that have a music of their own, by the name that a round gives to its place. */
  musicAt?: Readonly<Record<string, MusicId>>;
  /** The places' own music (`musicAt`) is heard from this band of age up, in the order of `AGES`; the younger
   *  bands keep `music`. Without a chosen age, `musicAt` is heard. Without this field, every age hears `musicAt`. */
  musicFrom?: Age;
}
