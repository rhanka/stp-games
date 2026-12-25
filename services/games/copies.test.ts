import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSimulator } from '../../src/core/net/simulator';
import type { Clock } from '../../src/core/net/wire';
import { AGAIN, ANSWER, createCopies, NoWrite, openBase, PACE, QUIET, SILENT } from './copies';
import { LATE } from './s3';
import { erase as eraseNow, erasing } from './trial/erasing';
import { createPeople, eraseAgain, erasedIn, withdrawAll } from './trial/people';
import { memoryStore } from './trial/store';

const HOUR = 3_600_000;
const folders: string[] = [];
afterEach(() => folders.splice(0).forEach((folder) => rmSync(folder, { recursive: true })));

const TABLES = { withdrawAll, erasedIn, eraseAgain };

async function begin(store = memoryStore(), late = () => {}) {
  folders.push(mkdtempSync(join(tmpdir(), 'games-')));
  const file = join(folders.at(-1)!, 'games.sqlite');
  const { clock, run: turn } = createSimulator({ codes: {} });
  const failed = vi.fn();
  const opened = await openBase(file, store, withdrawAll, clock);
  const { base, from } = opened;
  const copies = createCopies({ ...TABLES, opened, file, store, clock, failed, late });
  const people = createPeople(base, copies.changed);
  void copies.begin();
  const run = async (ms: number) => {
    turn(ms);
    for (let i = 0; i < 50; i++) await Promise.resolve();
  };
  return { clock, opened, file, folder: folders.at(-1)!, base, from, copies, people, store, failed, run };
}

const copiesIn = (store: ReturnType<typeof memoryStore>) => [...store.held.keys()].filter((name) => name.startsWith('copies/'));

/** Two adults who have an agreement, and a device each. */
function agree(people: Awaited<ReturnType<typeof begin>>['people']) {
  const [ann, bob] = [people.addPerson('adult', [10, 0]), people.addPerson('adult', [11, 1])];
  people.ask(ann, bob);
  people.say(bob, people.asked(bob)[0].request, bob, true);
  return { ann, bob, cookie: people.open(ann) };
}

it('copies too when somebody comes, or opens a device', async () => {
  const { people, store, run } = await begin();
  const ann = people.addPerson('adult', [10, 0]);
  await run(QUIET);
  people.open(ann);
  await run(PACE);
  expect(copiesIn(store).length).toBe(2);
});

it('makes one copy of several writes, and leaves nothing beside the base', async () => {
  const { people, store, run, folder } = await begin();
  agree(people);
  expect(copiesIn(store)).toEqual([]);
  await run(QUIET);
  expect(copiesIn(store)).toEqual([`copies/${String(QUIET).padStart(13, '0')}.sqlite`]);
  expect(readdirSync(folder).filter((name) => !name.includes('.lock'))).toEqual(['games.sqlite', 'games.sqlite.sure']);
});

it('withdraws every yes and closes every device when a copy comes back, and keeps the people', async () => {
  const first = await begin();
  const { ann, bob, cookie } = agree(first.people);
  expect(first.people.agreement(ann, bob)).toBeDefined();
  await first.run(QUIET);
  const { from, people } = await begin(first.store); // on an empty volume
  expect(from).toBe('copy');
  expect([people.has(ann), people.has(bob)]).toEqual([true, true]);
  expect(people.agreement(ann, bob)).toBeUndefined();
  expect(people.who({ headers: { cookie } } as never)).toBeUndefined();
  people.ask(ann, bob);
  expect(people.agreement(ann, bob)).toBeUndefined(); // the yes of before does not count for the new request
  people.say(bob, people.asked(bob)[0].request, bob, true);
  expect(people.agreement(ann, bob)).not.toBe(first.people.agreement(ann, bob));
});

it('takes the copy before a damaged one, and a new base without any', async () => {
  const first = await begin();
  const { ann } = agree(first.people);
  await first.run(QUIET);
  first.store.held.set('copies/9999999999999.sqlite', new Uint8Array(5000).fill(7));
  first.store.held.set('something else', new Uint8Array(3));
  const second = await begin(first.store);
  expect([second.from, second.people.has(ann)]).toEqual(['copy', true]);
  expect(readdirSync(second.folder).filter((name) => !name.includes('.lock'))).toEqual(['games.sqlite', 'games.sqlite.sure']);
  expect((await begin()).from).toBe('nothing');
});

it('takes the copy before one of 0 byte, which is a whole base for SQLite', async () => {
  const first = await begin();
  const { ann } = agree(first.people);
  await first.run(QUIET);
  first.store.held.set('copies/9999999999999.sqlite', new Uint8Array(0));
  const second = await begin(first.store);
  expect([second.from, second.people.has(ann)]).toEqual(['copy', true]);
});

it('goes on from its own file after an ordinary stop, and does not put a half-written copy in its place', async () => {
  const { file, people, store, copies } = await begin();
  const { ann, bob } = agree(people);
  const agreement = people.agreement(ann, bob);
  await copies.stop();
  writeFileSync(`${file}.part`, 'half');
  const again = await openBase(file, store, withdrawAll);
  expect([again.from, createPeople(again.base).agreement(ann, bob)]).toEqual(['file', agreement]);
  again.close();
});

type Begun = Awaited<ReturnType<typeof begin>>;
interface Ids { ann: string; bob: string; cookie: string }
/** What a start finds in this file, or in the copies when the disk is lost. */
async function next(first: Begun, ids: Ids, wayBack = '') {
  const opened = await openBase(first.file, first.store, withdrawAll, first.clock, wayBack);
  const people = createPeople(opened.base);
  return { ...opened, opened, agreed: people.agreement(ids.ann, ids.bob) !== undefined, device: people.who({ headers: { cookie: ids.cookie } } as never) !== undefined, kept: people.has(ids.ann) };
}
const LIVING = { from: 'file', agreed: true, device: true, kept: true };
const WITHDRAWN = { agreed: false, device: false, kept: true };
const sayNo = ({ people }: Begun, { ann, bob }: Ids) => people.say(bob, people.agreement(ann, bob)!, bob, false);
const isFlagged = (file: string) => {
  const base = new DatabaseSync(file);
  const found = base.prepare("SELECT 1 FROM sqlite_master WHERE name = 'i_am_a_copy'").get();
  base.close();
  return found !== undefined;
};

