/**
 * Who may play with whom, and the seats that follow from it. All that the site knows of accounts is here: a real provider speaks to the accounts,
 * the one of the tests to nobody. Whatever it answers late, wrong or not at all is a refusal.
 */
import type { Connection } from '../core/net/contract';
import type { Clock } from '../core/net/wire';
import type { Nickname } from './words';

/** As the pages show them: ./accounts reads them. */
export interface Me {
  /** Opaque: never shown. */
  readonly id: string;
  /** The only thing shown of a person: two words of ./words, in the language of this device. */
  readonly nickname: string;
  /** An adult answers for a child. */
  readonly kind: 'child' | 'adult';
}

export interface Friend {
  readonly id: string;
  readonly nickname: string;
  /** `waiting`: I have asked, and nobody has answered yet. `no`: the answer was no. A right that is withdrawn later is not told here: it is a refusal of `mayPlay`. */
  readonly link: 'waiting' | 'friend' | 'no';
  /** The game in which this friend waits for me now. */
  readonly calls?: string;
}

/** A place in a round, for a player who may play. */
export interface Place {
  /** Milliseconds, from now on, that the right to play lasts if nobody can check it again. */
  readonly lasts: number;
  /** `life`: the room that this page already knows. It then never enters another one. */
  connect(life?: string): Connection;
  /** Checks the right again. Gives, in milliseconds from the question, how long it lasts now; anything else renews nothing. */
  renew(): Promise<unknown>;
  /** I no longer wait for this friend. */
  leave(): void;
}

export interface Players {
  /** A `Person` of ./accounts. Anything else: nobody has an account open on this device. */
  me(): Promise<unknown>;
  /** Tells my friends now, then at each change: a list of `Contact`. Returns what stops it. */
  follow(tell: (friends: unknown) => void): () => void;
  /** Asks to connect with this nickname. It never says whether somebody has it. */
  ask(nickname: Nickname): Promise<void>;
  /** Takes back what I have asked, or removes an answer that was no. */
  cancel(friend: string): Promise<void>;
  /** 'yes' and nothing else is a yes. */
  mayPlay(friend: string): Promise<unknown>;
  /** Opens a round with this friend, or joins the one that they have opened. */
  open(game: string, friend: string): Promise<Place | null>;
}

/** Milliseconds for an answer that a player waits for. */
export const PATIENCE = 8000;

/** What this promise gives, or null when it fails or takes too long. */
export function inTime<T>(clock: Clock, ask: () => Promise<T>, ms = PATIENCE, late?: (value: T) => void): Promise<T | null> {
  return new Promise((done) => {
    let over = false;
    const cancel = clock.after(ms, () => {
      over = true;
      done(null);
    });
    const end = (value: T | null) => {
      cancel();
      if (!over) done(value);
      else if (value !== null) late?.(value);
    };
    new Promise<T>((given) => given(ask())).then(end, () => end(null));
  });
}

export const mayPlay = async (players: Players, friend: string, clock: Clock): Promise<boolean> =>
  (await inTime(clock, () => players.mayPlay(friend))) === 'yes';

const isPlace = (place: Place | null): place is Place =>
  typeof place?.connect === 'function' && typeof place.renew === 'function' && typeof place.leave === 'function' && isTime(place.lasts);
const isTime = (ms: unknown): ms is number => typeof ms === 'number' && Number.isFinite(ms) && ms > 0;

/** The place in a round with this friend, once the right to play was given again just now. Null in every other case. */
export async function takePlace(players: Players, game: string, friend: string, clock: Clock): Promise<Place | null> {
  if (!await mayPlay(players, friend, clock)) return null;
  const place = await inTime(clock, () => players.open(game, friend), PATIENCE, (late) => late?.leave?.());
  return isPlace(place) ? place : null;
}

/**
 * Follows the right to play during a round: asks again long before its end, then more and more often, so that one slow answer cuts nothing. An answer
 * counts from its question. Without one, `end` is called when the right ends. Returns what stops all this.
 */
export function keepRight(place: Pick<Place, 'lasts' | 'renew'>, clock: Clock, end: () => void): () => void {
  let until = clock.now() + place.lasts;
  let over = false;
  let cancelEnd = () => {};
  let cancelAsk = () => {};
  const stop = () => {
    over = true;
    cancelEnd();
    cancelAsk();
  };
  /** Asks at the middle of the whole time, not of what is left: a slow answer would come closer to the end each time. */
  const plan = (lasts: number) => {
    cancelEnd();
    cancelAsk();
    cancelEnd = clock.after(until - clock.now(), () => {
      stop();
      end();
    });
    cancelAsk = clock.after(Math.max(1000, until - lasts / 2 - clock.now()), ask);
  };
  const ask = () => {
    const asked = clock.now();
    cancelAsk = clock.after(Math.max(1000, (until - asked) / 2), ask);
    new Promise<unknown>((given) => given(place.renew())).then((lasts) => {
      if (over || !isTime(lasts) || asked + lasts <= until) return;
      until = asked + lasts;
      plan(lasts);
    }, () => {});
  };
  plan(place.lasts);
  return stop;
}
