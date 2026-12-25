// One person stops play, two open it again: with what fails, and with a kill at each place in between.
import { chmodSync, writeFileSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, expect, it } from 'vitest';
import { STARTED } from './app';
import { AGAIN, ANSWER, PACE, QUIET } from './copies';
import { LATE } from './s3';
import { listIn } from './settings';
import { TOGETHER, TRACE } from './stops';
import { idOf } from './trial/list';
import { ANN, begin, BOB, ends, kill, newVolume, type Volume } from './trial/program';

const BY_A_PERSON = 'play closed: stopped by a person';
const [CID, DOT] = ['cid-cid-cid-cid3', 'dot-dot-dot-dot4'];
type Service = Awaited<ReturnType<typeof begin>>;
afterEach(async () => { for (const end of ends.splice(0).reverse()) await end(); });

/** Somebody signs in, and taps once. */
const tap = async ({ list, send }: Service, how: 'stop' | 'open', name: string, why?: string) => {
  const { status, words } = await send(`/api/games/${how}`, { method: 'POST', cookie: list.signIn(name), body: JSON.stringify({ why }) });
  return [status, words && JSON.parse(words)];
};
const look = async ({ list, send }: Service, name = 'kay') => JSON.parse((await send('/api/games/stop', { cookie: list.signIn(name) })).words);
/** What the base keeps, for the operator alone. */
const whoIn = ({ base }: Service) => base.prepare('SELECT who FROM act ORDER BY rowid DESC').all().map(({ who }) => who);
const agree = ({ people }: Service, one: string, two: string) => {
  people.ask(one, two);
  people.say(two, people.asked(two)[0].request, two, true);
};
async function withPeople(volume: Volume, listed?: () => readonly string[]): Promise<Service> {
  const service = await begin(volume, '', 'before', [], listed);
  [ANN, BOB, CID, DOT].forEach((id, at) => service.people.addPerson('adult', [at, 0], undefined, id));
  agree(service, ANN, BOB);
  agree(service, CID, DOT);
  await service.run(0);
  expect(service.mayPlay()).toBe(true);
  return service;
}
const markIn = ({ store }: Volume) => [...store.held.keys()].filter((name) => name.startsWith('marks/play/')).sort().at(-1)?.split('.')[1];
const KEPT = { stopped: true, cause: 'stopped by a person', kept: true, waits: false };
const NOT_KEPT = { ...KEPT, kept: false };
/** Nobody has stopped play, and it is closed all the same. */
const LATE_STORE = { stopped: true, cause: 'the bucket lacks the last changes', kept: false, waits: false };
const OPEN = { stopped: false, cause: null, kept: false, waits: false };
/** The next start is closed, its journal never says that play is open, and two people open it. */
async function isClosedAt(volume: Volume, wayBack = '', why = BY_A_PERSON): Promise<void> {
  const next = await begin(volume, wayBack);
  await next.run(0);
  expect([next.mayPlay(), next.told.filter((event) => event !== 'every yes withdrawn')]).toEqual([false, [STARTED, why]]);
  expect(await look(next)).toMatchObject({ ...KEPT, cause: why.replace('play closed: ', '') });
  await tap(next, 'open', 'kay');
  expect([await tap(next, 'open', 'sam'), next.told.at(-1)]).toEqual([[200, OPEN], 'play open']);
}

it('stops two rounds at once, lets nobody in, and keeps it after a start', async () => {
  const volume = newVolume();
  const service = await withPeople(volume);
  expect(service.rounds.open({ headers: { cookie: service.people.open(CID) } } as IncomingMessage, 'game', DOT)).not.toBeNull();
  expect(service.rounds.count().rounds).toBe(2);
  expect(await tap(service, 'stop', 'kay', 'safety')).toEqual([200, KEPT]);
  expect([service.rounds.count().rounds, service.mayPlay(), markIn(volume), service.told]).toEqual([0, false, 'closed', [STARTED, 'play open', BY_A_PERSON]]);
  expect(await look(service)).toMatchObject({ listed: true, acts: [{ you: true, act: 'stop', why: 'safety' }] });
  await isClosedAt(kill(volume));
  await service.stop();
  await isClosedAt(volume);
});

it('is for the list alone, after a sign-in of a minute ago at most, from our own address, and with a limit', async () => {
  const service = await withPeople(newVolume());
  const post = (cookie: string) => service.send('/api/games/stop', { method: 'POST', cookie });
  expect(await tap(service, 'stop', 'max')).toEqual([404, '']);
  expect(await look(service, 'max')).toEqual({ id: idOf('max'), listed: false }); // what they give to the owner to join
  expect((await post(service.people.open(ANN))).status).toBe(401); // the device of a family proves nothing here
  const old = service.list.signIn('kay');
  await service.run(60_001);
  expect([(await post(old)).status, (await service.send('/api/games/stop', { cookie: old })).status]).toEqual([401, 401]);
  const { address, port } = service.server.address() as { address: string; port: number };
  expect((await fetch(`http://${address}:${port}/api/games/stop`, { method: 'POST', headers: { origin: 'http://other.test', cookie: service.list.signIn('kay') } })).status).toBe(403);
  expect(service.mayPlay()).toBe(true);
  const seen = new Set<number>();
  for (let i = 0; i < 40; i++) seen.add((await tap(service, 'open', 'sam'))[0]);
  expect([...seen]).toEqual([200, 429]);
  expect(await tap(service, 'stop', 'kay', 'words of my own')).toEqual([200, KEPT]); // another person is not held back, and a stop waits for no reason
  expect((await look(service)).acts[0]).toMatchObject({ act: 'stop', why: 'unsaid' });
});

it('believes a sign-in for a minute and no more, also when the clock goes back, and one person alone never opens with it', async () => {
  const service = await withPeople(newVolume());
  const { list, moved, run, send } = service;
  const [WAITS, SHUT] = [{ stopped: true, waits: true }, { stopped: true, waits: false }];
  const post = async (how: string, cookie: string) => (await send(`/api/games/${how}`, { method: 'POST', cookie })).status;
  const state = async () => { const { stopped, waits } = await look(service); return { stopped, waits }; };
  /** Too old by one, or from a time that has not come: nothing closes and nothing opens. */
  const old = list.signIn('kay');
  moved.by = 60_001;
  for (const how of ['stop', 'open']) expect(await post(how, old), how).toBe(401);
  moved.by = -30_000; // the request itself takes some of our time
  for (const how of ['stop', 'open']) expect(await post(how, old), how).toBe(401);
  moved.by = 0;
  for (const cookie of ['', 'games-just-here=', 'games-just-here=x', `${old}x`, old.replace('games-just-here', 'games')]) expect(await post('stop', cookie), cookie).toBe(401);
  expect(await state()).toEqual({ stopped: false, waits: false });
  // Just under the minute, and the same one again: it closes, then gives the first yes, and no more than that.
  const kay = list.signIn('kay');
  moved.by = 59_000;
  expect([await post('stop', kay), await post('open', kay), await post('open', kay), await state()]).toEqual([200, 202, 202, WAITS]);
  // The clock goes back behind the first yes: it is forgotten.
  moved.by = 0;
  expect([await state(), await post('open', list.signIn('sam'))]).toEqual([SHUT, 202]);
  const sam = list.signIn('sam');
  await run(60_001);
  expect([await post('open', sam), await post('stop', kay), await state()]).toEqual([401, 401, WAITS]);
  expect(await post('open', list.signIn('kay'))).toBe(200);
});