it('withdraws nothing after a hard stop of the living base, once the change has reached the store', async () => {
  const first = await begin();
  const ids = agree(first.people);
  await first.run(0);
  for (let times = 0; times < 2; times++) { // it serves as long as nothing changes
    if (times === 0) first.opened.close();
    const again = await next(first, ids);
    expect(again).toMatchObject(LIVING);
    again.close();
  }
});

it('withdraws every yes after a hard stop between the two writings of a mark, or while the store is away: every agreement is asked again', async () => {
  const first = await begin();
  const ids = agree(first.people);
  await first.run(0);
  first.store.state.fails = true;
  first.copies.changed();
  await first.run(0);
  first.opened.close();
  first.store.state.fails = false;
  const again = await next(first, ids);
  expect(again).toMatchObject({ from: 'old file', ...WITHDRAWN });
  again.close();
});

describe('a no that the base could not write', () => {
  const HOWS = ['a hard stop', 'an ordinary stop', 'an ordinary stop, then the loss of the volume'];
  const stopAs = async (first: Begun, how: string) => {
    if (how === 'a hard stop') first.opened.close();
    else {
      const stopped = first.copies.stop();
      await first.run(0);
      if (first.store.state.silent) for (let times = 0; times < 4; times++) await first.run(SILENT);
      await stopped;
    }
    if (how.endsWith('volume')) rmSync(first.file);
    Object.assign(first.store.state, { fails: false, silent: false });
  };

  // The store takes nothing either: the file beside the base says it alone.
  it.each(HOWS.flatMap((how) => [[how, 'silent'], [how, 'fails'], [how, 'answers']] as const))('is not brought back after %s with a store that %s', async (how, store) => {
    const first = await begin();
    const ids = agree(first.people);
    await first.run(0);
    first.base.exec('PRAGMA query_only = ON');
    if (store !== 'answers') first.store.state[store] = true;
    const kept = first.copies.doubt();
    expect(() => first.copies.withdraw()).toThrow();
    if (how === 'a hard stop') { // right now: nothing has had the time to leave
      await stopAs(first, how);
    } else {
      expect(await kept).toBe(true);
      await first.run(0);
      first.base.exec('PRAGMA query_only = OFF');
      first.people.open(ids.bob); // the base writes again, and something else is written: the no is still missing
      await stopAs(first, how);
    }
    const again = await next(first, ids);
    expect(again).toMatchObject(WITHDRAWN);
    again.close();
  });

  it('is said to be kept by the store alone, once it has it, when the volume takes nothing at all', async () => {
    const first = await begin();
    const ids = agree(first.people);
    await first.run(0);
    first.base.exec('PRAGMA query_only = ON');
    rmSync(`${first.file}.sure`);
    mkdirSync(`${first.file}.sure`); // no write can go there
    const put = first.store.put;
    let arrive = () => {};
    first.store.put = async (...of) => {
      await new Promise<void>((done) => { arrive = done; });
      return put(...of);
    };
    let kept: boolean | undefined;
    void first.copies.doubt().then((said) => { kept = said; });
    await first.run(1000);
    expect(kept).toBeUndefined(); // it is on its way
    arrive();
    await first.run(0);
    expect(kept).toBe(true);
    first.store.put = put;
    first.store.state.fails = true;
    void first.copies.doubt().then((said) => { kept = said; });
    await first.run(0);
    expect(kept).toBe(false); // nowhere: the operator is told
    rmdirSync(`${first.file}.sure`);
    writeFileSync(`${first.file}.sure`, 'sure ');
    await stopAs(first, 'a hard stop');
    const again = await next(first, ids);
    expect(again).toMatchObject(WITHDRAWN); // the first mark has arrived
    again.close();
  });

  it('withdraws everything once the base writes, then a new yes holds after a stop', async () => {
    const first = await begin();
    const ids = agree(first.people);
    await first.run(0);
    await first.copies.doubt();
    first.copies.withdraw();
    expect(first.people.agreement(ids.ann, ids.bob)).toBeUndefined();
    first.people.ask(ids.ann, ids.bob);
    first.people.say(ids.bob, first.people.asked(ids.bob)[0].request, ids.bob, true);
    await first.run(0);
    first.opened.close();
    const again = await next(first, { ...ids, cookie: '' });
    expect(again).toMatchObject({ from: 'file', agreed: true });
    again.close();
  });

  it('is feared for a base whose file beside it is not there, is empty, was cut, or is the one of another base', async () => {
    const other = await begin();
    for (const [name, change] of Object.entries({
      'not there': (file: string) => rmSync(file),
      empty: (file: string) => writeFileSync(file, ''),
      cut: (file: string) => writeFileSync(file, readFileSync(file).subarray(0, 20)),
      'of another base': (file: string) => writeFileSync(file, readFileSync(`${other.file}.sure`)),
      'as it was': () => {},
    })) {
      const first = await begin();
      const ids = agree(first.people);
      await first.copies.stop();
      change(`${first.file}.sure`);
      const again = await next(first, ids);
      expect(again, name).toMatchObject(name === 'as it was' ? LIVING : { from: 'old file', ...WITHDRAWN });
      again.close();
      const last = await next(first, ids);
      expect(last.from, name).toBe('file');
      last.close();
    }
  });

  it('cannot be kept by a volume that takes no write: no start on it', async () => {
    const first = await begin();
    agree(first.people);
    await first.copies.stop();
    chmodSync(first.file, 0o400);
    await expect(openBase(first.file, first.store, withdrawAll, first.clock)).rejects.toMatchObject({ code: 'ERR_SQLITE_ERROR' });
    chmodSync(first.file, 0o600);
    chmodSync(`${first.file}.sure`, 0o400);
    await expect(openBase(first.file, first.store, withdrawAll, first.clock)).rejects.toThrow(NoWrite);
  });
});

