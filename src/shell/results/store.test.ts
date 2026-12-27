import { signal } from '@preact/signals';
import { expect, it } from 'vitest';
import type { GameInstance, GameMeta, Outcome } from '../../core/contract';
import { createSession, type RoundEvent, type SessionState } from '../../core/session';
import { createResults as createOldResults, parseResults as parseOldResults } from '../testing/v0.2.173Results';
import { createResults, followResults, parseResults, STARS_KEY, STORAGE_KEY } from './store';

function createStorage(text?: string) {
  const entries = new Map<string, string>(text === undefined ? [] : [[STORAGE_KEY, text]]);
  const storage = { getItem: (key: string) => entries.get(key) ?? null, setItem: (key: string, value: string) => void entries.set(key, value) } as Storage;
  return { entries, storage };
}

it('keeps the best score of each part at each level, and that a round was won there', () => {
  const { entries, storage } = createStorage();
  const first = createResults(() => storage);
  expect(first.of('flipper', 'a', 'calme')).toBeUndefined();
  first.put('flipper', 'a', 'calme', { best: 300, won: true });
  first.put('flipper', 'a', 'calme', { best: 500, won: false });
  first.put('flipper', 'a', 'calme', { best: 100, won: false });
  first.put('flipper', 'a', 'vif', { best: 40, won: false });
  first.put('flipper', 'b', 'calme', { best: 7, won: false });
  const next = createResults(() => storage);
  expect(next.of('flipper', 'a', 'calme')).toEqual({ best: 500, won: true });
  expect(next.of('flipper', 'a', 'vif')).toEqual({ best: 40, won: false });
  expect(next.of('flipper', 'b', 'calme')).toEqual({ best: 7, won: false });
  expect([...entries.keys()]).toEqual([STORAGE_KEY]);
});

it('adds to what another tab has written, and follows it', () => {
  const { entries, storage } = createStorage();
  const [one, two] = [createResults(() => storage), createResults(() => storage)];
  one.put('flipper', 'a', 'calme', { best: 300, won: true });
  two.put('flipper', 'b', 'vif', { best: 9, won: false });
  expect(createResults(() => storage).of('flipper', 'a', 'calme')).toEqual({ best: 300, won: true });
  one.receive(entries.get(STORAGE_KEY)!);
  expect(one.of('flipper', 'b', 'vif')).toEqual({ best: 9, won: false });
});

it('never loses what it knows to another tab: not to one that knows less, that cleared the storage, or that is of a later release', () => {
  const store = createResults(() => ({ ...createStorage().storage, setItem: () => { throw new Error('full'); } }) as Storage);
  store.put('flipper', 'a', 'calme', { best: 300, won: true });
  const other = '{"version":2,"results":{"flipper":{"a/calme":{"best":200,"won":false},"b/vif":{"best":9,"won":false}}}}';
  for (const text of [other, null, '{"version":3,"results":"something else"}', '{']) {
    store.receive(text);
    expect(store.of('flipper', 'a', 'calme'), String(text)).toEqual({ best: 300, won: true });
    expect(store.of('flipper', 'b', 'vif'), String(text)).toEqual({ best: 9, won: false });
  }
});

it('writes a result that could not be written with the next one, whatever that one is', () => {
  const { entries, storage } = createStorage();
  let full = true;
  const store = createResults(() => ({ ...storage, setItem: (key: string, value: string) => { if (full) throw new Error('full'); storage.setItem(key, value); } }) as Storage);
  store.put('flipper', 'a', 'calme', { best: 300, won: true });
  store.receive('{"version":2,"results":{"flipper":{"c/calme":{"best":5,"won":false}}}}');
  store.put('flipper', 'a', 'vif', { best: 40, won: false });
  expect(entries.size).toBe(0);
  full = false;
  store.put('flipper', 'b', 'calme', { best: 1, won: false });
  const next = createResults(() => storage);
  expect(next.of('flipper', 'a', 'calme')).toEqual({ best: 300, won: true });
  expect(next.of('flipper', 'a', 'vif')).toEqual({ best: 40, won: false });
  expect(next.of('flipper', 'b', 'calme')).toEqual({ best: 1, won: false });
  expect(next.of('flipper', 'c', 'calme')).toEqual({ best: 5, won: false });
});

