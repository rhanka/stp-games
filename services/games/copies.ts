// The copies of the base, away from its volume. They are private, with a key of their own.
// Whatever can be older than a no comes back without any yes and without any device:
// - Each copy says in its own file that it is one, and the living base never does. A start on a copy withdraws everything, except on the last copy of an ordinary stop: a token in
//   the store names it by its digest, and names the start that made it. It counts only while the store has no later start, and each start writes its name there before it believes anything:
//   a token serves once, and one that was given up, and that the store takes long after, proves nothing.
// - Nothing is ever deleted here: the store lets the copies expire after seven days by itself, whoever was erased with them, and keeps the marks.
// - Whoever was erased has a mark for ever, `marks/erased/<id>`, an id that was drawn and says nothing of anyone. Each start reads them all and erases these people again.
// - Each change draws a mark, kept in the base, then in the store. At the start, a base whose mark is not the one of the store withdraws everything: a volume was set back.
//   So a hard stop on the living base withdraws nothing, unless it falls in the middle of a writing, between the two writings of a mark, or while the store is away: then every agreement is asked again.
//   What this cannot see: a volume set back to a moment whose mark the store still has. Only « delete the base first », in docs/SERVICE_GAMES.md, covers it.
// One program alone holds a base: the start is refused while another one has it.
import { createHash, randomUUID } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, ftruncateSync, openSync, readFileSync, renameSync, rmSync, writeFileSync, writeSync } from 'node:fs';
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
export const ANSWER = 5000; // how long an erasure waits for its mark before it is answered
export const EVERY = 23 * 3_600_000; // the oldest that the last copy can be while the service runs: under a day, with an hour to try again
type From = 'file' | 'old file' | 'last copy' | 'copy' | 'nothing';
const LIVING = 'marks/living';
const TOKEN = 'marks/last-copy';
/** The last start that has reached the store. Each try to write it draws another name: one that was given up, and arrives later, is the name of nothing. */
const START = 'marks/start';
const ERASED = 'marks/erased/';
/** The form that the accounts give to an id. One other name would make them refuse the whole list, and anything can be in a bucket: some consoles write the name of the folder alone. */
const ID = /^[\w-]{16}$/;
const NAME = /^copies\/(\d{13})\.sqlite$/;

/** For the journal: the name that the operator has to look for, in one line, and no id in it. */
export const shown = (name: string): string => encodeURI(name).replace(/[\w-]{16,}/g, (one) => `${one.slice(0, 6)}…`);