it('takes who acts from the sign-in alone, whatever the request says, and a sign-in that fails is nobody', async () => {
  const service = await withPeople(newVolume());
  const { list, send } = service;
  const [kay, sam] = ['kay', 'sam'].map(idOf);
  const nobody: { name: string; here: typeof list.here }[] = [
    { name: 'nobody', here: async () => undefined },
    { name: 'an empty id', here: async () => ({ id: '', listed: true }) },
    { name: 'a failure', here: () => Promise.reject(new Error('The sign-in has failed')) },
  ];
  const { here } = list;
  let now = here;
  list.here = (request) => now(request);
  const asNobody = async (how: string) => {
    for (const one of nobody) {
      now = one.here;
      expect((await send(`/api/games/${how}`, { method: 'POST', cookie: list.signIn('kay') })).status, `${how}, ${one.name}`).toBe(one.name === 'a failure' ? 503 : 401);
    }
    now = here;
  };
  await asNobody('stop');
  expect([service.mayPlay(), (await look(service)).acts]).toEqual([true, []]); // closed by nobody
  await tap(service, 'stop', 'kay');
  await asNobody('open');
  expect((await look(service)).waits).toBe(false);
  // A second id in the body, in the address or in a cookie is nobody's.
  const body = JSON.stringify({ why: 'repaired', id: sam, who: sam, first: kay, second: sam, ids: [kay, sam], listed: true });
  const open = () => send(`/api/games/open?id=${sam}&second=${sam}`, { method: 'POST', cookie: `${list.signIn('kay')}; id=${sam}; second=${sam}`, body });
  expect([(await open()).status, (await open()).status, service.mayPlay()]).toEqual([202, 202, false]);
  await asNobody('open'); // while the first yes waits
  expect([service.mayPlay(), whoIn(service)]).toEqual([false, [kay, kay, kay]]);
  expect(await tap(service, 'open', 'sam')).toEqual([200, OPEN]);
});

it('opens nothing for whoever knows two good ids of the list, without a sign-in, with one alone, with an old one, or through the socket', async () => {
  const service = await withPeople(newVolume());
  const { list, send, run } = service;
  const [kay, sam] = ['kay', 'sam'].map(idOf);
  const old = list.signIn('sam');
  await tap(service, 'stop', 'kay');
  await run(60_001);
  const { address, port } = service.server.address() as { address: string; port: number };
  const at = `${address}:${port}`;
  const ids = { why: 'repaired', id: kay, who: kay, first: kay, second: sam, one: kay, two: sam, ids: [kay, sam], here: { id: sam, listed: true }, listed: true };
  const bodies: BodyInit[] = [JSON.stringify(ids), JSON.stringify([kay, sam]), new URLSearchParams({ first: kay, second: sam, id: sam })];
  const cookies = ['', `id=${kay}; first=${kay}; second=${sam}`, `games-just-here=${kay}; games-just-here=${sam}`, old, `${old}; id=${kay}`, service.people.open(ANN)];
  const ask = async (cookie: string, body: BodyInit) => (await send(`/api/games/open?first=${kay}&second=${sam}&id=${sam}`, { method: 'POST', cookie, body })).status;
  for (const cookie of cookies) for (const body of bodies) for (let times = 0; times < 2; times++) expect(await ask(cookie, body), cookie).toBe(401);
  const headers = await fetch(`http://${at}/api/games/open`, { method: 'POST', headers: { origin: 'http://games.test', 'x-id': kay, 'x-first': kay, 'x-second': sam, authorization: `Bearer ${sam}` } });
  expect(headers.status).toBe(401);
  const throughSocket = async (path: string, cookie: string) => {
    const socket = new WebSocket(`ws://${at}${path}`, { headers: { cookie, origin: 'http://games.test' } } as unknown as string[]);
    const closed = new Promise((done) => { socket.onclose = done; socket.onerror = done; });
    socket.onopen = () => { for (const body of bodies) socket.send(String(body)); };
    await closed;
  };
  const nothing = async () => {
    for (const cookie of [cookies[1], old, list.signIn('kay')]) for (const path of ['/rooms/ws', '/api/games/open', `/rooms/ws?first=${kay}&second=${sam}`]) await throughSocket(path, cookie);
    expect([service.mayPlay(), (await look(service)).stopped]).toEqual([false, true]);
  };
  await nothing();
  expect((await look(service)).waits).toBe(false);
  // One sign-in, and the good id of somebody else: the first yes, whatever is sent and however often.
  for (const body of [...bodies, ...bodies]) expect(await ask(`${list.signIn('kay')}; second=${sam}`, body)).toBe(202);
  await nothing();
  expect((await look(service)).acts.map(({ you, act }: { you: boolean; act: string }) => `${act} ${you}`)).toEqual([...Array(6).fill('first yes true'), 'stop true']);
  expect(await tap(service, 'open', 'sam')).toEqual([200, OPEN]);
});

it('refuses a yes between two families while it is stopped, and it is not in force once play is open again', async () => {
  const service = await withPeople(newVolume());
  const { people } = service;
  people.say(BOB, people.agreement(ANN, BOB)!, BOB, false);
  people.ask(ANN, BOB); // Ann has said yes before the stop
  const [{ request }] = people.asked(BOB);
  await tap(service, 'stop', 'kay');
  expect((await service.post('connections/answer', { request, child: BOB, yes: true })).status).toBe(503);
  await tap(service, 'open', 'kay');
  await tap(service, 'open', 'sam');
  expect([service.told.at(-1), people.agreement(ANN, BOB), service.mayPlay()]).toEqual(['play open', undefined, false]);
  expect((await service.post('connections/answer', { request, child: BOB, yes: true })).status).toBe(204); // the adult says it again
  expect(service.mayPlay()).toBe(true);
});