it('writes all it knows once the entry of a later release is gone', () => {
  const { entries, storage } = createStorage('{"version":3,"results":"something else"}');
  const store = createResults(() => storage);
  store.put('flipper', 'a', 'calme', { best: 300, won: true });
  entries.clear();
  store.put('flipper', 'b', 'calme', { best: 1, won: false });
  expect(createResults(() => storage).of('flipper', 'a', 'calme')).toEqual({ best: 300, won: true });
});

it('leaves out what is damaged, one result at a time', () => {
  for (const text of [null, '', '{', '[]', '3', '{"version":1}', '{"version":1,"results":[]}', '{"version":9,"results":{"a":{"b/c":{"best":1}}}}']) expect(parseResults(text)).toEqual({});
  expect(parseResults('{"version":1,"results":{"a":{"b/c":{"best":1,"won":"yes"},"b/d":{"best":"2"},"b/e":4},"f":null}}')).toEqual({ a: { 'b/c': { best: 1, won: false } }, f: {} });
});

it('never writes over the entry of a later release', () => {
  const text = '{"version":3,"results":"something else"}';
  const { entries, storage } = createStorage(text);
  const store = createResults(() => storage);
  store.put('flipper', 'a', 'calme', { best: 300, won: true });
  expect(store.of('flipper', 'a', 'calme')).toEqual({ best: 300, won: true });
  expect(entries.get(STORAGE_KEY)).toBe(text);
});

it('lasts for the visit when the storage cannot be reached, or refuses to write', () => {
  const full = { ...createStorage().storage, setItem: () => { throw new Error('full'); } } as Storage;
  for (const storage of [() => { throw new Error('denied'); }, () => full]) {
    const store = createResults(storage);
    store.put('flipper', 'a', 'calme', { best: 300, won: true });
    expect(store.of('flipper', 'a', 'calme')).toEqual({ best: 300, won: true });
  }
});

it('remembers the rounds played to their end, and only for a game made of parts', () => {
  const store = createResults(() => createStorage().storage);
  const meta = {
    id: 'flipper', parts: { option: 'table' },
    options: [
      { id: 'table', label: 'Table', default: 'a', choices: [{ value: 'a', label: 'A' }] },
      { id: 'level', label: 'Level', default: 'calme', choices: [{ value: 'calme', label: 'Calme' }, { value: 'vif', label: 'Vif' }] },
    ],
  } as GameMeta;
  const state = signal<SessionState>({ phase: 'idle' });
  const session = { state, options: () => ({ table: 'a', level: 'calme' }) };
  const game = { score: signal(900) } as GameInstance;
  const stop = followResults(session, meta, store);
  const end = (outcome: Outcome) => { state.value = { phase: 'ended', game, outcome }; };
  state.value = { phase: 'playing', game };
  state.value = { phase: 'idle' };
  expect(store.of('flipper', 'a', 'calme')).toBeUndefined();
  end({ result: 'won', message: '' });
  expect(store.of('flipper', 'a', 'calme')).toBeUndefined();
  end({ result: 'lost', message: '', score: 50 });
  expect(store.of('flipper', 'a', 'calme')).toEqual({ best: 50, won: false });
  end({ result: 'won', message: '', score: 40 });
  expect(store.of('flipper', 'a', 'calme')).toEqual({ best: 50, won: true });
  stop();
  const stopWithoutParts = followResults(session, { ...meta, parts: undefined }, store);
  end({ result: 'won', message: '', score: 900 });
  expect(store.of('flipper', 'a', 'calme')).toEqual({ best: 50, won: true });
  stopWithoutParts();
});

