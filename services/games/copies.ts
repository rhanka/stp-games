// The copies of the base, away from its volume. They are private, with a key of their own, and live 7 days: whoever was erased is gone from them after that.
// A copy can be older than a no, and so can a file that somebody puts back on the volume. Every yes is withdrawn, and every device closed, unless the file is proved to be
// the living one: an ordinary stop leaves the same mark in the file and in the store, and the next start uses it up. After any other stop there is no proof.
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import type { Clock } from '../../src/core/net/wire';

/** S3 takes this place on line. The names say a time, and nothing of anyone. */
export interface Store {
  put(name: string, bytes: Uint8Array): Promise<void>;
  get(name: string): Promise<Uint8Array>;
  list(): Promise<string[]>;
  remove(name: string): Promise<void>;
}

export const QUIET = 2000; // milliseconds after a write: several of them make one copy
export const AGAIN = 60_000; // after a failure
const DAYS = 7 * 86_400_000;
const LIVING = 'living';
const NAME = /^copy-(\d{13})\.sqlite$/;

/** The mark that the last ordinary stop has left, which serves once. A store that does not answer stops the start: the mark would serve again for an older file. */
async function takeMark(store: Store): Promise<string | null> {
  if (!(await store.list()).includes(LIVING)) return null;
  const mark = Buffer.from(await store.get(LIVING)).toString();
  await store.remove(LIVING);
  return mark;
}

function markOf(base: DatabaseSync): string | undefined {
  base.exec('CREATE TABLE IF NOT EXISTS living (mark TEXT NOT NULL)');
  return base.prepare('SELECT mark FROM living').get()?.mark as string | undefined;
}

/** Opens the base of this file. Without a file, from the last copy that can be read, with every yes withdrawn; without a copy, a new one. */
export async function openBase(file: string, store: Store, withdrawAll: (base: DatabaseSync) => void): Promise<{ base: DatabaseSync; from: 'file' | 'old file' | 'copy' | 'nothing' }> {
  const part = `${file}.part`;
  rmSync(part, { force: true }); // a copy that did not come to its end
  const mark = await takeMark(store);
  if (existsSync(file)) {
    const base = new DatabaseSync(file);
    if (mark !== null && markOf(base) === mark) return { base, from: 'file' };
    withdrawAll(base);
    return { base, from: 'old file' };
  }
  for (const name of (await store.list()).filter((one) => NAME.test(one)).sort().reverse()) {
    const bytes = await store.get(name); // a store that does not answer stops the start: an empty base would hide what is lost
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

/** Copies the base a little after each change. A copy that fails stops nobody, and is tried again. */
export function createCopies({ base, file, store, clock, failed }: { base: DatabaseSync; file: string; store: Store; clock: Clock; failed(): void }) {
  let cancel = () => {};
  let running: Promise<void> | null = null;
  let changed = false;
  const copy = async () => {
    changed = false;
    const part = `${file}.copy`;
    rmSync(part, { force: true });
    try {
      base.prepare('VACUUM INTO ?').run(part);
      await store.put(`copy-${String(clock.now()).padStart(13, '0')}.sqlite`, readFileSync(part));
      for (const name of await store.list()) if (clock.now() - Number(NAME.exec(name)?.[1] ?? Infinity) > DAYS) await store.remove(name);
    } finally {
      rmSync(part, { force: true });
    }
  };
  const run = () => {
    running ??= copy().then(() => { if (changed) plan(QUIET); }, () => {
      failed();
      plan(AGAIN);
    }).finally(() => { running = null; });
    return running;
  };
  const plan = (ms: number) => {
    changed = true;
    cancel();
    cancel = clock.after(ms, () => void run());
  };
  return {
    changed: () => plan(QUIET),
    /** What is not copied yet leaves before the service stops. Then nothing is written any more: the mark, and the base is closed. */
    async stop() {
      cancel();
      await running;
      cancel();
      if (changed) await run();
      cancel();
      const mark = randomUUID();
      markOf(base);
      base.exec('DELETE FROM living');
      base.prepare('INSERT INTO living VALUES (?)').run(mark);
      base.close();
      await store.put(LIVING, Buffer.from(mark)).catch(failed);
    },
  };
}