const PLACES = [
  { name: 'the bucket', base: false, beside: false, bucket: true },
  { name: 'a full volume', base: true, beside: false, bucket: false },
  { name: 'a volume that is read only', base: true, beside: true, bucket: false },
  { name: 'a full volume and the bucket', base: true, beside: false, bucket: true },
];
it.each(PLACES)('never says that a stop is kept when $name takes nothing, stays closed, also after a kill, and keeps it later', async ({ base, beside, bucket }) => {
  const volume = newVolume();
  const service = await withPeople(volume);
  if (base) service.base.exec('PRAGMA query_only = ON');
  if (beside) chmodSync(`${volume.file}.sure`, 0o400);
  volume.store.state.silent = bucket;
  expect(await tap(service, 'stop', 'kay')).toEqual([503, NOT_KEPT]);
  expect([service.rounds.count().rounds, service.mayPlay()]).toEqual([0, false]);
  const killed = kill(volume);
  if (bucket) await service.run(AGAIN);
  expect(service.told.filter((event) => event.startsWith('a stop'))).toEqual(['a stop is not kept']);
  await isClosedAt(killed);
  if (base) service.base.exec('PRAGMA query_only = OFF');
  if (beside) chmodSync(`${volume.file}.sure`, 0o600);
  volume.store.state.silent = false;
  for (let i = 0; i < 4; i++) await service.run(AGAIN);
  expect(service.told.filter((event) => event.startsWith('a stop'))).toEqual(['a stop is not kept', 'a stop is kept']);
  expect(await look(service)).toMatchObject({ ...KEPT, acts: [{ you: true, act: 'stop' }] });
  expect([service.mayPlay(), service.told.filter((event) => event === 'play open').length]).toEqual([false, 1]);
  await isClosedAt(kill(volume));
});

it('is closed at a start when the bucket has a name that is not ours among the marks, and waits for the list', async () => {
  const volume = newVolume();
  await (await withPeople(volume)).stop();
  for (const [name, said] of [
    ['marks/play/9999999999999.opened', 'marks/play/9999999999999.opened'], ['marks/play/open', 'marks/play/open'], ['marks/play/a\nplay open', 'marks/play/a%0Aplay%20open'],
    [`marks/play/${idOf('kay')}.closed`, `marks/play/${idOf('kay').slice(0, 6)}….closed`],
  ]) {
    const one = kill(volume);
    one.store.held.set(name, new Uint8Array());
    const next = await begin(one);
    await next.run(0);
    expect([next.mayPlay(), next.told], name).toEqual([false, [`strange name in the bucket: ${said}`, STARTED, BY_A_PERSON]]);
    await tap(next, 'open', 'kay');
    expect(await tap(next, 'open', 'sam'), name).toEqual([200, OPEN]);
  }
  // The bucket does not give its list: play waits, then opens by itself, since nobody has stopped it. The folder alone, as some consoles write it, is nothing.
  const one = kill(volume);
  one.store.held.set('marks/play/', new Uint8Array());
  const { list } = one.store;
  let asked = 0; // the oldest version allowed, then the name of this start: the third one is the marks
  one.store.list = async () => (asked++ > 1 ? Promise.reject(new Error('Not now')) : list());
  const next = await begin(one);
  await next.run(AGAIN);
  expect([next.mayPlay(), next.told.includes('play open'), await tap(next, 'open', 'kay')]).toEqual([false, false, [503, LATE_STORE]]);
  expect(await look(next)).toMatchObject(LATE_STORE);
  one.store.list = list;
  await next.run(AGAIN);
  expect([next.mayPlay(), next.told.at(-1)]).toEqual([true, 'play open']);
});

it('opens play when the bucket was silent for the proof of the base alone, and says that every yes is withdrawn', async () => {
  const volume = newVolume();
  await (await withPeople(volume)).stop();
  const one = kill(volume);
  const { list } = one.store;
  let asked = 0;
  one.store.list = async () => (++asked > 1 ? Promise.reject(new Error('Not now')) : list());
  const next = await begin(one);
  await next.run(AGAIN);
  expect([next.told, next.people.agreement(ANN, BOB)]).toEqual([expect.not.arrayContaining(['play open']), undefined]);
  one.store.list = list;
  await next.run(AGAIN);
  // Open is true of the service. These two have no agreement any more, and nobody has a round without it.
  expect([next.told.includes('every yes withdrawn'), next.told.at(-1), await look(next), next.people.agreement(ANN, BOB), next.mayPlay()]).toMatchObject([true, 'play open', OPEN, undefined, false]);
});

it('takes two different people to open, both on the list, within ten minutes', async () => {
  const volume = newVolume();
  let ids = ['kay', 'sam', 'max'].map(idOf);
  const service = await withPeople(volume, () => ids);
  await tap(service, 'stop', 'kay');
  const waits = [202, { ...KEPT, waits: true }];
  expect([await tap(service, 'open', 'sam'), await tap(service, 'open', 'sam')]).toEqual([waits, waits]); // on two devices too: each has its own sign-in
  // The first one leaves the list: the second one becomes the first.
  ids = ['kay', 'max'].map(idOf);
  expect(await tap(service, 'open', 'kay')).toEqual(waits);
  // The second one is not on it: the first one goes on waiting.
  expect(await tap(service, 'open', 'sam')).toEqual([404, '']);
  expect([service.mayPlay(), (await look(service)).waits]).toEqual([false, true]);
  // Too late, and a new stop: the first yes is gone.
  await service.run(TOGETHER);
  expect((await look(service)).waits).toBe(false);
  expect(await tap(service, 'open', 'max')).toEqual(waits);
  await tap(service, 'stop', 'max');
  expect(await tap(service, 'open', 'kay', 'repaired')).toEqual(waits);
  // Whoever closed may be one of the two.
  expect(await tap(service, 'open', 'max', 'repaired')).toEqual([200, OPEN]);
  expect([service.mayPlay(), markIn(volume), service.told.at(-1)]).toEqual([true, 'open', 'play open']);
  expect((await look(service)).acts.slice(0, 2)).toMatchObject([{ you: false, act: 'open', why: 'repaired' }, { you: true, act: 'first yes', why: 'repaired' }]);
  expect(whoIn(service).slice(0, 2)).toEqual(['max', 'kay'].map(idOf));
  const next = await begin(kill(volume));
  expect([next.mayPlay(), next.told]).toEqual([true, [STARTED, 'play open']]);
  // A start forgets the first yes.
  await tap(service, 'stop', 'kay');
  await tap(service, 'open', 'kay');
  const again = await begin(kill(volume));
  expect((await tap(again, 'open', 'max'))[0]).toBe(404); // the list of this start is another one
  expect((await tap(again, 'open', 'sam'))[0]).toBe(202);
  expect(again.mayPlay()).toBe(false);
});

it('stays closed when the opening is cut between its two writes, or one of them fails', async () => {
  const volume = newVolume();
  const service = await withPeople(volume);
  await tap(service, 'stop', 'kay');
  await tap(service, 'open', 'kay');
  const { put } = volume.store;
  let cut: Volume | undefined;
  volume.store.put = async (name, bytes) => {
    await put(name, bytes);
    if (name.endsWith('.open')) {
      cut ??= kill(volume);
      service.base.exec('PRAGMA query_only = ON'); // and the base does not take it here
    }
  };
  expect(await tap(service, 'open', 'sam')).toMatchObject([503, { stopped: true }]);
  expect(service.mayPlay()).toBe(false);
  await isClosedAt(cut!);
  expect(markIn(volume)).toBe('closed'); // taken back
  service.base.exec('PRAGMA query_only = OFF');
  volume.store.put = async (name, bytes) => (name.endsWith('.open') ? Promise.reject(new Error('Not now')) : put(name, bytes));
  await service.run(AGAIN);
  expect(await tap(service, 'open', 'sam')).toMatchObject([503, { stopped: true }]);
  await isClosedAt(kill(volume));
  volume.store.put = put;
  expect(await tap(service, 'open', 'sam')).toEqual([200, OPEN]);
  expect(service.mayPlay()).toBe(true);
});

