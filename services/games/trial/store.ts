// The store of the copies in a folder, or in memory for the tests. S3 comes with its key, after the yes of the owner.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Store } from '../copies';

export function folderStore(folder: string): Store {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  return {
    put: async (name, bytes) => writeFileSync(join(folder, name), bytes, { mode: 0o600 }),
    get: async (name) => new Uint8Array(readFileSync(join(folder, name))),
    list: async () => readdirSync(folder),
    remove: async (name) => rmSync(join(folder, name), { force: true }),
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
    remove: (name) => run(() => void held.delete(name)),
  } satisfies Store & Record<string, unknown>;
}
