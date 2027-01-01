// The far copy and the working volume hold separate evidence. A clean stop
// ties the latest copy to its digest and start ID. A tombstone survives its
// backup and is replayed before access opens. The trial always withdraws old
// agreements and sessions and requires proof before opening after recovery.
import { createHash, randomUUID } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, ftruncateSync, openSync, readFileSync, renameSync, rmSync, writeFileSync, writeSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { type Clock, pageClock } from '../../src/core/net/wire';
export const LATE = 9000;

/** The far copy and its marks. The trial uses a folder bucket. */
export interface Store {
  put(name: string, bytes: Uint8Array): Promise<void>;
  get(name: string): Promise<Uint8Array>;
  /** Return the whole inventory or reject. The real store also verifies independent completeness evidence. */
  list(): Promise<string[]>;
}

export const QUIET = 2000; // milliseconds after a write: several of them make one copy
export const PACE = 60_000; // between two copies, whatever is written, and after a failure
export const AGAIN = 5000; // a mark that has not reached the store
export const SILENT = 10_000; // a store that does not answer
export const ANSWER = 5000; // how long an erasure waits for its mark before it is answered
export const EVERY = 23 * 3_600_000; // the oldest that the last copy can be while the service runs: under a day, with an hour to try again
type From = 'old file' | 'last copy' | 'copy' | 'nothing';
const LIVING = 'marks/living';
const TOKEN = 'marks/last-copy';
const USED = 'used';
/** The last start that has reached the store. Each try to write it draws another name: one that was given up, and arrives later, is the name of nothing. */
const START = 'marks/start';
const ERASED = 'marks/erased/';
/** Encode the opaque ID as a single object-key component. */
export function erasureMark(id: string): string {
  const bytes = Buffer.from(id, 'utf8');
  if (bytes.toString('utf8') !== id) throw new Error('Invalid erasure ID text');
  return `${ERASED}v1.${bytes.toString('base64url')}`;
}

function readErasureMark(name: string): string {
  const id = Buffer.from(name.slice(ERASED.length + 'v1.'.length), 'base64url').toString('utf8');
  if (erasureMark(id) !== name) throw new Error('Invalid erasure mark');
  return id;
}
const NAME = /^copies\/(\d{13})\.sqlite$/;

const inTime = <T>(clock: Clock, work: Promise<T>): Promise<T> => new Promise((done, failed) => {
  const cancel = clock.after(SILENT, () => failed(new Error('The store does not answer')));
  void work.then(done, failed).finally(cancel);
});

const digestOf = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

/** Milliseconds: somebody who reads the base by hand, or another program that writes in it, makes it busy for a moment. That is no refusal. The whole service waits meanwhile. */
export const BUSY = 2000;

/** A write is on the disk when it answers, the end of its journal included. */
function openFile(file: string): DatabaseSync {
  const base = new DatabaseSync(file, { timeout: BUSY });
  base.exec('PRAGMA journal_mode = DELETE; PRAGMA synchronous = EXTRA'); // never a -wal, whatever the file says
  return base;
}

export class BaseHeld extends Error {}

/** Held until `close`, or until the end of the program, whatever it is. */
function hold(file: string): DatabaseSync {
  const lock = new DatabaseSync(`${file}.lock`);
  try {
    lock.exec('BEGIN EXCLUSIVE');
  } catch {
    lock.close();
    throw new BaseHeld('Another program holds this base');
  }
  return lock;
}

const isCopy = (base: DatabaseSync) => base.prepare("SELECT 1 FROM sqlite_master WHERE name = 'i_am_a_copy'").get() !== undefined;

function markOf(base: DatabaseSync): string | undefined {
  base.exec('CREATE TABLE IF NOT EXISTS living (mark TEXT NOT NULL)');
  return base.prepare('SELECT mark FROM living').get()?.mark as string | undefined;
}

/** What a base that is gone has left would be read into the next one. */
const BESIDE = ['-journal', '-wal', '-shm'];
const clear = (file: string) => { for (const left of BESIDE) rmSync(`${file}${left}`, { force: true }); };

function sync(path: string): void {
  const opened = openSync(path, 'r');
  fsyncSync(opened);
  closeSync(opened);
}

/** The base, or its volume, takes no write: a start on it could keep no no. */
export class NoWrite extends Error {}

