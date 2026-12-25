// The sign-in of `site-login`, imitated as in auth-hono 0.19.3: the cookie holds the session, and the program alone remembers which ones have ended.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { createSignIn, ENTERS, FRESH, type Login, policyFor, SITE_LOGIN, SLOW } from './fresh';
import { ANN, begin, BOB, ends, newVolume, type Volume } from './trial/program';

afterEach(async () => { for (const end of ends.splice(0).reverse()) await end(); });

const NOW = 1_800_000_000;
const ORIGIN = 'http://games.test';
const LONG = 28_800;
const GONE = '__Host-games=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0';

/** Each call is a program that has just started. `lasts`: eight hours, when nobody has told `site-login` anything. */
function siteLogin(now: () => number, { lasts = policyFor(ORIGIN).sessionTtlSeconds, origin = ORIGIN }: { lasts?: number; origin?: string } = {}) {
  const ended = new Set<string>();
  /** `before`: nothing was done. `hook`: the sign-in has ended, and what an app does then has failed. */
  const state = { fails: null as 'before' | 'hook' | 'at once' | 'never' | null, slow: 0, calls: 0 };
  const timers = new Set<{ readonly at: number; run(): void }>();
  const heldBy = (request: Request) => {
    const all = [...(request.headers.get('cookie') ?? '').matchAll(/(?:^|; )__Host-games=([^;]*)/g)];
    return all.length === 1 ? all[0][1] : undefined; // given twice, it is nobody's
  };
  const login: Login = {
    policy: policyFor(origin),
    async readSession(request) {
      const held = heldBy(request);
      if (!held || ended.has(held)) return null;
      const [userId, authTime] = held.split('.');
      await new Promise((done) => setTimeout(done, state.slow)); // the cookie is opened: another request can pass meanwhile
      return now() / 1000 > Number(authTime) + lasts ? null : { siteSessionId: held, userId, authTime: Number(authTime) };
    },
    router: { fetch(request) {
      if (state.fails === 'at once') throw new Error('Not a promise');
      return state.fails === 'never' ? new Promise(() => {}) : logout(request);
    } },
  };
  async function logout(request: Request) {
    const { pathname } = new URL(request.url);
    if (pathname !== '/auth/logout' || request.method !== 'POST' || request.headers.get('origin') !== origin || !request.url.startsWith(`${origin}/`)) return new Response(null, { status: 403 });
    state.calls++;
    if (state.fails === 'before') return new Response(null, { status: 500 });
    if (!await login.readSession(request)) return new Response(null, { status: 401 });
    ended.add(heldBy(request)!);
    return new Response(null, { status: state.fails === 'hook' ? 500 : 303, headers: { location: '/', 'set-cookie': GONE } });
  }
  const clock = { now, after(ms: number, run: () => void) { const one = { at: now() + ms, run }; timers.add(one); return () => void timers.delete(one); } };
  const turn = () => { for (const one of timers) if (one.at <= now() && timers.delete(one)) one.run(); };
  return { ...createSignIn({ login, clock }), state, timers, turn };
}

/** The door alone, ten seconds after its start. */
function started() {
  let at = NOW * 1000;
  const door = siteLogin(() => at);
  at += 10_000;
  return door;
}

/** The service, ten seconds after its start: it takes no sign-in from before NOW + 5. */
async function program(volume: Volume, more?: Parameters<typeof siteLogin>[1]) {
  let at = NOW * 1000;
  const door = siteLogin(() => at, more);
  const service = await begin(volume, '', 'before', [], undefined, {}, door);
  at += 10_000;
  const enter = (cookie: string) => service.send('/api/games/v1/session', { method: 'POST', cookie, body: '{}' });
  const count = (table: string) => service.base.prepare(`SELECT count(*) AS n FROM ${table}`).get()!.n;
  const later = (seconds: number) => { at += seconds * 1000; door.turn(); };
  return { ...service, door, later, enter, lines: () => [count('person'), count('session')] };
}
const signedIn = (id: string, age = 0) => `__Host-games=${id}.${NOW + 10 - age}`;

