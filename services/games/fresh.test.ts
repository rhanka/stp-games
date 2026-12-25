// The sign-in of `site-login`, imitated as in auth-hono 0.19.3: the cookie holds the session, and the program alone remembers which ones have ended.
import { afterEach, expect, it } from 'vitest';
import { createSignIn, FRESH, type Login } from './fresh';
import { ANN, begin, ends, newVolume, type Volume } from './trial/program';

afterEach(async () => { for (const end of ends.splice(0).reverse()) await end(); });

const NOW = 1_800_000_000;
const ORIGIN = 'http://games.test';

/** Each call is a program that has just started. */
function siteLogin(now: () => number) {
  const ended = new Set<string>();
  const state = { fails: false, slow: 0, calls: 0 };
  const heldBy = (request: Request) => /(?:^|; )__Host-games=([^;]+)/.exec(request.headers.get('cookie') ?? '')?.[1];
  const login: Login = {
    async readSession(request) {
      const held = heldBy(request);
      if (!held || ended.has(held)) return null;
      const [userId, authTime] = held.split('.');
      await new Promise((done) => setTimeout(done, state.slow)); // the cookie is opened: another request can pass meanwhile
      return { siteSessionId: held, userId, authTime: Number(authTime) };
    },
    router: { async fetch(request) {
      const { pathname } = new URL(request.url);
      if (pathname !== '/auth/logout' || request.method !== 'POST' || request.headers.get('origin') !== ORIGIN) return new Response(null, { status: 403 });
      state.calls++;
      if (state.fails) return new Response(null, { status: 500 });
      if (!await login.readSession(request)) return new Response(null, { status: 401 });
      ended.add(heldBy(request)!);
      return new Response(null, { status: 303, headers: { location: '/', 'set-cookie': '__Host-games=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0' } });
    } },
  };
  return { ...createSignIn({ login, origin: ORIGIN, now }), state };
}

/** The service, ten seconds after its start: it takes no sign-in from before NOW + 5. */
async function program(volume: Volume) {
  let at = NOW * 1000;
  const door = siteLogin(() => at);
  const service = await begin(volume, '', 'before', [], undefined, {}, door);
  at += 10_000;
  const enter = (cookie: string) => service.send('/api/games/v1/session', { method: 'POST', cookie, body: '{}' });
  const count = (table: string) => service.base.prepare(`SELECT count(*) AS n FROM ${table}`).get()!.n;
  return { ...service, door, enter, lines: () => [count('person'), count('session')] };
}
const signedIn = (id: string, age = 0) => `__Host-games=${id}.${NOW + 10 - age}`;

it('counts the minute of a stop from the central sign-in, not from the session here', async () => {
  let at = NOW - 1000;
  const { signedInNow } = siteLogin(() => at * 1000);
  at = NOW;
  const from = (time: number | string) => signedInNow(new Request('https://games.test/api/games/stop', { headers: { cookie: `__Host-games=somebody.${time}` } }));
  for (const [age, isGood] of [[0, true], [FRESH, true], [FRESH + 1, false], [300, false], [-5, true], [-6, false]] as const) expect(await from(NOW - age), `${age} s`).toBe(isGood ? 'somebody' : undefined);
  expect(await from('no time')).toBeUndefined();
  expect(await signedInNow(new Request('https://games.test/'))).toBeUndefined();
  // Asking ends nothing: the same sign-in reads the state, then stops.
  expect(await from(NOW)).toBe('somebody');
  const { signedInNow: away } = createSignIn({ login: { router: { fetch: () => new Response() }, readSession: () => Promise.reject(new Error('Away')) }, origin: ORIGIN });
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
  const { enter, send, lines, people } = await program(newVolume());
  const { cookies: [cookie] } = await enter(signedIn(ANN));
  expect((await send('/api/games/v1/people/erase', { method: 'POST', cookie, body: JSON.stringify({ id: ANN }) })).status).toBe(204);
  expect([(await enter(signedIn(ANN))).status, people.has(ANN), lines()]).toEqual([401, false, [0, 0]]);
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
  const { signedIn: ask, over, state } = siteLogin(() => (NOW - 1000) * 1000);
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
  state.fails = true;
  await expect(gone('five', 204)).rejects.toThrow('does not end');
});

it('ends a sign-in for the entry alone, and once', async () => {
  const { signedIn: ask, signedInNow, state } = siteLogin(() => (NOW - 1000) * 1000);
  const to = (name: string) => { const [method, path] = name.split(' '); return new Request(`${ORIGIN}/api/games/v1/${path}`, { method, headers: { cookie: signedIn(ANN) } }); };
  for (const name of ['GET me', 'GET session', 'POST session/end', 'POST people/erase', 'POST devices']) await expect(ask(to(name)), name).rejects.toThrow('Nothing else');
  for (let i = 0; i < 3; i++) expect(await signedInNow(new Request(`${ORIGIN}/api/games/stop`, { headers: { cookie: signedIn(ANN) } }))).toBeUndefined(); // too far ahead of this clock, and never ended
  expect(state.calls).toBe(0);
  const request = to('POST session');
  expect([await ask(request), await ask(request), state.calls]).toEqual([ANN, undefined, 1]);
});

it('lets nobody in, and makes nobody, when the sign-in cannot be ended', async () => {
  const { enter, lines, door } = await program(newVolume());
  door.state.fails = true;
  const { status, cookies } = await enter(signedIn(ANN));
  expect([status, cookies, lines()]).toEqual([503, [], [0, 0]]);
  door.state.fails = false;
  expect([(await enter(signedIn(ANN))).status, lines()]).toEqual([204, [1, 1]]);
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
