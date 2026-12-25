// Each place that can take nothing, with a no and with an erasure, then a kill right after the answer.
import { chmodSync, copyFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { createSimulator } from '../../src/core/net/simulator';
import { AGAIN } from './copies';
import { BaseRefused, start } from './start';
import { erase, erasing } from './trial/erasing';
import { createPeople, type People } from './trial/people';
import { memoryStore } from './trial/store';

const [ANN, BOB] = ['ann-ann-ann-ann1', 'bob_bob_bob_bob2'];
const ORIGIN = 'http://games.test';
type Volume = { file: string; store: ReturnType<typeof memoryStore> };
const ends: (() => unknown)[] = [];
afterEach(async () => { for (const end of ends.splice(0).reverse()) await end(); });

function newVolume(): Volume {
  const folder = mkdtempSync(join(tmpdir(), 'games-'));
  ends.push(() => rmSync(folder, { recursive: true }));
  return { file: join(folder, 'games.sqlite'), store: memoryStore() };
}

async function begin({ file, store }: Volume, wayBack = '') {
  const { clock, run: turn } = createSimulator({ codes: {} });
  turn(Date.now());
  const told: string[] = [];
  let people!: People;
  const run = async (ms: number) => {
    turn(ms);
    await new Promise((done) => setTimeout(done, 5));
  };
  const service = await start({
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
        changed();
        return new Response(null, { status: 204 });
      } } };
    },
  });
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
  expect(status).toBe(!isWritten ? 503 : what === 'a no' ? 204 : 202);
  expect(service.rounds.count().rounds).toBe(0);
  if (!isWritten) {
    expect(/effacé|erased/i.test(words)).toBe(false);
    expect(words.includes('Réessayez dans quelques minutes.')).toBe(what === 'an erasure' || !isKept);
    expect(words.includes('This counts')).toBe(what === 'a no' && isKept);
    expect(service.told.filter((event) => event !== 'copy failed')).toEqual(['request failed', ...(isKept ? [] : ['a no is not kept'])]);
  }

  // The kill. The next start finds a volume that takes everything again.
  const isBack = !isKept; // the one case that is left to the operator
  if (!isKept) {
    const still = kill(volume);
    for (const end of ['', '.sure']) chmodSync(`${still.file}${end}`, 0o400);
    await expect(begin(still)).rejects.toThrow(BaseRefused);
    const word = await begin(kill(volume), 'a new word');
    expect([word.people.agreement(ANN, BOB), word.told]).toEqual([undefined, ['every yes withdrawn', 'started']]);
  }
  const next = await begin(left);
  expect([next.people.agreement(ANN, BOB) !== undefined, next.people.has(ANN)]).toEqual([isBack, !(isWritten && what === 'an erasure')]);
  expect(next.told).toEqual(isBack ? ['started'] : ['every yes withdrawn', 'started']);
  if (isWritten && what === 'an erasure') expect(left.store.held.has(`marks/erased/${ANN}`)).toBe(true);

  // Without a kill, the same program puts all right by itself.
  if (base) service.base.exec('PRAGMA query_only = OFF');
  if (beside) chmodSync(`${volume.file}.sure`, 0o600);
  volume.store.state.silent = false;
  for (let times = 0; times < 5; times++) await service.run(AGAIN);
  expect(people.agreement(ANN, BOB)).toBeUndefined();
  expect(service.told.includes('every yes withdrawn')).toBe(!isWritten);
  expect(people.has(ANN)).toBe(!isWritten || what === 'a no'); // an erasure is not made by a withdrawal: it has to be asked again
  if (!isWritten && what === 'an erasure') {
    people.open = createPeople(service.base).open;
    expect((await say()).status).toBe(204);
    expect([people.has(ANN), volume.store.held.has(`marks/erased/${ANN}`)]).toEqual([false, true]);
  }
}, 30_000);
