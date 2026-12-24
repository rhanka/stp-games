// The copies of the base, away from its volume. They are private, with a key of their own, and live 7 days: whoever was erased is gone from them after that.
// A copy can be older than a no, and so can a file that somebody puts back on the volume. Each change draws a mark, kept in the base, then beside the copies. At the start,
// a file that has the mark of that place is the living one, however the service stopped. In doubt every yes is withdrawn, and every device closed.
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { type Clock, pageClock } from '../../src/core/net/wire';

/** S3 takes this place on line. The names say a time, and nothing of anyone. */
export interface Store {
  put(name: string, bytes: Uint8Array): Promise<void>;
  get(name: string): Promise<Uint8Array>;
  list(): Promise<string[]>;
  remove(name: string): Promise<void>;
}

export const QUIET = 2000; // milliseconds after a write: several of them make one copy
export const PACE = 60_000; // between two copies, whatever is written, and after a failure
export const AGAIN = 5000; // a mark that has not reached the store
export const SILENT = 10_000; // a store that does not answer
const DAYS = 7 * 86_400_000;
type From = 'file' | 'old file' | 'copy' | 'nothing';
const LIVING = 'living';
const NAME = /^copy-(\d{13})\.sqlite$/;

const inTime = <T>(clock: Clock, work: Promise<T>): Promise<T> => new Promise((done, failed) => {
  const cancel = clock.after(SILENT, () => failed(new Error('The store does not answer')));
  void work.then(done, failed).finally(cancel);
});

function markOf(base: DatabaseSync): string | undefined {
  base.exec('CREATE TABLE IF NOT EXISTS living (mark TEXT NOT NULL)');
  return base.prepare('SELECT mark FROM living').get()?.mark as string | undefined;
}

/** Opens the base of this file. Without a file, from the last copy that can be read, with every yes withdrawn; without a copy, a new one. */
export async function openBase(file: string, store: Store, withdrawAll: (base: DatabaseSync) => void, clock: Clock = pageClock): Promise<{ base: DatabaseSync; from: From }> {
  const part = `${file}.part`;
  rmSync(part, { force: true }); // a copy that did not come to its end
  if (existsSync(file)) {
    const base = new DatabaseSync(file);
    const mark = await inTime(clock, store.get(LIVING)).then((bytes) => Buffer.from(bytes).toString(), () => null); // missing, or silent
    if (mark !== null && markOf(base) === mark) return { base, from: 'file' };
    withdrawAll(base);
    return { base, from: 'old file' };
  }
  for (const name of (await inTime(clock, store.list())).filter((one) => NAME.test(one)).sort().reverse()) {
    const bytes = await inTime(clock, store.get(name)); // a store that does not answer stops the start: an empty base would hide what is lost
    writeFileSync(part, bytes, { mode: 0o600 });
    try {
      const base = new DatabaseSync(part);
      try {
        if ((base.prepare('PRAGMA integrity_check').get() as { integrity_check: string }).integrity_check !== 'ok') continue;
        withdrawAll(base);
      } finally {
        base.close();
      }
    } catch {
      continue; // damaged: the one before
    }
    renameSync(part, file); // only now, without a yes, does it take its place
    return { base: new DatabaseSync(file), from: 'copy' };
  }
  rmSync(part, { force: true });
  return { base: new DatabaseSync(file), from: 'nothing' };
}

interface CopiesInit { base: DatabaseSync; from: From; file: string; store: Store; clock: Clock; failed(): void }

/** Marks each change, and copies the base a little after. What fails stops nobody, and is tried again. */
export function createCopies({ base, from, file, store, clock, failed }: CopiesInit) {
  let mark = markOf(base);
  let sent = from === 'file' ? mark : undefined; // the one that the store has
  let sending = false;
  let sends = Promise.resolve();
  let cancelSend = () => {};
  /** One at a time, and the last one only: many changes at once cost two writes in the store. */
  const send = (): Promise<void> => {
    cancelSend();
    if (sending) return sends;
    sending = true;
    sends = (async () => {
      try {
        while (sent !== mark) {
          const own = mark!;
          await inTime(clock, store.put(LIVING, Buffer.from(own)));
          sent = own;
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
  const renew = () => {
    mark = randomUUID();
    try {
      keep.run(mark);
    } finally {
      void send(); // also when the base has not taken it: the two differ, and nothing is proved
    }
  };
  if (from !== 'file') renew();

  let cancelCopy: (() => void) | null = null;
  let running: Promise<void> | null = null;
  let changed = false;
  let last = -Infinity;
  const copy = async () => {
    changed = false;
    last = clock.now();
    const part = `${file}.copy`;
    rmSync(part, { force: true });
    try {
      base.prepare('VACUUM INTO ?').run(part);
      await inTime(clock, store.put(`copy-${String(clock.now()).padStart(13, '0')}.sqlite`, readFileSync(part)));
      for (const name of await inTime(clock, store.list())) if (clock.now() - Number(NAME.exec(name)?.[1] ?? Infinity) > DAYS) await inTime(clock, store.remove(name));
    } finally {
      rmSync(part, { force: true });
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
  return {
    /** After each write, in the same turn. */
    changed() {
      renew();
      plan();
    },
    /** What is not copied yet leaves before the service stops, whatever the pace. Then the base is closed. */
    async stop() {
      await running;
      if (changed) await run();
      cancelCopy?.();
      await send();
      cancelSend();
      base.close();
    },
  };
}
