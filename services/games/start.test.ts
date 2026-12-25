// The service as it starts on a machine: the script of the rules as it is built, a base in a file, and two devices on real sockets.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { expect, it, vi } from 'vitest';
import { pageClock } from '../../src/core/net/wire';
import { takePlace } from '../../src/duo/players';
import { playersOn } from '../../src/duo/service';
import { createSeat } from '../../src/games/aligne-4/online/seat';
import { buildRules } from '../../src/shell/build/rules';
import { STARTED } from './app';
import { AGAIN, SILENT } from './copies';
import { LATE } from './s3';
import { BaseRefused, start } from './start';
import { LIST } from './trial/list';
import { createPeople, eraseAgain, erasedIn, type People, withdrawAll } from './trial/people';
import { memoryStore } from './trial/store';

/** A name of the store without what is drawn or of the clock. */
const shape = (name: string) => name.replace(/^marks\/listed\/.+/, 'marks/listed/one').replace(/\d+/, 'time');

it('holds a round with the rules as they are built', async () => {
  const { source: script, sha256: rules } = await buildRules(join(import.meta.dirname, '../..'));
  const folder = mkdtempSync(join(tmpdir(), 'games-'));
  const origin = 'http://games.test';
  let people!: People;
  const store = memoryStore();
  const service = await start({
    ...LIST, trial: true, origin, port: 0, host: '127.0.0.1', script, store, withdrawAll, erasedIn, eraseAgain, tell() {},
    file: join(folder, 'games.sqlite'),
    accountsOn: (base, changed) => (people = createPeople(base, changed)),
  });
  try {
    const [ann, bob] = [people.addPerson('adult', [10, 0]), people.addPerson('adult', [11, 1])];
    people.ask(ann, bob);
    people.say(bob, people.asked(bob)[0].request, bob, true);
    const base = `127.0.0.1:${(service.server.address() as AddressInfo).port}`;
    const seats = await Promise.all([[ann, bob], [bob, ann]].map(async ([me, friend]) => {
      const headers = { cookie: people.open(me), origin };
      const players = playersOn({
        rules,
        fetch: (path, init) => fetch(`http://${base}${path as string}`, { ...init, headers: { ...init?.headers, ...headers } }),
        open: () => new WebSocket(`ws://${base}/rooms/ws`, { headers } as unknown as string[]),
      });
      return createSeat({ connect: (await takePlace(players, 'aligne-4', friend, pageClock))!.connect });
    }));
    await vi.waitFor(() => expect(seats.map((seat) => seat.table.value?.here)).toEqual([3, 3]), 5000);
    seats.find((seat) => seat.table.value!.round.turn === seat.table.value!.seat)!.play(3);
    await vi.waitFor(() => expect(seats.map((seat) => seat.table.value!.round.moves)).toEqual([[3], [3]]), 5000);
    // One person who can stop play does it: both devices read the ordinary end.
    const stop = await fetch(`http://${base}/api/games/stop`, { method: 'POST', headers: { origin, cookie: LIST.list.signIn('kay') } });
    expect([stop.status, await stop.json(), service.rounds.count().rounds]).toEqual([200, { stopped: true, cause: 'stopped by a person', kept: true, waits: false }, 0]);
    await vi.waitFor(() => expect(seats.map((seat) => seat.closing.value)).toEqual(['over', 'over']), 5000);
  } finally {
    await service.stop();
    rmSync(folder, { recursive: true });
  }
  expect([...store.held.keys()].map(shape).sort()).toEqual(['copies/time.sqlite', 'copies/time.sqlite', 'marks/last-copy', 'marks/listed/one', 'marks/living', 'marks/play/time.closed', 'marks/start']); // one copy at the start, one at the stop
});