/**
 * Beside the base, a file that is there beforehand and is written over at the same length: a full volume still takes it. It says `sure` while the base has all that was asked of it, and
 * which base that is. No file, an empty one, one that was cut, or the one of another base proves nothing, and the start withdraws everything.
 */
function noteSure(file: string, id: string | null): void {
  const name = `${file}.sure`;
  const isNew = !existsSync(name);
  try {
    const opened = openSync(name, isNew ? 'w' : 'r+', 0o600);
    try {
      writeSync(opened, `${id === null ? 'doubt' : 'sure '} ${id ?? '-'.repeat(36)}`, 0);
      ftruncateSync(opened, 42); // whatever somebody has put there
      fsyncSync(opened);
    } finally {
      closeSync(opened);
    }
    if (isNew) sync(dirname(file));
  } catch (cause) {
    throw new NoWrite('The volume takes no write', { cause });
  }
}
function sureOf(file: string): string | null {
  try {
    return /^sure  ([\da-f-]{36})$/.exec(readFileSync(`${file}.sure`, 'latin1'))?.[1] ?? null;
  } catch {
    return null;
  }
}
function idOf(base: DatabaseSync): string | undefined {
  base.exec('CREATE TABLE IF NOT EXISTS beside (id TEXT NOT NULL)');
  return base.prepare('SELECT id FROM beside').get()?.id as string | undefined;
}

/** The file beside the base takes its place, with all that was done in it, in one go: a stop before or after leaves the one or the other. */
function takePlace(part: string, file: string): void {
  sync(part);
  clear(file);
  renameSync(part, file);
  sync(dirname(file));
}

/** There is no base on the volume, and the store does not say whether it has a copy: an empty base would hide what is lost. */
export class NoStore extends Error {}
const asked = <T>(clock: Clock, work: Promise<T>): Promise<T> => inTime(clock, work).catch((cause: unknown) => { throw new NoStore('No base, and the store does not answer', { cause }); });

/** The digest of the last copy of an ordinary stop. It serves once: `isLeft` when the store may still have it. */
async function takeToken(store: Store, clock: Clock): Promise<{ digest: string | null; isLeft: boolean }> {
  try {
    const names = await inTime(clock, store.list());
    if (!names.includes(TOKEN)) return { digest: null, isLeft: false };
    const [token, start] = (await Promise.all([TOKEN, START].map((name) => (names.includes(name) ? inTime(clock, store.get(name)) : new Uint8Array())))).map((bytes) => Buffer.from(bytes).toString());
    if (token === USED) return { digest: null, isLeft: false };
    await inTime(clock, store.put(TOKEN, Buffer.from(USED)));
    const [digest, of] = token.split(' ');
    return { digest: /^[a-f\d]{64}$/.test(digest) && of === start ? digest : null, isLeft: false };
  } catch {
    return { digest: null, isLeft: true };
  }
}

export type Opened = Awaited<ReturnType<typeof openBase>>;

/**
 * Opens the base of this file, or of the last copy that can be read when there is no file. Without a copy, a new one.
 * A reviewed copy digest can authorize recovery to a fresh volume. Replay still gates access.
 */
