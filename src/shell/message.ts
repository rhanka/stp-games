import { type ReadonlySignal, signal } from '@preact/signals';

/** Milliseconds that a message stays, and what a long one gets. */
export const READ = 3400;
export const READ_LONG = 6000;
/** Letters of a long message. */
const LONG = 40;

/** What a game says, and who plays, when it has turns. */
export interface Told {
  readonly status: string;
  readonly hint: string;
  readonly turn?: 0 | 1;
}

export interface RoundMessage {
  /** The message on screen, or null. */
  readonly shown: ReadonlySignal<Told | null>;
  tell(told: Told): void;
  /** The board was touched: the player has read it. In a `busy` game, only once it has been there long enough. */
  close(): void;
  /** Shows the latest one again. */
  again(): void;
  /** Behind the pause, nobody reads: the time starts again after it. */
  hold(held: boolean): void;
  stop(): void;
}

/** Two sentences that differ only by their numbers say the same thing: a count that goes down is not news. */
const kindOf = ({ status, hint }: Told) => `${status}\n${hint}`.replace(/\d+/g, '#');

/**
 * The message of the moment, over the scene. It comes when the game says something new, and leaves by itself. A turn that comes back
 * with a sentence already read is shown by the capsule alone. Screen readers do not depend on it: they have the status.
 * `busy`: the hands never stop touching the board, so that a touch does not say that the message was read.
 */
export function createRoundMessage(busy = false): RoundMessage {
  const shown = signal<Told | null>(null);
  const read = new Set<string>();
  let latest: Told | null = null;
  let held = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** When it came, or came back from behind the pause. */
  let since = 0;

  const wait = () => {
    clearTimeout(timer);
    const told = shown.peek();
    if (!told || held) return;
    since = Date.now();
    timer = setTimeout(() => (shown.value = null), [...told.status, ...told.hint].length > LONG ? READ_LONG : READ);
  };
  const show = (told: Told | null) => {
    shown.value = told;
    wait();
  };
  return {
    shown,
    tell(told) {
      const before = latest;
      latest = told;
      const kind = kindOf(told);
      if (before && kind === kindOf(before)) {
        if (shown.peek()) shown.value = told; // the count, in its place: the time goes on
        return;
      }
      // The sentence above it has gone, and the capsule says the rest: no news.
      if (before && !told.status && told.hint === before.hint) {
        if (shown.peek()) shown.value = told;
        return;
      }
      const known = before !== null && before.turn !== told.turn && read.has(kind);
      read.add(kind);
      show(known || !(told.status || told.hint) ? null : told);
    },
    close() {
      const left = busy && shown.peek() && !held ? READ - (Date.now() - since) : 0;
      if (left <= 0) return show(null);
      clearTimeout(timer);
      timer = setTimeout(() => (shown.value = null), left);
    },
    again: () => show(latest),
    hold(value) {
      held = value;
      wait();
    },
    stop: () => clearTimeout(timer),
  };
}