it('lets a new stop win over an opening that is on its way', async () => {
  const volume = newVolume();
  const service = await withPeople(volume);
  await tap(service, 'stop', 'kay');
  await tap(service, 'open', 'kay');
  const { put } = volume.store;
  let go = () => {};
  volume.store.put = async (name, bytes) => {
    if (name.endsWith('.open')) await new Promise<void>((done) => { go = done; });
    return put(name, bytes);
  };
  const opening = service.send('/api/games/open', { method: 'POST', cookie: service.list.signIn('sam') });
  await new Promise((done) => setTimeout(done, 50));
  const stopping = tap(service, 'stop', 'sam');
  await new Promise((done) => setTimeout(done, 50));
  go();
  expect([(await opening).status, (await stopping)[0], service.mayPlay(), markIn(volume)]).toEqual([503, 200, false, 'closed']);
  await isClosedAt(kill(volume));
});

it('takes a no, an erasure and the end of a device while it is stopped, and tells that every other write waits', async () => {
  const volume = newVolume();
  const service = await withPeople(volume);
  const { people } = service;
  await tap(service, 'stop', 'kay');
  const yes = await service.post('connections', { nickname: [2, 0] });
  expect([yes.status, yes.words]).toEqual([503, expect.stringContaining('Le jeu est fermé pour vérification.')]);
  expect((await service.post('connections/answer', { request: people.agreement(ANN, BOB), child: BOB, yes: false })).status).toBe(204);
  expect((await service.post('people/erase', { id: CID })).status).toBe(204);
  await tap(service, 'open', 'kay');
  await tap(service, 'open', 'sam');
  expect([service.mayPlay(), people.has(CID)]).toEqual([false, false]);
});

it('signs in an adult who is known, and nobody else, while a person has stopped play', async () => {
  const volume = newVolume();
  const service = await withPeople(volume);
  const { people } = service;
  const LEA = 'lea-lea-lea-lea5';
  people.addPerson('child', [6, 6], ANN, LEA);
  const signIn = (as: string, { send: by } = service) => by('/api/games/v1/session', { method: 'POST', body: JSON.stringify({ as }) });
  await service.stop();
  const old = kill(volume); // the last copy, and a volume, with everybody
  const second = await begin(volume);
  expect((await second.post('people/erase', { id: CID })).status).toBe(204);
  await tap(second, 'stop', 'kay');
  const signs = async (one: Service) => Promise.all([BOB, LEA, CID, 'new-new-new-new6'].map(async (as) => (await signIn(as, one)).status));
  expect(await signs(second)).toEqual([204, 404, 404, 404]);
  expect(second.base.prepare('SELECT count(*) AS n FROM person').get()!.n).toBe(4); // nobody was made: Ann, Bob, Dot and Lea
  // What the service cannot note does not let in.
  second.base.exec('ALTER TABLE act RENAME TO away');
  expect((await signIn(BOB, second)).status).toBe(503);
  second.base.exec('ALTER TABLE away RENAME TO act');
  expect(second.base.prepare('SELECT count(*) AS n FROM session WHERE account = ?').get(BOB)!.n).toBe(2);
  // A way back to the old volume, during the stop: whoever was erased does not come in by it, and every yes is gone.
  for (const [name, bytes] of volume.store.held) old.store.held.set(name, bytes);
  const back = await begin(old, 'a new word');
  expect([await signs(back), back.people.has(CID), back.told]).toEqual([[204, 404, 404, 404], false, ['every yes withdrawn', STARTED, BY_A_PERSON]]);
  expect(await tap(back, 'open', 'max')).toEqual([404, '']);
  const { cookies: [parent] } = await signIn(ANN, back);
  expect((await back.send('/api/games/v1/people/erase', { method: 'POST', cookie: parent, body: JSON.stringify({ id: LEA }) })).status).toBe(204);
  expect(back.base.prepare("SELECT who FROM act WHERE act = 'sign-in'").all().map(({ who }) => who)).toEqual([BOB, ANN]);
  expect((await look(back)).acts.map(({ act }: { act: string }) => act)).not.toContain('sign-in'); // the parents are not shown
  await tap(back, 'open', 'kay');
  await tap(back, 'open', 'sam');
  expect([back.told.at(-1), back.mayPlay(), back.people.agreement(ANN, BOB)]).toEqual(['play open', false, undefined]); // the sign-in gives no agreement
  // Whoever is erased leaves the lines of their sign-ins.
  await back.send('/api/games/v1/people/erase', { method: 'POST', cookie: parent, body: JSON.stringify({ id: BOB }) });
  await back.run(0);
  expect(back.base.prepare('SELECT count(*) AS n FROM act WHERE who = ?').get(BOB)!.n).toBe(0);
});

it('signs in nobody while the stop is not written, the bucket is late, or a no is not written', async () => {
  const volume = newVolume();
  const service = await withPeople(volume);
  const signIn = async () => (await service.send('/api/games/v1/session', { method: 'POST', body: JSON.stringify({ as: ANN }) })).status;
  volume.store.state.silent = true;
  await tap(service, 'stop', 'kay');
  expect(await signIn()).toBe(503);
  for (let i = 0; i < 3; i++) await service.run(ANSWER);
  expect(await signIn()).toBe(503);
  volume.store.state.silent = false;
  for (let i = 0; i < 4; i++) await service.run(AGAIN);
  expect(await signIn()).toBe(204);
  volume.store.state.silent = true; // late again, once the stop is kept
  const cookie = service.people.open(BOB);
  await service.run(LATE);
  expect([(await look(service)).kept, await signIn()]).toEqual([true, 503]);
  volume.store.state.silent = false;
  for (let i = 0; i < 4; i++) await service.run(AGAIN);
  expect(await signIn()).toBe(204);
  service.base.exec('PRAGMA query_only = ON');
  expect((await service.send('/api/games/v1/people/erase', { method: 'POST', cookie, body: JSON.stringify({ id: DOT }) })).status).toBe(503);
  service.base.exec('PRAGMA query_only = OFF');
  expect(await signIn()).toBe(503);
});

