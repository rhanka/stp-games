// Each place that can take nothing, with a no and with an erasure, then a kill right after the answer.
import { chmodSync, copyFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { createSimulator } from '../../src/core/net/simulator';
import { STARTED } from './app';
import { roomsOn } from './trial/rooms';
import { AGAIN } from './copies';
import { BaseRefused, start } from './start';
import { erase, erasing } from './trial/erasing';
import { createPeople, type People } from './trial/people';
import { memoryStore } from './trial/store';

const [ANN, BOB] = ['ann-ann-ann-ann1', 'bob_bob_bob_bob2'];
const ORIGIN = 'http://games.test';
/** When the accounts call `changed` for an erasure: before their answer, as they have to, after it, or never. */
type Calls = 'before' | 'after' | 'never';
type Volume = { file: string; store: ReturnType<typeof memoryStore> };
const ends: (() => unknown)[] = [];
afterEach(async () => { for (const end of ends.splice(0).reverse()) await end(); });

function newVolume(): Volume {
  const folder = mkdtempSync(join(tmpdir(), 'games-'));
  ends.push(() => rmSync(folder, { recursive: true }));
  return { file: join(folder, 'games.sqlite'), store: memoryStore() };
}

async function begin({ file, store }: Volume, wayBack = '', calls: Calls = 'before', told: string[] = []) {
  const { clock, run: turn } = createSimulator({ codes: {} });
  turn(Date.now());
  let people!: People;
  const run = async (ms: number) => {
    turn(ms);
    await new Promise((done) => setTimeout(done, 5));
  };
  const starting = start({ roomsOn,
    ...erasing, trial: true, origin: ORIGIN, port: 0, host: '127.0.0.1', script: 'var rooms = { game: {} }', file, store, clock, wayBack, tell: (event) => told.push(event),
    accountsOn(base, changed) {
      people = createPeople(base, changed);
      return { ...people, router: { async fetch(request) {
        if (!request.url.endsWith('/people/erase')) return people.router.fetch(request);
        try {
          erase(base, (await request.json()).id);
        } catch {
          return new Response(null, { status: 503 });
        }
        if (calls === 'before') changed();
        if (calls === 'after') setTimeout(changed, 20);
        return new Response(null, { status: 204 });
      } } };
    },
  });
  if (store.state.silent) {
    let isSettled = false;
    void starting.catch(() => {}).then(() => { isSettled = true; });
    while (!isSettled) await run(1000);
  }
  const service = await starting;
  let isOver = false;
  const stop = async () => {
    if (isOver) return;
    isOver = true;
    let isDone = false;
    void service.stop().then(() => { isDone = true; });
    while (!isDone) await run(1000);
  };
  ends.push(stop);
  /** The service has its own clock: it goes on until the answer. */
  const post = async (path: string, body: object) => {
    let answer: { status: number; words: string } | undefined;
    void fetch(`http://127.0.0.1:${(service.server.address() as AddressInfo).port}/api/games/v1/${path}`, { method: 'POST', headers: { origin: ORIGIN, cookie: people.open(BOB) }, body: JSON.stringify(body) })
      .then(async (response) => { answer = { status: response.status, words: await response.text() }; });
    while (!answer) await run(200);
    return answer;
  };
  const mayPlay = () => service.rounds.open({ headers: { cookie: people.open(ANN) } } as IncomingMessage, 'game', BOB) !== null;
  return { ...service, people, told, run, post, mayPlay, stop };
}

/** What a kill leaves, at this very moment, on another volume that takes everything again. */
function kill({ file, store }: Volume): Volume {
  const next = newVolume();
  for (const end of ['', '.sure', '-journal']) {
    if (!existsSync(`${file}${end}`)) continue;
    copyFileSync(`${file}${end}`, `${next.file}${end}`);
    chmodSync(`${next.file}${end}`, 0o600);
  }
  for (const [name, bytes] of store.held) next.store.held.set(name, bytes.slice());
  return next;
}

const PLACES = [
  // A full volume still takes what is written over in place; one that is read only takes nothing. Both are imitated here. docs/SERVICE_GAMES.md says what was tried on a volume that is really full.
  { name: 'the volume is full', base: true, beside: false, bucket: false },
  { name: 'the volume is read only', base: true, beside: true, bucket: false },
  { name: 'the bucket is silent', base: false, beside: false, bucket: true },
  { name: 'nothing takes anything', base: true, beside: true, bucket: true },
];
it.each(PLACES.flatMap((place) => (['a no', 'an erasure'] as const).map((what) => [place.name, what, place] as const)))('when %s, %s is never lost without a word', async (_name, what, { base, beside, bucket }) => {
  const volume = newVolume();
  const service = await begin(volume);
  const { people } = service;
  people.addPerson('adult', [10, 0], undefined, ANN);
  people.addPerson('adult', [11, 1], undefined, BOB);
  people.ask(ANN, BOB);
  people.say(BOB, people.asked(BOB)[0].request, BOB, true);
  people.open(BOB);
  await service.run(0);
  expect([service.mayPlay(), service.rounds.count().rounds]).toEqual([true, 1]);
  const say = () => (what === 'a no' ? service.post('connections/answer', { request, child: BOB, yes: false }) : service.post('people/erase', { id: ANN }));
  const request = people.agreement(ANN, BOB)!;
  // The devices were opened before: to open one is a write.
  const cookie = people.open(BOB);
  people.open = () => cookie;
  await service.run(0);
  service.told.length = 0;

  if (base) service.base.exec('PRAGMA query_only = ON');
  if (beside) chmodSync(`${volume.file}.sure`, 0o400);
  if (bucket) volume.store.state.silent = true;
  const { status, words } = await say();
  const left = kill(volume);
  const isWritten = !base;
  const isKept = !(base && beside && bucket);
  expect(status).toBe(!isWritten ? 503 : 202);
  expect(service.rounds.count().rounds).toBe(0);
  if (!isWritten) {
    expect(/effacé|erased/i.test(words)).toBe(false);
    expect(words.includes('Réessayez dans quelques minutes.')).toBe(what === 'an erasure' || !isKept);
    expect(words.includes('This counts')).toBe(what === 'a no' && isKept);
    expect(service.told.filter((event) => event !== 'copy failed')).toEqual(['request failed', 'play closed', ...(isKept ? [] : ['a no is not kept'])]);
  }

  // The kill. The next start finds a volume that takes everything again.
  const isBack = !isKept; // the one case that is left to the operator
  if (!isKept) {
    const still = kill(volume);
    for (const end of ['', '.sure']) chmodSync(`${still.file}${end}`, 0o400);
    await expect(begin(still)).rejects.toThrow(BaseRefused);
    const word = await begin(kill(volume), 'a new word');
    expect([word.people.agreement(ANN, BOB), word.told]).toEqual([undefined, ['every yes withdrawn', STARTED, 'play open']]);
  }
  const next = await begin(left);
  expect([next.people.agreement(ANN, BOB) !== undefined, next.people.has(ANN)]).toEqual([isBack, !(isWritten && what === 'an erasure')]);
  expect(next.told).toEqual(isBack ? [STARTED, 'play open'] : ['every yes withdrawn', STARTED, 'play open']);
  if (isWritten && what === 'an erasure') expect(left.store.held.has(`marks/erased/${ANN}`)).toBe(true);

  // Without a kill, the same program puts all right by itself.
  if (base) service.base.exec('PRAGMA query_only = OFF');
  if (beside) chmodSync(`${volume.file}.sure`, 0o600);
  volume.store.state.silent = false;
  for (let times = 0; times < 5; times++) await service.run(AGAIN);
  expect(people.agreement(ANN, BOB)).toBeUndefined();
  expect(service.told.includes('every yes withdrawn')).toBe(!isWritten);
  expect(service.told.findLast((event) => event.startsWith('play ')) ?? 'play open').toBe('play open');
  expect(people.has(ANN)).toBe(!isWritten || what === 'a no'); // an erasure is not made by a withdrawal: it has to be asked again
  if (!isWritten && what === 'an erasure') {
    people.open = createPeople(service.base).open;
    expect((await say()).status).toBe(204);
    expect([people.has(ANN), volume.store.held.has(`marks/erased/${ANN}`)]).toEqual([false, true]);
  }
}, 30_000);

it('opens the port while the bucket is silent, and play only once the whole list of the erased is read', async () => {
  const volume = newVolume();
  const first = await begin(volume);
  expect(first.told).toEqual([STARTED, 'play open']);
  const CID = 'cid-cid-cid-cid3';
  first.people.addPerson('adult', [10, 0], undefined, ANN);
  first.people.addPerson('adult', [11, 1], undefined, BOB);
  first.people.addPerson('adult', [12, 2], undefined, CID);
  await first.stop();
  volume.store.held.set(`marks/erased/${ANN}`, new Uint8Array()); // erased after the state that this volume has
  const copies = () => [...volume.store.held.keys()].filter((name) => name.startsWith('copies/')).length;
  const before = copies();

  volume.store.state.silent = true;
  const service = await begin(volume);
  const { people } = service;
  const address = `http://127.0.0.1:${(service.server.address() as AddressInfo).port}`;
  people.ask(CID, BOB);
  people.say(BOB, people.asked(BOB)[0].request, BOB, true);
  expect(people.agreement(CID, BOB)).toBeDefined();
  const cookie = people.open(CID);
  const opens = () => service.rounds.open({ headers: { cookie } } as IncomingMessage, 'game', BOB) !== null;
  for (let times = 0; times < 3; times++) {
    expect((await fetch(`${address}/healthz`)).status).toBe(200);
    expect((await service.post('connections', { nickname: [12, 2] })).status).toBe(503);
    expect([opens(), people.has(ANN), copies() - before]).toEqual([false, true, 0]);
    expect(service.told.filter((event) => event !== 'copy failed' && event !== 'request failed')).toEqual(['every yes withdrawn', STARTED]);
    await service.run(20_000);
  }

  // The list alone comes back: the bucket still lacks the last changes.
  const { put } = volume.store;
  volume.store.put = async (name, bytes) => {
    if (name === 'marks/living') throw new Error('Not taken');
    return put(name, bytes);
  };
  volume.store.state.silent = false;
  for (let times = 0; times < 5; times++) await service.run(AGAIN);
  expect([opens(), people.has(ANN), service.told.includes('play open')]).toEqual([false, false, false]);
  volume.store.put = put;
  for (let times = 0; times < 5; times++) await service.run(AGAIN);
  expect([opens(), copies() > before]).toEqual([true, true]);
  expect(service.told.filter((event) => event === 'play open' || event === STARTED)).toEqual([STARTED, 'play open']);
}, 30_000);

it('never says that play is open while a refusal still has to withdraw everything', async () => {
  const volume = newVolume();
  const first = await begin(volume);
  for (const [i, id] of [ANN, BOB].entries()) first.people.addPerson('adult', [10 + i, i], undefined, id);
  await first.stop();
  volume.store.state.silent = true;
  const service = await begin(volume);
  const { people } = service;
  people.ask(ANN, BOB);
  const cookie = people.open(BOB);
  people.open = () => cookie;
  service.base.exec('PRAGMA query_only = ON');
  expect((await service.post('people/erase', { id: ANN })).status).toBe(503);
  volume.store.state.silent = false;
  const plays = () => service.told.filter((event) => event === STARTED || event.startsWith('play ') || event === 'every yes withdrawn');
  for (let times = 0; times < 5; times++) await service.run(AGAIN);
  expect(volume.store.held.has('marks/living')).toBe(true);
  expect(plays()).toEqual(['every yes withdrawn', STARTED]);
  service.base.exec('PRAGMA query_only = OFF');
  for (let times = 0; times < 5; times++) await service.run(AGAIN);
  expect(plays()).toEqual(['every yes withdrawn', STARTED, 'every yes withdrawn', 'play open']);

  // The bucket alone goes away for a while.
  volume.store.state.silent = true;
  people.ask(ANN, BOB);
  for (let times = 0; times < 5; times++) await service.run(AGAIN);
  expect(plays().slice(4)).toEqual(['play closed']);
  volume.store.state.silent = false;
  for (let times = 0; times < 5; times++) await service.run(AGAIN);
  await service.stop();
  expect(plays().slice(4)).toEqual(['play closed', 'play open']);
  expect(service.told.at(-1)).toBe('stopped');
}, 30_000);

it('refuses the start in one line when there is no base and the bucket is silent', async () => {
  const volume = newVolume();
  volume.store.state.silent = true;
  const told: string[] = [];
  await expect(begin(volume, '', 'before', told)).rejects.toThrow(BaseRefused);
  expect(told).toEqual(['base refused']);
});

it.each(['before', 'after', 'never'] as const)('says that an erasure is over only once its mark has arrived (the accounts call `changed` before they answer, after, or never: %s)', async (calls) => {
  const volume = newVolume();
  const service = await begin(volume, '', calls);
  const { people } = service;
  const [CID, DAN, EVE] = ['cid-cid-cid-cid3', 'dan-dan-dan-dan4', 'eve-eve-eve-eve5'];
  for (const [i, id] of [ANN, BOB, CID, DAN, EVE].entries()) people.addPerson('adult', [10 + i, i], undefined, id);
  const { open } = people;
  const cookie = open(BOB);
  people.open = () => cookie;
  await service.run(AGAIN);
  const erased = async (id: string) => [(await service.post('people/erase', { id })).status, people.has(id), volume.store.held.has(`marks/erased/${id}`)];
  expect(await erased(ANN)).toEqual([204, false, true]);
  // One other change is on its way at that very moment, and has already asked who is to be marked.
  const { put } = volume.store;
  let letGo = () => {};
  volume.store.put = (name, bytes) => (name === 'marks/living' ? new Promise<void>((done) => { letGo = done; }).then(() => put(name, bytes)) : put(name, bytes));
  open(CID);
  await service.run(0);
  const answer = erased(EVE);
  while (people.has(EVE)) await new Promise((done) => setTimeout(done, 1));
  volume.store.put = put;
  letGo();
  const [status, , isMarked] = await answer;
  expect(status === 204 ? isMarked : status === 202).toBe(true);
  if (calls === 'never') expect(status).toBe(202);
  for (let times = 0; times < 2; times++) await service.run(AGAIN);
  expect(volume.store.held.has(`marks/erased/${EVE}`)).toBe(true);
  volume.store.state.fails = true;
  expect(await erased(CID)).toEqual([202, false, false]);
  volume.store.state.fails = false;
  volume.store.state.silent = true;
  expect(await erased(DAN)).toEqual([202, false, false]);
  volume.store.state.silent = false;
  for (let times = 0; times < 5; times++) await service.run(AGAIN);
  expect([CID, DAN].map((id) => volume.store.held.has(`marks/erased/${id}`))).toEqual([true, true]);
}, 30_000);
