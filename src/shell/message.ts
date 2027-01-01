import { type ReadonlySignal, signal } from '@preact/signals';
import type { GameInstance } from '../core/contract';
import { visualUnits } from '../core/words';

/** Milliseconds that a message stays, and what a long one gets. */
export const READ = 3400;
export const READ_LONG = 6000;
/** Letters of a long message. */
const LONG = 40;
/** Letters that two lines hold on the narrowest phone, in the smaller writing of a long message. */
export const TWO_LINES = 66;
/** Letters that one of them holds on a phone of 320 px. */
export const LINE = 36;

/** What a game says, and who plays, when it has turns. */
export interface Told {
  readonly status: string;
  readonly hint: string;
  readonly turn?: 0 | 1;
}

/** What the page shows of it. What the scene writes itself, or the capsule as the step of the round, stays in the hidden status only: nothing is written twice. */
export function toldBy({ status, hint, turn, written, chapter }: Pick<GameInstance, 'status' | 'hint' | 'turn' | 'written' | 'chapter'>): Told {
  const elsewhere = written?.value || (chapter && status.value.startsWith(chapter.value.name));
  return { status: elsewhere ? '' : status.value, hint: hint?.value ?? '', turn: turn?.value };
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

const lettersOf = (text: string) => visualUnits(text, true);

/**
 * What is read at once. A sentence and its help have a line each, one under the other: they say two things, and never run into one another.
 * When one of them is longer than its line, the help comes after the sentence: a message never takes a third line, over the board.
 */
const partsOf = (told: Told): readonly Told[] =>
  (told.status && told.hint && Math.max(lettersOf(told.status), lettersOf(told.hint)) > LINE ? [{ ...told, hint: '' }, { ...told, status: '' }] : [told]);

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
  let part = 0;
  let held = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** When it came, or came back from behind the pause. */
  let since = 0;

  const wait = () => {
    clearTimeout(timer);
    const told = shown.peek();
    if (!told || held) return;
    since = Date.now();
    timer = setTimeout(next, lettersOf(told.status) + lettersOf(told.hint) > LONG ? READ_LONG : READ);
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
      // The sentence above it has gone, and the capsule says the rest: no news.
      if (before && !told.status && told.hint === before.hint) {
        const now = shown.peek();
        if (now?.hint) [shown.value, part] = [told, 0];
        else if (now) show(told);
        return;
      }
      const known = before !== null && before.turn !== told.turn && read.has(kind);
      read.add(kind);
      show(known ? null : told);
    },
    close() {
      if (!busy) return show(null);
      if (!shown.peek() || held) return;
      const left = READ - (Date.now() - since);
      if (left <= 0) return next();
      clearTimeout(timer);
      timer = setTimeout(next, left);
    },
    again: () => show(latest),
    hold(value) {
      held = value;
      wait();
    },
    stop: () => clearTimeout(timer),
  };
}
