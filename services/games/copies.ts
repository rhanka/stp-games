// The copies of the base, away from its volume. They are private, with a key of their own.
// Whatever can be older than a no comes back without any yes and without any device:
// - Each copy says in its own file that it is one, and the living base never does. A start on a copy withdraws everything, except on the last copy of an ordinary stop: a token in
//   the store names it by its digest, and any start uses the token up.
// - Nothing is ever deleted here: the store lets the copies expire after seven days by itself, whoever was erased with them, and keeps the marks.
// - Each change draws a mark, kept in the base, then in the store. At the start, a base whose mark is not the one of the store withdraws everything: a volume was set back.
//   So a hard stop on the living base withdraws nothing, unless it falls in the middle of a writing, between the two writings of a mark, or while the store is away: then every agreement is asked again.
//   What this cannot see: a volume set back to a moment whose mark the store still has. Only « delete the base first », in docs/SERVICE_GAMES.md, covers it.
// One program alone holds a base: the start is refused while another one has it.
import { createHash, randomUUID } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { type Clock, pageClock } from '../../src/core/net/wire';
import { LATE } from './s3';

/** S3 takes this place on line. The names say a time, and nothing of anyone. Only `copies/` expires; the key of the service cannot delete. */
export interface Store {
  put(name: string, bytes: Uint8Array): Promise<void>;
  get(name: string): Promise<Uint8Array>;
  list(): Promise<string[]>;
}

export const QUIET = 2000; // milliseconds after a write: several of them make one copy
export const PACE = 60_000; // between two copies, whatever is written, and after a failure
export const AGAIN = 5000; // a mark that has not reached the store
export const SILENT = 10_000; // a store that does not answer
export const EVERY = 23 * 3_600_000; // the oldest that the last copy can be while the service runs: under a day, with an hour to try again
type From = 'file' | 'old file' | 'last copy' | 'copy' | 'nothing';
const LIVING = 'marks/living';
const TOKEN = 'marks/last-copy';
const USED = 'used';
const NAME = /^copies\/(\d{13})\.sqlite$/;

const inTime = <T>(clock: Clock, work: Promise<T>): Promise<T> => new Promise((done, failed) => {
  const cancel = clock.after(SILENT, () => failed(new Error('The store does not answer')));
  void work.then(done, failed).finally(cancel);
});

const digestOf = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

/** A write is on the disk when it answers, the end of its journal included. */
function openFile(file: string): DatabaseSync {
  const base = new DatabaseSync(file);
  base.exec('PRAGMA journal_mode = DELETE; PRAGMA synchronous = EXTRA'); // never a -wal, whatever the file says
  return base;
}

/** Held until `close`, or until the end of the program, whatever it is. */
function hold(file: string): DatabaseSync {
  const lock = new DatabaseSync(`${file}.lock`);
  try {
    lock.exec('BEGIN EXCLUSIVE');
  } catch {
    lock.close();
    throw new Error('Another program holds this base');
  }
  return lock;
}

const isCopy = (base: DatabaseSync) => base.prepare("SELECT 1 FROM sqlite_master WHERE name = 'i_am_a_copy'").get() !== undefined;

function markOf(base: DatabaseSync): string | undefined {
  base.exec('CREATE TABLE IF NOT EXISTS living (mark TEXT NOT NULL)');
  return base.prepare('SELECT mark FROM living').get()?.mark as string | undefined;
}

function wordOf(base: DatabaseSync): string | undefined {
  base.exec('CREATE TABLE IF NOT EXISTS way_back (word TEXT NOT NULL)');
  return base.prepare('SELECT word FROM way_back').get()?.word as string | undefined;
}

/** What a base that is gone has left would be read into the next one. `.doubt` is ours. */
const BESIDE = ['-journal', '-wal', '-shm', '.doubt'];
const clear = (file: string) => { for (const left of BESIDE) rmSync(`${file}${left}`, { force: true }); };

function sync(path: string): void {
  const opened = openSync(path, 'r');
  fsyncSync(opened);
  closeSync(opened);
}

/** The file beside the base takes its place, with all that was done in it, in one go: a stop before or after leaves the one or the other. */
function takePlace(part: string, file: string): void {
  sync(part);
  clear(file);
  renameSync(part, file);
  sync(dirname(file));
}

/** The digest of the last copy of an ordinary stop. It serves once: `isLeft` when the store may still have it. */
async function takeToken(store: Store, clock: Clock): Promise<{ digest: string | null; isLeft: boolean }> {
  try {
    if (!(await inTime(clock, store.list())).includes(TOKEN)) return { digest: null, isLeft: false };
    const digest = Buffer.from(await inTime(clock, store.get(TOKEN))).toString();
    if (digest === USED) return { digest: null, isLeft: false };
    await inTime(clock, store.put(TOKEN, Buffer.from(USED)));
    return { digest, isLeft: false };
  } catch {
    return { digest: null, isLeft: true };
  }
}