it('counts the minute of a stop from the central sign-in, not from the session here', async () => {
  let at = NOW - 1000;
  const { signedInNow } = siteLogin(() => at * 1000, { lasts: LONG });
  at = NOW;
  const from = (time: number | string) => signedInNow(new Request('https://games.test/api/games/stop', { headers: { cookie: `__Host-games=somebody.${time}` } }));
  for (const [age, isGood] of [[0, true], [FRESH, true], [FRESH + 1, false], [300, false], [-5, true], [-6, false]] as const) expect(await from(NOW - age), `${age} s`).toBe(isGood ? 'somebody' : undefined);
  expect(await from('no time')).toBeUndefined();
  expect(await signedInNow(new Request('https://games.test/'))).toBeUndefined();
  // Asking ends nothing: the same sign-in reads the state, then stops.
  expect(await from(NOW)).toBe('somebody');
  const { signedInNow: away } = createSignIn({ login: { policy: policyFor(ORIGIN), router: { fetch: () => new Response() }, readSession: () => Promise.reject(new Error('Away')) } });
  await expect(away(new Request('https://games.test/'))).rejects.toThrow('Away');
});

it('takes a sign-in once: with it, nobody comes back after a sign-out', async () => {
  const { enter, send, lines } = await program(newVolume());
  const { status, cookies } = await enter(signedIn(ANN));
  expect([status, cookies.length, cookies[1], lines()]).toEqual([204, 2, '__Host-games=', [1, 1]]); // ours, then theirs, which goes
  const device = cookies[0];
  expect((await send('/api/games/v1/me', { cookie: device })).status).toBe(200);
  expect((await send('/api/games/v1/session/end', { method: 'POST', cookie: device })).status).toBe(204);
  expect([(await enter(signedIn(ANN))).status, lines()]).toEqual([401, [1, 0]]);
  expect((await enter(signedIn(ANN, -1))).status).toBe(204); // a new one
});

it('makes nobody again after an erasure', async () => {
  const { enter, send, lines, people, later, door } = await program(newVolume());
  const { cookies: [cookie] } = await enter(signedIn(ANN));
  const [unused, stop] = [signedIn(ANN, 3), new Request(`${ORIGIN}/api/games/stop`, { headers: { cookie: signedIn('kay', 1) } })]; // on another device, and not used yet
  expect((await send('/api/games/v1/people/erase', { method: 'POST', cookie, body: JSON.stringify({ id: ANN }) })).status).toBe(204);
  expect([(await enter(signedIn(ANN))).status, (await enter(unused)).status, people.has(ANN), lines()]).toEqual([401, 401, false, [0, 0]]);
  expect(await door.signedInNow(stop)).toBe('kay'); // to stop is never made longer
  later(10);
  expect([(await enter(signedIn(ANN, -5))).status, (await enter(signedIn(ANN, -6))).status]).toEqual([401, 204]); // whoever signs in after it comes in again
});

it('ends a sign-in that has not served yet with a sign-out on the same device', async () => {
  const { enter, send, lines } = await program(newVolume());
  const { cookies: [device] } = await enter(signedIn(ANN));
  const { status, cookies } = await send('/api/games/v1/session/end', { method: 'POST', cookie: `${signedIn(ANN, 1)}; ${device}` });
  expect([status, cookies]).toEqual([204, ['__Host-games=']]);
  expect([(await enter(signedIn(ANN, 1))).status, lines()]).toEqual([401, [1, 0]]);
});

it('takes no sign-in of more than five minutes, whatever limit it has elsewhere, and none that is given twice', async () => {
  const { enter, later, lines } = await program(newVolume(), { lasts: LONG });
  later(ENTERS + 1);
  expect([(await enter(signedIn(ANN))).status, lines()]).toEqual([401, [0, 0]]);
  expect((await enter(`${signedIn(ANN, -1)}; ${signedIn(ANN, -2)}`)).status).toBe(401);
  expect((await enter(signedIn(ANN, -1))).status).toBe(204); // exactly five
  // As it is told in fact: a minute.
  const real = await program(newVolume());
  real.later(61);
  expect([(await real.enter(signedIn(ANN))).status, (await real.enter(signedIn(ANN, -1))).status]).toEqual([401, 204]);
});

