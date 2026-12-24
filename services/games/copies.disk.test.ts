// What reaches the disk, and in which order, when a copy takes the place of the base.
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { createCopies, openBase } from './copies';
import { createPeople, withdrawAll } from './trial/people';
import { memoryStore } from './trial/store';

const done = vi.hoisted(() => [] as string[][]);
vi.mock('node:fs', async (load) => {
  const own = await load<typeof import('node:fs')>();
  const paths = new Map<number, string>();
  return {
    ...own,
    openSync: (...of: Parameters<typeof own.openSync>) => {
      const opened = own.openSync(...of);
      paths.set(opened, String(of[0]));
      return opened;
    },
    fsyncSync: (opened: number) => {
      own.fsyncSync(opened);
      done.push(['on the disk', paths.get(opened)!]);
    },
    renameSync: (from: string, to: string) => {
      own.renameSync(from, to);
      done.push(['renamed', from, to]);
    },
  };
});

const folder = mkdtempSync(join(tmpdir(), 'games-'));
afterEach(() => rmSync(folder, { recursive: true }));

it('is whole on the disk before it takes the place, beside the base, the folder after, and nothing of the old base is read into it', async () => {
  const file = join(folder, 'games.sqlite');
  const store = memoryStore();
  const first = await openBase(file, store, withdrawAll);
  const copies = createCopies({ opened: first, file, store, clock: { now: () => 1, after: () => () => {} }, failed() {} });
  const people = createPeople(first.base, copies.changed);
  const ann = people.addPerson('adult', [10, 0]);
  await copies.stop();
  rmSync(file);
  const temporary = ['.part', '.copy'].flatMap((name) => ['', '-journal', '-wal', '-shm'].map((end) => `${file}${name}${end}`));
  const left = ['-journal', '-wal', '-shm'].map((end) => `${file}${end}`);
  for (const path of [...left, ...temporary]) writeFileSync(path, 'of the old base');
  done.length = 0;
  const again = await openBase(file, store, withdrawAll);
  const part = done.find(([what]) => what === 'renamed')![1];
  expect([dirname(part), basename(part)]).toEqual([folder, 'games.sqlite.part']); // the same folder is the same volume
  expect(done).toEqual([['on the disk', part], ['renamed', part, file], ['on the disk', folder]]);
  expect(left.map(existsSync)).toEqual([false, false, false]);
  expect(temporary.filter(existsSync).map((path) => basename(path))).toEqual(['', '-journal', '-wal', '-shm'].map((end) => `games.sqlite.copy${end}`)); // read by nobody before the next copy
  expect(again.base.prepare('PRAGMA journal_mode').get()).toEqual({ journal_mode: 'delete' }); // the living base never has a -wal or a -shm
  expect(again.base.prepare('PRAGMA integrity_check').get()).toEqual({ integrity_check: 'ok' });
  expect(createPeople(again.base).has(ann)).toBe(true);
  again.base.exec('PRAGMA journal_mode = WAL'); // whoever did it, the next start puts it right, and the copy is whole
  await createCopies({ opened: again, file, store, clock: { now: () => 2, after: () => () => {} }, failed() {} }).stop();
  expect(temporary.filter(existsSync)).toEqual([]);
  const last = await openBase(file, store, withdrawAll);
  expect(last.base.prepare('PRAGMA journal_mode').get()).toEqual({ journal_mode: 'delete' });
  expect(createPeople(last.base).has(ann)).toBe(true);
  last.close();

  // A copy that somebody has put in the place of the base, with what the base had left.
  writeFileSync(file, store.held.get([...store.held.keys()].filter((name) => name.startsWith('copies/')).sort().at(-1)!)!);
  for (const path of left) writeFileSync(path, 'of the old base');
  const put = await openBase(file, store, withdrawAll);
  expect([put.from, ...left.map(existsSync)]).toEqual(['copy', false, false, false]);
  put.close();

  // The doubt is on the disk before the base is opened, and so is its end.
  writeFileSync(`${file}-journal`, 'of the old base');
  done.length = 0;
  const doubted = await openBase(file, store, withdrawAll);
  expect([doubted.from, existsSync(`${file}.doubt`), done]).toEqual(['old file', false, [['on the disk', folder], ['on the disk', folder]]]);
  doubted.close();
});