export async function openBase(file: string, store: Store, withdrawAll: (base: DatabaseSync) => void, clock: Clock = pageClock, reviewedCopy?: string) {
  const lock = hold(file);
  const part = `${file}.part`;
  const opened = (found: From, isTokenLeft: boolean, base = openFile(file), recoveryProved = false) => {
    try { // the last step: all that had to be withdrawn is
      if (found === 'old file') withdrawAll(base);
      markOf(base);
      base.exec('UPDATE living SET mark = mark'); // a base that is read only stops here
      const id = randomUUID();
      idOf(base); // create the identifying table on a new base
      base.exec(`BEGIN; DELETE FROM beside; INSERT INTO beside VALUES ('${id}'); COMMIT`);
      noteSure(file, id);
    } catch (error) {
      base.close();
      throw error;
    }
    return {
      base, from: found, isTokenLeft, recoveryProved,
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
  const bringBack = () => {
    const base = openFile(part);
    try {
      withdrawAll(base);
      base.exec('DROP TABLE IF EXISTS i_am_a_copy');
    } finally {
      base.close();
    }
    takePlace(part, file);
  };

  try {
    if (reviewedCopy !== undefined && (!/^[a-f0-9]{64}$/.test(reviewedCopy) || existsSync(file))) throw new NoStore('Reviewed recovery needs a copy digest and a fresh volume');
    rmSync(part, { force: true }); // of a start that did not come to its end
    clear(part);
    if (!existsSync(file)) clear(file);
    const token = await takeToken(store, clock);
    if (existsSync(file)) {
      // A write that was cut has left something beside it, or another base: SQLite reads it into this one, its mark included, and nothing is proved.
      const id = sureOf(file);
      let isProved = id !== null && !BESIDE.some((left) => existsSync(`${file}${left}`));
      if (!isProved) noteSure(file, null); // to open the base takes the journal away: a start that dies before the withdrawal leaves this to the next one
      const base = openFile(file);
      if (isCopy(base)) { // somebody has put it there
        base.prepare('VACUUM INTO ?').run(part);
        base.close();
        bringBack();
        return opened('copy', token.isLeft);
      }
      if (isProved && idOf(base) !== id) {
        isProved = false;
        noteSure(file, null);
      }
      const mark = token.isLeft || !isProved ? null : await inTime(clock, store.get(LIVING)).then((bytes) => Buffer.from(bytes).toString(), () => null); // missing, or silent
      if (mark !== null && markOf(base) === mark) {
        const proved = token.digest !== null && await inTime(clock, store.list()).then(async (names) => {
          const last = names.filter((name) => NAME.test(name)).sort().at(-1);
          return last !== undefined && digestOf(await inTime(clock, store.get(last))) === token.digest;
        }).catch(() => false);
        return opened('old file', false, base, proved);
      }
      return opened('old file', token.isLeft, base);
    }
    let isLast = true;
    const names = await asked(clock, store.list());
    for (const name of names.filter((one) => NAME.test(one)).sort().reverse()) {
      const bytes = await asked(clock, store.get(name));
      const digest = digestOf(bytes);
      const reviewed = isLast && reviewedCopy === digest;
      if (reviewedCopy !== undefined && !reviewed) throw new NoStore('The latest copy does not match the reviewed digest');
      const isStopped = isLast && token.digest === digest;
      isLast = false;
      writeFileSync(part, bytes, { mode: 0o600 });
      if (!isWhole()) {
        rmSync(part, { force: true });
        clear(part);
        if (reviewed) throw new NoStore('The reviewed copy is damaged');
        continue; // the one before
      }
      bringBack();
      return opened(isStopped ? 'last copy' : 'copy', token.isLeft, undefined, isStopped || reviewed);
    }
    if (reviewedCopy !== undefined) throw new NoStore('There is no copy to recover');
    return opened('nothing', token.isLeft, undefined, names.length === 0 && !token.isLeft);
  } catch (error) {
    lock.close();
    throw error;
  }
}

/** What the tables of the accounts do for the copies. */
export interface Tables {
  /** Every yes and every device, at once. */
  withdrawAll(base: DatabaseSync): void;
  /** The ids of those who were erased from this base, and whose mark is still to be put in the store. */
  erasedIn(base: DatabaseSync): string[];
  /** For ids whose mark is in the store, and for no other: erases whoever of them is there, and the base forgets the id. */
  eraseAgain(base: DatabaseSync, ids: string[]): void;
}

interface CopiesInit extends Tables {
  opened: Opened;
  file: string;
  store: Store;
  clock: Clock;
  failed(): void;
  /** The store has a name that is not ours, among those who were erased. It is left alone. */
  strange?(): void;
  /** The oldest change that the store has not had is `LATE` old: `isLate` is true from now on, until none is that old. */
  late?(): void;
  /** `isLate` is false now: the whole list of the erased is read, and the store has the changes. Said again at each change that it has. */
  inTime?(): void;
}

/** Marks each change, and copies the base a little after. What fails stops nobody, and is tried again. */
export function createCopies({ opened, file, store, clock, failed, withdrawAll, erasedIn, eraseAgain, strange = () => {}, late = () => {}, inTime: isBack = () => {} }: CopiesInit) {
  const { base } = opened;
  let { isTokenLeft } = opened;
  let mark = markOf(base);
  let sent: string | undefined; // the one that the store has
  let isBegun = false;
  /** Whether everybody whom the store says erased is erased here too. Until then nobody plays. */
  let isRead = false;
  let start: string | null = null; // the name of this start, once the store has it
  let changes = 0;
  let arrivedOf = 0; // how many of these changes the store has had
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
    if (!isLate && isRead) isBack();
  };
  /** One at a time, and the last one only: many changes at once cost two writes in the store. */
  const send = (): Promise<void> => {
    cancelSend();
    if (sending || !isBegun) return sends;
    sending = true;
    sends = (async () => {
      try {
        if (isTokenLeft) await inTime(clock, store.put(TOKEN, Buffer.from(USED)));
        isTokenLeft = false;
        if (!isRead) {
          const name = randomUUID();
          const [put, listed] = await Promise.allSettled([inTime(clock, store.put(START, Buffer.from(name))), inTime(clock, store.list())]);
          if (put.status === 'rejected') throw put.reason;
          start = name;
          if (listed.status === 'rejected') throw listed.reason;
          let ids: string[];
          try {
            ids = listed.value.filter((name) => name.startsWith(ERASED)).map(readErasureMark);
          } catch (error) {
            strange();
            throw error;
          }
          eraseAgain(base, ids);
          isRead = true;
          if (!isLate) isBack();
          hurry();
        }
        for (let own: string | undefined; sent !== mark || own === undefined;) {
          own = mark!;
          const of = changes;
          next = null;
          for (const id of erasedIn(base)) {
            await inTime(clock, store.put(erasureMark(id), new Uint8Array()));
            try {
              eraseAgain(base, [id]);
            } catch { /* the base takes nothing: the same mark is put once more later, and changes nothing */ }
          }
          if (sent === own) break;
          await inTime(clock, store.put(LIVING, Buffer.from(own)));
          sent = own;
          arrivedOf = of;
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
    changes++;
    try {
      keep.run(isDoubted ? '' : mark);
    } finally {
      next ??= clock.now();
      wait(next);
      void send(); // also when the base has not taken it: the two differ, and nothing is proved
    }
  };
  renew();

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
      own.exec('CREATE TABLE i_am_a_copy AS SELECT hex(randomblob(16)) AS one'); // in its own file, before it leaves. No two copies have the same digest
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
  /** None before the list of those who were erased is read: one of them could be in it. `hurry` comes then. */
  const run = () => (!isRead ? Promise.resolve() : running ??= copy().catch(() => {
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
  /** The first copy of this start: at once, and whatever the last one was. */
  const hurry = () => {
    cancelCopy?.();
    cancelCopy = null;
    void run();
  };
  const noteChange = () => {
    renew();
    plan();
  };
  return {
    /** After each write, in the same turn. */
    changed: noteChange,
    /** Once the accounts have their tables, and before anybody comes in. A store that does not answer now is asked again. */
    begin(): Promise<void> {
      isBegun = true;
      return send();
    },
    /**
     * Whether the store has, before `ANSWER`, the marks of all that is written now. The base is asked itself who is still to be marked: this is never a
     * yes before their marks are there, even when the accounts have not called `changed`.
     */
    async arrived(): Promise<boolean> {
      const own = changes;
      let cancel = () => {};
      await Promise.race([send(), new Promise<void>((done) => { cancel = clock.after(ANSWER, done); })]);
      cancel();
      try {
        if (arrivedOf >= own && erasedIn(base).length === 0) return true;
      } catch { /* the base cannot be asked: nothing is proved */ }
      void send();
      return false;
    },
    /**
     * The base lacks something that was asked of it: whatever stops the program now, the next start asks every agreement again, until `withdraw`. True once one place says so for good:
     * the file beside the base, the base itself, or the store with a mark that the base has not.
     */
    async doubt(): Promise<boolean> {
      isDoubted = true;
      let isKept = false;
      try {
        noteSure(file, null);
        isKept = true;
      } catch { /* the volume is read only, or broken */ }
      try {
        renew();
        isKept = true;
      } catch { /* the base has not the new mark, that is on its way to the store */ }
      if (isKept) return true;
      const own = changes;
      await send();
      return arrivedOf >= own;
    },
    /** Every yes and every device, at once. Throws as long as the base takes nothing: the doubt stays. */
    withdraw() {
      withdrawAll(base);
      noteSure(file, idOf(base)!);
      isDoubted = false;
      try {
        noteChange();
      } catch (error) {
        isDoubted = true;
        throw error;
      }
    },
    isLate: () => isLate || !isRead,
    isReady: () => opened.recoveryProved && isRead && arrivedOf > 0,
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
      if (digest !== null && start !== null && sent === mark && markOf(base) === mark && !isTokenLeft) await inTime(clock, store.put(TOKEN, Buffer.from(`${digest} ${start}`))).catch(failed);
      opened.close();
    },
  };
}
