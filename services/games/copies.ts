// The copies of the base, away from its volume. They are private, with a key of their own, and live 7 days: whoever was erased is gone from them after that.
// A copy can be older than a no: whatever comes back from one has no yes in force.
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
const NAME = /^copy-(\d{13})\.sqlite$/;

/** Opens the base of this file. Without a file, from the last copy that can be read, with every yes withdrawn; without a copy, a new one. */
export async function openBase(file: string, store: Store, withdrawAll: (base: DatabaseSync) => void): Promise<{ base: DatabaseSync; from: 'file' | 'copy' | 'nothing' }> {
  const part = `${file}.part`;
  rmSync(part, { force: true }); // a copy that did not come to its end
  if (existsSync(file)) return { base: new DatabaseSync(file), from: 'file' };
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
    /** What is not copied yet leaves before the service stops. */
    async stop() {
      cancel();
      await running;
      cancel();
      if (changed) await run();
      cancel();
    },
  };
}