it('ends a sign-in at the address that `site-login` was given, whatever that of the request', async () => {
  const { enter, door } = await program(newVolume(), { origin: 'https://other.test' });
  expect([(await enter(signedIn(ANN))).status, door.state.calls]).toEqual([204, 1]);
});

it('moves nothing for an erasure that is refused', async () => {
  const { signedIn: ask, over } = started();
  const call = (path: string, answer: (request: Request) => Promise<Response>, cookie = '') => over({ fetch: answer }).fetch(new Request(`${ORIGIN}/api/games/v1/${path}`, { method: 'POST', headers: { cookie } }));
  const enter = async (id: string) => (await call('session', async (request) => new Response(await ask(request) ?? 'nobody'), signedIn(id, 1))).text();
  for (const status of [401, 404, 429]) await call('people/erase', async () => new Response(null, { status }));
  expect(await enter(ANN)).toBe(ANN);
  await call('people/erase', async () => new Response(null, { status: 204 }));
  expect(await enter(BOB)).toBe('nobody');
});

it('lets nobody in whose sign-in was ending while somebody was erased', async () => {
  const { enter, send, lines, door } = await program(newVolume());
  const { cookies: [cookie] } = await enter(signedIn(ANN));
  door.state.slow = 400;
  const entering = enter(signedIn(ANN, 1));
  while (door.state.calls < 2) await new Promise((done) => setTimeout(done, 1)); // it was read, and is ending
  expect((await send('/api/games/v1/people/erase', { method: 'POST', cookie, body: JSON.stringify({ id: ANN }) })).status).toBe(204);
  expect([(await entering).status, lines()]).toEqual([401, [0, 0]]);
});

it('lets nobody in while an erasure runs, and everybody again once it is refused', async () => {
  const { signedIn: ask, over } = started();
  const call = (path: string, answer: (request: Request) => Promise<Response>, cookie = '') => over({ fetch: answer }).fetch(new Request(`${ORIGIN}/api/games/v1/${path}`, { method: 'POST', headers: { cookie } }));
  const enter = async (id: string) => (await call('session', async (request) => new Response(await ask(request) ?? 'nobody'), signedIn(id, 1))).text();
  let end = () => {};
  const erasure = call('people/erase', () => new Promise((done) => { end = () => done(new Response(null, { status: 404 })); }));
  expect(await enter(ANN)).toBe('nobody');
  end();
  await erasure;
  expect(await enter(BOB)).toBe(BOB);
});

/** The door on a clock that the test turns, ten seconds after its start. `enter`: with a sign-in of this second, counted from NOW. */
function erasures() {
  let at = NOW * 1000;
  const { signedIn: ask, over, turn } = siteLogin(() => at);
  const call = async (path: string, answer: (request: Request) => Promise<Response>, cookie = '') => over({ fetch: answer }).fetch(new Request(`${ORIGIN}/api/games/v1/${path}`, { method: 'POST', headers: { cookie } }));
  const enter = async (id: string, second: number) => (await call('session', async (request) => new Response(await ask(request) ?? 'nobody'), `__Host-games=${id}.${NOW + second}`)).text();
  const goTo = (second: number) => { at = (NOW + second) * 1000; turn(); };
  goTo(10);
  return { call, enter, goTo };
}

it('takes a failure for an erasure: it can have been written before', async () => {
  for (const fail of [async () => new Response(null, { status: 503 }), async () => new Response(null, { status: 303 }), async () => { throw new Error('The base'); }]) {
    const { call, enter, goTo } = erasures();
    await call('people/erase', fail).catch(() => {});
    expect(await enter(ANN, 9)).toBe('nobody');
    goTo(16);
    expect([await enter(ANN, 15), await enter(ANN, 16)]).toEqual(['nobody', ANN]);
  }
});

