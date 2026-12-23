import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { movesOf, sameCube, scramble, SOLVED, turnedBy, written } from './rules';
import { createStore, STORAGE_KEY } from './store';

function memory(text?: string) {
  const data = new Map<string, string>(text === undefined ? [] : [[STORAGE_KEY, text]]);
  return { data, storage: () => ({ getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) }) as unknown as Storage };
}
const cube = turnedBy(SOLVED, scramble(createRandom(8), 25));

describe('what stays on the device', () => {
  it('gives the cube back as it was left, with its clock and the turns that can be taken back', () => {
    const { storage } = memory();
    const history = movesOf('R U2 F\' y');
    createStore(storage).save('moyen', { cube, time: 12.5, turns: 3, helps: 1, history });
    const saved = createStore(storage).saved('moyen')!;
    expect(sameCube(saved.cube, cube)).toBe(true);
    expect(saved).toMatchObject({ time: 12.5, turns: 3, helps: 1, history });
    expect(createStore(storage).saved('facile')).toBeNull();
    createStore(storage).save('moyen', null);
    expect(createStore(storage).saved('moyen')).toBeNull();
  });

  it('gives back no cube that is damaged, solved, or that nobody could solve', () => {
    const swapped = [...written(SOLVED)];
    [swapped[7], swapped[19]] = [swapped[19], swapped[7]];
    for (const text of [written(cube).slice(2), written(SOLVED), swapped.join(''), 4, null]) {
      const { storage } = memory(JSON.stringify({ version: 1, saved: { facile: { cube: text, time: 3, turns: 2 } } }));
      expect(createStore(storage).saved('facile')).toBeNull();
    }
    for (const text of ['{', '[]', '7', JSON.stringify({ version: 1, saved: 3, best: [], lessons: {} })]) {
      const store = createStore(memory(text).storage);
      expect([store.saved('facile'), store.best('facile'), store.lessons()]).toEqual([null, null, []]);
    }
  });

  it('keeps the best time and the fewest turns, each on its own, and one day of the daily cube', () => {
    const { data, storage } = memory();
    const store = createStore(storage);
    expect(store.beat('facile', { time: 30, turns: 10 })).toBeNull();
    expect(store.beat('facile', { time: 20, turns: 14 })).toEqual({ time: 30, turns: 10 });
    expect(store.best('facile')).toEqual({ time: 20, turns: 10 });
    store.beat('daily-2026-12-22', { time: 60, turns: 80 });
    store.beat('daily-2026-12-23', { time: 70, turns: 90 });
    expect(Object.keys(JSON.parse(data.get(STORAGE_KEY)!).best)).toEqual(['facile', 'daily-2026-12-23']);
    store.learn('cross');
    store.learn('cross');
    expect(store.lessons()).toEqual(['cross']);
  });

  it('never writes over what a later release has kept, and plays without a storage', () => {
    const later = JSON.stringify({ version: 2, saved: {}, more: true });
    const { data, storage } = memory(later);
    createStore(storage).learn('cross');
    expect(data.get(STORAGE_KEY)).toBe(later);
    const none = createStore(() => { throw new Error('refused'); });
    none.save('facile', { cube, time: 1, turns: 1, helps: 0, history: [] });
    expect(none.saved('facile')).toBeNull();
  });
});
