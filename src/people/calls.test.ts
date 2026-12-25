import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PEOPLE } from '../../services/games/trial/page';
import { type Answer, calls, isEasy, PATIENCE, readFamily, readPerson } from './calls';
import { CODE, createTestService } from './testService';

const START = new Date(2026, 11, 25, 9, 0).getTime();
beforeEach(() => { vi.useFakeTimers({ now: START }); });
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const answers = (make: () => Response | Promise<Response>) => {
  const asked: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    asked.push({ url, init });
    return make();
  });
  return asked;
};
const json = (value: unknown, headers = {}) => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json', ...headers } });
const empty = (status: number, headers = {}) => new Response(null, { status, headers });
const htmlPage = (status: number, headers = {}) => new Response('<!doctype html><p>Not here</p>', { status, headers: { 'content-type': 'text/html; charset=utf-8', ...headers } });
const why = async (asked: Promise<Answer<unknown>>) => {
  const answer = await asked;
  return answer.ok ? 'yes' : answer.why;
};

it('asks each thing as the contract writes it, on this origin, with nothing kept on the way', async () => {
  const asked = answers(() => empty(204));
  await calls.enter();
  await calls.leave();
  await calls.showDigits();
  await calls.begin([3, 4], '4071');
  await calls.addChild([5, 6], '4071');
  await calls.erase('lea', '4071');
  await calls.forget();
  await calls.attach('lea', '012345', '4071');
  await calls.detach('lea');
  await calls.giveDigits('ann');
  await calls.accept('ann', '012345', '4071');
  await calls.confirm('ann', 'bob', 42, '4071');
  await calls.refuse('ann', 'bob');
  for (const { init } of asked) expect(init).toMatchObject({ method: 'POST', cache: 'no-store', redirect: 'error', headers: { 'content-type': 'application/json' } });
  expect(asked.map(({ url, init }) => [url, JSON.parse(String(init?.body))])).toEqual([
    ['/api/games/v1/session', {}],
    ['/api/games/v1/session/end', {}],
    ['/api/games/v1/devices', {}],
    ['/api/games/v1/people/me', { nickname: [3, 4], code: '4071', declared: true }],
    ['/api/games/v1/people/child', { nickname: [5, 6], code: '4071', declared: true }],
    ['/api/games/v1/people/erase', { id: 'lea', code: '4071' }],
    ['/api/games/v1/people/forgot', {}],
    ['/api/games/v1/devices/attach', { for: 'lea', digits: '012345', code: '4071' }],
    ['/api/games/v1/devices/detach', { for: 'lea' }],
    ['/api/games/v1/connections/digits', { for: 'ann' }],
    ['/api/games/v1/connections/accept', { for: 'ann', digits: '012345', code: '4071' }],
    ['/api/games/v1/connections/confirm', { for: 'ann', id: 'bob', back: 42, code: '4071' }],
    ['/api/games/v1/connections/refuse', { for: 'ann', id: 'bob' }],
  ]);
});

it('takes as a yes the expected answer alone', async () => {
  const family = { number: '482913570', invited: true, ready: true, locked: false, again: false, people: [] };
  answers(() => json(family));
  expect(await calls.family()).toEqual({ ok: true, value: family, isClosed: false });
  // A 200 is no yes to a call that has a 204, nor the other way round.
  expect(await why(calls.begin([0, 0], '4071'))).toBe('away');
  answers(() => empty(204));
  expect(await why(calls.family())).toBe('away');
  // The page of a host with a 200, a JSON that is cut, and one of something else.
  for (const made of [() => htmlPage(200), () => new Response('{"number"', { headers: { 'content-type': 'application/json' } }), () => json({ people: [] }), () => json(null)]) {
    answers(made);
    expect(await why(calls.family())).toBe('away');
  }
  answers(() => empty(202));
  expect(await calls.erase('lea', '4071')).toMatchObject({ ok: true, value: 'later' });
});