it('opens to nobody before two people can stop it, and closes when the list has them no more', async () => {
  const volume = newVolume();
  let ids: string[] = [];
  const listed = () => ids;
  const first = await begin(volume, '', 'before', [], listed);
  expect([first.told, await look(first, 'max')]).toEqual([['the list of GAMES_STOP_LIST has nobody', STARTED, 'play closed: nobody can stop it'], { id: idOf('max'), listed: false }]);
  await first.stop();
  ids = ['kay', 'sam'].map(idOf);
  const second = await withPeople(volume, listed);
  expect(second.told).toEqual([STARTED, 'play open']);
  ids = [];
  await second.run(4000);
  expect([second.rounds.count().rounds, second.told.at(-1)]).toEqual([0, 'play closed: nobody can stop it']);
  ids = ['kay', 'max'].map(idOf);
  expect([second.mayPlay(), second.told.at(-1)]).toEqual([true, 'play open']);
  await second.stop();
  ids = [];
  // The list is lost: `nobody` starts the program again, and it can only close.
  const third = await begin(volume, '', 'before', [], listed);
  await third.run(0);
  expect([third.told, third.mayPlay()]).toEqual([['the list of GAMES_STOP_LIST has nobody', STARTED, 'play closed: nobody can stop it'], false]);
  // Nobody opens before the list has two different people, whoever they are.
  const closed = [404, ''];
  expect([await tap(third, 'open', 'kay'), await tap(third, 'open', 'sam')]).toEqual([closed, closed]);
  ids = [idOf('kay')];
  for (const name of ['kay', 'kay', 'sam']) expect((await tap(third, 'open', name))[0]).toBe(name === 'kay' ? 503 : 404);
  expect(third.mayPlay()).toBe(false);
  ids = ['kay', 'sam'].map(idOf);
  expect([third.mayPlay(), third.told.at(-1)]).toEqual([true, 'play open']);
  // The same while a person has stopped play: the journal says both, and a list that is right again opens nothing by itself.
  await tap(third, 'stop', 'kay');
  await third.stop();
  ids = [];
  const fourth = await begin(volume, '', 'before', [], listed);
  await fourth.run(0);
  expect(fourth.told).toEqual(['the list of GAMES_STOP_LIST has nobody', STARTED, BY_A_PERSON]);
  ids = [idOf('kay')];
  await tap(fourth, 'open', 'kay');
  expect((await tap(fourth, 'open', 'kay'))[0]).toBe(202);
  ids = ['kay', 'sam'].map(idOf);
  await fourth.run(4000);
  expect(fourth.mayPlay()).toBe(false);
  expect(await tap(fourth, 'open', 'sam')).toEqual([200, OPEN]);
});

it('keeps the stop of a person whatever happens to the list, and closes without a word of the file while it is being written', async () => {
  const volume = newVolume();
  const file = `${volume.file}.list`;
  const whole = ['kay', 'sam'].map(idOf).join('\n');
  writeFileSync(file, whole);
  const service = await withPeople(volume, listIn(file));
  const wrong = ['', whole.slice(0, 20), whole.slice(0, 43), whole.slice(0, 60)];
  for (const text of wrong) { // a file that is cut: closed, then open again by itself
    writeFileSync(file, text);
    expect([service.mayPlay(), service.told.at(-1), await tap(service, 'stop', 'kay')]).toEqual([false, 'play closed: nobody can stop it', [404, '']]);
    writeFileSync(file, whole);
    expect([service.mayPlay(), service.told.at(-1)]).toEqual([true, 'play open']);
  }
  await tap(service, 'stop', 'kay');
  const before = service.told.length;
  for (const text of wrong) {
    writeFileSync(file, text);
    await service.run(4000);
    expect([service.mayPlay(), await tap(service, 'open', 'kay')]).toEqual([false, [404, '']]);
    writeFileSync(file, whole);
    await service.run(4000);
    expect(service.mayPlay()).toBe(false);
  }
  expect([service.told.length, service.told[before - 1]]).toEqual([before, BY_A_PERSON]);
  expect(service.told.join('\n')).not.toContain(whole.slice(0, 10));
  await isClosedAt(kill(volume));
});

it('forgets each act by itself once its time is over', async () => {
  const volume = newVolume();
  const service = await withPeople(volume);
  await tap(service, 'stop', 'kay');
  const count = (one: Service) => one.base.prepare('SELECT count(*) AS n FROM act').get()!.n;
  for (let day = 1; day < TRACE; day++) await service.run(86_400_000);
  expect([count(service), (await look(service)).told.fr]).toEqual([1, expect.stringContaining('365 jours')]);
  await service.run(2 * 86_400_000);
  expect([count(service), service.mayPlay()]).toEqual([0, false]); // the stop itself has no end
}, 30_000);

it('is not opened by a write of « open » that was given up, and that the bucket takes long after', async () => {
  const volume = newVolume();
  const service = await withPeople(volume);
  await service.run(QUIET);
  const before = kill(volume); // its base says « open »
  await tap(service, 'stop', 'kay');
  await tap(service, 'open', 'kay');
  const { put } = volume.store;
  let late = '';
  volume.store.put = (name, bytes) => (name.endsWith('.open') && !late ? (late = name, new Promise(() => {})) : put(name, bytes));
  expect(await tap(service, 'open', 'sam')).toMatchObject([503, { stopped: true }]);
  await service.run(AGAIN);
  volume.store.held.set(late, new Uint8Array()); // it arrives now
  expect(markIn(volume)).toBe('closed');
  for (const [name, bytes] of volume.store.held) before.store.held.set(name, bytes);
  await isClosedAt(before);
});

it('finds its number again behind a clock that is late: the stop of today is above the opening of before', async () => {
  const volume = newVolume();
  volume.store.held.set('marks/play/9000000000000.open', new Uint8Array());
  const service = await withPeople(volume);
  expect(await tap(service, 'stop', 'kay')).toEqual([200, KEPT]);
  expect([...volume.store.held.keys()].filter((name) => name.startsWith('marks/play/')).sort().at(-1)).toBe('marks/play/9000000000001.closed');
});

const LOST = 'play closed: the volume was lost, two people of GAMES_STOP_LIST have to open it';
const numbersIn = ({ store }: Volume) => [...store.held.keys()].filter((name) => name.startsWith('marks/play/')).map((name) => name.slice(11)).sort();
/** The bucket as it is now, with a volume from before: only the marks of the bucket can close it. */
const withStoreOf = (old: Volume, now: Volume) => {
  for (const [name, bytes] of now.store.held) old.store.held.set(name, bytes);
  return old;
};

it('is closed when a stop and an opening have the same number, whichever came first, and the next act goes above both', async () => {
  for (const names of [['open', 'closed'], ['closed', 'open']]) {
    const volume = newVolume();
    await (await withPeople(volume)).stop();
    for (const name of names) volume.store.held.set(`marks/play/9000000000008.${name}`, new Uint8Array());
    await isClosedAt(volume);
    expect(numbersIn(volume)).toEqual(['9000000000008.closed', '9000000000008.open', '9000000000009.closed', '9000000000010.open']);
  }
});

