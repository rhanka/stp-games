/**
 * The game came out in six small steps, and each one added something to the entry on the device. A device can go up from any of
 * them to this game, and come back to it from a later one: nothing of the entry may be lost on the way. This file is the same at
 * each step: the forms that come before are read, those that come after are kept as they are.
 */
import { expect, it } from 'vitest';
import { createProgress, SPARE_KEY, STORAGE_KEY } from './progress';

interface Entry {
  worlds: string[];
  best: Record<string, number>;
  missions: { active: string[]; counts: Record<string, number>; done: number; last: number };
  tossed?: number;
  lanterns: number;
  prints: number;
  [field: string]: unknown;
}

const START: Entry = {
  version: 2, hero: 'girafe', hat: 'paille', trail: 'petales', opened: ['girafe'], hats: ['paille'], trails: ['petales'], things: ['tapis', 'lampe'], worlds: [],
  lanterns: 21, prints: 70, best: { jardin: 48, village: 9, port: 12, vallee: 31 },
  missions: { active: ['rivieres', 'balade', 'rebonds'], counts: { rivieres: 2, balade: 1, rebonds: 4 }, done: 3, last: 2 },
};
/** What each step has added: a mission under way, and a world with its record or a number of its own. */
const STEPS: readonly { mission?: string; world?: string; tossed?: number }[] = [
  {}, { mission: 'ciel' }, { mission: 'geant', tossed: 37 }, { mission: 'demi-tours', world: 'marche' }, { mission: 'nuages', world: 'nuages' }, { mission: 'arrets', world: 'rails' },
];
const FORMS = STEPS.map((_, step): Entry => {
  const added = STEPS.slice(1, step + 1);
  const missions = added.map(({ mission }) => mission!);
  const active = [...START.missions.active, ...missions].slice(-3);
  const worlds = added.flatMap(({ world }) => world ?? []);
  const tossed = added.find((one) => one.tossed)?.tossed;
  return {
    ...START, worlds, best: { ...START.best, ...Object.fromEntries(worlds.map((id, i) => [id, 20 + i])) },
    missions: { ...START.missions, active, counts: Object.fromEntries(active.map((id, i) => [id, i + 1])) },
    ...(tossed ? { tossed } : {}),
  };
});

function createDevice(entry: Entry) {
  const entries = new Map([[STORAGE_KEY, JSON.stringify(entry)]]);
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
    removeItem: (key: string) => void entries.delete(key),
  } as Storage;
  return { entries, storage: () => storage, entry: () => JSON.parse(entries.get(STORAGE_KEY)!) as Entry };
}

/** Everything that was gathered in `before` is still in `after`. */
function expectKept(after: Entry, before: Entry, place: string): void {
  for (const list of ['opened', 'hats', 'trails', 'things', 'worlds']) expect(after[list], `${place}, ${list}`).toEqual(expect.arrayContaining(before[list] as string[]));
  for (const [id, row] of Object.entries(before.best)) expect(after.best[id], `${place}, record of ${id}`).toBeGreaterThanOrEqual(row);
  for (const [id, count] of Object.entries(before.missions.counts)) expect(after.missions.counts[id], `${place}, mission ${id}`).toBeGreaterThanOrEqual(count);
  expect(after.tossed ?? 0, `${place}, giant`).toBeGreaterThanOrEqual(before.tossed ?? 0);
  expect(after.missions.done, place).toBeGreaterThanOrEqual(before.missions.done);
  for (const field of ['hero', 'hat', 'trail']) expect(after[field], `${place}, ${field}`).toBe(before[field]);
}

it('goes up and down across the six forms of the entry and loses nothing', () => {
  FORMS.forEach((form, step) => {
    const place = `form ${step + 1}`;
    const { entries, storage, entry } = createDevice(form);
    // Every way to write: an outing, the clothes, then another visit.
    createProgress(storage).add({ world: 'port', row: 14, lanterns: 2, prints: 5 });
    expectKept(entry(), form, `${place}, after an outing`);
    expect(entry(), place).toMatchObject({ lanterns: 23, prints: 75 });
    expect(entry().best.port).toBe(14);
    const again = createProgress(storage);
    again.wear(null);
    again.wear('paille');
    expectKept(entry(), form, `${place}, after a change of clothes`);
    // The spare copy, one change behind, keeps it too when the entry is damaged.
    again.add({ world: 'jardin', row: 2, lanterns: 1, prints: 2 });
    entries.set(STORAGE_KEY, '{"version":2,"lant');
    createProgress(storage).add({ world: 'jardin', row: 3, lanterns: 1, prints: 2 });
    expectKept(entry(), form, `${place}, from the spare copy`);
    expect(entries.has(SPARE_KEY)).toBe(true);
  });
});
