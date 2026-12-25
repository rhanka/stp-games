// What a game gives for a round between two devices. The pages of src/duo/ know nothing else of it.
import type { ReadonlySignal } from '@preact/signals';
import type { GameModule } from '../core/contract';
import type { Closing } from '../core/net/closing';
import type { Connection, State } from '../core/net/contract';
import type { Session } from '../core/session';

/** Where the two players are, from the last news of the room. */
export interface Standing {
  /** `waiting`: has never come. `away`: was here, and can come back. */
  readonly other: 'waiting' | 'here' | 'away';
  /** The board has decided: a win, a loss or a draw. */
  readonly ended: boolean;
  /** Who has asked for another round. */
  readonly again: { readonly mine: boolean; readonly theirs: boolean };
}

export interface DuoRound {
  /** The game on this device: for the usual session and canvas. */
  readonly module: GameModule;
  readonly state: ReadonlySignal<State>;
  /** Why it is `closed`, for the page alone. Null when this player has left. */
  readonly closing: ReadonlySignal<Closing | null>;
  /** Null before the first news of the room. */
  readonly standing: ReadonlySignal<Standing | null>;
  /** Starts the session again at each round of the room. Returns what stops it. */
  follow(session: Session): () => void;
  again(): void;
  /** Takes the seat back from another window of the same player. */
  here(): void;
  /** The page is visible again, or the network is back. */
  retry(): void;
  /** The player leaves: the round is over for both. */
  leave(): void;
  /** The page goes, or the service gives no right to play any more. */
  close(): void;
}

export interface DuoGame {
  /** `game` is the usual one, `other` the nickname of the other player. */
  start(game: GameModule, connect: (life?: string) => Connection, other: string): DuoRound;
}
