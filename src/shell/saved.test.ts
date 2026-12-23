import { signal } from '@preact/signals';
import { expect, it } from 'vitest';
import type { GameInstance, GameModule, Outcome } from '../core/contract';
import { createSession } from '../core/session';
import { createSaved, followSaved, parseSaved, STORAGE_KEY } from './saved';

const memory = () => {
  const values = new Map<string, string>();
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value) } as unknown as Storage;
};
const round = (position: string) => ({ position, options: { chrono: 'oui' }, at: 5 });

it('keeps the round and the progress of each game, for the next visit', () => {
  const storage = memory();
  const store = createSaved(() => storage);
  store.keepRound('un', round('a'));
  store.keepRound('deux', round('b'));
  store.keepProgress('un', 'best');
  const next = createSaved(() => storage);
  expect([next.of('un'), next.of('deux'), next.of('toString')]).toEqual([{ round: round('a'), progress: 'best' }, { round: round('b') }, {}]);
  next.forgetRound('un');
  expect(createSaved(() => storage).of('un')).toEqual({ progress: 'best' });
  next.erase('un');
  expect(createSaved(() => storage).of('un')).toEqual({});
  expect(createSaved(() => storage).of('deux')).toEqual({ round: round('b') });
});

it('leaves out what is damaged, and keeps the rest', () => {
  for (const text of [null, '', '{', '[]', '{"version":2,"games":{}}', '{"version":1,"games":[]}']) expect(parseSaved(text)).toEqual({});
  const games = { un: { round: { position: 3 }, progress: 'p' }, deux: { round: { position: 'x', options: { a: 1, b: 'c' }, at: 'now' }, progress: 'p'.repeat(2001) }, trois: null };
  expect(parseSaved(JSON.stringify({ version: 1, games }))).toEqual({ un: { progress: 'p' }, deux: { round: { position: 'x', options: { b: 'c' }, at: 0 } } });
});

it('works for the visit without a storage, and takes what another tab writes', () => {
  const store = createSaved(() => { throw new Error('refused'); });
  store.keepRound('un', round('a'));
  expect(store.of('un').round?.position).toBe('a');
  store.receive(JSON.stringify({ version: 1, games: { un: { round: round('z') } } }));
  expect(store.of('un').round?.position).toBe('z');
  expect(STORAGE_KEY).toBe('stp-games.saved');
});

function played(policy?: Parameters<typeof createSession>[1]) {
  const made: { prepared?: string; progress?: string }[] = [];
  const saves = signal('');
  const progress = signal('');
  const outcome = signal<Outcome | null>(null);
  const module: GameModule = {
    meta: { id: 'un', title: '', summary: '', learning: '', rules: [], players: 1, view: { width: 1, height: 1 } },
    create(ctx) {
      made.push({ prepared: ctx.prepared, progress: ctx.progress });
      saves.value = ctx.prepared ?? '';
      outcome.value = null;
      return { status: signal(''), score: signal(null), outcome, saves, progress, input() {}, update() {}, render() {}, dispose() {} } as GameInstance;
    },
  };
  const store = createSaved(memory);
  const session = createSession(module, { ...policy, progress: () => store.of('un').progress ?? '' });
  const stop = followSaved(session, 'un', store, () => 5);
  return { store, session, saves, progress, outcome, made, stop };
}

it('resumes a round that was left, from its latest position', () => {
  const { store, session, saves, made } = played();
  session.start({});
  expect(store.of('un')).toEqual({});
  session.act(() => { saves.value = 'one'; });
  session.act(() => { saves.value = 'two'; });
  session.stop();
  expect(store.of('un').round?.position).toBe('two');
  session.start({}, 'two');
  session.restart();
  expect(made.map(({ prepared }) => prepared)).toEqual([undefined, 'two', undefined]);
});

it('has nothing to resume after an end, and keeps the progress', () => {
  const { store, session, saves, progress, outcome, made } = played();
  session.start({});
  session.act(() => { saves.value = 'one'; });
  session.act(() => {
    progress.value = 'best';
    outcome.value = { result: 'won', message: '' };
  });
  expect(session.state.value.phase).toBe('ended');
  expect(store.of('un')).toEqual({ progress: 'best' });
  session.start({});
  expect(made.at(-1)?.progress).toBe('best');
});

it('runs a control of the panel during the round only', () => {
  const { session } = played();
  let runs = 0;
  const run = () => void runs++;
  session.act(run);
  session.start({});
  session.act(run);
  session.pause();
  session.act(run);
  session.resume();
  session.act(run);
  expect(runs).toBe(2);
});
