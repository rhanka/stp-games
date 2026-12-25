import { describe, expect, it, vi } from 'vitest';
import { noFeats } from './feats';
import { HERO_IDS, UNLOCKS } from './heroes';
import { FIRST_MISSIONS, MISSIONS, SHOWN } from './missions';
import { HAT_IDS, PATH, printsOf, stepsDone, THING_IDS, TRAIL_IDS } from './path';
import { advanceOf, createProgress, FIRST_KEY, type Gain, isOpen, migrate, parseProgress, SPARE_KEY, STORAGE_KEY } from './progress';

/** A device storage. Several stores on the same one stand for several tabs. */
function createDevice(initial: Record<string, string> = {}) {
  const entries = new Map<string, string>(Object.entries(initial));
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
    removeItem: (key: string) => void entries.delete(key),
  } as Storage;
  return { entries, storage: () => storage };
}
type Store = ReturnType<typeof createProgress>;
const open = (store: Store) => HERO_IDS.filter((id) => isOpen(store.current, id));
/** Rows and lanterns alone, without a footprint: the goals of the heroes. */
const gain = (store: Store, world: Gain['world'], row: number, lanterns: number, more: Partial<Gain> = {}) =>
  store.add({ world, row, lanterns, prints: 0, ...more }).rewards.map(({ id }) => id);
const first = (data: object) => JSON.stringify({ version: 1, ...data });

describe('progress', () => {
  it('gives three heroes, and opens the others by playing only', () => {
    expect(HERO_IDS.length).toBeGreaterThanOrEqual(8);
    const store = createProgress(createDevice().storage);
    expect(open(store)).toEqual(['herisson', 'lapin', 'tortue']);
    expect(gain(store, 'jardin', 24, 3)).toEqual([]);
    expect(advanceOf(store.current, 'girafe')).toEqual({ done: 24, goal: 25 });
    expect(gain(store, 'jardin', 25, 0)).toEqual(['girafe']);
    expect(gain(store, 'jardin', 25, 12)).toEqual(['cactus']);
    // A goal in one world is reached in that world.
    expect(gain(store, 'jardin', 49, 0)).toEqual([]);
    expect(gain(store, 'port', 20, 0)).toEqual(['pieuvre']);
    expect(gain(store, 'village', 50, 0)).toEqual(['flamant', 'bonhomme']);
    expect(open(store)).toEqual([...HERO_IDS]);
    for (const { by } of Object.values(UNLOCKS)) expect(['given', 'row', 'lanterns']).toContain(by);
  });

  it('opens the steps of the path one after the other, the heroes too', () => {
    const store = createProgress(createDevice().storage);
    const news: string[] = [];
    while (stepsDone(store.current.prints) < PATH.length) news.push(...store.add({ world: 'jardin', row: 10, lanterns: 1, prints: 3 }).rewards.map(({ type, id }) => `${type} ${id}`));
    // The cactus comes earlier, by its own goal: it is told once.
    expect([...news].sort()).toEqual(PATH.map(({ reward }) => `${reward.type} ${reward.id}`).sort());
    expect(store.current).toMatchObject({ hats: [...HAT_IDS], trails: [...TRAIL_IDS], things: [...THING_IDS] });
    expect(open(store)).toEqual([...HERO_IDS]);
  });

  it('stays on the device, with what is worn and the best rows', () => {
    const { storage } = createDevice();
    const one = createProgress(storage);
    one.choose('girafe');
    one.wear('paille');
    expect(one.current).toMatchObject({ hero: 'herisson', hat: null });
    one.add({ world: 'jardin', row: 30, lanterns: 2, prints: PATH[3].at });
    one.choose('girafe');
    one.wear('paille');
    one.follow('petales');
    one.change(0);
    const two = createProgress(storage);
    expect(two.current).toEqual({ ...one.current, missions: { ...one.current.missions, counts: { elan: 0, balade: 0, rebonds: 0 } } });
    expect(two.current).toMatchObject({ hero: 'girafe', hat: 'paille', trail: 'petales', lanterns: 2, best: { jardin: 30 } });
    gain(two, 'jardin', 12, 1);
    expect(two.current).toMatchObject({ lanterns: 3, best: { jardin: 30 } });
    two.wear(null);
    two.follow(null);
    expect(createProgress(storage).current).toMatchObject({ hat: null, trail: null });
  });

  it('loses nothing that another tab has gathered', () => {
    const { storage } = createDevice();
    const [one, two] = [createProgress(storage), createProgress(storage)];
    one.add({ world: 'jardin', row: 26, lanterns: 4, prints: 10 });
    two.add({ world: 'jardin', row: 5, lanterns: 1, prints: 2 });
    expect(two.current).toMatchObject({ opened: ['girafe'], lanterns: 5, prints: 12, best: { jardin: 26 } });
  });

  it('counts a mission in the world it asks for, once, and gives the next ones after the outing', () => {
    const store = createProgress(createDevice().storage);
    const feats = { ...noFeats(), rivers: 3, springs: 4 };
    expect(store.finishes('jardin', feats, noFeats())).toBe(true);
    const { missions } = store.add({ world: 'jardin', row: 0, lanterns: 0, feats, before: noFeats() });
    expect(missions.map(({ id }) => id)).toEqual(['rivieres']);
    expect(store.current).toMatchObject({ prints: 10, missions: { done: 1, counts: { rivieres: 3, rebonds: 4 } } });
    // The same feats again bring nothing, and what adds up goes on.
    expect(store.add({ world: 'jardin', row: 0, lanterns: 0, feats, before: feats }).missions).toEqual([]);
    expect(store.finishes('port', { ...feats, springs: 6 }, feats)).toBe(true);
    store.renew();
    expect(store.current.missions.active).toEqual([MISSIONS[3].id, 'balade', 'rebonds']);
    expect(store.current.missions.counts).toEqual({ rebonds: 4, balade: 0 });
  });

  it('works without a storage', () => {
    const blind = createProgress(() => {
      throw new Error('No storage');
    });
    expect(gain(blind, 'jardin', 25, 0)).toEqual(['girafe']);
    blind.choose('girafe');
    expect(blind.current.hero).toBe('girafe');
    blind.erase();
    expect(blind.current.hero).toBe('herisson');
  });
});