/** Another process writes in this base, and dies in the middle: its journal stays. */
function dieWriting(file: string): void {
  const { signal, stderr } = spawnSync(process.execPath, ['-e', `
    const base = new (require('node:sqlite').DatabaseSync)(process.argv[1]);
    base.exec("PRAGMA journal_mode = DELETE; PRAGMA synchronous = EXTRA; PRAGMA cache_size = 5; BEGIN; UPDATE living SET mark = 'half'; CREATE TABLE junk (bytes BLOB)");
    for (let i = 0; i < 100; i++) base.exec('INSERT INTO junk VALUES (randomblob(4000))');
    process.kill(process.pid, 'SIGKILL');`, file], { encoding: 'utf8' });
  expect(signal, stderr).toBe('SIGKILL');
  expect(existsSync(`${file}-journal`)).toBe(true);
}

it('withdraws every yes of an older file that is put back alone beside the journal of a write that was cut: the journal gives it the mark of the store', async () => {
  for (const isKilledAgain of [false, true]) {
    const first = await begin();
    const ids = agree(first.people);
    await first.run(0);
    const older = readFileSync(first.file);
    sayNo(first, ids);
    await first.run(0);
    first.opened.close();
    dieWriting(first.file);
    writeFileSync(first.file, older);
    // What makes it dangerous: SQLite gives the yes of the older file and the mark of the store.
    const trap = join(first.folder, 'trap.sqlite');
    for (const end of ['', '-journal']) writeFileSync(`${trap}${end}`, readFileSync(`${first.file}${end}`));
    const read = new DatabaseSync(trap);
    expect([String(read.prepare('SELECT mark FROM living').get()!.mark), createPeople(read).agreement(ids.ann, ids.bob) !== undefined]).toEqual([Buffer.from(first.store.held.get('marks/living')!).toString(), true]);
    read.close();
    if (isKilledAgain) await expect(openBase(first.file, first.store, () => { throw new Error('dead before the withdrawal'); }, first.clock)).rejects.toThrow('dead');
    const again = await next(first, ids);
    expect(again).toMatchObject({ from: 'old file', ...WITHDRAWN });
    again.close();
    expect(readdirSync(first.folder).filter((name) => /games\.sqlite-/.test(name))).toEqual([]);
  }
});

it('asks every agreement again after a death in the middle of a writing', async () => {
  const first = await begin();
  const ids = agree(first.people);
  await first.run(0);
  first.opened.close();
  dieWriting(first.file);
  const again = await next(first, ids);
  expect(again).toMatchObject({ from: 'old file', ...WITHDRAWN });
  again.close();
});

it('brings back no yes when the volume returns to a moment when the store was away, before a no', async () => {
  for (const isBack of [true, false]) { // the store, at the start
    const first = await begin();
    const ids = agree(first.people);
    await first.run(0);
    first.store.state.fails = true;
    first.people.open(ids.ann); // a change that the store never has
    await first.run(0);
    const snapshot = readFileSync(first.file);
    sayNo(first, ids);
    await first.run(0);
    first.opened.close();
    writeFileSync(first.file, snapshot);
    first.store.state.fails = !isBack;
    const again = await next(first, ids);
    expect(again).toMatchObject({ from: 'old file', ...WITHDRAWN });
    again.close();
  }
});

it('CANNOT SEE a volume that returns to a moment whose mark the store still has: there the operator deletes the base first', async () => {
  for (const isDeleted of [false, true]) {
    const first = await begin();
    const ids = agree(first.people);
    await first.run(QUIET);
    const snapshot = readFileSync(first.file);
    first.store.state.fails = true;
    sayNo(first, ids);
    await first.run(0);
    first.opened.close();
    writeFileSync(first.file, snapshot);
    first.store.state.fails = false;
    if (isDeleted) rmSync(first.file); // docs/SERVICE_GAMES.md
    const again = await next(first, ids);
    expect(again.agreed).toBe(!isDeleted);
    again.close();
  }
});

it('counts from the oldest change that the store has not had, also when it answers slowly each time', async () => {
  const late = vi.fn();
  const store = memoryStore();
  let open: (() => void)[] = [];
  let isSlow = false;
  const first = await begin({ ...store, put: async (name, bytes) => {
    if (isSlow && name === 'marks/living') await new Promise<void>((done) => open.push(done));
    await store.put(name, bytes);
  } }, late);
  const { ann } = agree(first.people);
  await first.run(0);
  await first.run(PACE);
  expect(first.copies.isLate()).toBe(false);
  isSlow = true;
  const arrive = async () => {
    open.splice(0).forEach((done) => done());
    await first.run(0);
  };
  first.people.open(ann); // on its way at once
  await first.run(1000);
  first.people.open(ann); // has to wait for the first one
  await first.run(7000);
  await arrive(); // after 8 s; the second one is 7 s old, and on its way
  await first.run(1999);
  expect([late.mock.calls.length, first.copies.isLate()]).toEqual([0, false]);
  await first.run(1);
  expect([late.mock.calls.length, first.copies.isLate()]).toEqual([1, true]);
  await arrive();
  expect(first.copies.isLate()).toBe(false);
});

it('is late nine seconds after the first change that the store has not had, and no longer once it has the last one', async () => {
  const late = vi.fn();
  const first = await begin(memoryStore(), late);
  const { ann } = agree(first.people);
  await first.run(0);
  await first.run(PACE);
  expect([late.mock.calls.length, first.copies.isLate()]).toEqual([0, false]);
  first.store.state.silent = true;
  first.people.open(ann);
  await first.run(LATE / 2);
  first.people.open(ann); // it does not begin again
  await first.run(LATE / 2 - 1);
  expect(first.copies.isLate()).toBe(false);
  await first.run(1);
  expect([late.mock.calls.length, first.copies.isLate()]).toEqual([1, true]);
  await first.run(PACE);
  expect([late.mock.calls.length, first.copies.isLate()]).toEqual([1, true]);
  first.store.state.silent = false;
  await first.run(SILENT);
  await first.run(AGAIN);
  expect(first.copies.isLate()).toBe(false);
  await first.run(PACE); // nothing is left of it
  expect([late.mock.calls.length, first.copies.isLate()]).toEqual([1, false]);
});

