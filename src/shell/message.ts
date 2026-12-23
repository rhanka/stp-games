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
  /** The board was touched: the player has read it. */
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
 */
export function createRoundMessage(): RoundMessage {
  const shown = signal<Told | null>(null);
  const read = new Set<string>();
  let latest: Told | null = null;
  let held = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const wait = () => {
    clearTimeout(timer);
    const told = shown.peek();
    if (!told || held) return;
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
      const known = before !== null && before.turn !== told.turn && read.has(kind);
      read.add(kind);
      show(known || !(told.status || told.hint) ? null : told);
    },
    close: () => show(null),
    again: () => show(latest),
    hold(value) {
      held = value;
      wait();
    },
    stop: () => clearTimeout(timer),
  };
}