describe('the progress of the first version', () => {
  const before = first({ hero: 'cactus', opened: ['girafe', 'cactus'], lanterns: 21, best: { jardin: 48, village: 0, port: 12, vallee: 7 } });

  it('is taken over with its heroes, its lanterns and its rows, which count on the path', () => {
    const { storage, entries } = createDevice({ [FIRST_KEY]: before });
    const store = createProgress(storage);
    const prints = printsOf(48, 21) + printsOf(12, 0);
    expect(store.current).toMatchObject({ hero: 'cactus', lanterns: 21, prints, best: { jardin: 48, port: 12, vallee: 7 }, missions: FIRST_MISSIONS });
    expect(open(store)).toEqual(expect.arrayContaining(['herisson', 'lapin', 'tortue', 'girafe', 'cactus']));
    expect(store.current.things.length + store.current.hats.length + store.current.trails.length).toBeGreaterThan(2);
    // The former entry stays as it was, for a device that goes back to the former game.
    gain(store, 'jardin', 50, 1);
    expect(entries.get(FIRST_KEY)).toBe(before);
    expect(createProgress(storage).current).toMatchObject({ lanterns: 22, best: { jardin: 50 } });
  });

  it('still brings what is gathered with the former game afterwards', () => {
    const { storage, entries } = createDevice({ [FIRST_KEY]: before });
    gain(createProgress(storage), 'jardin', 10, 1);
    entries.set(FIRST_KEY, first({ hero: 'lapin', opened: ['girafe', 'cactus', 'bonhomme'], lanterns: 30, best: { jardin: 48, village: 21 } }));
    const store = createProgress(storage);
    expect(open(store)).toContain('bonhomme');
    expect(store.current).toMatchObject({ hero: 'cactus', lanterns: 30, best: { village: 21, port: 12 } });
  });

  it('counts each damaged field as missing', () => {
    for (const text of [null, '', '{', '[]', 'null', '7', '{"version":9,"lanterns":50}']) expect(migrate(text), String(text)).toBeNull();
    const nothing = createProgress(createDevice().storage).current;
    expect(migrate(first({ hero: 'dragon', opened: 7, lanterns: -3, best: 'far' }))).toEqual(nothing);
    // A hero that is not open cannot be chosen by hand, and one that was opened stays so.
    expect(migrate(first({ hero: 'cactus' }))!.hero).toBe('herisson');
    expect(migrate(first({ hero: 'cactus', opened: ['cactus'] }))!.hero).toBe('cactus');
  });
});