it.each(['a hard stop', 'an ordinary stop'])('withdraws every yes of an older file that is put back after %s', async (how) => {
  const first = await begin();
  const ids = agree(first.people);
  await first.run(0);
  const old = readFileSync(first.file);
  sayNo(first, ids);
  await first.run(0);
  if (how === 'a hard stop') first.opened.close();
  else await first.copies.stop();
  writeFileSync(first.file, old);
  const again = await next(first, ids);
  expect(again).toMatchObject({ from: 'old file', ...WITHDRAWN });
  // The base that starts so has a mark of its own at once: the same old file proves nothing the next time either.
  await createCopies({ ...TABLES, ...first, opened: again.opened }).stop();
  writeFileSync(first.file, old);
  const twice = await next(first, ids);
  expect(twice).toMatchObject({ from: 'old file', ...WITHDRAWN });
  twice.close();
});

describe('a copy', () => {
  const lose = ({ file }: Begun) => rmSync(file);

  it('says in its own file that it is one, and the living base never does', async () => {
    const first = await begin();
    const ids = agree(first.people);
    const flags: boolean[] = [];
    const { put } = first.store;
    vi.spyOn(first.store, 'put').mockImplementation(async (name, bytes) => {
      flags.push(isFlagged(first.file));
      await put(name, bytes);
    });
    await first.run(QUIET);
    const copy = `${first.file}.look`;
    writeFileSync(copy, first.store.held.get(copiesIn(first.store)[0])!);
    expect([isFlagged(copy), flags.length > 0, flags.includes(true)]).toEqual([true, true, false]);
    await first.copies.stop();
    vi.restoreAllMocks();
    lose(first);
    const again = await next(first, ids);
    expect([again.from, isFlagged(first.file)]).toEqual(['last copy', false]);
    again.close();
  });

  it('brings back no yes when a no was said while the store was away, and then the disk was lost', async () => {
    const first = await begin();
    const ids = agree(first.people);
    await first.run(QUIET); // the copy, with the mark that the store has
    first.store.state.fails = true;
    sayNo(first, ids);
    await first.run(0);
    first.opened.close();
    first.store.state.fails = false;
    lose(first);
    const again = await next(first, ids);
    expect(again).toMatchObject({ from: 'copy', ...WITHDRAWN });
    again.close();
  });

  it('brings back no yes when somebody puts it in the place of the base, with the right mark', async () => {
    const first = await begin();
    const ids = agree(first.people);
    await first.run(QUIET);
    first.opened.close();
    writeFileSync(first.file, first.store.held.get(copiesIn(first.store)[0])!);
    const again = await next(first, ids);
    expect(again).toMatchObject({ from: 'copy', ...WITHDRAWN });
    expect(isFlagged(first.file)).toBe(false);
    again.close();
  });

  it('brings everything back after an ordinary stop, once', async () => {
    const first = await begin();
    const ids = agree(first.people);
    await first.copies.stop();
    lose(first);
    const again = await next(first, ids);
    expect(again).toMatchObject({ ...LIVING, from: 'last copy' });
    again.close(); // a hard stop
    lose(first);
    const twice = await next(first, ids);
    expect(twice).toMatchObject({ from: 'copy', ...WITHDRAWN });
    twice.close();
  });

  it('has no use of the token of a stop once the living base has started again', async () => {
    const first = await begin();
    const ids = agree(first.people);
    await first.copies.stop();
    const again = await next(first, ids);
    expect(again).toMatchObject(LIVING);
    again.close();
    lose(first);
    const twice = await next(first, ids);
    expect(twice).toMatchObject({ from: 'copy', ...WITHDRAWN });
    twice.close();
  });

  describe('when a write that was given up arrives in the store long after', () => {
    /** The store takes the next write of this file, and never answers: the service gives it up. `arrive`: it is in the store now. */
    const holdBack = ({ store }: Begun, name: string, isOne: (bytes: Uint8Array) => boolean = () => true) => {
      const { put } = store;
      const held: Uint8Array[] = [];
      store.put = (to, bytes) => (to === name && held.length === 0 && isOne(bytes) ? (held.push(bytes.slice()), new Promise(() => {})) : put(to, bytes));
      return { put, arrive: () => { expect(held.length).toBe(1); store.held.set(name, held[0]); } };
    };
    const isToken = (bytes: Uint8Array) => bytes.length > 4;
    const stop = async (one: Begun, copies = one.copies) => {
      let isDone = false;
      void copies.stop().then(() => { isDone = true; });
      while (!isDone) await one.run(1000);
    };
    /** The program starts again on the same volume. */
    const goOn = async (first: Begun, from = 'file') => {
      let isOpen = false;
      const opening = openBase(first.file, first.store, withdrawAll, first.clock);
      void opening.catch(() => {}).then(() => { isOpen = true; });
      for (let turns = 0; !isOpen; turns++) await first.run(turns < 9 ? 0 : 1000); // it waits for a store that does not answer
      const opened = await opening;
      expect(opened.from).toBe(from);
      const copies = createCopies({ ...TABLES, ...first, opened });
      const people = createPeople(opened.base, copies.changed);
      void copies.begin();
      await first.run(0);
      return { ...first, opened, copies, people };
    };
    const isGone = async (first: Begun, ids: Ids) => {
      lose(first);
      const last = await next(first, ids);
      expect(last).toMatchObject({ from: 'copy', ...WITHDRAWN });
      last.close();
    };
    async function stopped() {
      const first = await begin();
      const ids = agree(first.people);
      const late = holdBack(first, 'marks/last-copy', isToken);
      await stop(first);
      expect(first.failed).toHaveBeenCalled();
      return { first, ids, late };
    }

    it.each(['a no', 'a device taken away'])('brings back nothing: the token of a stop, after the next start, then %s, and the volume is lost', async (what) => {
      const { first, ids, late } = await stopped();
      const second = await goOn(first);
      late.arrive();
      if (what === 'a no') sayNo(second, ids);
      else second.people.detach(ids.cookie);
      await first.run(0); // before the next copy
      second.opened.close();
      await isGone(first, ids);
    });

    it('the same, when the next start has made no copy yet', async () => {
      const { first, ids, late } = await stopped();
      const { put } = first.store;
      first.store.put = (name, bytes) => (name.startsWith('copies/') ? Promise.reject(new Error('Not now')) : put(name, bytes));
      const before = copiesIn(first.store);
      const second = await goOn(first);
      expect(second.copies.isLate()).toBe(false); // people can play
      late.arrive();
      sayNo(second, ids);
      await first.run(0);
      expect(copiesIn(first.store)).toEqual(before);
      second.opened.close();
      await isGone(first, ids);
    });

    it('the same, after a second ordinary stop, whose own token is then written over', async () => {
      const { first, ids, late } = await stopped();
      const second = await goOn(first);
      sayNo(second, ids);
      await stop(first, second.copies);
      late.arrive();
      await isGone(first, ids);
    });

    it('the same, after a second ordinary stop that could not copy', async () => {
      const { first, ids, late } = await stopped();
      const { put } = first.store;
      first.store.put = (name, bytes) => (name.startsWith('copies/') ? Promise.reject(new Error('Not now')) : put(name, bytes));
      const second = await goOn(first);
      sayNo(second, ids);
      await stop(first, second.copies);
      late.arrive();
      await isGone(first, ids);
    });

    it('the same, after two other starts', async () => {
      const { first, ids, late } = await stopped();
      const second = await goOn(first);
      await stop(first, second.copies);
      const third = await goOn(first);
      sayNo(third, ids);
      await first.run(0);
      late.arrive();
      third.opened.close();
      await isGone(first, ids);
    });

    it('the name of a start, before and after the next one: at worst everything is asked again', async () => {
      for (const isLate of [false, true]) {
        const first = await begin();
        const ids = agree(first.people);
        await stop(first);
        const late = holdBack(first, 'marks/start');
        const second = await goOn(first, 'old file'); // then another name, which the store takes
        expect(second.copies.isLate()).toBe(false);
        second.people.ask(ids.ann, ids.bob);
        second.people.say(ids.bob, second.people.asked(ids.bob)[0].request, ids.bob, true);
        await first.run(0);
        const token = holdBack(first, 'marks/last-copy', isToken);
        if (isLate) {
          await stop(first, second.copies);
          const third = await goOn(first);
          token.arrive();
          sayNo(third, ids);
          await first.run(0);
          third.opened.close();
        } else {
          first.store.put = token.put;
          await stop(first, second.copies);
        }
        late.arrive();
        await isGone(first, ids);
      }
    });

    it('says its name before it believes a token, and believes none when the bucket does not take the name', async () => {
      const first = await begin();
      const ids = agree(first.people);
      await stop(first);
      const { put } = first.store;
      const done: string[] = [];
      first.store.put = (name, bytes) => (done.push(name), put(name, bytes));
      lose(first);
      const second = await next(first, ids);
      expect([second.from, done]).toEqual(['last copy', ['marks/start']]);
      second.close();
      const other = await begin();
      const others = agree(other.people);
      await stop(other);
      const { put: take } = other.store;
      other.store.put = (name, bytes) => (name === 'marks/start' ? Promise.reject(new Error('Not now')) : take(name, bytes));
      lose(other);
      const third = await next(other, others);
      expect(third).toMatchObject({ from: 'copy', ...WITHDRAWN });
      third.close();
    });

    it('the open case of before: the start whose name the store has not taken, then a no, then the late token, and the volume is lost', async () => {
      for (const silent of ['the name', 'every write', 'everything']) {
        const { first, ids, late } = await stopped();
        const { put, get, list } = first.store;
        const never = () => Promise.reject(new Error('Not now'));
        first.store.put = (name, bytes) => (silent !== 'the name' || name === 'marks/start' ? never() : put(name, bytes));
        if (silent === 'everything') Object.assign(first.store, { get: never, list: never });
        const second = await goOn(first, 'old file'); // nothing of before is believed
        expect(second.people.agreement(ids.ann, ids.bob), silent).toBeUndefined();
        late.arrive();
        second.opened.close();
        Object.assign(first.store, { get, list });
        first.store.put = put;
        lose(first);
        const last = await next(first, ids); // the token of a start that was the last one: all was withdrawn on the volume that is lost
        expect(last.from, silent).toBe('last copy');
        last.close();
      }
    });

    it('and the token of the last stop still serves', async () => {
      const first = await begin();
      const ids = agree(first.people);
      await stop(first);
      const second = await goOn(first);
      await stop(first, second.copies);
      lose(first);
      const last = await next(first, ids);
      expect(last).toMatchObject({ ...LIVING, from: 'last copy' });
      last.close();
    });
  });

  it('never makes two copies with the same digest', async () => {
    const first = await begin();
    agree(first.people);
    await first.copies.stop();
    const opened = await openBase(first.file, first.store, withdrawAll, first.clock);
    await first.run(1);
    void createCopies({ ...TABLES, ...first, opened }).begin();
    await first.run(0);
    const [one, two] = copiesIn(first.store).map((name) => Buffer.from(first.store.held.get(name)!).toString('latin1'));
    expect(two).toBeDefined();
    expect(one === two).toBe(false);
    opened.close();
  });

  it('has no use of the token of another copy', async () => {
    const first = await begin();
    const ids = agree(first.people);
    await first.run(QUIET);
    const [older] = copiesIn(first.store);
    sayNo(first, ids);
    await first.run(1);
    await first.copies.stop();
    first.store.held.delete(copiesIn(first.store).find((name) => name !== older)!);
    lose(first);
    const again = await next(first, ids);
    expect(again).toMatchObject({ from: 'copy', ...WITHDRAWN });
    again.close();
  });

  it('withdraws everything while the store does not take the name of the start, on the living base too, and names it later', async () => {
    const first = await begin();
    const ids = agree(first.people);
    await first.copies.stop();
    const nameOf = () => Buffer.from(first.store.held.get('marks/start') ?? '').toString();
    const before = nameOf();
    const { put } = first.store;
    vi.spyOn(first.store, 'put').mockImplementation((name, bytes) => (name === 'marks/start' ? Promise.reject(new Error('No answer')) : put(name, bytes)));
    const again = await next(first, ids);
    expect(again).toMatchObject({ from: 'old file', ...WITHDRAWN });
    expect(nameOf()).toBe(before);
    vi.restoreAllMocks();
    void createCopies({ ...TABLES, ...first, opened: again.opened }).begin();
    await first.run(0);
    expect(nameOf()).not.toBe(before);
    again.close();
  });

  it('leaves no yes after a hard stop in the middle of its return, before or after the withdrawal', async () => {
    for (const when of ['before', 'after'] as const) {
      const first = await begin();
      const ids = agree(first.people);
      await first.run(QUIET);
      first.opened.close();
      lose(first);
      const cut = (base: DatabaseSync) => {
        if (when === 'after') withdrawAll(base);
        throw new Error('Cut');
      };
      await expect(openBase(first.file, first.store, cut, first.clock), when).rejects.toThrow('Cut');
      expect(readdirSync(first.folder), when).not.toContain('games.sqlite');
      const again = await next(first, ids);
      expect(again, when).toMatchObject({ from: 'copy', ...WITHDRAWN });
      again.close();
    }
  });

  it('that leaves while a no is written does not hide it', async () => {
    for (const stop of ['hard', 'ordinary']) {
      const first = await begin();
      const ids = agree(first.people);
      const { put } = first.store;
      let answer = () => {};
      vi.spyOn(first.store, 'put').mockImplementation(async (name, bytes) => {
        if (name.startsWith('copies/') && copiesIn(first.store).length === 0) await new Promise<void>((done) => { answer = done; });
        await put(name, bytes);
      });
      await first.run(QUIET);
      sayNo(first, ids);
      answer();
      await first.run(0);
      expect(copiesIn(first.store).length).toBe(1);
      if (stop === 'hard') first.opened.close();
      else await first.copies.stop();
      lose(first);
      const again = await next(first, ids);
      expect(again.agreed, stop).toBe(false);
      again.close();
    }
  });
});

