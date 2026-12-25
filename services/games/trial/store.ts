// The store of the copies in a folder, or in memory for the tests. S3 comes with its key, after the yes of the owner. As with that key, nothing can be deleted.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Store } from '../copies';

const FOLDERS = ['copies', 'marks', 'marks/erased', 'marks/play', 'marks/least', 'marks/listed'];

export function folderStore(folder: string): Store {
  for (const one of FOLDERS) mkdirSync(join(folder, one), { recursive: true, mode: 0o700 });
  return {
    put: async (name, bytes) => writeFileSync(join(folder, name), bytes, { mode: 0o600 }),
    get: async (name) => new Uint8Array(readFileSync(join(folder, name))),
    list: async () => FOLDERS.flatMap((one) => readdirSync(join(folder, one)).map((name) => `${one}/${name}`)),
  };
}

export function memoryStore() {
  const held = new Map<string, Uint8Array>();
  /** `silent`: it answers nothing at all. */
  const state = { fails: false, silent: false };
  const run = async <T>(give: () => T): Promise<T> => {
    if (state.silent) await new Promise(() => {});
    if (state.fails) throw new Error('The store does not answer');
    return give();
  };
  return {
    held, state,
    put: (name, bytes) => run(() => void held.set(name, bytes.slice())),
    get: (name) => run(() => held.get(name) ?? (() => { throw new Error('No such file'); })()),
    list: () => run(() => [...held.keys()]),
  } satisfies Store & Record<string, unknown>;
}
