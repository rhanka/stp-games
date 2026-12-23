import { type ReadonlySignal, signal } from '@preact/signals';
import type { GameInstance } from '../core/contract';

/** Milliseconds that a message stays, and what a long one gets. */
export const READ = 3400;
export const READ_LONG = 6000;
/** Letters of a long message. */
const LONG = 40;
/** Letters that two lines hold on the narrowest phone, in the smaller writing of a long message. */
export const TWO_LINES = 66;

/** What a game says, and who plays, when it has turns. */
export interface Told {
  readonly status: string;
  readonly hint: string;
  readonly turn?: 0 | 1;
}

/** What the page shows of it. A sentence that the scene writes itself stays in the hidden status only: nothing is written twice. */
export const toldBy = ({ status, hint, turn, written }: Pick<GameInstance, 'status' | 'hint' | 'turn' | 'written'>): Told =>
  ({ status: written?.value ? '' : status.value, hint: hint?.value ?? '', turn: turn?.value });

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

const lettersOf = ({ status, hint }: Told) => [...status, ...hint].length;

/** What is read at once. A help that does not fit under the sentence comes after it: a message never takes a third line, over the board. */
const partsOf = (told: Told): readonly Told[] =>
  (told.status && told.hint && lettersOf(told) > TWO_LINES ? [{ ...told, hint: '' }, { ...told, status: '' }] : [told]);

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
  let part = 0;
  let held = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const wait = () => {
    clearTimeout(timer);
    const told = shown.peek();
    if (!told || held) return;
    timer = setTimeout(next, lettersOf(told) > LONG ? READ_LONG : READ);
  };
  const show = (told: Told | null, from = 0) => {
    part = from;
    shown.value = told && (told.status || told.hint) ? partsOf(told)[part] ?? null : null;
    wait();
  };
  const next = () => show(latest, part + 1);
  return {
    shown,
    tell(told) {
      const before = latest;
      latest = told;
      const kind = kindOf(told);
      if (before && kind === kindOf(before)) {
        if (shown.peek()) shown.value = partsOf(told)[part] ?? null; // the count, in its place: the time goes on
        return;
      }
      const known = before !== null && before.turn !== told.turn && read.has(kind);
      read.add(kind);
      show(known ? null : told);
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