it('waits five seconds for an erasure that does not answer, then takes it for one that is done', async () => {
  const { call, enter, goTo } = erasures();
  let end = () => {};
  const erasure = call('people/erase', () => new Promise((done) => { end = () => done(new Response(null, { status: 204 })); }));
  goTo(14);
  expect(await enter(ANN, 14)).toBe('nobody'); // it runs
  goTo(10 + SLOW / 1000);
  expect(await enter(ANN, 19)).toBe('nobody'); // from before its end, or as good as
  goTo(17);
  expect(await enter(BOB, 21)).toBe(BOB);
  // Its answer comes after all: somebody was erased as late as now. It is counted once.
  end();
  await erasure;
  expect(await enter(ANN, 22)).toBe('nobody');
  goTo(23);
  expect(await enter(ANN, 23)).toBe(ANN);
});

it('counts an erasure once, whatever its late answer is', async () => {
  for (const [late, isMoved] of [[() => new Response(null, { status: 404 }), false], [() => { throw new Error('The base'); }, true]] as const) {
    const { call, enter, goTo } = erasures();
    let end = () => {};
    const erasure = call('people/erase', () => new Promise<void>((done) => { end = done; }).then(late)).catch(() => {});
    goTo(10 + SLOW / 1000);
    goTo(17);
    end();
    await erasure;
    expect([await enter(ANN, 20), await enter(BOB, 21)]).toEqual(['nobody', isMoved ? 'nobody' : BOB]);
    goTo(23);
    expect(await enter(ANN, 23)).toBe(ANN);
    // The next one still keeps everybody out.
    const next = call('people/erase', () => new Promise((done) => { end = () => done(new Response(null, { status: 404 })); }));
    expect(await enter(BOB, 24)).toBe('nobody');
    end();
    await next;
    expect(await enter(BOB, 25)).toBe(BOB);
  }
});

it('lets nobody in before the last of two erasures has its answer', async () => {
  const { call, enter } = erasures();
  const [first, second] = [0, 1].map(() => {
    let end = () => {};
    const answer = call('people/erase', () => new Promise((done) => { end = () => done(new Response(null, { status: 404 })); }));
    return { end: () => { end(); return answer; } };
  });
  expect(await enter(ANN, 9)).toBe('nobody');
  await first.end();
  expect(await enter(BOB, 9)).toBe('nobody');
  await second.end();
  expect(await enter(BOB, 10)).toBe(BOB);
});

it('lets a person in while a hundred erasures come from nobody', async () => {
  let at = NOW * 1000;
  const door = siteLogin(() => at);
  let passed = 0;
  /** Each erasure that comes this far takes its time. */
  const over: typeof door.over = (router) => door.over({ async fetch(request) {
    if (!request.url.endsWith('/people/erase')) return router.fetch(request);
    passed++;
    await new Promise((done) => setTimeout(done, 500));
    return new Response(null, { status: 401 });
  } });
  const service = await begin(newVolume(), '', 'before', [], undefined, {}, { ...door, over });
  at += 10_000;
  const all = Array.from({ length: 100 }, () => service.send('/api/games/v1/people/erase', { method: 'POST', cookie: '', body: '{}' }).then(({ status }) => status));
  await new Promise((done) => setTimeout(done, 100)); // they are all there
  expect((await service.send('/api/games/v1/session', { method: 'POST', cookie: signedIn(ANN), body: '{}' })).status).toBe(204);
  expect([new Set(await Promise.all(all)), passed]).toEqual([new Set([401]), 0]);
});

it('takes whoever comes from Google, as the version of `site-login` that is here has to be told', () => {
  /** What policy each version needs: docs/SERVICE_GAMES.md. */
  const needed = (version: string) => {
    const [major, minor, patch] = version.split(/[.-]/).map(Number);
    const isMinimum = major > 0 || minor > 19 || (minor === 19 && patch >= 4);
    return { requiredAcr: 'urn:sentropic:loa:bearer', requiredAmr: isMinimum ? undefined : ['pwd'] };
  };
  expect(['0.19.3', '0.19.4', '0.20.0', '1.0.0'].map((version) => needed(version).requiredAmr)).toEqual([['pwd'], undefined, undefined, undefined]);
  // The installed one, or as long as there is none, the one that we name.
  const installed = (createRequire(import.meta.url).resolve.paths('@sentropic/auth-hono') ?? []).map((folder) => join(folder, '@sentropic/auth-hono/package.json')).find((file) => existsSync(file));
  const version = installed ? (JSON.parse(readFileSync(installed, 'utf8')) as { version: string }).version : SITE_LOGIN;
  expect(version).toBe(SITE_LOGIN);
  const { requiredAcr, requiredAmr } = policyFor(ORIGIN) as { requiredAcr?: string; requiredAmr?: readonly string[] };
  expect({ requiredAcr, requiredAmr }).toEqual(needed(version));
});