it('withdraws every yes, once, for a new word of the operator, even after an ordinary stop', async () => {
  for (const isLost of [false, true]) {
    const first = await begin();
    const ids = agree(first.people);
    await first.copies.stop();
    const old = readFileSync(first.file);
    if (isLost) rmSync(first.file);
    const again = await next(first, ids, 'monday');
    expect(again).toMatchObject({ from: 'old file', ...WITHDRAWN });
    const copies = createCopies({ ...TABLES, ...first, opened: again.opened });
    const people = createPeople(again.base, copies.changed);
    void copies.begin();
    people.ask(ids.ann, ids.bob);
    people.say(ids.bob, people.asked(ids.bob)[0].request, ids.bob, true);
    const cookie = people.open(ids.ann);
    await copies.stop();
    const same = await next(first, { ...ids, cookie }, 'monday'); // the variable stays, and the service starts again
    expect(same).toMatchObject(LIVING);
    same.close();
    writeFileSync(first.file, old);
    const older = await next(first, ids);
    expect(older).toMatchObject({ from: 'old file', ...WITHDRAWN });
    older.close();
  }
});

it('refuses a base that another program holds, and touches nothing of it', async () => {
  const first = await begin();
  const ids = agree(first.people);
  await first.run(0);
  const before = [...first.store.held.keys()];
  await expect(next(first, ids)).rejects.toThrow('Another program holds this base');
  expect([...first.store.held.keys()]).toEqual(before);
  expect(first.people.agreement(ids.ann, ids.bob)).toBeDefined();
  first.opened.close();
  const again = await next(first, ids);
  expect(again).toMatchObject(LIVING);
  again.close();
});