export const inTime = <T>(clock: Clock, work: Promise<T>): Promise<T> => new Promise((done, failed) => {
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
 * Its sixth byte is `!` while a person has stopped play (stops.ts), whatever the rest says. An archive that does not know this sign withdraws everything.
 */
function noteSure(file: string, id: string | null): void {
  const name = `${file}.sure`;
  const isNew = !existsSync(name);
  const sign = isStoppedBeside(file) ? '!' : ' ';
  try {
    const opened = openSync(name, isNew ? 'w' : 'r+', 0o600);
    try {
      writeSync(opened, `${id === null ? 'doubt' : 'sure '}${sign}${id ?? '-'.repeat(36)}`, 0);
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
    return /^sure [ !]([\da-f-]{36})$/.exec(readFileSync(`${file}.sure`, 'latin1'))?.[1] ?? null;
  } catch {
    return null;
  }
}
export function isStoppedBeside(file: string): boolean {
  try {
    return readFileSync(`${file}.sure`, 'latin1')[5] === '!';
  } catch {
    return false;
  }
}
/** In its place: throws when the file is not there, or takes nothing. Without a file there is nothing to take away. */
export function noteStoppedBeside(file: string, isStopped: boolean): void {
  if (!isStopped && !existsSync(`${file}.sure`)) return;
  const opened = openSync(`${file}.sure`, 'r+');
  try {
    writeSync(opened, isStopped ? '!' : ' ', 5);
    fsyncSync(opened);
  } finally {
    closeSync(opened);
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

/** What the store lists has to have a name that was put just before: a list from before this start could lack a stop, somebody who was erased, or the oldest version allowed. */
const LISTED = 'marks/listed/';
const MANY = 1000; // nothing here takes one away: the operator hears of them
export const STALE = 'the bucket does not list yet what it has taken';

/** Gives this start its name in the store. */
async function nameStart(store: Store, clock: Clock): Promise<string> {
  const name = randomUUID();
  await inTime(clock, store.put(START, Buffer.from(name)));
  return name;
}

/** The digest of the last copy of an ordinary stop, once the store has the name of this start: no token of before counts after that. Without `start`, nothing of before is believed. */
async function takeToken(store: Store, clock: Clock): Promise<{ digest: string | null; start: string | null }> {
  try {
    const names = await inTime(clock, store.list());
    const [token, last] = await Promise.all([TOKEN, START].map(async (name) => (names.includes(name) ? Buffer.from(await inTime(clock, store.get(name))).toString() : '')));
    const start = await nameStart(store, clock);
    const [digest, of] = token.split(' ');
    return { digest: of && of === last ? digest : null, start };
  } catch {
    return { digest: null, start: null };
  }
}

/**
 * Opens the base of this file, or of the last copy that can be read when there is no file. Without a copy, a new one.
 * `wayBack`: a word of the operator. Each new word withdraws everything, once, whatever the file proves.
 * `isLost` is told the base that takes the place of one that is lost, before it does: what only that one had is known to nobody.
 */
export async function openBase(file: string, store: Store, withdrawAll: (base: DatabaseSync) => void, clock: Clock = pageClock, wayBack = '', isLost: (base: DatabaseSync) => void = () => {}) {
  const lock = hold(file);
  const part = `${file}.part`;
  const opened = (found: From, start: string | null, base = openFile(file)) => {
    const isAsked = wayBack !== '' && wordOf(base) !== wayBack;
    if (isAsked) {
      withdrawAll(base);
      base.exec('DELETE FROM way_back'); // after the withdrawal: a stop between the two withdraws once more
      base.prepare('INSERT INTO way_back VALUES (?)').run(wayBack);
    }
    try { // the last step: all that had to be withdrawn is
      markOf(base);
      base.exec('UPDATE living SET mark = mark'); // a base that is read only stops here
      const id = found === 'file' ? idOf(base)! : randomUUID();
      if (idOf(base) !== id) base.exec(`BEGIN; DELETE FROM beside; INSERT INTO beside VALUES ('${id}'); COMMIT`);
      noteSure(file, id);
    } catch (error) {
      base.close();
      throw error;
    }
    const from: From = isAsked && found !== 'nothing' ? 'old file' : found;
    return {
      base, from, start,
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
      if (isWithdrawn) {
        withdrawAll(base);
        isLost(base);
      }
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
      // A write that was cut has left something beside it, or another base: SQLite reads it into this one, its mark included, and nothing is proved.
      const id = sureOf(file);
      let isProved = id !== null && !BESIDE.some((left) => existsSync(`${file}${left}`));
      if (!isProved) noteSure(file, null); // to open the base takes the journal away: a start that dies before the withdrawal leaves this to the next one
      const base = openFile(file);
      if (isCopy(base)) { // somebody has put it there
        base.prepare('VACUUM INTO ?').run(part);
        base.close();
        bringBack(true);
        return opened('copy', token.start);
      }
      if (isProved && idOf(base) !== id) {
        isProved = false;
        noteSure(file, null);
      }
      const mark = token.start === null || !isProved ? null : await inTime(clock, store.get(LIVING)).then((bytes) => Buffer.from(bytes).toString(), () => null); // missing, or silent
      if (mark !== null && markOf(base) === mark) return opened('file', token.start, base);
      withdrawAll(base);
      return opened('old file', token.start, base);
    }
    let isLast = true;
    let isNew = true;
    for (const name of (await asked(clock, store.list())).filter((one) => NAME.test(one)).sort().reverse()) {
      isNew = false;
      const bytes = await asked(clock, store.get(name));
      const isStopped = isLast && token.digest === digestOf(bytes);
      isLast = false;
      writeFileSync(part, bytes, { mode: 0o600 });
      if (!isWhole()) {
        rmSync(part, { force: true });
        clear(part);
        continue; // the one before
      }
      bringBack(!isStopped);
      return opened(isStopped ? 'last copy' : 'copy', token.start);
    }
    const base = openFile(file);
    if (!isNew) isLost(base); // copies, and none that can be read
    return opened('nothing', token.start, base);
  } catch (error) {
    lock.close();
    throw error;
  }
}

type Opened = Awaited<ReturnType<typeof openBase>>;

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
  /** With all the names of the store, before play opens for the first time. An error is asked again. */
  read?(names: readonly string[]): Promise<void>;
  /** The store does not list a name that it has just taken. Its list is not believed, and is asked again. */
  stale?(): void;
  /** The store has more than a thousand of those names, one for each start. */
  many?(count: number): void;
  /** The store has a name that is not ours, among those who were erased. It is left alone. */
  strange?(): void;
  /** The oldest change that the store has not had is `LATE` old: `isLate` is true from now on, until none is that old. */
  late?(): void;
  /** `isLate` is false now: the whole list of the erased is read, and the store has the changes. Said again at each change that it has. */
  inTime?(): void;
}

/** Marks each change, and copies the base a little after. What fails stops nobody, and is tried again. */
export function createCopies({ opened, file, store, clock, failed, withdrawAll, erasedIn, eraseAgain, read = async () => {}, strange = () => {}, stale = () => {}, many = () => {}, late = () => {}, inTime: isBack = () => {} }: CopiesInit) {
  const { base, from } = opened;
  let { start } = opened; // its name, once the store has it
  let mark = markOf(base);
  let sent = from === 'file' ? mark : undefined; // the one that the store has
  let isBegun = false;
  /** Whether everybody whom the store says erased is erased here too. Until then nobody plays. */
  let isRead = false;
  let listed: string | null = null; // a name that is new at each start, once the store has taken it
  let isStale = false;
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
        start ??= await nameStart(store, clock);
        if (!isRead) {
          if (listed === null) {
            const name = `${LISTED}${randomUUID()}`;
            await inTime(clock, store.put(name, new Uint8Array()));
            listed = name;
          }
          const all = await inTime(clock, store.list());
          if (!all.includes(listed)) {
            if (!isStale) stale(); // once for each start
            isStale = true;
            await inTime(clock, store.put(listed, new Uint8Array())); // somebody can have taken it away meanwhile
            throw new Error('Not the list of now');
          }
          const starts = all.filter((name) => name.startsWith(LISTED)).length;
          if (starts > MANY) many(starts);
          const names = all.filter((name) => name.startsWith(ERASED)).map((name) => name.slice(ERASED.length));
          const ids = names.filter((id) => ID.test(id));
          if (ids.length < names.length) strange();
          eraseAgain(base, ids);
          await read(all);
          isRead = true;
          if (!isLate) isBack();
          hurry();
        }
        for (let own: string | undefined; sent !== mark || own === undefined;) {
          own = mark!;
          const of = changes;
          next = null;
          for (const id of erasedIn(base)) {
            await inTime(clock, store.put(`${ERASED}${id}`, new Uint8Array()));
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
      if (digest !== null && start !== null && sent === mark && markOf(base) === mark) await inTime(clock, store.put(TOKEN, Buffer.from(`${digest} ${start}`))).catch(failed);
      opened.close();
    },
  };
}