it('paces the erasures of one person on all their devices, and lets in whoever signs in after them', async () => {
  const { enter, send, people, later } = await program(newVolume());
  const { cookies: [cookie] } = await enter(signedIn(ANN));
  const erase = (id: string, by: string) => send('/api/games/v1/people/erase', { method: 'POST', cookie: by, body: JSON.stringify({ id }) }).then(({ status }) => status);
  // Ten children, each on another device. Then two more devices.
  const devices = [cookie, ...Array.from({ length: 11 }, () => people.open(ANN))];
  const seen: number[] = [];
  const children = Array.from({ length: 10 }, (_, i) => people.addPerson('child', [i, 7], ANN, `child-child-000${i}`));
  for (const [i, device] of devices.entries()) seen.push(await erase(children[i % 10], device));
  expect(seen.map((status) => (status < 300 ? 'erased' : status))).toEqual([...Array(10).fill('erased'), 429, 429]);
  expect(await erase(ANN, cookie)).toBeLessThan(300); // herself, after all that
  later(6);
  expect((await enter(signedIn(BOB, -6))).status).toBe(204);
});

it('takes it once also when the answer is lost, or the page closed before it', async () => {
  const { enter, lines } = await program(newVolume());
  await enter(signedIn(ANN)); // nobody reads it: the page still has the cookie of the sign-in
  expect([(await enter(signedIn(ANN))).status, lines()]).toEqual([401, [1, 1]]);
});

it('takes one of two taps at once, and asks the other to sign in again', async () => {
  for (const slow of [0, 30]) {
    const { enter, lines, door } = await program(newVolume());
    door.state.slow = slow;
    const all = await Promise.all([1, 2, 3].map(() => enter(signedIn(ANN))));
    expect([all.map(({ status }) => status).sort(), lines()]).toEqual([[204, 401, 401], [1, 1]]);
    door.state.slow = 0;
    expect((await enter(signedIn(ANN))).status).toBe(401);
  }
});

it('takes the cookie of the sign-in away with each answer that follows its end, and with no other', async () => {
  const { signedIn: ask, over, state } = started();
  const entry = (id: string) => new Request(`${ORIGIN}/api/games/v1/session`, { method: 'POST', headers: { cookie: signedIn(id) } });
  const gone = async (id: string, status: number, isAsked = true) => {
    const { fetch } = over({ async fetch(request) {
      const who = isAsked && await ask(new Request(request)); // another object, as Hono makes one for a body whose length is not said
      await new Promise((done) => setTimeout(done, 5));
      return new Response(null, { status: isAsked && !who ? 401 : status, headers: { 'set-cookie': 'ours=1' } });
    } });
    const answer = await fetch(entry(id));
    return [answer.status, answer.headers.getSetCookie().map((one) => one.split(';')[0])];
  };
  // At once: each answer has what is its own.
  expect(await Promise.all([gone('one', 204), gone('two', 404), gone('three', 503), gone('four', 200, false), gone('one', 204)])).toEqual([
    [204, ['ours=1', '__Host-games=']], [404, ['ours=1', '__Host-games=']], [503, ['ours=1', '__Host-games=']], [200, ['ours=1']], [401, ['ours=1']],
  ]);
  state.fails = 'before';
  await expect(gone('five', 204)).rejects.toThrow('does not end');
});