it('goes above an opening that was given up before this start, also when the clock went back since', async () => {
  const volume = newVolume();
  const service = await withPeople(volume);
  const old = kill(volume);
  await tap(service, 'stop', 'kay');
  service.moved.by = 3_600_000;
  await tap(service, 'open', 'kay');
  const { put } = volume.store;
  let late = '';
  let left: Volume | undefined;
  volume.store.put = (name, bytes) => {
    if (!name.endsWith('.open')) return put(name, bytes);
    late = name;
    left ??= kill(volume); // the program ends here: the next start does not see this opening
    return new Promise(() => {});
  };
  expect((await tap(service, 'open', 'sam'))[0]).toBe(503);
  const next = await begin(left!);
  await next.run(0);
  left!.store.held.set(late, new Uint8Array()); // it arrives now
  expect([markIn(left!), next.mayPlay()]).toEqual(['closed', false]);
  await isClosedAt(withStoreOf(old, left!));
});

it('takes no other yes after an opening that the bucket has not confirmed, until a stop of a higher number is there', async () => {
  const volume = newVolume();
  const service = await withPeople(volume);
  const old = kill(volume);
  await tap(service, 'stop', 'kay');
  await tap(service, 'open', 'kay');
  const { put } = volume.store;
  let late = '';
  volume.store.put = (name, bytes) => {
    if (name.endsWith('.open')) return (late = name, new Promise(() => {}));
    return late && name.startsWith('marks/play/') ? Promise.reject(new Error('Not now')) : put(name, bytes);
  };
  expect(await tap(service, 'open', 'sam')).toMatchObject([503, { stopped: true, kept: false }]);
  for (const name of ['kay', 'sam']) expect((await tap(service, 'open', name))[0]).toBe(503);
  expect([service.mayPlay(), service.told.at(-1), numbersIn(volume).length]).toEqual([false, 'a stop is not kept', 1]);
  volume.store.put = put;
  await service.run(AGAIN);
  volume.store.held.set(late, new Uint8Array());
  expect([service.told.at(-1), markIn(volume), await look(service)]).toMatchObject(['a stop is kept', 'closed', { stopped: true, kept: true }]);
  await isClosedAt(withStoreOf(old, volume));
  await tap(service, 'open', 'kay');
  expect(await tap(service, 'open', 'sam')).toEqual([200, OPEN]);
});

it('is closed after a lost volume, since a stop can have been on it alone, until two people open', async () => {
  const volume = newVolume();
  const service = await withPeople(volume);
  await tap(service, 'stop', 'kay');
  await tap(service, 'open', 'kay');
  await tap(service, 'open', 'sam');
  await service.run(PACE);
  const { put } = volume.store;
  volume.store.put = async (name, bytes) => (/^(marks.play|copies)/.test(name) ? Promise.reject(new Error('Not now')) : put(name, bytes));
  expect((await tap(service, 'stop', 'sam'))[1]).toMatchObject(NOT_KEPT);
  expect(markIn(volume)).toBe('open'); // the bucket knows nothing of this stop
  const one = withStoreOf(newVolume(), volume);
  const first = await begin(one);
  await first.run(0);
  expect([first.mayPlay(), first.told.at(-1), markIn(one)]).toEqual([false, LOST, 'closed']);
  await isClosedAt(kill(one), '', LOST); // the next start says it again
  // Copies, and none that can be read.
  const bad = withStoreOf(newVolume(), volume);
  for (const name of bad.store.held.keys()) if (name.startsWith('copies/')) bad.store.held.set(name, new Uint8Array(9));
  const empty = await begin(bad);
  await empty.run(0);
  expect(empty.told.at(-1)).toBe(LOST);
  // A service that has begun, and whose volume is made again before anybody has played: the bucket has a copy, so it is the same.
  const early = newVolume();
  const begun = await begin(early);
  [ANN, BOB].forEach((id, at) => begun.people.addPerson('adult', [at, 0], undefined, id));
  await begun.run(PACE);
  await isClosedAt(withStoreOf(newVolume(), early), '', LOST);
  // The first start of all is open, and so is the last copy of an ordinary stop.
  const fresh = newVolume();
  await (await withPeople(fresh)).stop();
  const last = await begin(withStoreOf(newVolume(), fresh));
  await last.run(0);
  expect([last.from, last.told]).toEqual(['last copy', [STARTED, 'play open']]);
});

it('has a way out when nobody of the list can sign in any more: two other people sign in, and the operator writes their ids', async () => {
  const volume = newVolume();
  const service = await withPeople(volume);
  await service.run(PACE);
  let ids = ['kay', 'sam'].map(idOf);
  const back = withStoreOf(newVolume(), volume);
  const next = await begin(back, '', 'before', [], () => ids);
  await next.run(0);
  expect(next.told.at(-1)).toBe(LOST);
  // They have no account in the games, and none is made: the page gives them their id all the same.
  const count = () => next.base.prepare('SELECT count(*) AS n FROM person').get()!.n;
  const before = count();
  const [lou, mia] = [await look(next, 'lou'), await look(next, 'mia')];
  expect([lou, mia]).toEqual(['lou', 'mia'].map((name) => ({ id: idOf(name), listed: false })));
  expect(count()).toBe(before);
  for (const name of ['lou', 'mia']) expect(await tap(next, 'open', name)).toEqual([404, '']);
  expect(next.mayPlay()).toBe(false);
  ids = [lou.id, mia.id]; // no other start
  expect(await tap(next, 'open', 'kay')).toEqual([404, '']);
  expect((await tap(next, 'open', 'lou'))[0]).toBe(202);
  expect([await tap(next, 'open', 'mia'), next.told.at(-1)]).toEqual([[200, OPEN], 'play open']);
});

it('gives its own id to an adult who has just signed in, and nothing of anybody else to anyone', async () => {
  const service = await withPeople(newVolume());
  const { list, people, server, send, told } = service;
  people.addPerson('child', [20, 1], ANN, 'kid-kid-kid-kid5');
  const { address, port } = server.address() as AddressInfo;
  const ask = (cookie: string, more = '') => fetch(`http://${address}:${port}/api/games/stop${more}`, { headers: { cookie, ...(more && { 'x-id': idOf('kay') }) } });
  // The tablet of a child, the device of an adult, and nobody: a sign-in is needed.
  for (const cookie of [people.open('kid-kid-kid-kid5'), people.open(ANN), '']) {
    const answer = await ask(cookie);
    expect([answer.status, await answer.text()]).toEqual([401, '']);
  }
  await tap(service, 'stop', 'kay', 'safety');
  await tap(service, 'open', 'sam');
  // Nothing in the request gives the id of somebody else, or says whether the list has them.
  const own = { id: idOf('max'), listed: false };
  for (const more of ['', `?id=${idOf('kay')}`, `?id=${idOf('nobody')}`]) {
    const answer = await ask(list.signIn('max'), more);
    expect([answer.status, answer.headers.get('cache-control'), await answer.json()], more).toEqual([200, 'no-store', own]);
  }
  for (const id of ['kay', 'nobody'].map(idOf)) {
    const { status, words } = await send('/api/games/open', { method: 'POST', cookie: list.signIn('max'), body: JSON.stringify({ id }) });
    expect([status, words]).toEqual([404, '']);
  }
  // A person of the list does not read the id of another one either.
  const answer = await ask(list.signIn('kay'));
  const words = await answer.text();
  expect([answer.headers.get('cache-control'), words.includes(idOf('kay')), words.includes(idOf('sam'))]).toEqual(['no-store', true, false]);
  expect(JSON.parse(words).acts).toMatchObject([{ you: false, act: 'first yes' }, { you: true, act: 'stop' }]);
  for (const name of ['kay', 'sam', 'max']) expect(told.join('\n')).not.toContain(idOf(name));
});