it('closes the rounds nine seconds after a change that the store has not had, and opens them again once it answers', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'games-'));
  const store = memoryStore();
  let people!: People;
  const service = await start({
    ...LIST, trial: true, origin: 'http://games.test', port: 0, host: '127.0.0.1', script: 'var rooms = { game: {} }', store, withdrawAll, erasedIn, eraseAgain, tell() {},
    file: join(folder, 'games.sqlite'), accountsOn: (base, changed) => (people = createPeople(base, changed)),
  });
  try {
    const [ann, bob] = [people.addPerson('adult', [10, 0]), people.addPerson('adult', [11, 1])];
    people.ask(ann, bob);
    people.say(bob, people.asked(bob)[0].request, bob, true);
    const request = { headers: { cookie: people.open(ann) } } as never;
    const mark = () => String(service.base.prepare('SELECT mark FROM living').get()!.mark);
    await vi.waitFor(() => expect(Buffer.from(store.held.get('marks/living')!).toString()).toBe(mark()));
    expect(service.rounds.open(request, 'game', bob)).not.toBeNull();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] });
    store.state.silent = true;
    people.open(bob);
    await vi.advanceTimersByTimeAsync(LATE - 100);
    expect(service.rounds.count().rounds).toBe(1);
    await vi.advanceTimersByTimeAsync(100);
    expect([service.rounds.count().rounds, service.rounds.open(request, 'game', bob)]).toEqual([0, null]);
    store.state.silent = false;
    await vi.advanceTimersByTimeAsync(SILENT + AGAIN);
    expect(service.rounds.open(request, 'game', bob)).not.toBeNull();
    // A no that is given during the silence applies at once, and is still there once the store is back.
    store.state.silent = true;
    people.open(bob);
    await vi.advanceTimersByTimeAsync(LATE);
    people.say(bob, people.agreement(ann, bob)!, bob, false);
    store.state.silent = false;
    await vi.advanceTimersByTimeAsync(SILENT + AGAIN);
    expect(Buffer.from(store.held.get('marks/living')!).toString()).toBe(mark());
    expect([people.agreement(ann, bob), service.rounds.open(request, 'game', bob)]).toEqual([undefined, null]);
  } finally {
    vi.useRealTimers();
    await service.stop();
    rmSync(folder, { recursive: true });
  }
});

it('does not bring back what a no has ended when the program stops before its base could write it', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'games-'));
  const store = memoryStore();
  const origin = 'http://games.test';
  let people!: People;
  const begin = () => start({
    ...LIST, trial: true, origin, port: 0, host: '127.0.0.1', script: 'var rooms = { game: {} }', store, withdrawAll, erasedIn, eraseAgain, tell() {},
    file: join(folder, 'games.sqlite'), accountsOn: (base, changed) => (people = createPeople(base, changed)),
  });
  const first = await begin();
  const [ann, bob] = [people.addPerson('adult', [10, 0]), people.addPerson('adult', [11, 1])];
  people.ask(ann, bob);
  people.say(bob, people.asked(bob)[0].request, bob, true);
  const cookie = people.open(bob);
  first.base.exec('PRAGMA query_only = ON');
  const body = JSON.stringify({ request: people.agreement(ann, bob), child: bob, yes: false });
  const { status } = await fetch(`http://127.0.0.1:${(first.server.address() as AddressInfo).port}/api/games/v1/connections/answer`, { method: 'POST', headers: { cookie, origin }, body });
  expect([status, people.agreement(ann, bob) !== undefined]).toEqual([503, true]); // the base still says yes
  await first.stop();
  const again = await begin();
  try {
    expect([again.from, people.agreement(ann, bob)]).toEqual(['old file', undefined]);
  } finally {
    await again.stop();
    rmSync(folder, { recursive: true });
  }
});

it('opens a base of before as it is, and refuses in one line one that it cannot open', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'games-'));
  const file = join(folder, 'games.sqlite');
  const tell = vi.fn();
  const begin = (accountsOn: Parameters<typeof start>[0]['accountsOn'], store = memoryStore(), withdraw: (base: DatabaseSync) => void = withdrawAll) => start({
    ...LIST, trial: true, origin: 'http://games.test', port: 0, host: '127.0.0.1', script: 'var rooms = {}', file, store, withdrawAll: withdraw, erasedIn, eraseAgain, tell, accountsOn,
  });
  const said = () => tell.mock.calls.splice(0).flat();
  try {
    const store = memoryStore();
    let people!: People;
    const first = await begin((base, changed) => (people = createPeople(base, changed)), store);
    const [ann, bob] = [people.addPerson('adult', [10, 0]), people.addPerson('adult', [11, 1])];
    people.ask(ann, bob);
    people.say(bob, people.asked(bob)[0].request, bob, true);
    const agreement = people.agreement(ann, bob);
    await first.stop();
    said();
    // Accounts that do not know these tables, as when a later version has written them.
    await expect(begin(() => { throw new Error('a later version has written this base'); }, store)).rejects.toThrow(BaseRefused);
    expect(said()).toEqual(['base refused']);
    await expect(begin(() => { throw new Error('not reached'); }, memoryStore(), () => { throw new Error('a later version has written this base'); })).rejects.toThrow(BaseRefused); // at the withdrawal
    expect(said()).toEqual(['base refused']);
    const again = await begin((base, changed) => (people = createPeople(base, changed)), store);
    expect([again.from, people.agreement(ann, bob), said()]).toEqual(['file', agreement, [STARTED, 'play open']]); // the refusal has changed nothing
    await again.stop();
    said();
    writeFileSync(file, 'not a base at all, and long enough to be read as one'.repeat(20));
    await expect(begin((base, changed) => createPeople(base, changed), store)).rejects.toThrow(BaseRefused);
    expect(said()).toEqual(['base refused']);
  } finally {
    rmSync(folder, { recursive: true });
  }
});

