// One person of a short list stops play for everybody, two of them open it again: docs/SERVICE_GAMES.md. It never says that a stop is kept before the base and the store both have it.
import type { DatabaseSync } from 'node:sqlite';
import type { Clock } from '../../src/core/net/wire';
import { AGAIN, ANSWER, inTime, shown, type Store } from './copies';

/**
 * An empty file for each stop and each opening: the highest number says how it is, and of two files with the same number `closed` counts. A write that was given up, and arrives long after,
 * has a lower number than what came since: it changes nothing.
 */
const PLAY = 'marks/play/';
const NAME = /^marks\/play\/(\d{13})\.(closed|open)$/;
const [CLOSED, OPEN] = ['closed', 'open'];
/** In the base alone: closed until somebody stops play, or two people open it. */
const LOST = 'lost';
/** Why, and never a word that somebody writes. */
export const WHY = ['trial', 'fault', 'safety', 'attack', 'maintenance', 'mistake', 'repaired', 'unsaid'] as const;
export type Why = (typeof WHY)[number];
export const TOGETHER = 600_000; // milliseconds between the two people who open
const DAY = 86_400_000;
export const TRACE = 365; // days: how long the line of an act is kept, unless the operator says another length
/** On every page where one of these acts is made. */
export const told = (days: number) => ({
  en: `What you do here is kept for ${days} days: your id, the time, what you did and why. Then it is erased.`,
  fr: `Ce que vous faites ici est gardé ${days} jours : votre identifiant, l’heure, ce que vous avez fait et pourquoi. C’est effacé ensuite.`,
});
const SHOWN = 20;

/**
 * Who has just signed in, and whether the list of the operator has them. `createStopList` of cluster-mesh gives it on Sunday 27 December 2026; trial/list.ts holds its place. An id is 43 signs, the
 * same everywhere, and it is not the id of a person of the games: whoever stops play needs no family here.
 */
export interface StopList {
  /** From a sign-in of a minute ago at most, never from the session of a device. */
  here(request: Request): Promise<{ readonly id: string; readonly listed: boolean } | undefined>;
  /** Two different people, and the list has both of them now. It looks at no sign-in: both ids come from `here`, never from a request. */
  areTwo(first: string, second: string): boolean;
}

interface StopsInit {
  base: DatabaseSync;
  store: Store;
  clock: Clock;
  /** One more place for the mark, which a full volume still takes: the file beside the base. */
  beside: { isStopped(): boolean; note(isStopped: boolean): void };
  list: StopList;
  /** The ids of the list now. With less than two, nobody plays at a distance: a service that nobody can stop is not open. */
  listed(): readonly string[];
  /** Days. */
  trace: number;
  /** Of the copies, after each write in the base. */
  written(): void;
  /** `cause` has changed. */
  changed(): void;
  tell(event: 'a stop is not kept' | 'a stop is kept' | `strange name in the bucket: marks/${string}`): void;
}

const TABLES = `CREATE TABLE IF NOT EXISTS play (state TEXT NOT NULL); CREATE TABLE IF NOT EXISTS listed (yes INTEGER);
  CREATE TABLE IF NOT EXISTS tried (number INTEGER NOT NULL);  CREATE TABLE IF NOT EXISTS act (at INTEGER NOT NULL, who TEXT NOT NULL, act TEXT NOT NULL, why TEXT NOT NULL)`;

/** This base comes from a copy, after a volume that was lost: the last stop may have been on that volume alone. */
export function closeLost(base: DatabaseSync): void {
  base.exec(`${TABLES}; BEGIN; DELETE FROM play; INSERT INTO play VALUES ('${LOST}'); COMMIT`);
}

/** Whoever is erased leaves the lines of their sign-ins too. */
export function forgetIn(base: DatabaseSync, ids: readonly string[]): void {
  base.exec(TABLES);
  for (const id of ids) base.prepare('DELETE FROM act WHERE who = ?').run(id);
}

export type Stops = ReturnType<typeof createStops>;