it('says to a person of the list that play is closed, and why, whatever closes it', async () => {
  let ids = ['kay', 'sam'].map(idOf);
  const volume = newVolume();
  const service = await withPeople(volume, () => ids);
  expect(await look(service)).toMatchObject(OPEN);
  // The bucket is late.
  volume.store.state.fails = true;
  service.people.open(ANN);
  await service.run(LATE + 1000);
  expect([service.mayPlay(), await look(service), await tap(service, 'open', 'kay')]).toMatchObject([false, LATE_STORE, [503, LATE_STORE]]);
  volume.store.state.fails = false;
  await service.run(AGAIN);
  expect([await look(service), await tap(service, 'open', 'kay')]).toMatchObject([OPEN, [200, OPEN]]);
  // The list has one person left.
  ids = [idOf('kay')];
  const nobody = { ...LATE_STORE, cause: 'nobody can stop it' };
  expect([await look(service), await tap(service, 'open', 'kay')]).toMatchObject([nobody, [503, nobody]]);
  ids = ['kay', 'sam'].map(idOf);
  // Two causes: the two people open for their part, and the answer says what is left.
  await tap(service, 'stop', 'kay');
  await tap(service, 'open', 'kay');
  const { put } = volume.store;
  volume.store.put = async (name, bytes) => (name === 'marks/living' ? Promise.reject(new Error('Not now')) : put(name, bytes));
  service.people.open(ANN);
  await service.run(LATE + 1000);
  expect(await tap(service, 'open', 'sam')).toEqual([503, LATE_STORE]);
  volume.store.put = put;
  await service.run(AGAIN);
  expect(await look(service)).toMatchObject(OPEN);
}, 30_000);

it('lets the sign-in of cluster-mesh through while play is closed, or nobody could open it: a stand-in of its route', async () => {
  const volume = newVolume();
  const asked: string[] = [];
  const service = await begin(volume, '', 'before', [], undefined, { rest: async (request) => {
    const { pathname } = new URL(request.url);
    asked.push(`${request.method} ${pathname}`);
    return pathname === '/auth/login' ? new Response(null, { status: 204, headers: { 'set-cookie': `${service.list.signIn(new URL(request.url).searchParams.get('as')!)}; Path=/; HttpOnly; SameSite=Strict` } }) : Response.json({ email: 'an address' });
  } });
  const signIn = async (name: string) => {
    const { status, cookies } = await service.send(`/auth/login?as=${name}`, {});
    expect(status).toBe(204);
    return cookies[0];
  };
  const act = async (how: string, name: string) => (await service.send(`/api/games/${how}`, { method: 'POST', cookie: await signIn(name) })).status;
  expect([await act('stop', 'kay'), service.told.at(-1)]).toEqual([200, BY_A_PERSON]);
  expect([await act('open', 'kay'), await act('open', 'sam'), service.told.at(-1)]).toEqual([202, 200, 'play open']);
  // While the bucket is late too: it can be stopped then.
  volume.store.state.fails = true;
  service.people.addPerson('adult', [0, 0], undefined, ANN);
  await service.run(LATE + 1000);
  expect(await act('stop', 'sam')).toBe(503); // stopped, and not kept yet
  // Every other address of the site waits as before.
  expect((await service.send('/authority', { method: 'POST' })).status).toBe(503);
  const ways = async () => Promise.all([['GET', 'callback'], ['POST', 'logout']].map(async ([method, way]) => (await service.send(`/auth/${way}`, { method })).status));
  expect(await ways()).toEqual([200, 200]);
  expect(new Set(asked)).toEqual(new Set(['GET /auth/login', 'GET /auth/callback', 'POST /auth/logout']));
  // Nothing else is served there, whether play is open or not: `session` would give an e-mail to the page.
  asked.length = 0;
  volume.store.state.fails = false;
  for (let i = 0; i < 4; i++) await service.run(AGAIN);
  for (const isOpen of [false, true]) {
    if (isOpen) expect([await act('open', 'kay'), await act('open', 'sam')]).toEqual([202, 200]);
    asked.length = 0;
    for (const name of ['GET /auth/session', 'GET /auth/%73ession', 'GET /%61uth/session', 'GET //auth/session', 'GET /auth/session/', 'GET /AUTH/session', 'GET /auth', 'GET /auth/%', 'POST /auth/session', 'POST /auth/login', 'POST /auth/step-up', 'GET /auth/logout']) {
      const [method, path] = name.split(' ');
      const { status, words } = await service.send(path, { method });
      expect([name, status, words]).toEqual([name, 404, '']);
    }
    expect(asked).toEqual([]);
    expect(await ways()).toEqual([200, 200]);
  }
});

it('counts no first yes that the base does not take, and says that it has failed', async () => {
  const service = await withPeople(newVolume());
  await tap(service, 'stop', 'kay');
  service.base.exec('PRAGMA query_only = ON');
  expect(await tap(service, 'open', 'kay')).toEqual([503, KEPT]);
  service.base.exec('PRAGMA query_only = OFF');
  expect((await tap(service, 'open', 'sam'))[0]).toBe(202); // the first one of two
  expect(service.told).not.toContain('request failed');
});

it('reads as many files of the bucket as a call can never take at once', async () => {
  const volume = newVolume();
  await (await begin(volume)).stop();
  for (let i = 1; i <= 200_000; i++) volume.store.held.set(`marks/play/${String(i).padStart(13, '0')}.${i === 200_000 ? 'closed' : 'open'}`, new Uint8Array());
  const service = await begin(volume);
  await service.run(0);
  expect([service.told.includes('copy failed'), service.told.at(-1)]).toEqual([false, BY_A_PERSON]);
}, 30_000);

it('writes one file, and no more, while the list of the bucket fails and its writes pass', async () => {
  const volume = newVolume();
  await (await withPeople(volume)).stop();
  const { list } = volume.store;
  volume.store.list = () => Promise.reject(new Error('Not now'));
  const service = await begin(volume);
  await tap(service, 'stop', 'kay');
  for (let i = 0; i < 20; i++) await service.run(AGAIN);
  expect([numbersIn(volume).length, service.told.includes('a stop is kept')]).toEqual([1, false]);
  volume.store.list = list;
  await service.run(AGAIN);
  await service.run(AGAIN);
  expect([numbersIn(volume).length, service.told.at(-1)]).toEqual([1, 'a stop is kept']);
});

