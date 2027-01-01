// The trial bucket, with an independent inventory of the erasure marks.
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Store } from '../copies';

const FOLDERS = ['copies', 'marks', 'marks/erased'];
const PREFIX = 'marks/erased/';

function keep(file: string, bytes: Uint8Array): void {
  const part = file + '.part';
  const descriptor = openSync(part, 'w', 0o600);
  try {
    writeFileSync(descriptor, bytes);
    fsyncSync(descriptor);
  } finally {
    closeSync(descriptor);
  }
  renameSync(part, file);
  const directory = openSync(dirname(file), 'r');
  try {
    fsyncSync(directory);
  } finally {
    closeSync(directory);
  }
}

export function folderStore(folder: string): Store {
  const isNew = !existsSync(folder);
  for (const one of FOLDERS) mkdirSync(join(folder, one), { recursive: true, mode: 0o700 });
  const proof = join(folder, 'erasure-inventory.json');
  if (isNew) keep(proof, Buffer.from('[]'));
  function inventory(): string[] {
    const names: unknown = JSON.parse(readFileSync(proof, 'utf8'));
    if (!Array.isArray(names) || !names.every((name) => typeof name === 'string' && /^[\w-]{16}$/.test(name))) throw new Error('Invalid erasure inventory');
    return names;
  }
  return {
    put: async (name, bytes) => {
      if (!name.startsWith(PREFIX)) return keep(join(folder, name), bytes);
      const ids = new Set(inventory());
      keep(join(folder, name), bytes);
      ids.add(name.slice(PREFIX.length));
      keep(proof, Buffer.from(JSON.stringify([...ids].sort())));
    },
    get: async (name) => new Uint8Array(readFileSync(join(folder, name))),
    list: async () => {
      const marks = readdirSync(join(folder, 'marks/erased')).filter((name) => !name.endsWith('.part')).sort();
      if (JSON.stringify(marks) !== JSON.stringify(inventory())) throw new Error('Incomplete erasure inventory');
      return [
        ...readdirSync(join(folder, 'copies')).filter((name) => !name.endsWith('.part')).map((name) => `copies/${name}`),
        ...readdirSync(join(folder, 'marks')).filter((name) => name !== 'erased' && !name.endsWith('.part')).map((name) => `marks/${name}`),
        ...marks.map((name) => PREFIX + name),
      ];
    },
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
