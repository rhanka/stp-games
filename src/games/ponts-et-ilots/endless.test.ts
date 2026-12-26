import { signal } from '@preact/signals';
import { expect, it } from 'vitest';
import { resolveOptions } from '../../core/options';
import { advance, createTestContext, tap } from '../../core/testing';
import { createLearningStore } from '../../shell/learning/store';
import { createStorage } from '../../shell/learning/testStorage';
import { combineRules } from '../../shell/roundPolicy';
import { flatEye } from '../../tiles/eye';
import { upright } from '../../tiles/layout';
import { generateLevel } from './generate';
import { places, tray } from './hand';
import game from './index';
import bay from './parts/bay';
import { readEndless, readProgress } from './round';
import { cycle, read } from './rules';
import { solutions, solve } from './solver';
import { texts } from './texts';

function winRound(round: ReturnType<typeof game.create>, chart: string) {
  const map = read(chart);
  const proof = solve(map);
  expect(proof.done).toBe(true);
  const at = places(map, flatEye(upright, map.width, map.height, tray));
  let values = map.edges.map(() => 0);
  for (const [e, target] of proof.low.entries()) {
    const { a, b } = map.edges[e];
    while (values[e] < target) {
      tap(round, at[a].x, at[a].y);
      tap(round, at[b].x, at[b].y);
      const next = cycle(map, values, a, b);
      if (typeof next === 'string') throw Error(next);
      values = next;
    }
  }
  advance(round, 10);
}

it('generates deterministic, uniquely solvable levels past 60', () => {
  const first61 = generateLevel(61);
  const again61 = generateLevel(61);
  const level62 = generateLevel(62);
  expect(again61).toBe(first61);
  expect(level62).not.toBe(first61);
  for (const chart of [first61, level62, generateLevel(65)]) {
    const map = read(chart);
    expect(solve(map).done).toBe(true);
    expect(solutions(map)).toBe(1);
  }
});

it('keeps options past 15 valid only as clean positive integers', () => {
  expect(resolveOptions(game.meta, { region: 'bay', niveau: '16' }).niveau).toBe('16');
  expect(resolveOptions(game.meta, { region: 'bay', niveau: '42' }).niveau).toBe('42');
  for (const bad of ['0', '-1', '016', 'abc', '1e3']) {
    expect(resolveOptions(game.meta, { region: 'bay', niveau: bad }).niveau).toBe('1');
  }
});

it('still earns educational minutes after a single level, including past the fixed levels', () => {
  const { storage } = createStorage();
  const store = createLearningStore(() => storage);
  store.set({ on: true });
  const options = signal(resolveOptions(game.meta, { region: 'bay', niveau: '15' }));
  const { policy, minutes } = combineRules(store, game.meta, options);
  const gameId = game.meta.id;
  for (const niveau of ['15', '16']) {
    options.value = { ...options.value, niveau };
    policy.record({ type: 'round-start', gameId, startedAt: 0 });
    policy.record({
      type: 'round-end', gameId, startedAt: 0, endedAt: 31_000, activeSeconds: 31, actedSeconds: 4,
      outcome: { result: 'won', message: '' },
    });
    expect(minutes.reward.value).toEqual({ kind: 'earned', minutes: 5 });
  }
  expect(store.state.value.balance).toBe(600);
});

it('resumes level 61 cleanly and keeps old 60-bit progress compatible', () => {
  const chart = generateLevel(61);
  const map = read(chart);
  const at = places(map, flatEye(upright, map.width, map.height, tray));
  const open = (options: Record<string, string>, progress = '', prepared?: string) =>
    game.create({ ...createTestContext({ meta: game.meta, options: { vue: '2d', ...options }, prepared }), part: bay, progress });

  const started = open({ region: 'bay', niveau: '16' });
  const { a, b } = map.edges.find((e) => solve(map).low[map.edges.indexOf(e)] > 0)!;
  tap(started, at[a].x, at[a].y);
  tap(started, at[b].x, at[b].y);
  const saved = started.saves!.value;
  expect(saved.startsWith(chart + '|')).toBe(true);

  const resumed = open({ region: 'bay', niveau: '16' }, '', saved);
  expect(resumed.saves!.value).toBe(saved);

  const oldFull = 'v1:' + '1'.repeat(60);
  expect(readProgress(oldFull)).toBe('1'.repeat(60));
  expect(readEndless(oldFull)).toBe(0);
  expect(game.wonRungs!(oldFull)).toHaveLength(60);
  expect(game.kept!(oldFull)).toBe(texts.kept(60));

  const round = open({ region: 'bay', niveau: '16' }, oldFull);
  winRound(round, chart);
  expect(round.outcome.value?.result).toBe('won');
  expect(round.progress!.value).toBe(oldFull + '+1');
  expect(readProgress(round.progress!.value)).toBe('1'.repeat(60));
  expect(readEndless(round.progress!.value)).toBe(1);
  expect(game.kept!(round.progress!.value)).toBe(texts.keptMore(61));
  expect(game.wonRungs!(round.progress!.value)).toContain('bay/16');

  const fixed = open({ region: 'bay', niveau: '1' }, 'v1:' + '0'.repeat(60) + '+1');
  winRound(fixed, bay[0]);
  expect(fixed.progress!.value).toBe('v1:' + '0'.repeat(45) + '1' + '0'.repeat(14) + '+1');

  const newer = 'v2:' + '0'.repeat(75);
  const keptNewer = open({ region: 'bay', niveau: '16' }, newer);
  winRound(keptNewer, chart);
  expect(keptNewer.progress!.value).toBe(newer);
});
