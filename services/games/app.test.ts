// The service on a real port of this machine: cookies, origin, journal, and the WebSocket of Node as the device.
import { once } from 'node:events';
import { get, type IncomingMessage, request as ask } from 'node:http';
import { type AddressInfo, connect } from 'node:net';
import { DatabaseSync } from 'node:sqlite';
import { build, type Rolldown } from 'vite';
import { afterEach, expect, it, vi } from 'vitest';
import { ends } from '../../src/core/net/contract';
import { createSimulator, RULES } from '../../src/core/net/simulator';
import { pageClock } from '../../src/core/net/wire';
import { readFriends, readMe } from '../../src/duo/accounts';
import { inTime, keepRight, takePlace } from '../../src/duo/players';
import { playersOn } from '../../src/duo/service';
import { room } from '../../src/games/aligne-4/online/room';
import { createSeat } from '../../src/games/aligne-4/online/seat';
import { createApp, STARTED } from './app';
import { AGAIN } from './copies';
import { createPace } from './limits';
import { TIMES } from './rounds';
import { trialPage } from './trial/page';
import { createPeople, withdrawAll } from './trial/people';

const ORIGIN = 'http://games.test';
const HOUR = 3_600_000;
const stops: (() => unknown)[] = [];
afterEach(async () => { for (const stop of stops.splice(0).reverse()) await stop(); });

async function start(init: Partial<Parameters<typeof createApp>[0]> = {}) {
  let changed = () => {};
  const base = new DatabaseSync(':memory:');
  const people = createPeople(base, () => changed());
  const [ann, bob] = [people.addPerson('adult', [10, 0]), people.addPerson('adult', [11, 1])];
  const [lea, noe] = [people.addPerson('child', [0, 0], ann), people.addPerson('child', [1, 1], bob)];
  const told = vi.fn();
  const { server, rounds, stop } = createApp({ accounts: people, trial: true, codes: { 'aligne-4': room }, rules: RULES, origin: ORIGIN, tell: told, ...init });
  changed = rounds.changed;
  stops.push(stop);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = `127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = (cookie: string, path: string, init: RequestInit = {}) => fetch(`http://${address}${path}`, { ...init, headers: { ...init.headers, cookie, origin: ORIGIN } });
  const socket = (headers: Record<string, string>) => new WebSocket(`ws://${address}/rooms/ws`, { headers } as unknown as string[]);
  const playersOf = (cookie: string) => playersOn({ rules: RULES, fetch: (path, init) => call(cookie, path as string, init), open: () => socket({ cookie, origin: ORIGIN }) });
  const answer = (adult: string, yes: boolean) => people.asked(adult).forEach(({ request, child }) => people.say(adult, request, child.id, yes));
  return { people, rounds, base: address, tables: base, call, socket, playersOf, answer, told, stop, ann, bob, lea, noe };
}
const until = async (is: () => boolean, ms = 8000) => {
  for (const end = Date.now() + ms; !is() && Date.now() < end;) await new Promise((done) => setTimeout(done, 20));
  expect(is()).toBe(true);
};