it('lets in an adult who is known, at the address of the real module, who can then open play; and writes no line for anybody else', async () => {
  const volume = newVolume();
  const service = await withPeople(volume);
  const { base, people, send, list } = service;
  const LEA = 'lea-lea-lea-lea5';
  people.addPerson('child', [6, 6], ANN, LEA);
  await tap(service, 'stop', 'sam');
  await service.run(0);
  const lines = () => ['person', 'session', 'act'].map((table) => base.prepare(`SELECT count(*) AS n FROM ${table}`).get()!.n as number);
  const signIn = async (as: string) => (await send('/api/games/v1/session', { method: 'POST', body: JSON.stringify({ as }) })).status;
  const before = lines();
  for (const [as, status] of [['new-new-new-new6', 404], [LEA, 404]] as const) expect([await signIn(as), lines()], as).toEqual([status, before]);
  // What opens the device of a child is not a sign-in: it waits.
  const parent = people.open(ANN);
  const own = lines();
  for (const path of ['devices', 'devices/open', 'people/child']) expect((await send(`/api/games/v1/${path}`, { method: 'POST', cookie: parent, body: JSON.stringify({ child: LEA }) })).status, path).toBe(503);
  expect(lines()).toEqual(own);
  expect([await signIn(ANN), lines()]).toEqual([204, [own[0], own[1] + 1, own[2] + 1]]);
  // The bucket says nothing: nobody comes in, whom it could have erased, and no line is written.
  volume.store.state.silent = true;
  people.open(BOB);
  await service.run(LATE);
  const late = lines();
  for (const as of [ANN, LEA, 'new-new-new-new6']) expect([await signIn(as), lines()], as).toEqual([503, late]);
  volume.store.state.silent = false;
  for (let i = 0; i < 4; i++) await service.run(AGAIN);
  // The same person, as somebody of the list: that is the other sign-in, and it needs no account here.
  for (const [name, status] of [['kay', 202], ['sam', 200]] as const) expect((await send('/api/games/open', { method: 'POST', cookie: list.signIn(name) })).status).toBe(status);
});

/** The service with a stand-in for the central sign-in, `/auth/login`, and that of the module. */
async function withAuth(volume: Volume) {
  const service = await begin(volume, '', 'before', [], undefined, { rest: async (request) => (new URL(request.url).pathname === '/auth/login'
    ? new Response(null, { status: 204, headers: { 'set-cookie': `${service.list.signIn(new URL(request.url).searchParams.get('as')!)}; Path=/; HttpOnly; SameSite=Strict` } })
    : new Response(null, { status: 404 })) });
  [ANN, BOB, CID].forEach((id, at) => service.people.addPerson('adult', [at, 0], undefined, id));
  await service.run(0);
  /** All the way: the sign-in, then the tap. */
  const act = async (how: 'stop' | 'open', name: string) => {
    const { status, cookies: [cookie] } = await service.send(`/auth/login?as=${name}`, {});
    expect(status).toBe(204);
    const answer = await service.send(`/api/games/${how}`, { method: 'POST', cookie });
    return [answer.status, JSON.parse(answer.words)];
  };
  const session = async (as: string) => (await service.send('/api/games/v1/session', { method: 'POST', body: JSON.stringify({ as }) })).status;
  return { ...service, act, session };
}

it('stops play while the bucket is silent and the module signs in nobody, and says that it is not kept yet', async () => {
  const volume = newVolume();
  const { act, session, told, run, mayPlay } = await withAuth(volume);
  volume.store.state.silent = true;
  expect(await act('stop', 'kay')).toEqual([503, NOT_KEPT]);
  expect([mayPlay(), told.at(-1), await session(ANN)]).toEqual([false, BY_A_PERSON, 503]);
  volume.store.state.silent = false;
  for (let i = 0; i < 4; i++) await run(AGAIN);
  expect([told.at(-1), await session(ANN)]).toEqual(['a stop is kept', 204]);
});

it('refuses to open while the bucket is silent because its mark cannot be confirmed, not because of the sign-in, and opens once it answers, without a start', async () => {
  const volume = newVolume();
  const service = await withAuth(volume);
  const { act, session, told, run } = service;
  expect((await act('stop', 'kay'))[0]).toBe(200);
  volume.store.state.silent = true;
  expect(await act('open', 'kay')).toMatchObject([202, { waits: true }]); // the stop is kept: the first yes counts
  expect(await act('open', 'sam')).toMatchObject([503, { stopped: true, cause: 'stopped by a person', kept: false }]); // no 401, no 404
  for (let i = 0; i < 4; i++) await run(AGAIN); // the bucket does not answer the stop either, which goes above that opening
  expect([markIn(volume), told.includes('a stop is not kept'), await session(ANN)]).toEqual(['closed', true, 503]);
  expect((await act('open', 'kay'))[0]).toBe(503); // nor another yes
  // Somebody is erased meanwhile.
  expect((await service.post('people/erase', { id: CID })).status).toBe(202);
  volume.store.state.silent = false;
  for (let i = 0; i < 4; i++) await run(AGAIN);
  expect([await session(ANN), await session(CID), volume.store.held.has(`marks/erased/${CID}`)]).toEqual([204, 404, true]);
  const first = await act('open', 'kay');
  expect([first[0], await act('open', 'sam'), told.at(-1)]).toEqual([202, [200, OPEN], 'play open']);
});

it('tells the pages in each answer whether anybody can play, and nothing of who', async () => {
  const volume = newVolume();
  const { act, server, run, people } = await withAuth(volume);
  let status = 0;
  const told = async (cookie = '', path = '/api/games/v1/me', init: RequestInit = {}) => {
    let play: string | null | undefined;
    void fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`, { ...init, headers: { cookie, origin: 'http://games.test' } }).then((response) => { [play, status] = [response.headers.get('x-play'), response.status]; });
    while (play === undefined) await run(200);
    return play;
  };
  const both = async () => [await told(), await told(people.open(ANN))];
  expect(await both()).toEqual([null, null]);
  await act('stop', 'kay');
  expect(await both()).toEqual(['later', 'closed']); // that a person has closed it is for whoever is signed in
  // Whatever the answer, and however the address is written.
  expect([await told(people.open(ANN), '//api/games/v1/me'), await told('', '/%61pi/games/v1/me'), await told('', '/other')]).toEqual(['closed', null, null]);
  expect([await told('', '/api/games/v1/session/end', { method: 'POST', body: 'x'.repeat(100_000) }), status]).toEqual(['later', 413]);
  expect([await told('', '/api/games/v1/session', { method: 'POST', body: 'no json' }), status]).toEqual(['later', 503]);
  await act('open', 'kay');
  await act('open', 'sam');
  expect(await both()).toEqual([null, null]);
  volume.store.state.silent = true;
  people.open(BOB);
  await run(LATE);
  expect(await told()).toBe('later');
  volume.store.state.silent = false;
  for (let i = 0; i < 4; i++) await run(AGAIN);
  expect(await told()).toBe(null);
});