it('ends a sign-in for the entry alone, and once', async () => {
  const { signedIn: ask, signedInNow, over, state } = started();
  const to = (name: string) => { const [method, path] = name.split(' '); return new Request(`${ORIGIN}/api/games/v1/${path}`, { method, headers: { cookie: signedIn(ANN) } }); };
  for (const name of ['GET me', 'GET session', 'POST session/end', 'POST people/erase', 'POST devices']) await expect(ask(to(name)), name).rejects.toThrow('Nothing else');
  for (let i = 0; i < 3; i++) expect(await signedInNow(new Request(`${ORIGIN}/api/games/stop`, { headers: { cookie: signedIn(ANN) } }))).toBe(ANN);
  expect(state.calls).toBe(0);
  const seen: unknown[] = [];
  await over({ fetch: async (request) => { seen.push(await ask(request), await ask(request)); return new Response(); } }).fetch(to('POST session?from=page'));
  expect([seen, state.calls]).toEqual([[ANN, undefined], 1]);
});

it('lets nobody in, and makes nobody, when the sign-in cannot be ended', async () => {
  const { enter, lines, door } = await program(newVolume());
  for (const fails of ['before', 'at once'] as const) {
    door.state.fails = fails;
    const { status, cookies } = await enter(signedIn(ANN));
    expect([status, cookies, lines()], fails).toEqual([503, [], [0, 0]]);
  }
  // It has not ended: it serves once `site-login` is well.
  door.state.fails = null;
  expect([(await enter(signedIn(ANN))).status, lines()]).toEqual([204, [1, 1]]);
});

it('lets nobody in either when what follows the end of a sign-in fails, and it does not serve again', async () => {
  const { enter, lines, door } = await program(newVolume());
  door.state.fails = 'hook';
  const { status, cookies } = await enter(signedIn(ANN));
  expect([status, cookies, lines()]).toEqual([503, ['__Host-games='], [0, 0]]); // the page loses it: it has ended
  door.state.fails = null;
  expect([(await enter(signedIn(ANN))).status, (await enter(signedIn(ANN, 1))).status]).toEqual([401, 204]);
});

it('waits five seconds for the end of a sign-in, then answers that it has failed', async () => {
  let at = NOW * 1000;
  const { signedIn: ask, over, state, timers, turn } = siteLogin(() => at);
  at += 10_000;
  const enter = (cookie: string) => Promise.resolve(over({ fetch: async (request) => new Response(await ask(request) ?? '') }).fetch(new Request(`${ORIGIN}/api/games/v1/session`, { method: 'POST', headers: { cookie } }))).then((answer) => answer.text(), (error: Error) => error.message);
  state.fails = 'never';
  const first = enter(signedIn(ANN));
  while (timers.size === 0) await new Promise((done) => setTimeout(done, 1));
  at += SLOW - 1;
  turn();
  expect(await enter(signedIn(ANN))).toBe(''); // the second of two taps
  at += 1;
  turn();
  expect([await first, timers.size]).toEqual(['The sign-in is slow to end', 0]);
  state.fails = null;
  expect([await enter(signedIn(ANN)), await enter(signedIn(BOB, -4))]).toEqual(['', BOB]); // nobody knows whether the first one has ended: a new one
});

it('ends no sign-in when nothing would take its cookie away: a service that is put together wrongly lets nobody in', async () => {
  const { signedIn: ask, state } = started();
  await expect(ask(new Request(`${ORIGIN}/api/games/v1/session`, { method: 'POST', headers: { cookie: signedIn(ANN) } }))).rejects.toThrow('cookie away');
  expect(state.calls).toBe(0);
});

it('takes no sign-in from before its start, which can have been ended by the program before, nor of its first five seconds', async () => {
  const volume = newVolume();
  const first = await program(volume);
  const { cookies: [cookie] } = await first.enter(signedIn(ANN));
  expect((await first.send('/api/games/v1/people/erase', { method: 'POST', cookie, body: JSON.stringify({ id: ANN }) })).status).toBe(204);
  await first.stop();
  const last = await program(volume);
  for (const age of [300, 10, 6, 5]) expect([age, (await last.enter(signedIn(ANN, age))).status, last.people.has(ANN)]).toEqual([age, 401, false]);
  expect((await last.enter(signedIn(ANN, 4))).status).toBe(204);
});