it('goes from the request of a child to a round, then to the no of an adult, and its journal names nobody', async () => {
  const { people, playersOf, answer, told, ann, bob, lea, noe } = await start();
  const lines = ['log', 'info', 'warn', 'error'].map((name) => vi.spyOn(console, name as 'log'));
  const written = vi.spyOn(process.stdout, 'write');
  const players = [playersOf(people.open(lea)), playersOf(people.open(noe))];
  expect(readMe(await players[0].me())).toMatchObject({ id: lea, nickname: 'Renard bleu' });
  let seen: unknown;
  stops.push(players[0].follow((friends) => { seen = friends; }));
  await players[0].ask([1, 1]);
  await until(() => readFriends(seen)[0]?.link === 'waiting');
  expect(await takePlace(players[0], 'aligne-4', noe, pageClock)).toBeNull();
  answer(ann, true);
  expect(await takePlace(players[0], 'aligne-4', noe, pageClock)).toBeNull();
  answer(bob, true);
  const places = await Promise.all([takePlace(players[0], 'aligne-4', noe, pageClock), takePlace(players[1], 'aligne-4', lea, pageClock)]);
  const seats = places.map((place) => createSeat({ connect: place!.connect }));
  await until(() => seats.every((seat) => seat.table.value?.here === 3));
  seats.find((seat) => seat.table.value!.round.turn === seat.table.value!.seat)!.play(3);
  await until(() => seats.every((seat) => seat.table.value!.round.moves.length === 1));
  expect(await places[0]!.renew()).toBe(60_000);

  // Another device of the same person takes the seat; the first one can take it back.
  const again = createSeat({ connect: (await takePlace(playersOf(people.open(lea)), 'aligne-4', noe, pageClock))!.connect });
  await until(() => again.table.value?.round.moves.length === 1 && seats[0].closing.value === 'replaced');
  seats[0].here();
  await until(() => seats[0].state.value === 'open' && again.closing.value === 'replaced');

  const began = performance.now();
  answer(bob, false);
  await until(() => seats.every((seat) => seat.state.value === 'closed'));
  expect(performance.now() - began).toBeLessThan(1000); // told, not found by the check
  expect(seats.map((seat) => seat.closing.value)).toEqual(['over', 'over']);
  expect(await takePlace(players[1], 'aligne-4', lea, pageClock)).toBeNull();
  expect(told.mock.calls).toEqual([[STARTED], ['play open']]);
  for (const spy of [...lines, written]) expect(spy).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

it.each(['before the tablet has come in', 'after it', 'after the seat has moved back'])('ends one device alone when an adult detaches it, %s, and the round goes on', async (when) => {
  const { people, playersOf, answer, ann, bob, lea, noe } = await start();
  people.ask(lea, noe);
  for (const adult of [ann, bob]) answer(adult, true);
  const cookies = { phone: people.open(lea), tablet: people.open(lea) };
  const enter = async (cookie: string, friend: string) => {
    const place = (await takePlace(playersOf(cookie), 'aligne-4', friend, pageClock))!;
    return () => createSeat({ connect: place.connect });
  };
  const other = (await enter(people.open(noe), lea))();
  const phone = (await enter(cookies.phone, noe))();
  await until(() => [phone, other].every((seat) => seat.table.value?.here === 3));
  const come = await enter(cookies.tablet, noe);
  let goes: 'phone' | 'tablet' = 'phone';
  if (when.startsWith('before')) {
    people.detach(cookies.phone);
    await until(() => phone.state.value === 'closed');
    const tablet = come();
    await until(() => tablet.state.value === 'open' && other.table.value?.here === 3);
  } else {
    const tablet = come();
    await until(() => tablet.state.value === 'open' && phone.closing.value === 'replaced');
    let stays = tablet;
    if (when !== 'after it') {
      phone.here();
      await until(() => phone.state.value === 'open' && tablet.closing.value === 'replaced');
      [stays, goes] = [phone, 'tablet'];
    }
    people.detach(cookies[goes]); // the service has looked at the round when this comes back
    const [mover, watcher] = stays.table.value!.round.turn === stays.table.value!.seat ? [stays, other] : [other, stays];
    mover.play(3);
    await until(() => watcher.table.value!.round.moves.length === 1); // a move goes through after it
  }
  expect(other.state.value).toBe('open');
  expect(await takePlace(playersOf(cookies[goes]), 'aligne-4', noe, pageClock)).toBeNull();
  answer(bob, false);
  await until(() => other.state.value === 'closed');
});

it('gives its place back to a device that was cut by mistake, cuts it once its session is really over, and then takes the next one', async () => {
  const { people, playersOf, answer, rounds, ann, bob, lea, noe } = await start();
  people.ask(lea, noe);
  for (const adult of [ann, bob]) answer(adult, true);
  const cookies = { phone: people.open(lea), tablet: people.open(lea) };
  const enter = async (cookie: string, friend: string) => createSeat({ connect: (await takePlace(playersOf(cookie), 'aligne-4', friend, pageClock))!.connect });
  const other = await enter(people.open(noe), lea);
  const phone = await enter(cookies.phone, noe);
  await until(() => [phone, other].every((seat) => seat.table.value?.here === 3));
  const tablet = await takePlace(playersOf(cookies.tablet), 'aligne-4', noe, pageClock); // asked, and not there yet
  const { session } = people.who({ headers: { cookie: cookies.phone } } as IncomingMessage)!;
  const { isLive } = people;
  for (let times = 0; times < 2; times++) { // wrong once, then once more
    let wrong = 1;
    people.isLive = (one) => (one === session && wrong-- > 0 ? false : isLive(one));
    rounds.changed();
    await until(() => phone.state.value === 'lost');
    await until(() => phone.state.value === 'open' && other.table.value?.here === 3);
  }
  const [mover, watcher] = phone.table.value!.round.turn === phone.table.value!.seat ? [phone, other] : [other, phone];
  mover.play(3);
  await until(() => watcher.table.value!.round.moves.length === 1); // it plays
  people.detach(cookies.phone);
  await until(() => phone.state.value === 'closed');
  expect([phone.closing.value, other.state.value]).toEqual(['refused', 'open']);
  const last = createSeat({ connect: tablet!.connect });
  await until(() => last.state.value === 'open' && last.table.value?.round.moves.length === 1);
  expect(other.state.value).toBe('open');
}, 30_000);

it('keeps the right of a device that was cut by mistake as long as it plays, and through a second cut', async () => {
  const { people, playersOf, answer, rounds, ann, bob, lea, noe } = await start();
  people.ask(lea, noe);
  for (const adult of [ann, bob]) answer(adult, true);
  const cookies = { phone: people.open(lea), tablet: people.open(lea) };
  const enter = async (cookie: string, friend: string) => (await takePlace(playersOf(cookie), 'aligne-4', friend, pageClock))!;
  const other = createSeat({ connect: (await enter(people.open(noe), lea)).connect });
  const place = await enter(cookies.phone, noe);
  const phone = createSeat({ connect: place.connect });
  await until(() => [phone, other].every((seat) => seat.table.value?.here === 3));
  await enter(cookies.tablet, noe); // asked, and it does not come
  // The page asks for its right on a clock of its own; the service and the network are the real ones.
  const { clock, run } = createSimulator({ codes: {} });
  let answers = 0;
  const over = vi.fn();
  const doubt = vi.fn();
  stops.push(keepRight({ lasts: place.lasts, renew: async () => { const right = await place.renew(); answers++; return right; } }, clock, over, doubt).stop);
  const { session } = people.who({ headers: { cookie: cookies.phone } } as IncomingMessage)!;
  const { isLive } = people;
  for (let times = 0; times < 2; times++) {
    let wrong = 1;
    people.isLive = (one) => (one === session && wrong-- > 0 ? false : isLive(one));
    rounds.changed();
    await until(() => phone.state.value === 'lost');
    await until(() => phone.state.value === 'open');
    for (let ms = 0; ms < 2 * TIMES.lasts; ms += TIMES.lasts / 2) {
      const before = answers;
      run(TIMES.lasts / 2);
      await until(() => answers > before);
      await Promise.resolve();
    }
    expect([over, doubt].map((one) => one.mock.calls.length)).toEqual([0, 0]);
    const [mover, watcher] = phone.table.value!.round.turn === phone.table.value!.seat ? [phone, other] : [other, phone];
    mover.play(3);
    await until(() => watcher.table.value!.round.moves.length === times + 1);
  }
}, 40_000);

it('takes a connection from the site alone, and closes with 4003 for whoever has no seat', async () => {
  const { people, socket, call, base, lea, noe } = await start();
  const cookie = people.open(lea);
  for (const headers of [{ cookie }, { cookie, origin: 'null' }, { cookie, origin: 'http://other.test' }, { cookie, origin: `${ORIGIN}.other.test` }] as Record<string, string>[]) {
    const [{ code }] = await once(socket(headers), 'close') as [CloseEvent];
    expect(code).toBe(1006);
  }
  for (const first of ['{"ticket":"x","rules":"x","device":"x"}', 'not a hello', new Uint8Array(3), `{"ticket":"${'x'.repeat(5000)}"}`]) {
    const link = socket({ cookie, origin: ORIGIN });
    await once(link, 'open');
    link.send(first);
    const [{ code, reason }] = await once(link, 'close') as [CloseEvent];
    expect([code, reason]).toEqual([ends.refused, '']);
  }
  const body = JSON.stringify({ game: 'aligne-4', friend: noe });
  for (const path of ['/api/games/play', '/api/games/v1/connections']) {
    for (const headers of [{ cookie }, { cookie, origin: 'null' }, { cookie, origin: 'http://other.test' }] as Record<string, string>[]) expect((await fetch(`http://${base}${path}`, { method: 'POST', body, headers })).status).toBe(403);
    expect((await call('', path, { method: 'POST', body })).status).toBe(401);
  }
  const refused = await call(cookie, '/api/games/play', { method: 'POST', body });
  expect([refused.status, await refused.json()]).toEqual([200, null]);
  expect((await call(cookie, '/api/games/play', { method: 'POST', body: 'x'.repeat(5000) })).status).toBe(413);
  for (const text of ['[', 'null', '3']) expect((await call(cookie, '/api/games/play', { method: 'POST', body: text })).status).toBe(404);
  for (const path of ['/api/games/play', '/api/games/v1/me', '/api/games/v1/friends', '/api/games/unknown', '/elsewhere']) expect((await call(cookie, path)).headers.get('cache-control'), path).toBe('no-store');
});

it('asks that no answer to the opening of a connection is kept, a yes or a no', async () => {
  const { people, base, lea } = await start();
  const cookie = people.open(lea);
  const [host, port] = base.split(':');
  for (const [origin, status] of [[ORIGIN, 101], ['http://other.test', 403]] as const) {
    const asked = get({ host, port, path: '/rooms/ws', headers: { cookie, origin, connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': '13', 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==' } });
    const response = await new Promise<IncomingMessage>((done, failed) => {
      asked.on('error', failed).on('response', done).on('upgrade', (answer, socket) => {
        socket.destroy();
        done(answer);
      });
    });
    response.resume();
    expect([response.statusCode, response.headers['cache-control']]).toEqual([status, 'no-store']);
  }
});

it('gives every cookie of an answer: a sign-in has two of them', async () => {
  const { people, base } = await start();
  const cookies = ['one=1; Path=/; Secure', 'two=2; Path=/; Secure'];
  vi.spyOn(people.router, 'fetch').mockImplementation(async () => new Response(null, { status: 204, headers: cookies.map((cookie) => ['set-cookie', cookie] as [string, string]) }));
  const response = await fetch(`http://${base}/api/games/v1/session`, { method: 'POST', headers: { origin: ORIGIN } });
  expect([response.status, response.headers.getSetCookie(), response.headers.get('cache-control')]).toEqual([204, cookies, 'no-store']);
});

it('sends no cookie that a script or another site could have, outside of a trial', async () => {
  const people = createPeople(new DatabaseSync(':memory:'));
  let cookie = '';
  const { base, told } = await start({ trial: false, accounts: { ...people, madeUp: undefined, router: { fetch: () => new Response(null, { status: 204, headers: [['set-cookie', 'a=1; Path=/; HttpOnly; Secure; SameSite=Strict'], ['set-cookie', cookie]] }) } } });
  const ask = () => fetch(`http://${base}/api/games/v1/session`, { method: 'POST', headers: { origin: ORIGIN } });
  cookie = 'b=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0';
  expect((await ask()).status).toBe(204);
  for (cookie of ['b=1; HttpOnly; SameSite=Lax', 'b=1; Secure; SameSite=Lax', 'b=1; HttpOnly; Secure', 'b=1; HttpOnly; Secure; SameSite=None', 'Secure=HttpOnly; Path=/; SameSite=Lax']) {
    const response = await ask();
    expect([response.status, response.headers.getSetCookie()], cookie).toEqual([503, []]);
  }
  expect(told).toHaveBeenLastCalledWith('request failed');
  // A trial with an address in https is on line too.
  const trial = await start({ origin: 'https://games.test', accounts: { ...people, router: { fetch: () => new Response(null, { status: 204, headers: { 'set-cookie': 'b=1; HttpOnly; SameSite=Lax' } }) } } });
  expect((await fetch(`http://${trial.base}/api/games/v1/session`, { method: 'POST', headers: { origin: 'https://games.test' } })).status).toBe(503);
});

it('says at once whether it is well, to anyone and without a word more', async () => {
  let isWell = true;
  const { base } = await start({ isWell: () => { if (!isWell) throw new Error('The base is closed'); } });
  const ask = async () => { const response = await fetch(`http://${base}/healthz`); return [response.status, await response.text()]; };
  expect(await ask()).toEqual([200, 'ok']);
  isWell = false;
  expect(await ask()).toEqual([503, '']);
});

it('keeps a room open long after the time that a request has', async () => {
  const { people, socket, lea } = await start({ limits: { headersMs: 200, requestMs: 400 } });
  const link = socket({ cookie: people.open(lea), origin: ORIGIN });
  const ended = vi.fn();
  link.onclose = ended;
  await new Promise((done) => { link.onopen = done; });
  await new Promise((done) => setTimeout(done, 2500)); // the check of the times runs every second
  expect(ended).not.toHaveBeenCalled();
  link.close();
});

it('has no agreement in force while the store is late, and has it again after', async () => {
  let isLate = false;
  const { people, rounds, playersOf, answer, ann, bob, lea, noe } = await start({ isLate: () => isLate });
  people.ask(lea, noe);
  for (const adult of [ann, bob]) answer(adult, true);
  const places = await Promise.all([takePlace(playersOf(people.open(lea)), 'aligne-4', noe, pageClock), takePlace(playersOf(people.open(noe)), 'aligne-4', lea, pageClock)]);
  const seats = places.map((place) => createSeat({ connect: place!.connect }));
  await until(() => seats.every((seat) => seat.table.value?.here === 3));
  isLate = true;
  rounds.changed();
  await until(() => seats.every((seat) => seat.closing.value === 'over')); // the same end as ever
  const friend = playersOf(people.open(lea));
  expect(await takePlace(friend, 'aligne-4', noe, pageClock)).toBeNull();
  isLate = false;
  expect(await takePlace(friend, 'aligne-4', noe, pageClock)).not.toBeNull();
});

it.each(['the call of the accounts', 'the page of the trial'])('takes no yes by %s while the store is late, and always takes a no', async (way) => {
  let isLate = false;
  const page = trialPage({ people: () => people, secret: 'a secret', origin: ORIGIN });
  const { people, call, playersOf, ann, bob, lea, noe } = await start({ isLate: () => isLate, rest: page });
  const post = async (cookie: string, path: string, body: BodyInit) => call(cookie, path, { method: 'POST', body, redirect: 'manual' });
  const door = (await post('', '/trial', new URLSearchParams({ secret: 'a secret' }))).headers.getSetCookie()[0].split(';')[0];
  const say = async (adult: string, child: string, yes: boolean) => {
    const cookie = `${door}; ${people.open(adult)}`;
    const [{ request }] = people.asked(adult);
    const response = way === 'the page of the trial'
      ? await post(cookie, '/trial', new URLSearchParams({ request, child, yes: yes ? 'yes' : 'no' }))
      : await post(cookie, '/api/games/v1/connections/answer', JSON.stringify({ request, child, yes }));
    return [response.status < 400, response.status === 503 && (await response.text()).includes('Please try again in a few minutes')];
  };
  people.ask(lea, noe);
  isLate = true;
  expect(await say(ann, lea, true)).toEqual([false, true]);
  expect(people.asked(ann)[0].said).toBe(false);
  isLate = false;
  expect([await say(ann, lea, true), await say(bob, noe, true)]).toEqual([[true, false], [true, false]]);
  expect(people.agreement(lea, noe)).toBeDefined();
  isLate = true;
  expect(await say(bob, noe, false)).toEqual([true, false]);
  isLate = false;
  expect([people.agreement(lea, noe), people.asked(ann)]).toEqual([undefined, []]);
  // An adult who asks says yes for themselves. The page hears it, and says that the request has not left; the rest of it goes on.
  isLate = true;
  const players = playersOf(people.open(ann));
  await expect(players.ask([11, 1])).rejects.toThrow('503');
  expect(readMe(await players.me())).toMatchObject({ id: ann });
  expect((await post(people.open(ann), '/api/games/v1/connections', JSON.stringify({ nickname: [11, 1] }))).status).toBe(503);
  expect(people.asked(ann)).toEqual([]);
  // The page of the trial opens no device then, whatever else the form says; the secret alone writes nothing.
  const form = async (said: Record<string, string>) => (await (await post(door, '/trial', new URLSearchParams(said))).text()).includes('Please try again in a few minutes'); // its words: an error is a 503 too
  expect([await form({ as: 'ann' }), await form({ as: 'ann', yes: 'no' }), await form({ secret: 'a secret', yes: 'yes' }), await form({})]).toEqual([true, true, true, true]);
  expect((await post('', '/trial', new URLSearchParams({ secret: 'a secret' }))).status).toBe(303);
});

it('lets the accounts of cluster-mesh hear a no and what closes while the store is late, and answers 503 to every other write', async () => {
  let isLate = true;
  const heard: string[] = [];
  const people = createPeople(new DatabaseSync(':memory:'));
  const { call } = await start({ isLate: () => isLate, accounts: { ...people, router: { fetch(request) {
    heard.push(new URL(request.url).pathname.slice('/api/games/'.length));
    return new Response(null, { status: 204 });
  } } } });
  const all = async (paths: string[], init: RequestInit = { method: 'POST', body: '{"yes":false}' }) => {
    const statuses: number[] = [];
    for (const path of paths) statuses.push((await call('', `/api/games/${path}`, init)).status);
    return { statuses, heard: heard.splice(0) };
  };
  const waits = [
    'connections', 'connections/accept', 'connections/confirm', 'connections/accept/', 'connections/one-of-later', 'people/one-of-later', 'one-of-later',
    'session', 'devices', 'devices/attach', 'people/me', 'people/child', 'people/forgot',
  ].map((name) => `v1/${name}`);
  const passes = ['connections/refuse', 'connections/cancel', 'connections/digits', 'people/erase', 'devices/detach', 'session/end'].map((name) => `v1/${name}`);
  const refused = (paths: string[]) => ({ statuses: paths.map(() => 503), heard: [] });
  const heardAll = (paths: string[]) => ({ statuses: paths.map(() => 204), heard: paths });
  expect(await all([...waits, 'one-of-later', 'play/one-of-later'])).toEqual(refused([...waits, 'one-of-later', 'play/one-of-later']));
  for (const body of ['not json', 'null', '{"yes":0}']) expect(await all(['v1/connections/answer'], { method: 'POST', body }), body).toEqual(refused(['']));
  for (const method of ['PUT', 'PATCH', 'DELETE']) expect(await all(passes, { method }), method).toEqual(refused(passes));
  const ofNobody = passes.filter((path) => path !== 'v1/people/erase');
  expect(await all(ofNobody)).toEqual(heardAll(ofNobody));
  expect(await all(['v1/people/erase'])).toEqual({ statuses: [401], heard: [] }); // nobody erases
  const spelled = ['v1/%63onnections/confirm', 'v1/people/%2e%2e%2fconnections/accept', 'v1/people/eras%65'];
  expect(await all(spelled)).toEqual({ statuses: [404, 404, 404], heard: [] });
  expect(await all(['play', 'play/renew', 'play/leave'])).toEqual({ statuses: [401, 401, 401], heard: [] }); // ours answers, as ever: nobody holds this device
  const looks = ['me', 'friends', 'family', 'connections'].map((name) => `v1/${name}`);
  expect(await all(looks, {})).toEqual(heardAll(looks)); // to look writes nothing
  isLate = false;
  expect((await all(waits)).statuses).toEqual(waits.map(() => 204));
});

it('has one spelling for each address of the accounts: every other one is the same call with the same rules, or nothing', async () => {
  /** The router reads an address as Hono does. */
  const router = { fetch: ({ url }: Request) => new Response(null, { status: decodeURI(new URL(url).pathname) === '/api/games/v1/people/erase' ? 204 : 404 }) };
  const accounts = { ...createPeople(new DatabaseSync(':memory:')), router, who: () => ({ person: 'ann', session: 's' }) };
  // Only the rules for an erasure make 202 of an answer 204 of the accounts.
  const { base } = await start({ accounts, arrived: async () => false, limits: { erasures: 100 } });
  const post = (path: string) => new Promise<number>((done, failed) => {
    const [host, port] = base.split(':');
    ask({ host, port, path, method: 'POST', headers: { origin: ORIGIN } }, (answer) => { answer.resume(); done(answer.statusCode!); }).on('error', failed).end('{}');
  });
  const same = ['/api/games/v1/people/erase', '/api/games/v1/people/erase?x=%65', '/api/games/v1/people/erase#x', '//api/games/v1/people/erase', '/./api/games/v1/people/erase', '/api/games/v1/./people/erase', '/api/games/v1/x/../people/erase',
    '/api/games/v1/%2e/people/erase', '/api/games/v1/x/%2E%2e/people/erase', '/auth/../api/games/v1/people/erase', '/api\\games\\v1\\people\\erase'];
  for (const path of same) expect([path, await post(path)]).toEqual([path, 202]);
  const nothing = ['/api/games/v1/people/eras%65', '/api/games/v1/people%2ferase', '/api/games/%761/people/erase', '/api/%67ames/v1/people/erase', '/%61pi/games/v1/people/erase', '/api/games/v1/people/eras%2565', '/api/games/v1/people/erase%',
    '/api/games/v1/people/erase/', '/api/games/v1//people/erase', '/api//games/v1/people/erase', '/api/games//v1/people/erase', '/api/games/v1/people/erase;x', '/api/games/v1/people/erase.', '/api/games/v1/people/ERASE', '/API/games/v1/people/erase', '/api/games/V1/people/erase',
    'http://games.test/api/games/v1/people/erase'];
  for (const path of nothing) expect([path, await post(path)]).toEqual([path, 404]);
  expect(await post('a:/api/games/v1/people/erase')).toBe(400); // Node itself
});

it('gives a page to whoever is refused on the way back from the central server, without the code of the refusal', async () => {
  let give: () => Response = () => new Response(null, { status: 303, headers: { location: '/' } });
  const { call, told } = await start({ rest: () => give() });
  const back = async (path = '/auth/callback?code=a-code&state=a-state') => {
    const answer = await call('', path, { redirect: 'manual' });
    return { status: answer.status, words: await answer.text(), headers: answer.headers };
  };
  const good = await back();
  expect([good.status, good.headers.get('location'), good.words]).toEqual([303, '/', '']);
  const refuse = (status: number) => () => Response.json({ code: 'acr_mismatch' }, { status, headers: { 'set-cookie': '__Host-games_preauth=; Max-Age=0' } });
  for (const [status, answer] of [[401, refuse(401)], [400, refuse(400)], [500, refuse(500)], [503, () => { throw new Error('a cause'); }]] as const) {
    give = answer;
    for (const path of [undefined, '/auth/login']) {
      const { status: seen, words, headers } = await back(path);
      expect([seen, headers.get('cache-control'), headers.get('content-type')]).toEqual([status, 'no-store', 'text/html; charset=utf-8']);
      expect(headers.getSetCookie()).toEqual(status === 503 ? [] : ['__Host-games_preauth=; Max-Age=0']);
      expect(words).toContain('La connexion n’a pas abouti. Réessayez avec Google.');
      expect(words).toContain('The sign-in did not work. Try again with Google.');
      expect([...words.matchAll(/href="([^"]*)"/g)].map(([, to]) => to)).toEqual(['/auth/login', '/']);
      expect(words).not.toMatch(/acr|mismatch|a-code|a-state|a cause|40[01]|50[03]/);
    }
  }
  expect(told.mock.calls.flat().filter((line) => line !== STARTED && !/^play /.test(line))).toEqual(['sign-in refused: acr_mismatch', 'request failed', 'request failed']);
});

it('keeps the cookies of a refused sign-in on line too, and its links lead somewhere', async () => {
  const gone = '__Host-games_preauth=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0';
  const rest = ({ url }: Request) => {
    const { pathname } = new URL(url);
    if (pathname === '/auth/callback') return Response.json({ code: 'acr_mismatch' }, { status: 401, headers: { 'set-cookie': gone } });
    return pathname === '/auth/login' ? new Response(null, { status: 303, headers: { location: 'https://accounts.test/' } }) : new Response(pathname === '/' ? 'The games' : null, { status: pathname === '/' ? 200 : 404 });
  };
  const { call } = await start({ trial: false, accounts: { ...createPeople(new DatabaseSync(':memory:')), madeUp: undefined }, rest });
  const refused = await call('', '/auth/callback');
  expect([refused.status, refused.headers.getSetCookie()]).toEqual([401, [gone]]);
  const answers: number[] = [];
  for (const [, to] of (await refused.text()).matchAll(/href="([^"]*)"/g)) answers.push((await call('', to, { redirect: 'manual' })).status);
  expect(answers).toEqual([303, 200]);
});

it('gives their digits to forty children in the same minute, some of them twice, and has a limit all the same', async () => {
  const { call, run } = await answering(() => 204);
  const digits = async () => (await call('', '/api/games/v1/devices', { method: 'POST', body: '{}' })).status;
  const many = async (count: number) => { const all: number[] = []; for (let i = 0; i < count; i++) all.push(await digits()); return new Set(all); };
  expect(await many(60)).toEqual(new Set([204]));
  expect(await digits()).toBe(429);
  run(1000);
  expect([await digits(), await digits()]).toEqual([204, 429]);
});

it('says in the journal why a sign-in was refused, by a word of a closed list, each once a minute', async () => {
  const { clock, run } = createSimulator({ codes: {} });
  let body: BodyInit | null = null;
  const { call, told } = await start({ clock, rest: () => new Response(body, { status: 401 }) });
  told.mockClear();
  const refuse = async (said: string | null) => { body = said; await call('', '/auth/callback?code=a-code'); };
  for (let i = 0; i < 3; i++) await refuse('{"code":"state_mismatch"}');
  await refuse('{"code":"acr_mismatch","sub":"somebody"}');
  for (const other of ['{"code":"somebody@games.test"}', '{"code":["acr_mismatch"]}', '{"code":7}', 'null', 'no json', null]) await refuse(other);
  const lines = ['sign-in refused: state_mismatch', 'sign-in refused: acr_mismatch', 'sign-in refused: other'];
  expect(told.mock.calls.flat()).toEqual(lines);
  run(60_000);
  await refuse('{"code":"state_mismatch"}');
  expect(told.mock.calls.flat()).toEqual([...lines, lines[0]]);
});

it('has one limit for the writes of all who hold no device, which stops neither a person, nor a first visit from the entry to its end', async () => {
  const { call, post, asked } = await answering(() => 204, { limits: { ofNobodies: 2 } });
  const nobody = async (name: string) => (await call('', `/api/games/${name}`, { method: 'POST', body: '{}' })).status;
  for (let i = 0; i < 5; i++) expect([await nobody('v1/people/erase'), await nobody('play')]).toEqual([401, 401]);
  expect(asked).toEqual([]);
  expect([await nobody('v1/devices'), await nobody('v1/connections/refuse'), await nobody('v1/devices'), await nobody('v1/connections')]).toEqual([204, 204, 429, 429]);
  expect([await nobody('v1/session'), await nobody('v1/people/me'), await nobody('v1/session/end')]).toEqual([204, 204, 204]); // `who` names nobody before the end of a first visit
  expect([(await post('v1/connections')).status, (await post('v1/people/erase')).status]).toEqual([204, 204]);
});

it('gives nobody a longer wait when the clock goes back', () => {
  let time = 100_000;
  const may = createPace({ now: () => time, after: () => () => {} }, 1, 1000);
  expect([may('ann'), may('ann')]).toEqual([true, false]);
  time = 0;
  expect(may('ann')).toBe(false);
  time = 1000;
  expect(may('ann')).toBe(true);
});

it('lets one device write at a pace, and another one all the same', async () => {
  const { people, call, lea, noe } = await start({ limits: { writes: 3, writeMs: 60_000 } });
  const [first, second] = [people.open(lea), people.open(noe)];
  const wish = async (cookie: string, path = '/api/games/v1/connections') => (await call(cookie, path, { method: 'POST', body: '{}' })).status;
  expect([await wish(first), await wish(first, '/api/games/play'), await wish(first), await wish(first), await wish(first, '/api/games/play')]).toEqual([204, 404, 204, 429, 429]);
  expect([(await call(first, '/api/games/v1/friends')).status, await wish(second)]).toEqual([200, 204]);
});

it.each(['the call of the accounts', 'the page of the trial'])('ends every round for a no by %s that the base cannot write, and withdraws everything once the base can', async (way) => {
  const { clock, run } = createSimulator({ codes: {} });
  const page = trialPage({ people: () => people, secret: 'a secret', origin: ORIGIN });
  let tables!: DatabaseSync;
  let isKept = false;
  const { people, rounds, call, answer, told, playersOf, ann, bob, lea, noe, ...rest } = await start({ clock, rest: page, doubt: async () => isKept, withdraw: () => withdrawAll(tables) });
  ({ tables } = rest);
  people.ask(lea, noe);
  for (const adult of [ann, bob]) answer(adult, true);
  const request = { headers: { cookie: people.open(lea) } } as IncomingMessage;
  const mayPlay = () => rounds.open(request, 'aligne-4', noe) !== null;
  const post = (cookie: string, path: string, body: BodyInit) => call(cookie, path, { method: 'POST', body, redirect: 'manual' });
  const door = (await post('', '/trial', new URLSearchParams({ secret: 'a secret' }))).headers.getSetCookie()[0].split(';')[0];
  const cookies = { [ann]: people.open(ann), [bob]: people.open(bob) };
  const say = async (adult: string, yes: boolean) => {
    const { request, child } = people.asked(adult)[0];
    const said = { request, child: child.id };
    const response = await (way === 'the page of the trial'
      ? post(`${door}; ${cookies[adult]}`, '/trial', new URLSearchParams({ ...said, yes: yes ? 'yes' : 'no' }))
      : post(cookies[adult], '/api/games/v1/connections/answer', JSON.stringify({ ...said, yes })));
    return [response.status, /counts/.test(await response.text())];
  };
  expect([mayPlay(), rounds.count().rounds]).toEqual([true, 1]);
  const places = await Promise.all([takePlace(playersOf(people.open(lea)), 'aligne-4', noe, pageClock), takePlace(playersOf(people.open(noe)), 'aligne-4', lea, pageClock)]);
  const seats = places.map((place) => createSeat({ connect: place!.connect }));
  await until(() => seats.every((seat) => seat.table.value?.here === 3));
  tables.exec('PRAGMA query_only = ON'); // the volume is full, or read only
  expect(await say(bob, false)).toEqual([503, false]); // written nowhere: nobody is told that it counts
  expect([rounds.count().rounds, mayPlay()]).toEqual([0, false]);
  expect(told.mock.calls.flat().slice(-3)).toEqual(['request failed', 'play closed: a no is not written', 'a no is not kept']);
  await until(() => seats.every((seat) => seat.state.value === 'closed'));
  expect(seats.map((seat) => seat.closing.value)).toEqual(['over', 'over']); // 4000, on both screens
  isKept = true;
  expect(await say(bob, false)).toEqual([503, true]);
  run(3 * AGAIN);
  await new Promise((done) => setTimeout(done, 20));
  expect([mayPlay(), await say(ann, true)]).toEqual([false, [503, false]]);
  tables.exec('PRAGMA query_only = OFF');
  expect((await post(request.headers.cookie!, '/api/games/v1/connections/cancel', JSON.stringify({ id: ann }))).status).toBe(204); // another no is written: it says nothing of the first one
  expect(mayPlay()).toBe(false);
  told.mockClear();
  run(AGAIN);
  expect(told.mock.calls.flat()).toEqual(['every yes withdrawn', 'play open']);
  expect([people.agreement(lea, noe), people.who(request)]).toEqual([undefined, undefined]);
  for (const adult of [ann, bob]) cookies[adult] = people.open(adult);
  request.headers.cookie = people.open(lea);
  people.ask(lea, noe);
  for (const adult of [ann, bob]) expect((await say(adult, true))[0]).toBeLessThan(400);
  expect(mayPlay()).toBe(true);
});

/** Accounts whose calls answer what the test says, with two adults who may play. */
async function answering(answers: (name: string) => number, own: Partial<Parameters<typeof start>[0]> = {}) {
  const { clock, run } = createSimulator({ codes: {} });
  const people = createPeople(new DatabaseSync(':memory:'));
  const asked: string[] = [];
  const accounts = { ...people, router: { fetch(request: Request) {
    const name = new URL(request.url).pathname.slice('/api/games/v1/'.length);
    asked.push(name);
    return new Response(null, { status: answers(name) });
  } } };
  const made = await start({ clock, accounts, ...own });
  const [ann, bob] = [people.addPerson('adult', [10, 0]), people.addPerson('adult', [11, 1])];
  people.ask(ann, bob);
  people.say(bob, people.asked(bob)[0].request, bob, true);
  const request = { headers: { cookie: people.open(ann) } } as IncomingMessage;
  const post = async (name: string) => {
    const response = await made.call(request.headers.cookie!, `/api/games/${name}`, { method: 'POST', body: '{"code":"1234"}' });
    return { status: response.status, words: await response.text() };
  };
  return { ...made, run, clock, asked, post, mayPlay: () => made.rounds.open(request, 'aligne-4', bob) !== null };
}

it('withdraws everything for an erasure or a sign-out that is not written, and never tries them again by itself', async () => {
  for (const name of ['v1/people/erase', 'v1/session/end']) {
    let isFull = false;
    const withdraw = vi.fn(() => { if (isFull) throw new Error('full'); });
    const { run, asked, post, mayPlay, told } = await answering((one) => (one === 'connections/refuse' ? 404 : isFull || one === 'people/child' ? 503 : 204), { withdraw });
    expect([(await post('v1/people/child')).status, (await post('v1/connections/refuse')).status, mayPlay()]).toEqual([503, 404, true]); // neither is a no that was lost
    isFull = true;
    const { status, words } = await post(name);
    expect([status, words.includes('try again'), mayPlay()]).toEqual([503, name === 'v1/people/erase', false]);
    run(2 * AGAIN);
    expect([mayPlay(), withdraw.mock.calls.length]).toEqual([false, 2]);
    isFull = false;
    await until(() => { run(AGAIN); return told.mock.calls.flat().includes('every yes withdrawn'); });
    expect(asked.filter((one) => name.endsWith(one)).length).toBe(1);
  }
});

it('ends every round for a no when the base cannot even say who asks, and for nothing else', async () => {
  const people = createPeople(new DatabaseSync(':memory:'));
  let isBroken = false;
  const accounts = { ...people, who: (request: IncomingMessage) => { if (isBroken) throw new Error('broken'); return people.who(request); } };
  const doubt = vi.fn(async () => true);
  const { call } = await start({ accounts, doubt });
  isBroken = true;
  const post = async (path: string) => (await call('', `/api/games/${path}`, { method: 'POST', body: '{}' })).status;
  expect([await post('play/leave'), await post('v1/connections'), doubt.mock.calls.length]).toEqual([503, 503, 0]);
  expect([await post('v1/connections/refuse'), doubt.mock.calls.length]).toEqual([503, 1]);
});

it('says that somebody is erased only once the store knows it, and never to try again', async () => {
  let hasArrived = true;
  let answer = 204;
  const arrived = vi.fn(async () => hasArrived);
  const { post, mayPlay } = await answering(() => answer, { arrived });
  expect([(await post('v1/people/erase')).status, arrived.mock.calls.length]).toEqual([204, 1]);
  hasArrived = false;
  const { status, words } = await post('v1/people/erase');
  expect([status, words.includes('C’est effacé du jeu. Le service finit le reste dès qu’il peut.'), /again|essaie/.test(words)]).toEqual([202, true, false]);
  answer = 404; // a wrong code
  expect([(await post('v1/people/erase')).status, arrived.mock.calls.length, mayPlay()]).toEqual([404, 2, true]);
});

it('has a limit for the page of the trial too, and says in the journal, once a minute, that a no was too many', async () => {
  const rest = vi.fn(() => new Response('ok'));
  const { call, told } = await start({ rest, limits: { writes: 2, refusals: 1 } });
  const post = async (body: Record<string, string>) => (await call('', '/trial', { method: 'POST', body: new URLSearchParams(body) })).status;
  expect([await post({ secret: 'a' }), await post({ secret: 'b' }), await post({ secret: 'c' })]).toEqual([200, 200, 429]);
  expect((await call('', '/trial')).status).toBe(200);
  told.mockClear();
  expect([await post({ yes: 'no' }), await post({ yes: 'no' }), await post({ yes: 'no' })]).toEqual([200, 429, 429]);
  expect(told.mock.calls.flat()).toEqual(['too many noes']);
});

it('never refuses a no because of other writes: a no and what closes have their own limit, and the code of a parent another one', async () => {
  const people = createPeople(new DatabaseSync(':memory:'));
  const accounts = { ...people, router: { fetch: () => new Response(null, { status: 204 }) } };
  const { call } = await start({ accounts, limits: { writeMs: HOUR, refusalMs: HOUR, erasureMs: HOUR } });
  const ann = people.addPerson('adult', [10, 0]);
  const [first, second] = [people.open(ann), people.open(ann)];
  const post = async (cookie: string, name: string, body: object = {}, method = 'POST') => (await call(cookie, `/api/games/${name}`, { method, body: JSON.stringify(body) })).status;
  const many = async (times: number, ...of: [string, object?, string?]) => {
    const seen = new Set<number>();
    for (let i = 0; i < times; i++) seen.add(await post(first, ...of));
    return [...seen];
  };
  const noes: [string, object?][] = [['v1/connections/refuse'], ['v1/connections/cancel'], ['v1/connections/answer', { yes: false }], ['v1/devices/detach'], ['v1/session/end'], ['play/leave', { room: 'x' }]];
  expect(await many(30, 'v1/connections/accept')).toEqual([204]);
  const writes: [string, object?, string?][] = [['v1/connections/accept'], ['v1/connections/digits'], ['v1/connections/answer', { yes: true }], ['v1/connections/answer'], ['v1/connections/refuse', {}, 'PUT'], ['v1/people/child'], ['play']];
  for (const of of writes) expect(await post(first, ...of), of[0]).toBe(429);
  for (const of of noes) expect(await post(first, ...of), of[0]).toBe(204);
  expect(await many(10, 'v1/people/erase')).toEqual([204]);
  expect(await many(20, 'v1/people/erase')).toEqual([429]); // the code of the parent is not tried thirty times
  expect(await many(24, 'v1/connections/refuse')).toEqual([204]); // thirty in all
  for (const of of noes) expect(await post(first, ...of), of[0]).toBe(429);
  for (const of of noes) expect(await post(second, ...of), of[0]).toBe(204); // another device
  expect(await post(second, 'v1/people/erase')).toBe(429); // the same person
  expect([await post(second, 'v1/people/erase', { id: ann }), await post(first, 'v1/people/erase', { id: ann })]).toEqual([204, 204]); // who can always leave
  expect(await many(20, 'v1/people/erase', { id: ann })).toEqual([204, 429]); // and does not try the code of the parent for ever
  expect(await post(second, 'v1/people/erase', { id: ann })).toBe(429); // on another device either
  expect(await post(people.open(people.addPerson('adult', [10, 1])), 'v1/people/erase')).toBe(204); // somebody else
});

it('opens a few connections for one device, and gives the place back', async () => {
  const { people, socket, lea, noe } = await start({ limits: { ofSession: 2, ofNobody: 1 } });
  const [first, second] = [people.open(lea), people.open(noe)];
  const open = async (cookie: string) => {
    const link = socket({ cookie, origin: ORIGIN });
    const got = await new Promise<string>((done) => {
      link.onopen = () => done('open');
      link.onclose = () => done('refused');
    });
    return { link, got };
  };
  const [one, two, three, other, nobody, nobodyToo] = [await open(first), await open(first), await open(first), await open(second), await open(''), await open('games=x')];
  expect([one, two, three, other, nobody, nobodyToo].map(({ got }) => got)).toEqual(['open', 'open', 'refused', 'open', 'open', 'refused']);
  one.link.close();
  let last = 'refused';
  while (last === 'refused') last = (await open(first)).got; // once the service has seen it go
  expect(last).toBe('open');
  two.link.close();
});

it('cuts a request that does not come to its end, and refuses a crowd', async () => {
  const { base } = await start({ limits: { headersMs: 300, requestMs: 600, connections: 3 } });
  const [host, port] = base.split(':');
  const began = performance.now();
  const talk = (text: string) => new Promise<number>((done) => {
    const socket = connect(Number(port), host, () => socket.write(text));
    socket.on('error', () => {}).on('close', () => done(performance.now() - began)).resume();
  });
  const slow = [talk('GET /api/games/v1/me HTTP/1.1\r\nHost: x\r\n'), talk(`POST /api/games/play HTTP/1.1\r\nHost: x\r\nOrigin: ${ORIGIN}\r\nContent-Length: 100\r\n\r\n{`), talk('')];
  await new Promise((done) => setTimeout(done, 100));
  expect(await talk('GET / HTTP/1.1\r\nHost: x\r\n\r\n')).toBeLessThan(280); // the fourth one, at once
  for (const ms of await Promise.all(slow)) expect(ms).toBeLessThan(4000);
});

it('is cut in the middle: both screens close, and a page that comes back to the next service has no seat', async () => {
  const { people, playersOf, answer, stop, ann, bob, lea, noe } = await start();
  people.ask(lea, noe);
  for (const adult of [ann, bob]) answer(adult, true);
  const cookies = [people.open(lea), people.open(noe)];
  const places = await Promise.all([takePlace(playersOf(cookies[0]), 'aligne-4', noe, pageClock), takePlace(playersOf(cookies[1]), 'aligne-4', lea, pageClock)]);
  const seats = places.map((place) => createSeat({ connect: place!.connect }));
  await until(() => seats.every((seat) => seat.table.value?.here === 3));
  await stop();
  await until(() => seats.every((seat) => seat.state.value === 'closed'));
  expect(seats.map((seat) => seat.closing.value)).toEqual(['over', 'over']);
});

it('starts with made-up people for a trial alone, and the real service does not contain them', async () => {
  const people = createPeople(new DatabaseSync(':memory:'));
  expect(() => createApp({ accounts: people, codes: {}, rules: '', origin: ORIGIN, tell() {} })).toThrow('only a trial');
  const { output } = await build({ root: import.meta.dirname, configFile: false, publicDir: false, logLevel: 'silent', build: { ssr: 'main.ts', target: 'node24', write: false } }) as Rolldown.RolldownOutput;
  const modules = output.flatMap((file) => ('moduleIds' in file ? file.moduleIds : []));
  expect(modules.some((id) => id.endsWith('/games/main.ts'))).toBe(true);
  expect(modules.filter((id) => /\/trial\//.test(id))).toEqual([]);
  expect(output.map((file) => ('code' in file ? file.code : '')).join()).not.toContain('CREATE TABLE');
});

it('is nobody for a page when something else answers: the site itself, an error, or another shape', async () => {
  const answers: [string, () => Response][] = [
    ['the page of the site, with 200', () => new Response('<!doctype html><title>Jeux</title>', { headers: { 'content-type': 'text/html' } })],
    ['the page of the site, said to be JSON', () => new Response('<!doctype html>', { headers: { 'content-type': 'application/json' } })],
    ['503', () => new Response(null, { status: 503 })], ['401', () => new Response(null, { status: 401 })], ['404', () => new Response(null, { status: 404 })],
    ['another shape', () => Response.json({ user: 'Max' })], ['a word', () => Response.json('yes')], ['nothing', () => { throw new TypeError('No network'); }],
  ];
  for (const [what, give] of answers) {
    const players = playersOn({ rules: RULES, fetch: async () => give(), open: () => { throw new Error('No connection expected'); } });
    expect(readMe(await inTime(pageClock, () => players.me())), what).toBeNull();
    expect(await takePlace(players, 'aligne-4', 'noe', pageClock), what).toBeNull();
    expect(await inTime(pageClock, () => players.open('aligne-4', 'noe')), what).toBeNull();
    let seen: unknown = [];
    const stop = players.follow((friends) => { seen = friends; });
    await new Promise((done) => setTimeout(done, 5));
    stop();
    expect(readFriends(seen), what).toEqual([]);
  }
});