export function createStops({ base, store, clock, beside, list, listed, trace, written, changed, tell }: StopsInit) {
  base.exec(TABLES);
  if (listed().length > 0) base.exec('INSERT INTO listed SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM listed)');
  else if (base.prepare('SELECT 1 FROM listed').get()) throw new NoList('The list of those who can stop play had people, and has nobody');
  const states = base.prepare('SELECT state FROM play').all().map(({ state }) => state);
  let isInBase = states.some((state) => state !== OPEN);
  let isLost = states.includes(LOST);
  let isBeside = beside.isStopped();
  let isStopped = isInBase || isBeside;
  let isRead = false; // the marks of the store
  let highest = Number(base.prepare('SELECT max(number) AS number FROM tried').get()?.number ?? 0); // of all that was seen or tried
  let isKept = false;
  let isSaid = false; // that it is not kept
  let isOver = false;
  let first: { id: string; at: number } | null = null;
  let stops = 0;
  let waiting: { who: string; act: string; why: Why; at: number }[] = []; // the acts that the base has not taken
  let cancel = () => {};
  let line = Promise.resolve(); // one write in the store at a time, in the order in which they were asked

  const write = (state: string | null, acts: typeof waiting) => {
    base.exec('BEGIN IMMEDIATE');
    try {
      if (state !== null) {
        base.exec('DELETE FROM play');
        base.prepare('INSERT INTO play VALUES (?)').run(state);
      }
      for (const { at, who, act, why } of acts) base.prepare('INSERT INTO act VALUES (?, ?, ?, ?)').run(at, who, act, why);
      base.exec('COMMIT');
    } catch (error) {
      if (base.isTransaction) base.exec('ROLLBACK');
      throw error;
    }
  };
  const noteWritten = () => {
    try {
      written();
    } catch { /* the base and the store differ: the next start sees it, and asks every agreement again */ }
  };
  /** By itself, whether somebody acts or not. */
  let cancelOld = () => {};
  const dropOld = () => {
    try {
      if (base.prepare('DELETE FROM act WHERE at <= ?').run(clock.now() - trace * DAY).changes > 0) noteWritten();
    } catch { /* tomorrow */ }
    cancelOld = clock.after(DAY, dropOld);
  };
  const putAs = (state: string) => inTime(clock, store.put(`${PLAY}${String(highest).padStart(13, '0')}.${state}`, new Uint8Array()));
  let closedAt = 0;
  const putMark = async (state: string) => {
    if (state === CLOSED && closedAt > 0 && closedAt === highest) return putAs(state); // the last one that was tried, again: not one more file every five seconds
    highest = Math.max(clock.now(), highest + 1);
    if (state === CLOSED) closedAt = highest;
    try { // before it leaves: the next start has to go above it, also when the store takes it only then
      base.exec(`BEGIN IMMEDIATE; DELETE FROM tried; INSERT INTO tried VALUES (${highest}); COMMIT`);
    } catch (error) {
      if (base.isTransaction) base.exec('ROLLBACK');
      if (state === OPEN) throw error;
    }
    return putAs(state);
  };

  /** Writes the stop where it is still missing, until the base and the store have it. */
  const keep = (): Promise<void> => {
    cancel();
    if (!isBeside) {
      try {
        beside.note(true);
        isBeside = true;
      } catch { /* one place more, no more than that */ }
    }
    if (!isInBase) {
      try {
        write(isLost ? LOST : CLOSED, waiting);
        waiting = [];
        isInBase = true;
      } catch { /* tried again below */ }
      if (isInBase) noteWritten();
    }
    line = line.then(async () => {
      if (!isStopped) return;
      let isInStore = false;
      try {
        await putMark(CLOSED);
        isInStore = true;
      } catch { /* the same */ }
      isKept = isRead && isInStore && isInBase; // before the marks are read, one of them can have a higher number
      if (isKept === isSaid) {
        isSaid = !isKept;
        tell(isKept ? 'a stop is kept' : 'a stop is not kept');
      }
      cancel();
      if (!isKept && !isOver) cancel = clock.after(AGAIN, () => void keep());
    });
    return line;
  };
  const firstNow = () => (first && clock.now() >= first.at && clock.now() - first.at < TOGETHER ? first : null);
  const state = () => ({ kept: isStopped && isKept, waits: isStopped && firstNow() !== null });

  return {
    /** Once the copies have begun. */
    begin: dropOld,
    here: (request: Request) => list.here(request),
    told: told(trace),
    /** Why nobody plays, or null. */
    cause: () => (isStopped ? isLost ? 'the volume was lost, two people of GAMES_STOP_LIST have to open it' as const : 'stopped by a person' as const : listed().length < 2 ? 'nobody can stop it' as const : null),
    /** Nothing of a stop is still to be written. */
    isWritten: () => isRead && (!isStopped || isKept),
    /** Of a stop by a person: whether play is open is said by the service, which knows the other causes. */
    state,
    /** The last ones, for this person of the list. Nobody reads the id of somebody else: the operator has the base for that. The sign-ins of the parents are not shown. */
    actsFor: (id: string) => base.prepare("SELECT at, who = ? AS you, act, why FROM act WHERE act <> 'sign-in' ORDER BY rowid DESC LIMIT ?").all(id, SHOWN).map((one) => ({ ...one, you: one.you === 1 })),
    /** An adult of the games who comes in meanwhile, in the transaction of the accounts. This id has 16 signs, and is never one of the list. */
    noteSignIn: (person: string) => void base.prepare("INSERT INTO act VALUES (?, ?, 'sign-in', 'unsaid')").run(clock.now(), person),

    /** Before play opens for the first time: the names that the store has. A name that is not ours is a doubt, and closes. */
    read(names: readonly string[]): void {
      if (isRead) return;
      const marks = names.filter((name) => name.startsWith(PLAY) && name !== PLAY);
      const strange = marks.filter((name) => !NAME.test(name));
      for (const name of strange) tell(`strange name in the bucket: ${shown(name) as typeof PLAY}`); // one line, and the one to take away
      const seen = marks.flatMap((name) => { const one = NAME.exec(name); return one ? [{ number: Number(one[1]), state: one[2] }] : []; });
      const top = Math.max(0, ...seen.map(({ number }) => number));
      const isClosed = strange.length > 0 || seen.some(({ number, state }) => number === top && state !== OPEN);
      highest = Math.max(highest, top);
      isRead = true;
      if (isClosed && !isStopped) {
        isStopped = true;
        changed();
      }
      if (isStopped) void keep();
    },

    /** Play is closed when this is called, whatever is written after. It answers once both have it, or after `ANSWER`: `kept` says which. */
    async stop(who: string, why: Why): Promise<void> {
      isStopped = true;
      isLost = false; // now it is somebody
      isInBase = false;
      isKept = false;
      first = null;
      stops++;
      changed();
      waiting.push({ at: clock.now(), who, act: 'stop', why });
      let cancelAnswer = () => {};
      await Promise.race([keep(), new Promise<void>((done) => { cancelAnswer = clock.after(ANSWER, done); })]);
      cancelAnswer();
    },

    /** The first yes opens nothing. The second one, of somebody else within `TOGETHER`, opens play once it is written. */
    async open(who: string, why: Why): Promise<'open' | 'waits' | 'failed'> {
      if (!isStopped) return 'open';
      if (!isRead || !isKept) return 'failed'; // the stop first, above every opening that was tried: one of those can still arrive
      const one = firstNow();
      if (!one || !list.areTwo(one.id, who)) {
        try {
          write(null, [{ at: clock.now(), who, act: 'first yes', why }]);
        } catch {
          return 'failed'; // no act without its trace: the first yes does not count
        }
        noteWritten();
        first = { id: who, at: clock.now() };
        return 'waits';
      }
      const own = stops;
      line = line.then(async () => {
        if (own !== stops || !isStopped || !isKept) return;
        cancel();
        isKept = false;
        try {
          await putMark(OPEN); // the base still says closed: a start now is closed
          if (own !== stops) return; // the new stop writes its mark after this one
          if (!list.areTwo(one.id, who)) throw new Error('One of the two is no longer on the list');
          isInBase = false; // until it is known
          isBeside = false;
          beside.note(false);
          write(OPEN, [...waiting, { at: clock.now(), who, act: 'open', why }]);
        } catch {
          void keep();
          return;
        }
        waiting = [];
        isStopped = false;
        isLost = false;
        first = null;
        isSaid = false;
        noteWritten();
        changed();
      });
      await line;
      return isStopped ? 'failed' : 'open';
    },

    /** At an ordinary stop of the program, before the base closes: once more, if it is not kept. */
    async end(): Promise<void> {
      isOver = true;
      cancelOld();
      cancel();
      if (isStopped && !isKept) await keep();
      await line;
      cancel();
    },
  };
}

/** `nobody` is for the first start alone. */
export class NoList extends Error {}
