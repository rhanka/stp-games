/**
 * The accounts as the pages meet them, in memory and without network: the calls, the refusals and the rules that « Accounts » of the README of cluster-mesh gives. For the tests and the
 * pictures alone. The people are those of services/games/trial/, given by whoever calls; each adult has the code 4071.
 */
import type { Nickname } from '../duo/words';

export const CODE = '4071';
const MINUTE = 60_000;

export type People = readonly (readonly [id: string, nickname: Nickname, guardian?: string])[];
interface Row { id: string; kind: 'adult' | 'child'; nickname: Nickname | null; guardian: string; code: string | null; number: string; wishes: Nickname[] }
interface Line { a: string; b: string; yes: Set<string>; back: number; until: number }
interface Waiting { use: 'device' | 'friend'; of: string; until: number }
/** A browser of its own: the cookie of the accounts, and the one of the sign-in, which serves once. */
export interface Device { cookie: string | null; google: string | null; fetch: typeof fetch }

/** What stands in the way. `late`: the store has not had the last changes. `check`: closed for a check. The others: the host has closed the entry, each in its own way. */
export type Weather = 'fine' | 'late' | 'check' | '503' | 'page' | 'cut' | 'silent';

const PAGE = { 'content-type': 'text/html; charset=utf-8' };
const isEasy = (code: string) => /^(\d)\1+$/.test(code) || '0123456789'.includes(code) || '9876543210'.includes(code);
const key = (one: string, two: string) => [one, two].sort().join(' ');
/** They pass while the store is late or the game is closed: what stops, and six digits to read aloud. */
const ALWAYS = ['connections/refuse', 'connections/cancel', 'connections/digits', 'people/erase', 'devices/detach', 'session/end'];