it('answers once the disk has the write', async () => {
  const { base } = await begin();
  expect(base.prepare('PRAGMA synchronous').get()).toEqual({ synchronous: 3 }); // EXTRA: what FULL does, and the end of the journal
});

it.each(['fails', 'silent'] as const)('withdraws every yes when the store is away at the start (%s)', async (how) => {
  const first = await begin();
  const ids = agree(first.people);
  await first.copies.stop();
  first.store.state[how] = true;
  const starts = next(first, ids);
  await first.run(SILENT);
  const again = await starts;
  expect(again).toMatchObject({ from: 'old file', ...WITHDRAWN });
  again.close();
});

it('writes the last mark alone when many changes come at once, one after the other', async () => {
  const first = await begin();
  await first.run(0);
  const order: string[] = [];
  let answer = () => {};
  const put = vi.spyOn(first.store, 'put').mockImplementation((_, bytes) => new Promise<undefined>((done) => {
    order.push(Buffer.from(bytes).toString());
    answer = () => {
      first.store.held.set('marks/living', bytes);
      done(undefined);
    };
  }));
  const ids = agree(first.people);
  first.copies.changed();
  expect(put).toHaveBeenCalledOnce();
  answer();
  await first.run(0);
  expect(put).toHaveBeenCalledTimes(2);
  answer();
  await first.run(0);
  expect([put.mock.calls.length, first.base.prepare('SELECT mark FROM living').all()]).toEqual([2, [{ mark: order[1] }]]);
  first.opened.close();
  vi.restoreAllMocks();
  const again = await next(first, ids);
  expect(again).toMatchObject(LIVING);
  again.close();
});