it('never starts the real accounts on the base of the made-up people, nor on its copy, and begins with nobody once both are gone', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'games-'));
  const store = memoryStore();
  const tell = vi.fn();
  const init = { ...LIST, trial: true, origin: 'http://games.test', port: 0, host: '127.0.0.1', script: 'var rooms = {}', store, erasedIn, eraseAgain, tell } as const;
  const said = () => tell.mock.calls.splice(0).flat();
  // The real accounts have a table of the same name with other columns, and make their tables before they withdraw.
  const realTables = (base: DatabaseSync) => {
    if (base.prepare('PRAGMA user_version').get()!.user_version === 0) base.exec('CREATE TABLE person (id TEXT, guardian TEXT); PRAGMA user_version = 1');
  };
  const real = (volume: string, wayBack = '') => start({ ...init, file: join(folder, volume), wayBack, withdrawAll: realTables, accountsOn: (base) => {
    realTables(base);
    expect(base.prepare('SELECT count(*) AS n FROM person').get()!.n).toBe(0);
    return createPeople(new DatabaseSync(':memory:'));
  } });
  const refused = async (volume: string, wayBack?: string) => {
    await expect(real(volume, wayBack)).rejects.toThrow(BaseRefused);
    expect(said()).toEqual(['base refused']);
  };
  try {
    const trial = await start({ ...init, file: join(folder, 'saturday'), withdrawAll, accountsOn: (base, changed) => {
      const people = createPeople(base, changed);
      people.addPerson('adult', [10, 0]);
      changed();
      return people;
    } });
    await trial.stop();
    said();
    await refused('new'); // a new volume alone: the last copy, of an ordinary stop, has come back on it
    await refused('saturday');
    await refused('saturday', 'a new word');
    await refused('new-2', 'a new word');
    for (const name of store.held.keys()) if (name.startsWith('copies/')) store.held.delete(name);
    expect([...store.held.keys()].map(shape).sort()).toEqual(['marks/last-copy', 'marks/listed/one', 'marks/living', 'marks/start']);
    await refused('new'); // it is no longer a new one
    const first = await real('new-3', 'a new word');
    expect([first.from, said()]).toEqual(['nothing', [STARTED, 'play open']]); // the marks of Saturday prove nothing, and stop nothing
    await first.stop();
    const again = await real('new-3', 'a new word');
    expect(again.from).toBe('file');
    await again.stop();
  } finally {
    rmSync(folder, { recursive: true });
  }
});

it('says that it has stopped only once the last copy and its token are in the store: another program may then start', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'games-'));
  const store = memoryStore();
  const seen: string[][] = [];
  const service = await start({
    ...LIST, trial: true, origin: 'http://games.test', port: 0, host: '127.0.0.1', script: 'var rooms = { game: {} }', store, withdrawAll, erasedIn, eraseAgain,
    file: join(folder, 'games.sqlite'), accountsOn: (base, changed) => createPeople(base, changed),
    tell: (event) => seen.push([event, ...store.held.keys()].map(shape)),
  });
  await service.stop();
  rmSync(folder, { recursive: true });
  expect(seen.map(([event]) => event)).toEqual([STARTED, 'play open', 'stopped']);
  expect(seen[2].slice(1).sort()).toEqual(['copies/time.sqlite', 'copies/time.sqlite', 'marks/last-copy', 'marks/listed/one', 'marks/living', 'marks/start']);
});