it('reads version 1 flipper scores once as version 2 and leaves other games as they are', () => {
  const v1 = {
    version: 1,
    results: {
      flipper: {
        'a/facile': { best: 782, won: true },
        'a/moyen': { best: 700, won: false },
        'a/difficile': { best: 500, won: true },
        'a/calme': { best: 12, won: false },
      },
      serpent: { 'a/difficile': { best: 42, won: true } },
    },
  };
  const { entries, storage } = createStorage(JSON.stringify(v1));
  const first = createResults(() => storage);
  expect(first.of('flipper', 'a', 'facile')).toEqual({ best: 78200, won: true });
  expect(first.of('flipper', 'a', 'moyen')).toEqual({ best: 140000, won: false });
  expect(first.of('flipper', 'a', 'difficile')).toEqual({ best: 150000, won: true });
  expect(first.of('flipper', 'a', 'calme')).toEqual({ best: 1200, won: false });
  expect(first.of('serpent', 'a', 'difficile')).toEqual({ best: 42, won: true });
  first.put('flipper', 'b', 'difficile', { best: 3720, won: false });
  expect(JSON.parse(entries.get(STORAGE_KEY)!).version).toBe(2);
  const next = createResults(() => storage);
  expect(next.of('flipper', 'a', 'facile')).toEqual({ best: 78200, won: true });
  expect(next.of('flipper', 'a', 'moyen')).toEqual({ best: 140000, won: false });
  expect(next.of('flipper', 'a', 'difficile')).toEqual({ best: 150000, won: true });
  expect(next.of('flipper', 'a', 'calme')).toEqual({ best: 1200, won: false });
  expect(next.of('flipper', 'b', 'difficile')).toEqual({ best: 3720, won: false });
  expect(next.of('serpent', 'a', 'difficile')).toEqual({ best: 42, won: true });
});

it('keeps version 2 flipper scores as they are and leaves out damaged entries', () => {
  const v2 = '{"version":2,"results":{"flipper":{"a/difficile":{"best":3720,"won":false},"a/facile":{"best":"bad"},"a/moyen":{"best":null},"b/facile":4}}}';
  expect(parseResults(v2)).toEqual({ flipper: { 'a/difficile': { best: 3720, won: false } } });
  const { entries, storage } = createStorage();
  const store = createResults(() => storage);
  store.put('flipper', 'a', 'difficile', { best: 3720, won: false });
  expect(JSON.parse(entries.get(STORAGE_KEY)!).version).toBe(2);
  expect(createResults(() => storage).of('flipper', 'a', 'difficile')).toEqual({ best: 3720, won: false });
  const v1Damaged = '{"version":1,"results":{"flipper":{"a/facile":{"best":782,"won":"yes"},"a/moyen":{"best":1e308},"a/difficile":{"best":"5"}}}}';
  expect(parseResults(v1Damaged)).toEqual({ flipper: { 'a/facile': { best: 78200, won: false } } });
});

it('merges writes from an older version 1 tab into version 2 without converting twice or losing results', () => {
  const initial = '{"version":1,"results":{"flipper":{"a/facile":{"best":782,"won":true}}}}';
  const { entries, storage } = createStorage(initial);
  const current = createResults(() => storage);
  current.put('flipper', 'a', 'difficile', { best: 3720, won: false });
  const older = JSON.stringify({
    version: 1,
    results: {
      flipper: {
        'a/facile': { best: 782, won: true },
        'a/difficile': { best: 10, won: false },
        'b/moyen': { best: 500, won: false },
      },
      serpent: { 'a/facile': { best: 9, won: false } },
    },
  });
  entries.set(STORAGE_KEY, older);
  current.receive(older);
  expect(current.of('flipper', 'a', 'facile')).toEqual({ best: 78200, won: true });
  expect(current.of('flipper', 'a', 'difficile')).toEqual({ best: 3720, won: false });
  expect(current.of('flipper', 'b', 'moyen')).toEqual({ best: 100000, won: false });
  expect(current.of('serpent', 'a', 'facile')).toEqual({ best: 9, won: false });
  current.put('flipper', 'c', 'facile', { best: 4100, won: false });
  expect(JSON.parse(entries.get(STORAGE_KEY)!).version).toBe(2);
  const reloaded = createResults(() => storage);
  expect(reloaded.of('flipper', 'a', 'facile')).toEqual({ best: 78200, won: true });
  expect(reloaded.of('flipper', 'a', 'difficile')).toEqual({ best: 3720, won: false });
  expect(reloaded.of('flipper', 'b', 'moyen')).toEqual({ best: 100000, won: false });
  expect(reloaded.of('flipper', 'c', 'facile')).toEqual({ best: 4100, won: false });
  expect(reloaded.of('serpent', 'a', 'facile')).toEqual({ best: 9, won: false });
});