it('sends a mark again when the store has failed or said nothing', async () => {
  for (const how of ['fails', 'silent'] as const) {
    const first = await begin();
    await first.run(0);
    first.store.state[how] = true;
    const ids = agree(first.people);
    await first.run(0);
    await first.run(SILENT);
    expect(first.failed, how).toHaveBeenCalled();
    first.store.state[how] = false;
    await first.run(AGAIN);
    first.opened.close();
    const again = await next(first, ids);
    expect(again, how).toMatchObject(LIVING);
    again.close();
  }
});

it('copies at a fixed pace, however much is written', async () => {
  const { store, run, copies } = await begin();
  for (let ms = 0; ms < 5 * PACE; ms += 5000) {
    copies.changed();
    await run(5000);
  }
  expect(copiesIn(store).length).toBe(5);
});

it('does not start from an empty base when the store does not answer', async () => {
  const store = memoryStore();
  store.state.fails = true;
  await expect(begin(store)).rejects.toThrow();
});

it('stops nobody when a copy fails, and tries again', async () => {
  const { people, store, run, failed } = await begin();
  store.state.fails = true;
  const { ann, bob } = agree(people);
  await run(QUIET);
  expect(failed).toHaveBeenCalled();
  expect(people.agreement(ann, bob)).toBeDefined();
  store.state.fails = false;
  for (let ms = 0; ms < PACE; ms += AGAIN) await run(AGAIN); // in one go, the answers of the store would all come too late
  expect(copiesIn(store).length).toBe(1);
});

it('makes a copy every day when nothing changes, and at each start: they expire', async () => {
  const first = await begin();
  const ids = agree(first.people);
  await first.run(QUIET);
  const hours = async (many: number) => { for (let ms = 0; ms < many * HOUR; ms += 5000) await first.run(5000); };
  await hours(72);
  expect(copiesIn(first.store).length).toBe(4);
  await hours(12);
  first.opened.close();
  const before = copiesIn(first.store).length;
  const again = await next(first, ids);
  void createCopies({ ...TABLES, ...first, opened: again.opened }).begin();
  await first.run(0);
  expect(copiesIn(first.store).length).toBe(before + 1);
  await hours(24);
  expect(copiesIn(first.store).length).toBe(before + 2);
  again.close();
});

describe('somebody who was erased', () => {
  const [ANN, BOB] = ['ann-ann-ann-ann1', 'bob_bob_bob_bob2'];
  const erasedOf = erasing.erasedIn;
  const eraseThem = erasing.eraseAgain;
  const again = vi.fn(eraseThem);
  const tables = { ...erasing, eraseAgain: again };
  /** A start, on a volume that is kept or a new one. */
  async function open(store: ReturnType<typeof memoryStore>, at?: string, from?: Clock) {
    folders.push(mkdtempSync(join(tmpdir(), 'games-')));
    const file = at ?? join(folders.at(-1)!, 'games.sqlite');
    const simulator = createSimulator({ codes: {} });
    if (from) simulator.run(from.now() + 1);
    const { clock } = simulator;
    const opened = await openBase(file, store, withdrawAll, clock);
    const failed = vi.fn();
    const strange = vi.fn();
    const copies = createCopies({ ...tables, opened, file, store, clock, failed, strange });
    const people = createPeople(opened.base, copies.changed);
    void copies.begin();
    const run = async (ms: number) => {
      simulator.run(ms);
      for (let i = 0; i < 80; i++) await Promise.resolve();
    };
    await run(0);
    const erase = (id: string) => {
      eraseNow(opened.base, id);
      copies.changed();
    };
    return { file, store, clock, opened, copies, people, run, erase, failed, strange };
  }
  async function both() {
    const first = await open(memoryStore());
    first.people.addPerson('adult', [10, 0], undefined, ANN);
    first.people.addPerson('adult', [11, 1], undefined, BOB);
    await first.run(PACE); // a copy has the two of them
    return first;
  }
  const hasInCopy = (store: ReturnType<typeof memoryStore>, name: string) => {
    const file = join(folders.at(-1)!, 'look.sqlite');
    writeFileSync(file, store.held.get(name)!);
    const base = new DatabaseSync(file);
    try { return base.prepare('SELECT id FROM person').all().map(({ id }) => id); } finally { base.close(); rmSync(file); }
  };

  it('is told so only when no kill and no loss can bring them back, whatever the store has had', async () => {
    const told: (boolean | undefined)[] = [];
    for (let most = 0; most < 5; most++) {
      for (const isLost of [false, true]) {
        const first = await both();
        const { put } = first.store;
        let left = most;
        first.store.put = async (name, bytes) => {
          if (left-- <= 0) return new Promise(() => {}); // the program is killed, or the store is slow, right here
          await put(name, bytes);
        };
        first.erase(ANN);
        let isOver: boolean | undefined;
        void first.copies.arrived().then((said) => { isOver = said; });
        await first.run(0);
        expect(isOver).toBe(most >= 2 ? true : undefined);
        await first.run(ANSWER);
        expect(isOver).toBe(most >= 2);
        told[most] = isOver;
        first.opened.close(); // the kill
        first.store.put = put;
        const next = await open(first.store, isLost ? undefined : first.file, first.clock);
        expect([most, isLost, next.people.has(ANN), next.people.has(BOB)]).toEqual([most, isLost, isLost && most === 0, true]); // most 0 and the volume lost: what docs/SERVICE_GAMES.md leaves open
        if (!isLost) expect(next.store.held.has(`marks/erased/${ANN}`)).toBe(true); // what was left to send
        next.opened.close();
      }
    }
    expect(told).toEqual([false, false, true, true, true]);
  });

  it('is erased again from any older base, before the mark of the start leaves, and a new copy leaves at once', async () => {
    for (const how of ['a damaged last copy', 'a copy put back by hand', 'an older volume'] as const) {
      const first = await both();
      const older = readFileSync(first.file);
      const copy = first.store.held.get(copiesIn(first.store).at(-1)!)!;
      first.erase(ANN);
      await first.run(PACE);
      expect(hasInCopy(first.store, copiesIn(first.store).at(-1)!)).toEqual([BOB]);
      await first.copies.stop();
      if (how === 'a damaged last copy') {
        rmSync(first.file);
        const names = copiesIn(first.store);
        for (const name of names) if (hasInCopy(first.store, name).length < 2) first.store.held.set(name, new Uint8Array(9));
      } else writeFileSync(first.file, how === 'an older volume' ? older : copy);
      const done: string[] = [];
      const { put } = first.store;
      first.store.put = async (name, bytes) => { done.push(name); await put(name, bytes); };
      again.mockImplementationOnce((base, ids) => {
        done.push(`erase ${ids}, there: ${base.prepare('SELECT 1 FROM person WHERE id = ?').get(ANN) !== undefined}`);
        eraseThem(base, ids);
      });
      const next = await open(first.store, first.file, first.clock);
      expect(next.people.has(ANN), how).toBe(false);
      const erased = done.indexOf(`erase ${ANN}, there: true`);
      expect(erased, how).toBeGreaterThan(-1);
      expect(done.indexOf('marks/living'), how).toBeGreaterThan(erased);
      const last = done.filter((name) => name.startsWith('copies/'));
      expect([last.length, hasInCopy(next.store, last[0])], how).toEqual([1, [BOB]]);
      next.opened.close();
    }
  });

  it('keeps the id in the base until its mark has arrived, and puts it again when the program stops right after', async () => {
    const first = await both();
    again.mockClear();
    first.store.state.fails = true;
    first.erase(ANN);
    await first.run(3 * AGAIN);
    expect([again.mock.calls.length, erasedOf(first.opened.base)]).toEqual([0, [ANN]]);
    first.store.state.fails = false;
    again.mockImplementationOnce(() => { throw new Error('killed'); });
    await first.run(AGAIN);
    expect([first.store.held.has(`marks/erased/${ANN}`), erasedOf(first.opened.base)]).toEqual([true, [ANN]]);
    first.opened.close();
    const next = await open(first.store, first.file, first.clock);
    expect([erasedOf(next.opened.base), next.people.has(ANN), next.copies.isLate()]).toEqual([[], false, false]);
    next.erase(BOB);
    await next.run(0);
    expect([erasedOf(next.opened.base), next.store.held.has(`marks/erased/${BOB}`)]).toEqual([[], true]);
    next.opened.close();
  });

  it('keeps play closed until the whole list was read, 1001 names long, and only ids reach the base', async () => {
    const first = await both();
    await first.copies.stop();
    const ids = Array.from({ length: 1000 }, (_, at) => `x${at}`.padEnd(16, '-'));
    for (const id of [...ids, ANN]) first.store.held.set(`marks/erased/${id}`, new Uint8Array());
    for (const name of ["'; DROP TABLE person", 'short', `${BOB}1`, `${BOB}/a`, '']) first.store.held.set(`marks/erased/${name}`, new Uint8Array());
    const { list } = first.store;
    let isCut = true;
    first.store.list = async () => { if (isCut) throw new Error('A page is missing'); return list(); };
    again.mockClear();
    const next = await open(first.store, first.file, first.clock);
    expect(next.copies.isLate()).toBe(true); // from the first moment, and not after nine seconds
    await next.run(3 * AGAIN);
    const before = copiesIn(first.store).length;
    next.copies.changed();
    await next.run(PACE);
    expect([next.copies.isLate(), again.mock.calls.length, next.failed.mock.calls.length > 1, copiesIn(first.store).length - before]).toEqual([true, 0, true, 0]); // no copy keeps ann for a week more
    isCut = false;
    await next.run(AGAIN);
    expect([next.copies.isLate(), next.strange.mock.calls.length]).toEqual([false, 1]);
    expect(again.mock.calls.map(([, all]) => [...all].sort())).toEqual([[...ids, ANN].sort()]);
    expect([next.people.has(ANN), next.people.has(BOB)]).toEqual([false, true]);
    next.opened.close();
  });
});