it('tells a refusal from a failure, and a service that is closed from one that is away', async () => {
  const seen: Record<string, string> = {};
  const cases: Record<string, () => Response> = {
    401: () => empty(401), 403: () => empty(403), 404: () => empty(404), 413: () => empty(413), 429: () => empty(429), 500: () => empty(500), 503: () => empty(503),
    'a page with a 404': () => htmlPage(404), 'a page with a 503': () => htmlPage(503), 'a page with a 502': () => htmlPage(502),
    'a 503 of the check': () => htmlPage(503, { 'x-play': 'closed' }), 'a 404 of the check': () => empty(404, { 'x-play': 'closed' }), 'a 503 of the store': () => htmlPage(503, { 'x-play': 'later' }),
    'no answer': () => { throw new TypeError('Failed to fetch'); },
  };
  for (const [name, make] of Object.entries(cases)) {
    answers(make);
    seen[name] = await why(calls.attach('lea', '012345', '4071'));
  }
  expect(seen).toEqual({
    401: 'nobody', 403: 'no', 404: 'no', 413: 'no', 429: 'many', 500: 'away', 503: 'later',
    'a page with a 404': 'away', 'a page with a 503': 'later', 'a page with a 502': 'away',
    'a 503 of the check': 'closed', 'a 404 of the check': 'closed', 'a 503 of the store': 'later', 'no answer': 'away',
  });
  // What stops is taken also while play is closed: refused is refused.
  answers(cases['a 404 of the check']);
  expect(await why(calls.erase('lea', '4071'))).toBe('no');
  // Nothing else refuses the entry of somebody who has signed in.
  answers(cases[404]);
  expect(await why(calls.enter())).toBe('closed');
});

it('never makes a person wait more than eight seconds, whatever the number of calls', async () => {
  expect(PATIENCE).toBe(8000);
  const service = createTestService(PEOPLE);
  const phone = service.open(service.device(), 'ann');
  vi.stubGlobal('fetch', phone.fetch);
  service.state.weather = 'silent';
  let said = '';
  void why(calls.family()).then((answer) => { said = answer; });
  await vi.advanceTimersByTimeAsync(7999);
  expect(said).toBe('');
  await vi.advanceTimersByTimeAsync(2);
  expect(said).toBe('away');

  service.state.weather = 'fine';
  service.state.slow = 5000;
  said = '';
  void why(calls.agreeInside('ann', 'lea', CODE)).then((answer) => { said = answer; });
  await vi.advanceTimersByTimeAsync(7990);
  expect(said).toBe('');
  await vi.advanceTimersByTimeAsync(20);
  expect(said).toBe('away');
});

it('reads nothing of a person but the nickname, and keeps one with words that it does not know', () => {
  expect(readPerson({ id: 'x', kind: 'child', nickname: [0, 0], email: 'a@b.c' })).toEqual({ id: 'x', kind: 'child', nickname: [0, 0], name: expect.any(String) });
  expect(readPerson({ id: 'x', kind: 'child', nickname: [9999, 0] })).toEqual({ id: 'x', kind: 'child', nickname: null, name: null });
  for (const wrong of [null, 'x', {}, { id: '', kind: 'child' }, { id: 'x', kind: 'dog' }]) expect(readPerson(wrong)).toBeUndefined();
});

it('shows no family rather than a part of it', () => {
  const whole = { number: '482913570', invited: true, ready: true, people: [{ id: 'ann', kind: 'adult', nickname: [10, 0], devices: 1, wishes: [], friends: [], withdrawn: [] }] };
  expect(readFamily(whole)?.people).toHaveLength(1);
  for (const change of [{ number: 'abc' }, { number: undefined }, { invited: undefined }, { ready: 1 }, { people: undefined }, { people: [...whole.people, {}] }]) expect(readFamily({ ...whole, ...change })).toBeUndefined();
  // Only `true` says yes.
  expect(readFamily({ ...whole, locked: 'no', again: 1 })).toMatchObject({ locked: false, again: false });
});

it('counts the ten minutes of six digits from the answer when the clock of the device is wrong', async () => {
  const until = async (told: number) => {
    answers(() => json({ digits: '012345', until: told }));
    const answer = await calls.showDigits();
    return answer.ok && answer.value.until - START;
  };
  expect(await until(START + 540_000)).toBe(540_000);
  expect(await until(START - 3_600_000)).toBe(600_000);
  expect(await until(START + 3_600_000)).toBe(600_000);
  answers(() => json({ digits: '12345', until: START }));
  expect(await why(calls.showDigits())).toBe('away');
});

it('knows the codes that a child tries first', () => {
  for (const code of ['0000', '7777', '1234', '6789', '0123', '4321', '9876']) expect(isEasy(code), code).toBe(true);
  for (const code of ['4071', '1235', '1122', '2580', '9012']) expect(isEasy(code), code).toBe(false);
});