describe('a device that goes back to 0.2.38, without High noon, then comes again', () => {
  /** The store of that version: neither the sixth world nor its mission. */
  const former = async () => {
    vi.resetModules();
    vi.doMock('./worlds/ids', async (original) => {
      const ids = await original<typeof import('./worlds/ids')>();
      return { ...ids, WORLD_IDS: ids.WORLD_IDS.filter((id) => id !== 'midi') };
    });
    const missions = await import('./missions');
    (missions.MISSIONS as unknown[]).splice(missions.MISSIONS.findIndex(({ id }) => id === 'soleil'), 1);
    const old = await import('./progress');
    vi.doUnmock('./worlds/ids');
    vi.resetModules();
    return old;
  };

  it('finds the best row of High noon and the count of its mission', async () => {
    const missions = { active: ['soleil', 'tapis', 'plongeurs'], counts: { soleil: 5, tapis: 3, plongeurs: 2 }, done: 9, last: 21 };
    const { entries, storage } = createDevice({ [STORAGE_KEY]: JSON.stringify({ version: 2, prints: 20, best: { jardin: 30, port: 12 }, missions }) });
    gain(createProgress(storage), 'midi', 33, 0);

    const old = (await former()).createProgress(storage);
    expect(old.current.best).not.toHaveProperty('midi');
    expect(old.current.missions.active).not.toContain('soleil');
    // It plays, and changes a mission: both write the whole entry.
    old.add({ world: 'jardin', row: 41, lanterns: 1 });
    old.change(2);
    expect(JSON.parse(entries.get(STORAGE_KEY)!)).toMatchObject({ best: { jardin: 41, midi: 33 }, missions: { counts: { soleil: 5 } } });

    const { current } = createProgress(storage);
    expect(current.best).toMatchObject({ jardin: 41, port: 12, midi: 33 });
    expect(current.missions.counts).toMatchObject({ soleil: 5, tapis: 3, plongeurs: 2 });
    expect(current.missions.done).toBe(9);
  });
});

describe('a damaged storage', () => {
  const filled = () => {
    const device = createDevice();
    const store = createProgress(device.storage);
    store.add({ world: 'vallee', row: 31, lanterns: 6, prints: PATH[5].at });
    store.wear('paille');
    return { ...device, last: store.current };
  };

  it.each(['', '{"version":2,"lant', 'null', '[1]', '{"version":3}'])('takes the spare copy when the entry reads %j', (text) => {
    const { storage, entries, last } = filled();
    entries.set(STORAGE_KEY, text);
    const store = createProgress(storage);
    // The spare copy is the state before the last change: here, only the hat.
    expect(store.current).toEqual({ ...last, hat: null });
    // The damaged entry never replaces the good copy.
    gain(store, 'jardin', 3, 1);
    expect(parseProgress(entries.get(SPARE_KEY)!)).toMatchObject({ lanterns: 6 });
    expect(createProgress(storage).current).toMatchObject({ lanterns: 7, best: { vallee: 31 } });
  });

  it('keeps what can be read of an entry', () => {
    const { last } = filled();
    const damaged = { version: 2, ...last, lanterns: 'many', missions: { active: ['glace', 'glace', 'unknown', 4], counts: { glace: -2 }, last: 99 }, hat: 'crown', trail: 'etoiles' };
    const read = parseProgress(JSON.stringify(damaged))!;
    expect(read).toMatchObject({ lanterns: 0, prints: last.prints, best: last.best, hats: last.hats, hat: null, trail: null });
    expect(new Set(read.missions.active).size).toBe(SHOWN);
    expect(read.missions.active[0]).toBe('glace');
    expect(read.missions.counts.glace).toBe(0);
    expect(read.missions.last).toBeLessThan(MISSIONS.length);
  });

  it('keeps open what the path has given, even if the path changes one day', () => {
    const read = parseProgress(JSON.stringify({ version: 2, hats: ['champignon'], things: ['lunette'], prints: 0 }))!;
    expect(read).toMatchObject({ hats: ['champignon'], things: ['lunette'] });
  });
});
