// The service on a volume and a store of its own, with a clock that the test turns, for the tests of what fails.
import { chmodSync, copyFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSimulator } from '../../../src/core/net/simulator';
import type { Accounts } from '../accounts';
import type { createSignIn } from '../fresh';
import { start, type StartInit } from '../start';
import { erase, erasing } from './erasing';
import { createList, LIST } from './list';
import { COOKIE, createPeople, type People } from './people';
import { memoryStore } from './store';

export const [ANN, BOB] = ['ann-ann-ann-ann1', 'bob_bob_bob_bob2'];
const ORIGIN = 'http://games.test';
/** When the accounts call `changed` for an erasure: before their answer, as they have to, after it, or never. */
export type Calls = 'before' | 'after' | 'never';
export type Volume = { file: string; store: ReturnType<typeof memoryStore> };
/** What a test has to end. */
export const ends: (() => unknown)[] = [];

export function newVolume(): Volume {
  const folder = mkdtempSync(join(tmpdir(), 'games-'));
  ends.push(() => rmSync(folder, { recursive: true }));
  return { file: join(folder, 'games.sqlite'), store: memoryStore() };
}

export async function begin({ file, store }: Volume, wayBack = '', calls: Calls = 'before', told: string[] = [], listed: () => readonly string[] = LIST.listed, more: Partial<StartInit> = {}, door?: ReturnType<typeof createSignIn>) {
  const { clock: ours, run: turn } = createSimulator({ codes: {} });
  /** Milliseconds: how far the clock of this machine was moved by hand. */
  const moved = { by: 0 };
  const clock = { ...ours, now: () => ours.now() + moved.by };
  turn(Date.now());
  let people!: People;
  const run = async (ms: number) => {
    turn(ms);
    await new Promise((done) => setTimeout(done, 5));
  };
  const list = createList(listed, clock);
  const starting = start({
    ...erasing, ...more, list, listed, trial: true, origin: ORIGIN, port: 0, host: '127.0.0.1', script: 'var rooms = { game: {} }', file, store, clock, wayBack, tell: (event) => told.push(event),
    accountsOn(base, changed, signIns) {
      people = createPeople(base, changed, Date.now, signIns);
      const router: Accounts['router'] = { async fetch(request) {
        const name = `${request.method} ${new URL(request.url).pathname.replace('/api/games/v1/', '')}`;
        if (name === 'POST session') { // as in the module: whoever is not known gets a new account
          const as = door ? await door.signedIn(request) : (await request.json()).as;
          if (!as) return new Response(null, { status: 401 });
          if (!signIns.onlyKnown() && !people.has(as)) people.addPerson('adult', [5, 5], undefined, as);
          const cookie = people.signIn(as);
          return cookie ? new Response(null, { status: 204, headers: { 'set-cookie': cookie } }) : new Response(null, { status: 404 });
        }
        if (door && name === 'POST session/end') {
          people.detach(request.headers.get('cookie')!.split('; ').find((one) => one.startsWith(`${COOKIE}=`))!);
          return new Response(null, { status: 204 });
        }
        if (name !== 'POST people/erase') return people.router.fetch(request);
        if (!people.who({ headers: { cookie: request.headers.get('cookie') ?? '' } } as IncomingMessage)) return new Response(null, { status: 401 });
        try {
          erase(base, (await request.json()).id);
        } catch {
          return new Response(null, { status: 503 });
        }
        if (calls === 'before') changed();
        if (calls === 'after') setTimeout(changed, 20);
        return new Response(null, { status: 204 });
      } };
      /** As the module does it: an exception inside is an answer, and its line in the journal. */
      const real: Accounts['router'] = { fetch: (request) => Promise.resolve(router.fetch(request)).catch(() => {
        told.push('request failed');
        return new Response(null, { status: 503 });
      }) };
      return { ...people, router: door ? door.over(real) : router };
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
  const send = async (path: string, init: { method?: string; cookie?: string; body?: BodyInit }) => {
    let answer: { status: number; words: string; cookies: string[] } | undefined;
    const { cookie = '', ...rest } = init;
    void fetch(`http://127.0.0.1:${(service.server.address() as AddressInfo).port}${path}`, { redirect: 'manual', ...rest, headers: { origin: ORIGIN, cookie } })
      .then(async (response) => { answer = { status: response.status, words: await response.text(), cookies: response.headers.getSetCookie().map((one) => one.split(';')[0]) }; });
    while (!answer) await run(200);
    return answer;
  };
  const post = (path: string, body: object) => send(`/api/games/v1/${path}`, { method: 'POST', cookie: people.open(BOB), body: JSON.stringify(body) });
  let ann = '';
  const mayPlay = () => service.rounds.open({ headers: { cookie: (ann = people.who({ headers: { cookie: ann } } as IncomingMessage) ? ann : people.open(ANN)) } } as IncomingMessage, 'game', BOB) !== null;
  return { ...service, people, told, list, moved, run, send, post, mayPlay, stop };
}

/** What a kill leaves, at this very moment, on another volume that takes everything again. */
export function kill({ file, store }: Volume): Volume {
  const next = newVolume();
  for (const end of ['', '.sure', '-journal']) {
    if (!existsSync(`${file}${end}`)) continue;
    copyFileSync(`${file}${end}`, `${next.file}${end}`);
    chmodSync(`${next.file}${end}`, 0o600);
  }
  for (const [name, bytes] of store.held) next.store.held.set(name, bytes.slice());
  return next;
}