it('starts as usual on the living base when every copy has expired, and with a new base and no yes when there is nothing', async () => {
  const first = await begin();
  const ids = agree(first.people);
  await first.copies.stop();
  for (const name of copiesIn(first.store)) first.store.held.delete(name);
  const again = await next(first, ids);
  expect(again).toMatchObject(LIVING);
  again.close();
  rmSync(first.file);
  const empty = await next(first, ids);
  expect(empty).toMatchObject({ from: 'nothing', agreed: false, device: false, kept: false });
  empty.close();
});

it('copies what is not copied yet before the service stops', async () => {
  const { people, store, copies } = await begin();
  agree(people);
  await copies.stop();
  expect(copiesIn(store).length).toBe(1);
});

it('starts within a minute and stops within fifty seconds when each answer of the store takes all its time', async () => {
  for (const isLost of [false, true]) {
    const first = await begin();
    const ids = agree(first.people);
    await first.run(QUIET);
    const { put, get, list } = first.store;
    // As ./s3.ts: nothing takes longer than LATE.
    const slow = <T>(work: () => Promise<T>) => new Promise<T>((done, failed) => { first.clock.after(LATE, () => void work().then(done, failed)); });
    Object.assign(first.store, { put: (...of: Parameters<typeof put>) => slow(() => put(...of)), get: (name: string) => slow(() => get(name)), list: () => slow(list) });
    const time = async (work: Promise<unknown>) => {
      const from = first.clock.now();
      let isDone = false;
      void work.then(() => { isDone = true; });
      while (!isDone) await first.run(500);
      return first.clock.now() - from;
    };
    // The worst moment: a copy is on its way, and a change that nothing has yet.
    first.people.open(ids.ann);
    await first.run(PACE);
    first.people.open(ids.bob);
    expect(await time(first.copies.stop())).toBeLessThanOrEqual(50_000);
    expect(Buffer.from(first.store.held.get('marks/last-copy')!).toString()).toMatch(/^[0-9a-f]{64} [0-9a-f-]{36}$/); // slow is not away
    if (isLost) rmSync(first.file);
    const again = next(first, ids);
    expect(await time(again)).toBeLessThanOrEqual(60_000);
    expect(await again).toMatchObject({ agreed: true, device: true });
    (await again).close();
  }
});
