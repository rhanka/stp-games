import { signal } from '@preact/signals';
import { expect, it, vi } from 'vitest';
import type { GameInstance, GameModule, Outcome } from '../core/contract';
import { createSession } from '../core/session';
import { tap } from '../core/testing';
import sand from '../games/bocaux-de-sable';
import { plan } from '../games/bocaux-de-sable/layout';
import chess from '../games/echecs';
import type { ChessGame } from '../games/echecs/game';
import { SQUARE, squarePosition } from '../games/echecs/layout';
import { squareFrom } from '../games/echecs/rules';
import bridges from '../games/ponts-et-ilots';
import { places, tray } from '../games/ponts-et-ilots/hand';
import { generateLevel } from '../games/ponts-et-ilots/generate';
import { read } from '../games/ponts-et-ilots/rules';
import { flatEye } from '../tiles/eye';
import { upright } from '../tiles/layout';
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

it('drops an obsolete alpine position while retaining classic progress and other games', () => {
  const ski = 'poudre-d-escampette';
  const classic = { position: 'classic position', options: { mode: 'descente' }, at: 5 };
  const legacy = { position: 'combe/1/{"s":1200}', options: { mode: 'combe' }, at: 10 };
  const past = { progress: 'classic progress', round: classic };
  const read = (position: typeof classic) => parseSaved(JSON.stringify({
    version: 1, games: { [ski]: { ...past, round: position }, un: { round: round('a') } },
  }));
  expect(read(classic)[ski]).toEqual(past);
  expect(read(legacy)).toEqual({ [ski]: { progress: past.progress }, un: { round: round('a') } });
});

it('works for the visit without a storage, and takes what another tab writes', () => {
  const store = createSaved(() => { throw new Error('refused'); });
  store.keepRound('un', round('a'));
  expect(store.of('un').round?.position).toBe('a');
  const storage = memory();
  const other = createSaved(() => storage);
  storage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, games: { un: { round: round('z') } } }));
  other.refresh();
  expect(other.of('un').round?.position).toBe('z');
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
  const storage = memory();
  const store = createSaved(() => storage);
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

const chessMoves = ['e2e4', 'e7e5', 'g1f3'].map(move => (game: GameInstance) => {
  for (const square of [move.slice(0, 2), move.slice(2)]) {
    const { x, y } = squarePosition(squareFrom(square), (game as ChessGame).bottom);
    tap(game, x + SQUARE / 2, y + SQUARE / 2);
  }
});

const map = read(generateLevel(61));
const islands = places(map, flatEye(upright, map.width, map.height, tray));
const cycleBridge = (game: GameInstance) => {
  for (const i of [map.edges[0].a, map.edges[0].b]) tap(game, islands[i].x, islands[i].y);
};

const jars = plan(upright, 5).spots;
const sandMoves = [[0, 3], [2, 3]].map(move => (game: GameInstance) => {
  for (const i of move) {
    const { x, y, width, height } = jars[i].area;
    tap(game, x + width / 2, y + height / 2);
  }
});

it.each<{ game: GameModule; options: Record<string, string>; moves: ((game: GameInstance) => void)[] }>([
  { game: chess, options: { mode: 'duo', plateau: 'fixe' }, moves: chessMoves },
  { game: bridges, options: { region: 'bay', niveau: '16' }, moves: [cycleBridge, cycleBridge, cycleBridge] },
  { game: sand, options: { chapitre: 'plage', niveau: '2' }, moves: sandMoves },
])('saves each move in $game.meta.id when the clock goes back by a minute', ({ game, options, moves }) => {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(120_000);
  const storage = memory();
  const session = createSession(game, { seed: () => 1 });
  const store = createSaved(() => storage);
  const stop = followSaved(session, game.meta.id, store);
  try {
    session.start({ ...options, vue: '2d' });
    const state = session.state.peek();
    if (state.phase !== 'playing') throw Error('Round did not start');
    let previous = state.game.saves?.peek();
    for (const [i, move] of moves.entries()) {
      const at = i ? 60_000 + i - 1 : 120_000;
      clock.mockReturnValue(at);
      session.act(() => move(state.game));
      session.tick(0.25);
      const position = state.game.saves?.peek();
      expect(position).toBeTruthy();
      expect(position).not.toBe(previous);
      expect(createSaved(() => storage).of(game.meta.id).round).toEqual({ position, options: session.options(), at });
      previous = position;
    }
  } finally {
    stop();
    session.stop();
    clock.mockRestore();
  }
});