export type Opened = Awaited<ReturnType<typeof openBase>>;

/**
 * Opens the base of this file, or of the last copy that can be read when there is no file. Without a copy, a new one.
 * `wayBack`: a word of the operator. Each new word withdraws everything, once, whatever the file proves.
 */
export async function openBase(file: string, store: Store, withdrawAll: (base: DatabaseSync) => void, clock: Clock = pageClock, wayBack = '') {
  const lock = hold(file);
  const part = `${file}.part`;
  const opened = (found: From, isTokenLeft: boolean, base = openFile(file)) => {
    const isAsked = wayBack !== '' && wordOf(base) !== wayBack;
    if (isAsked) {
      withdrawAll(base);
      base.exec('DELETE FROM way_back'); // after the withdrawal: a stop between the two withdraws once more
      base.prepare('INSERT INTO way_back VALUES (?)').run(wayBack);
    }
    const from: From = isAsked && found !== 'nothing' ? 'old file' : found;
    return {
      base, from, isTokenLeft,
      close() {
        base.close();
        lock.close();
      },
    };
  };
  /** An empty file is a whole base for SQLite: a copy has to say that it is one. */
  const isWhole = () => {
    try {
      const base = openFile(part);
      try {
        return isCopy(base) && (base.prepare('PRAGMA integrity_check').get() as { integrity_check: string }).integrity_check === 'ok';
      } finally {
        base.close();
      }
    } catch {
      return false;
    }
  };
  /** Makes the living base of the copy in `part`. If it fails, the start does: an older copy, or an empty base, would hide it. */
  const bringBack = (isWithdrawn: boolean) => {
    const base = openFile(part);
    try {
      if (isWithdrawn) withdrawAll(base);
      base.exec('DROP TABLE IF EXISTS i_am_a_copy');
    } finally {
      base.close();
    }
    takePlace(part, file);
  };

  try {
    rmSync(part, { force: true }); // of a start that did not come to its end
    clear(part);
    if (!existsSync(file)) clear(file);
    const token = await takeToken(store, clock);
    if (existsSync(file)) {
      // A write that was cut has left it, or another base: SQLite reads it into this one, its mark included, and nothing is proved.
      const isAlone = !BESIDE.some((left) => existsSync(`${file}${left}`));
      if (!isAlone) { // to open the base takes the journal away: a start that dies before the withdrawal leaves this to the next one
        writeFileSync(`${file}.doubt`, '');
        sync(dirname(file));
      }
      const base = openFile(file);
      if (isCopy(base)) { // somebody has put it there
        base.prepare('VACUUM INTO ?').run(part);
        base.close();
        bringBack(true);
        return opened('copy', token.isLeft);
      }
      const mark = token.isLeft || !isAlone ? null : await inTime(clock, store.get(LIVING)).then((bytes) => Buffer.from(bytes).toString(), () => null); // missing, or silent
      if (mark !== null && markOf(base) === mark) return opened('file', false, base);
      withdrawAll(base);
      if (!isAlone) {
        rmSync(`${file}.doubt`);
        sync(dirname(file));
      }
      return opened('old file', token.isLeft, base);
    }
    let isLast = true;
    for (const name of (await inTime(clock, store.list())).filter((one) => NAME.test(one)).sort().reverse()) {
      const bytes = await inTime(clock, store.get(name)); // a store that does not answer stops the start: an empty base would hide what is lost
      const isStopped = isLast && token.digest === digestOf(bytes);
      isLast = false;
      writeFileSync(part, bytes, { mode: 0o600 });
      if (!isWhole()) {
        rmSync(part, { force: true });
        clear(part);
        continue; // the one before
      }
      bringBack(!isStopped);
      return opened(isStopped ? 'last copy' : 'copy', token.isLeft);
    }
    return opened('nothing', token.isLeft);
  } catch (error) {
    lock.close();
    throw error;
  }
}

interface CopiesInit {
  opened: Opened;
  file: string;
  store: Store;
  clock: Clock;
  failed(): void;
  /** The oldest change that the store has not had is `LATE` old: `isLate` is true from now on, until none is that old. */
  late?(): void;
}