it('converts version 1 flipper scores for the visit when writing is refused', () => {
  const { storage } = createStorage('{"version":1,"results":{"flipper":{"a/facile":{"best":782,"won":true}}}}');
  const readOnly = { ...storage, setItem: () => { throw new Error('full'); } } as Storage;
  const store = createResults(() => readOnly);
  expect(store.of('flipper', 'a', 'facile')).toEqual({ best: 78200, won: true });
  store.put('flipper', 'a', 'difficile', { best: 3720, won: false });
  expect(store.of('flipper', 'a', 'facile')).toEqual({ best: 78200, won: true });
  expect(store.of('flipper', 'a', 'difficile')).toEqual({ best: 3720, won: false });
});

it('keeps the best of the retired difficulties and the highest stars per Flipper table', () => {
  const { storage } = createStorage('{"version":1,"results":{"flipper":{"a/facile":{"best":1000,"won":false},"a/moyen":{"best":30,"won":true}}}}');
  const store = createResults(() => storage);
  expect(store.of('flipper', 'a', '')).toEqual({ best: 100_000, won: true, stars: 2 });
  store.put('flipper', 'a', '', { best: 70_000, won: false, stars: 3 });
  store.put('flipper', 'a', '', { best: 125_000, won: false });
  expect(createResults(() => storage).of('flipper', 'a', '')).toEqual({ best: 125_000, won: true, stars: 3 });
  expect(store.of('flipper', 'b', '')).toBeUndefined();
});

it('records the stars while the story is still playing, even if the round is abandoned', () => {
  const { storage } = createStorage();
  const store = createResults(() => storage);
  const meta = {
    id: 'flipper', parts: { option: 'table', levels: false },
    options: [{ id: 'table', label: 'Table', default: 'a', choices: [{ value: 'a', label: 'A' }] }],
  } as GameMeta;
  const stars = signal(0);
  const score = signal(0);
  const game = { stars, score } as GameInstance;
  const state = signal<SessionState>({ phase: 'playing', game });
  const stop = followResults({ state, options: () => ({ table: 'a' }) }, meta, store);
  expect(store.of('flipper', 'a', '')).toBeUndefined();
  score.value = 40_000;
  stars.value = 1;
  expect(store.of('flipper', 'a', '')).toEqual({ best: 40_000, won: false, stars: 1 });
  state.value = { phase: 'paused', game };
  score.value = 50_000;
  state.value = { phase: 'playing', game };
  state.value = { phase: 'idle' };
  expect(createResults(() => storage).of('flipper', 'a', '')).toEqual({ best: 40_000, won: false, stars: 1 });
  stop();
});

it.each([
  { endless: true, limit: 'Time limit' },
  { endless: true, limit: { message: 'Time limit', atRest: true } as const },
  { endless: false, limit: 'Time limit' },
])('records scores from a policy stop only for endless rounds ($endless, $limit)', ({ endless, limit }) => {
  const { storage } = createStorage();
  const store = createResults(() => storage);
  const meta: GameMeta = {
    id: 'test', title: 'Test', summary: '', learning: '', rules: [], players: 1, view: { width: 10, height: 10 }, endless,
    parts: { option: 'table', levels: false },
    options: [{ id: 'table', label: 'Table', default: 'a', choices: [{ value: 'a', label: 'A' }] }],
  };
  const score = signal(100);
  const stars = signal(0);
  const events: RoundEvent[] = [];
  let checkingForLateOutcome = false;
  const session = createSession({
    meta,
    create: () => ({
      status: signal(''), score, stars, outcome: signal(null), atRest: () => true,
      input() {},
      update() {
        if (!checkingForLateOutcome) return;
        score.value = 500;
        stars.value = 3;
      },
      render() {}, dispose() {},
    }),
  }, {
    seed: () => 1,
    policy: {
      refusal: () => null,
      spend: () => {
        checkingForLateOutcome = endless && typeof limit === 'string';
        return limit;
      },
      record: (event) => events.push(event),
    },
  });
  const stop = followResults(session, meta, store);
  session.start({});
  stars.value = 2;
  score.value = 350;
  expect(store.of(meta.id, 'a', '')).toEqual({ best: 100, stars: 2, won: false });
  for (let i = 0; i < 8 && session.state.peek().phase === 'playing'; i++) session.tick(0.25);
  expect(session.state.peek()).toMatchObject({ phase: 'stopped', score: 350 });
  expect(events.at(-1)).toMatchObject({ type: 'round-end', outcome: null });
  expect(createResults(() => storage).of(meta.id, 'a', '')).toEqual({ best: endless ? 350 : 100, stars: 2, won: false });
  stop();
});

