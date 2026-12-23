import { describe, expect, it } from 'vitest';
import { HERO_IDS, UNLOCKS } from './heroes';
import { advanceOf, createProgress, isOpen, parseProgress, STORAGE_KEY } from './progress';

/** A device storage. Several stores on the same one stand for several tabs. */
function createDevice(initial?: string) {
  const entries = new Map<string, string>(initial === undefined ? [] : [[STORAGE_KEY, initial]]);
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
    removeItem: (key: string) => void entries.delete(key),
  } as Storage;
  return { entries, storage: () => storage };
}
const open = (store: ReturnType<typeof createProgress>) => HERO_IDS.filter((id) => isOpen(store.current, id));

describe('progress', () => {
  it('gives three heroes, and opens the others by playing only', () => {
    expect(HERO_IDS.length).toBeGreaterThanOrEqual(8);
    const store = createProgress(createDevice().storage);
    expect(open(store)).toEqual(['herisson', 'lapin', 'tortue']);
    expect(store.add('jardin', 24, 3)).toEqual([]);
    expect(advanceOf(store.current, 'girafe')).toEqual({ done: 24, goal: 25 });
    expect(store.add('jardin', 25, 0)).toEqual(['girafe']);
    expect(store.add('jardin', 25, 12)).toEqual(['cactus']);
    // A goal in one world is reached in that world.
    expect(store.add('jardin', 49, 0)).toEqual([]);
    expect(store.add('port', 20, 0)).toEqual(['pieuvre']);
    expect(store.add('village', 50, 0)).toEqual(['flamant', 'bonhomme']);
    expect(open(store)).toEqual([...HERO_IDS]);
    for (const { by } of Object.values(UNLOCKS)) expect(['given', 'row', 'lanterns']).toContain(by);
  });

  it('stays on the device, with the chosen hero and the best rows', () => {
    const { storage } = createDevice();
    const first = createProgress(storage);
    first.choose('girafe');
    expect(first.current.hero).toBe('herisson');
    first.add('jardin', 30, 2);
    first.choose('girafe');
    const second = createProgress(storage);
    expect(second.current).toEqual(first.current);
    expect(second.current).toMatchObject({ hero: 'girafe', lanterns: 2, best: { jardin: 30 } });
    second.add('jardin', 12, 1);
    expect(second.current).toMatchObject({ lanterns: 3, best: { jardin: 30 } });
  });

  it('loses nothing that another tab has gathered', () => {
    const { storage } = createDevice();
    const [one, two] = [createProgress(storage), createProgress(storage)];
    one.add('jardin', 26, 4);
    two.add('jardin', 5, 1);
    expect(two.current).toMatchObject({ opened: ['girafe'], lanterns: 5, best: { jardin: 26 } });
  });

  it('works without a storage, and with a damaged one', () => {
    const blind = createProgress(() => {
      throw new Error('No storage');
    });
    expect(blind.add('jardin', 25, 0)).toEqual(['girafe']);
    blind.choose('girafe');
    expect(blind.current.hero).toBe('girafe');
    blind.erase();
    expect(blind.current.hero).toBe('herisson');
    for (const text of ['', '{', '[]', 'null', '{"version":9,"lanterns":50}', '{"version":1,"hero":"dragon","opened":7,"lanterns":-3,"best":"far"}']) {
      expect(parseProgress(text)).toEqual(parseProgress(null));
    }
    // A hero that is not open cannot be chosen by hand, and one that was opened stays so.
    expect(parseProgress('{"version":1,"hero":"cactus"}').hero).toBe('herisson');
    expect(parseProgress('{"version":1,"hero":"cactus","opened":["cactus"]}').hero).toBe('cactus');
  });
});