export function createTestService(people: People, now: () => number = Date.now) {
  const rows = new Map<string, Row>();
  const sessions = new Map<string, string>();
  const lines = new Map<string, Line>();
  const withdrawn = new Set<string>();
  const waiting = new Map<string, Waiting>();
  const invited = new Set<string>();
  const wrong = new Map<string, { count: number; until: number }>();
  /** Each call that was heard, in order, with what it was sent. */
  const heard: { name: string; body: Record<string, unknown> | null }[] = [];
  /** `erasure`: the mark of an erasure is slow to arrive. `slow`: milliseconds before each answer. `next`: the status of the next answer to this call, whatever it does. */
  const state = { weather: 'fine' as Weather, erasure: 204 as 204 | 202, slow: 0, next: new Map<string, number>() };
  let drawn = 0;
  const draw = (name: string) => `${name}-${++drawn}`;
  const digits = () => String((++drawn * 104_729) % 1_000_000).padStart(6, '0');

  const familyOf = (id: string) => [...rows.values()].filter((row) => row.id === id || row.guardian === id);
  const isOpen = (id: string) => {
    const adult = rows.get(rows.get(id)?.guardian ?? '');
    return Boolean(adult?.code && invited.has(adult.number));
  };
  const join = (one: string, two: string, adult: string, back = 0, until = 0) => {
    const answers = [one, two].filter((id) => rows.get(id)!.guardian === adult);
    lines.set(key(one, two), { a: one, b: two, yes: new Set(answers), back, until });
    if (answers.length === 2) withdrawn.delete(key(one, two));
  };
  const agreed = (one: string, two: string) => lines.get(key(one, two))?.yes.size === 2 && isOpen(one) && isOpen(two);
  const add = (id: string, nickname: Nickname | null, guardian?: string) => {
    rows.set(id, { id, nickname, kind: guardian ? 'child' : 'adult', guardian: guardian ?? id, code: guardian || !nickname ? null : CODE, number: guardian ? '' : String(100_000_000 + (++drawn * 7_919_333) % 900_000_000), wishes: [] });
    if (guardian) for (const other of familyOf(guardian)) if (other.id !== id) join(id, other.id, guardian);
  };
  for (const [id, nickname, guardian] of people) {
    add(id, nickname, guardian);
    if (!guardian) invited.add(rows.get(id)!.number);
  }

  const shown = ({ id, nickname, kind }: Row) => (nickname ? { id, nickname, kind } : undefined);
  const isLocked = (id: string) => (wrong.get(id)?.count ?? 0) >= 5 && wrong.get(id)!.until > now();
  const miss = (id: string): undefined => {
    const own = wrong.get(id);
    if (own && own.until > now()) own.count++;
    else wrong.set(id, { count: 1, until: now() + 60 * MINUTE });
  };
  const knows = (adult: Row, code: unknown) => {
    if (adult.code === null || isLocked(adult.id)) return false;
    if (adult.code !== code) miss(adult.id);
    return adult.code === code;
  };
  const isParent = (adult: Row, code: unknown) => isOpen(adult.id) && knows(adult, code);
  const give = (use: Waiting['use'], of: string) => {
    for (const [one, other] of waiting) if (other.of === of || other.until <= now()) waiting.delete(one);
    const given = digits();
    waiting.set(given, { use, of, until: now() + 10 * MINUTE });
    return { digits: given, until: now() + 10 * MINUTE };
  };
  const take = (adult: Row, given: unknown, use: Waiting['use'], fits = (_: string) => true) => {
    const found = waiting.get(String(given));
    if (found?.use !== use) return miss(adult.id);
    if (found.until <= now() || !fits(found.of)) return undefined;
    waiting.delete(String(given));
    return found;
  };
  const erase = (id: string) => {
    const gone = familyOf(id).map((row) => row.id);
    for (const one of gone.length > 0 ? gone : [id]) {
      rows.delete(one);
      for (const [cookie, who] of sessions) if (who === one) sessions.delete(cookie);
      for (const pair of [...lines.keys(), ...withdrawn]) if (pair.split(' ').includes(one)) [lines, withdrawn].forEach((all) => all.delete(pair));
    }
  };

  const family = (adult: Row) => {
    const members = familyOf(adult.id).filter(({ nickname }) => nickname).map((row) => ({
      ...shown(row), devices: [...sessions.values()].filter((id) => id === row.id).length, wishes: row.wishes,
      friends: [...lines.values()].filter(({ a, b }) => a === row.id || b === row.id).flatMap(({ a, b, yes, back, until }) => {
        const other = shown(rows.get(a === row.id ? b : a)!)!;
        if (yes.size === 2) return [{ ...other, state: 'yes' }];
        if (until <= now()) return [];
        return [yes.has(row.id) ? { ...other, state: 'read', back } : { ...other, state: 'confirm' }];
      }),
      withdrawn: [...withdrawn].map((pair) => pair.split(' ')).filter((pair) => pair.includes(row.id) && pair.every(isOpen)).map((pair) => shown(rows.get(pair.find((id) => id !== row.id)!)!)),
    }));
    return { number: adult.number, invited: invited.has(adult.number), ready: adult.code !== null, locked: isLocked(adult.id), again: members.some((one) => one.withdrawn.length > 0), people: members };
  };

  /** `true`: done. A value: done, and this is the answer. A number: this status. Anything else is refused, always in the same way. */
  type Said = object | number | boolean | undefined;
  const ofAdult: Record<string, (adult: Row, body: Record<string, unknown>) => Said> = {
    'GET family': family,
    'POST people/me'(adult, { nickname, code, declared }) {
      if (state.weather === 'check' || declared !== true || adult.code || !invited.has(adult.number) || typeof code !== 'string' || !/^\d{4}$/.test(code) || isEasy(code)) return false;
      Object.assign(adult, { nickname, code });
      return true;
    },
    'POST people/child'(adult, { nickname, code, declared }) {
      if (state.weather === 'check' || declared !== true || !isParent(adult, code)) return false;
      const id = draw('child');
      add(id, nickname as Nickname, adult.id);
      return { id };
    },
    'POST people/erase'(adult, { id, code }) {
      if (rows.get(String(id))?.guardian !== adult.id || !knows(adult, code)) return false;
      erase(String(id));
      return state.erasure;
    },
    'POST people/forgot'(adult) {
      for (const [cookie, who] of sessions) if (rows.get(who)?.guardian === adult.id) sessions.delete(cookie);
      Object.assign(adult, { code: null, number: String(Number(adult.number) + 11) });
      return true;
    },
    'POST devices/attach'(adult, { for: child, digits: typed, code }) {
      if (state.weather === 'check' || child === adult.id || rows.get(String(child))?.guardian !== adult.id || !isParent(adult, code)) return false;
      const found = take(adult, typed, 'device');
      if (found) sessions.set(found.of, String(child));
      return found !== undefined;
    },
    'POST devices/detach'(adult, { for: id }) {
      if (rows.get(String(id))?.guardian !== adult.id) return false;
      const own = [...sessions].filter(([, who]) => who === id);
      for (const [cookie] of own) sessions.delete(cookie);
      return own.length > 0;
    },
    'POST connections/digits': (adult, { for: who }) => isOpen(adult.id) && rows.get(String(who))?.guardian === adult.id && give('friend', String(who)),
    'POST connections/accept'(adult, { for: who, digits: typed, code }) {
      const own = String(who);
      if (rows.get(own)?.guardian !== adult.id || !isParent(adult, code)) return false;
      const found = take(adult, typed, 'friend', (other) => other !== own && rows.has(other));
      if (!found) return false;
      const isInside = rows.get(found.of)!.guardian === adult.id;
      const back = 10 + (++drawn * 37) % 90;
      join(own, found.of, adult.id, back, found.until);
      return isInside ? { id: found.of } : { id: found.of, back };
    },
    'POST connections/confirm'(adult, { for: who, id, back, code }) {
      const line = lines.get(key(String(who), String(id)));
      if (!line || rows.get(String(who))?.guardian !== adult.id || line.yes.has(String(who)) || line.until <= now() || !isParent(adult, code)) return false;
      if (line.back !== back) return miss(adult.id);
      line.yes.add(String(who));
      withdrawn.delete(key(String(who), String(id)));
      for (const [one, other] of [[who, id], [id, who]]) rows.get(String(one))!.wishes = rows.get(String(one))!.wishes.filter((wish) => wish.join() !== rows.get(String(other))!.nickname?.join());
      return true;
    },
    'POST connections/refuse'(adult, { for: who, id }) {
      const pair = key(String(who), String(id));
      return rows.get(String(who))?.guardian === adult.id && [lines.delete(pair), withdrawn.delete(pair)].includes(true);
    },
  };

  function answer(device: Device, name: string, body: Record<string, unknown> | null): Response {
    const empty = (status: number) => new Response(null, { status, headers: state.weather === 'check' && device.cookie !== null && sessions.has(device.cookie) ? { 'x-play': 'closed' } : {} });
    const [method, path] = name.split(' ');
    const isBad = method === 'POST' && !ALWAYS.includes(path);
    if (state.weather === 'late' && isBad) return new Response('<!doctype html><p>Not now</p>', { status: 503, headers: { ...PAGE, 'x-play': 'later' } });
    if (state.weather === 'check' && isBad && path !== 'session' && path !== 'devices') return new Response('<!doctype html><p>Closed</p>', { status: 503, headers: { ...PAGE, 'x-play': 'closed' } });
    const reply = (said: Said) => {
      if (!said) return empty(404);
      if (said === true || typeof said === 'number') return empty(said === true ? 204 : said);
      const headers = empty(200).headers;
      headers.set('content-type', 'application/json');
      return new Response(JSON.stringify(said), { headers });
    };
    const held = device.cookie === null ? undefined : rows.get(sessions.get(device.cookie) ?? '');

    if (name === 'POST session') {
      const subject = device.google;
      device.google = null; // it serves once
      if (subject === null) return empty(401);
      if (state.weather === 'check' && !rows.get(subject)?.code) return empty(404);
      if (!rows.has(subject)) add(subject, null);
      device.cookie = draw('cookie');
      sessions.set(device.cookie, subject);
      return empty(204);
    }
    if (name === 'POST devices') {
      if (held || state.weather === 'check') return empty(404);
      device.cookie ??= draw('cookie');
      return reply(give('device', device.cookie));
    }
    if (name === 'POST session/end') {
      const wasIn = device.cookie !== null && sessions.delete(device.cookie);
      device.cookie = null;
      return empty(wasIn ? 204 : 401);
    }
    if (!held) return empty(401);
    if (name === 'GET me') return reply(shown(held));
    if (name === 'GET friends') {
      return reply([
        ...[...lines.values()].filter(({ a, b }) => (a === held.id || b === held.id) && agreed(a, b)).map(({ a, b }) => ({ ...shown(rows.get(a === held.id ? b : a)!), state: 'yes' })),
        ...held.wishes.map((nickname) => ({ id: `wish-${nickname.join('-')}`, nickname, kind: 'child', state: 'waiting' })),
      ]);
    }
    return reply(held.kind === 'adult' && ofAdult[name]?.(held, body ?? {}));
  }

  /** Another browser, that nobody holds yet. */
  const device = (): Device => {
    const own: Device = {
      cookie: null, google: null,
      async fetch(input, init) {
        const url = String(input);
        if (!url.startsWith('/api/games/v1/')) throw new Error(`Not a call of these pages: ${url}`);
        const name = `${init?.method ?? 'GET'} ${url.slice('/api/games/v1/'.length)}`;
        const body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : null;
        heard.push({ name, body });
        const signal = init?.signal;
        const wait = (ms: number) => new Promise<void>((done, failed) => {
          const stop = () => failed(new DOMException('Too late', 'AbortError'));
          if (signal?.aborted) return stop();
          signal?.addEventListener('abort', stop);
          if (Number.isFinite(ms)) setTimeout(done, ms);
        });
        if (state.weather === 'silent') await wait(Infinity);
        if (state.weather === 'cut') throw new TypeError('Failed to fetch');
        if (state.weather === '503') return new Response(null, { status: 503 });
        if (state.weather === 'page') return new Response('<!doctype html><title>The games</title>', { headers: PAGE });
        // The service acts at once, and the answer takes its time: it can be lost on the way.
        const said = answer(own, name, body);
        const next = state.next.get(name);
        state.next.delete(name);
        if (state.slow > 0) await wait(state.slow);
        return next === undefined ? said : new Response(null, { status: next });
      },
    };
    return own;
  };

  return {
    device, state, heard, rows, lines, waiting,
    /** Back from Google, on this device. */
    signIn: (own: Device, subject: string) => void (own.google = subject),
    /** Opens this device as this person, as if it had been done before. */
    open(own: Device, id: string) {
      own.cookie = draw('cookie');
      sessions.set(own.cookie, id);
      return own;
    },
    invite: (id: string, isIn = true) => void (isIn ? invited.add(rows.get(id)!.number) : invited.delete(rows.get(id)!.number)),
    wish: (id: string, nickname: Nickname) => void rows.get(id)!.wishes.push(nickname),
    /** Two yes, from two adults or one. */
    agree: (one: string, two: string) => void lines.set(key(one, two), { a: one, b: two, yes: new Set([one, two]), back: 0, until: 0 }),
    /** The base can be older than a no: no yes stays, and no device. */
    withdrawAll() {
      for (const [pair, { yes }] of lines) if (yes.size === 2) withdrawn.add(pair);
      lines.clear();
      sessions.clear();
    },
  };
}
export type TestService = ReturnType<typeof createTestService>;