it('v0.2.173 reads table-only keys with stars and preserves the rest on write', () => {
  const flipper = { 'a/': { best: 80_000, won: true, stars: 3 }, 'a/moyen': { best: 50_000, won: true } };
  const other = { 'mountain/1': { best: 200, won: false } };
  const before = JSON.stringify({ version: 2, results: { flipper, other } });
  const { entries, storage } = createStorage(before);
  expect(parseOldResults(before)).toEqual({
    flipper: { 'a/': { best: 80_000, won: true }, 'a/moyen': flipper['a/moyen'] }, other,
  });
  createResults(() => storage); // moves the stars written by the unreleased version
  const starText = entries.get(STARS_KEY);
  expect(starText).toBeDefined();
  const old = createOldResults(() => storage);
  expect(old.of('flipper', 'a', '')).toEqual({ best: 80_000, won: true });
  old.put('flipper', 'a', 'difficile', { best: 100_000, won: false });
  expect(entries.get(STARS_KEY)).toBe(starText);
  expect(parseOldResults(entries.get(STORAGE_KEY)!)).toMatchObject({ other, flipper: { 'a/': { best: 80_000, won: true } } });
  const next = createResults(() => storage);
  expect(next.of('flipper', 'a', '')).toEqual({ best: 100_000, won: true, stars: 3 });
});

it.each(['{', 'null', '{"version":"bad"}'])('repairs result-stars on the next star (%s)', damaged => {
  const { storage } = createStorage();
  storage.setItem(STARS_KEY, damaged);
  const won = { best: 100, won: true, stars: 2 };
  createResults(() => storage).put('flipper', 'a', '', won);
  expect(JSON.parse(storage.getItem(STARS_KEY)!).profiles.default.results.flipper['a/']).toEqual(won);
  createOldResults(() => storage).put('flipper', 'b', '', { best: 200, won: false });
  expect(createResults(() => storage).of('flipper', 'a', '')).toEqual(won);
});

it('keeps readable stars and other profiles when part of the star entry is damaged', () => {
  const { storage } = createStorage();
  const won = { best: 100, won: true, stars: 2 };
  const guest = { results: { flipper: { 'a/': won } } };
  storage.setItem(STARS_KEY, JSON.stringify({
    profiles: { guest, default: { results: { flipper: { 'a/': won, 'b/': null }, broken: null } } },
  }));
  createResults(() => storage).put('flipper', 'c', '', { best: 200, won: true, stars: 1 });
  expect(createResults(() => storage).of('flipper', 'a', '')).toEqual(won);
  expect(JSON.parse(storage.getItem(STARS_KEY)!).profiles.guest).toEqual(guest);
});

it('preserves a higher version of result-stars byte for byte', () => {
  const { storage } = createStorage();
  const future = '{"version":3,"profiles":"future data"}';
  storage.setItem(STARS_KEY, future);
  const won = { best: 100, won: true, stars: 2 };
  createResults(() => storage).put('flipper', 'a', '', won);
  expect(storage.getItem(STARS_KEY)).toBe(future);
  expect(createResults(() => storage).of('flipper', 'a', '')).toEqual(won);
});