/** Marks each change, and copies the base a little after. What fails stops nobody, and is tried again. */
export function createCopies({ opened, file, store, clock, failed, late = () => {} }: CopiesInit) {
  const { base, from } = opened;
  let { isTokenLeft } = opened;
  let mark = markOf(base);
  let sent = from === 'file' ? mark : undefined; // the one that the store has
  let sending = false;
  let sends = Promise.resolve();
  let cancelSend = () => {};
  let cancelLate: (() => void) | null = null;
  let isLate = false;
  let next: number | null = null; // when the first change came after the mark that is on its way
  const wait = (since: number) => {
    if (!isLate) cancelLate ??= clock.after(Math.max(0, Math.min(LATE, since + LATE - clock.now())), () => {
      isLate = true;
      late();
    });
  };
  /** The mark on its way has arrived: the oldest change that is missing is now `next`. */
  const arrived = () => {
    cancelLate?.();
    cancelLate = null;
    if (next === null || clock.now() - next < LATE) isLate = false;
    if (next !== null) wait(next);
  };
  /** One at a time, and the last one only: many changes at once cost two writes in the store. */
  const send = (): Promise<void> => {
    cancelSend();
    if (sending) return sends;
    sending = true;
    sends = (async () => {
      try {
        if (isTokenLeft) await inTime(clock, store.put(TOKEN, Buffer.from(USED)));
        isTokenLeft = false;
        while (sent !== mark) {
          const own = mark!;
          next = null;
          await inTime(clock, store.put(LIVING, Buffer.from(own)));
          sent = own;
          arrived();
        }
      } catch {
        failed();
        cancelSend = clock.after(AGAIN, () => void send());
      }
      sending = false;
    })();
    return sends;
  };
  if (mark === undefined) base.prepare('INSERT INTO living VALUES (?)').run('');
  const keep = base.prepare('UPDATE living SET mark = ?');
  let isDoubted = false;
  const renew = () => {
    mark = randomUUID();
    try {
      keep.run(isDoubted ? '' : mark);
    } finally {
      next ??= clock.now();
      wait(next);
      void send(); // also when the base has not taken it: the two differ, and nothing is proved
    }
  };
  if (from !== 'file') renew();

  let cancelDaily = () => {};
  let isStopped = false;
  /** Also when nothing changes: the copies expire. */
  const daily = (last: number) => {
    cancelDaily();
    if (!isStopped) cancelDaily = clock.after(Math.max(0, Math.min(last, clock.now()) + EVERY - clock.now()), () => plan());
  };
  let cancelCopy: (() => void) | null = null;
  let running: Promise<void> | null = null;
  let changed = false;
  let last = -Infinity;
  let digest: string | null = null; // of the last copy, once the store has it
  const copy = async () => {
    changed = false;
    digest = null;
    last = clock.now();
    const part = `${file}.copy`;
    rmSync(part, { force: true });
    clear(part);
    try {
      base.prepare('VACUUM INTO ?').run(part);
      const own = openFile(part);
      own.exec('CREATE TABLE i_am_a_copy (yes INTEGER)'); // in its own file, before it leaves
      own.close();
      const bytes = readFileSync(part);
      await inTime(clock, store.put(`copies/${String(clock.now()).padStart(13, '0')}.sqlite`, bytes));
      digest = digestOf(bytes);
      daily(last);
    } finally {
      rmSync(part, { force: true });
      clear(part);
    }
  };
  const run = () => (running ??= copy().catch(() => {
    changed = true;
    failed();
  }).then(() => {
    running = null;
    if (changed) plan();
  }));
  const plan = () => {
    changed = true;
    if (cancelCopy || running) return;
    cancelCopy = clock.after(Math.max(QUIET, last + PACE - clock.now()), () => {
      cancelCopy = null;
      void run();
    });
  };
  void inTime(clock, store.list()).then((names) => Math.max(-Infinity, ...names.map((name) => Number(NAME.exec(name)?.[1] ?? -Infinity))), () => -Infinity).then((newest) => {
    if (last === -Infinity) daily(newest);
  });
  const noteChange = () => {
    renew();
    plan();
  };
  return {
    /** After each write, in the same turn. */
    changed: noteChange,
    /** The base lacks something that was asked of it: whatever stops the program now, the next start asks every agreement again. Until `trust`. */
    doubt() {
      isDoubted = true;
      try {
        renew();
      } catch { /* the store has the new mark, and the base has not: that is what it is for */ }
    },
    /** Throws, and changes nothing, as long as the base takes nothing. */
    trust() {
      isDoubted = false;
      try {
        noteChange();
      } catch (error) {
        isDoubted = true;
        throw error;
      }
    },
    isLate: () => isLate,
    /** An ordinary stop, once nothing is written any more: the last mark, the last copy, then the token that names this copy. */
    async stop() {
      isStopped = true;
      cancelDaily();
      cancelLate?.();
      await running;
      await send();
      cancelSend();
      await run();
      cancelCopy?.();
      if (digest !== null && sent === mark && markOf(base) === mark && !isTokenLeft) await inTime(clock, store.put(TOKEN, Buffer.from(digest))).catch(failed);
      opened.close();
    },
  };
}
