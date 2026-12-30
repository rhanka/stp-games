/**
 * What the player has opened: one versioned entry on this device, no network. Losing the storage breaks nothing: the three
 * first heroes and four worlds are always there, and the rest opens again by playing.
 *
 * The first version had its own entry. It is still read, and never written nor erased by a round: a tab or a device that comes back
 * to the former game finds its heroes, and what is gathered there is not lost here. A spare copy of the last good state
 * takes over when the entry is damaged.
 *
 * A device can also come back from a later game to this one. What this one does not know in the entry, such as another world, its
 * record or a mission, is written again as it was found.
 */
import { profileKey, profileStore, type StorageEntries } from '../../core/storage';
import { type Feats, noFeats } from './feats';
import { HERO_IDS, type HeroId, UNLOCKS } from './heroes';
import { advanceMissions, change, FIRST_MISSIONS, type Mission, missionOf, MISSIONS, type MissionState, renew, SHOWN } from './missions';
import { HAT_IDS, type HatId, PATH, PRINTS, printsOf, type Reward, type RewardType, stepOf, THING_IDS, type ThingId, TRAIL_IDS, type TrailId } from './path';
import { WORLD_IDS, type WorldId } from './worlds/ids';

export const FIRST_KEY = profileKey('petit-saut');
export const STORAGE_KEY = profileKey('petit-saut.2');
export const SPARE_KEY = profileKey('petit-saut.2.spare');
const VERSION = 2;
/** A visit shorter than this many seconds leaves no trace: the picture of the catalogue is a short round too. */
export const TRACE_TIME = 3;

export interface Progress {
  readonly hero: HeroId;
  readonly hat: HatId | null;
  readonly trail: TrailId | null;
  /** What was opened by playing. It stays open if a goal or the path changes one day. */
  readonly opened: readonly HeroId[];
  readonly hats: readonly HatId[];
  readonly trails: readonly TrailId[];
  readonly things: readonly ThingId[];
  readonly worlds: readonly WorldId[];
  readonly lanterns: number;
  /** Footprints on the path. */
  readonly prints: number;
  /** Furthest row in each world. */
  readonly best: Readonly<Record<WorldId, number>>;
  readonly missions: MissionState;
  /** Most things sent flying in one round as a giant. */
  readonly tossed: number;
}

const forWorlds = (value: (id: WorldId) => number) => Object.fromEntries(WORLD_IDS.map((id) => [id, value(id)])) as Record<WorldId, number>;

const NOTHING: Progress = {
  hero: 'herisson', hat: null, trail: null, opened: [], hats: [], trails: [], things: [], worlds: [], lanterns: 0, prints: 0, best: forWorlds(() => 0),
  missions: FIRST_MISSIONS, tossed: 0,
};

const count = (value: unknown): number => (typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : 0);
const record = (value: unknown): Record<string, unknown> => (typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {});
const known = <T extends string>(ids: readonly T[], value: unknown): T[] => (Array.isArray(value) ? ids.filter((id) => value.includes(id)) : []);
const one = <T extends string>(ids: readonly T[], value: unknown): T | null => ids.find((id) => id === value) ?? null;

/** The entry as an object, or null when it is missing, damaged or of another version. */
function readEntry(text: string | null, version: number): Record<string, unknown> | null {
  try {
    const data = record(JSON.parse(text ?? 'null'));
    return data.version === version ? data : null;
  } catch {
    return null;
  }
}

function readMissions(value: unknown): MissionState {
  const { active, counts, done, last } = record(value);
  const ids = MISSIONS.map(({ id }) => id);
  const kept = Array.isArray(active) ? [...new Set(active)].filter((id): id is string => ids.includes(id)).slice(0, SHOWN) : [];
  for (const id of ids) if (kept.length < SHOWN && !kept.includes(id)) kept.push(id);
  const place = count(last);
  const reached = ids.map((id) => [id, count(record(counts)[id])] as const);
  return {
    // One that is not shown keeps its count: it was left there by a game that had other missions.
    active: kept, counts: Object.fromEntries(reached.filter(([id, value]) => value > 0 || kept.includes(id))), done: count(done),
    last: place > 0 && place < MISSIONS.length ? place : FIRST_MISSIONS.last,
  };
}

/** Everything that the path has already given. */
function withPath(progress: Progress): Progress {
  const has = <T extends string>(ids: readonly T[], type: RewardType, before: readonly T[]) =>
    ids.filter((id) => {
      const step = stepOf(type, id);
      return before.includes(id) || (step >= 0 && PATH[step].at <= progress.prints);
    });
  return {
    ...progress,
    opened: HERO_IDS.filter((id) => UNLOCKS[id].by !== 'given' && isOpen(progress, id)),
    hats: has(HAT_IDS, 'hat', progress.hats),
    trails: has(TRAIL_IDS, 'trail', progress.trails),
    things: has(THING_IDS, 'thing', progress.things),
    worlds: has(WORLD_IDS, 'world', progress.worlds),
  };
}

/** What one wears must be open: an entry written by hand opens nothing. */
function dressed(progress: Progress, hero: unknown, hat: unknown, trail: unknown): Progress {
  const chosen = one(HERO_IDS, hero);
  const cap = one(HAT_IDS, hat);
  const wake = one(TRAIL_IDS, trail);
  return {
    ...progress,
    hero: chosen && isOpen(progress, chosen) ? chosen : 'herisson',
    hat: cap && progress.hats.includes(cap) ? cap : null,
    trail: wake && progress.trails.includes(wake) ? wake : null,
  };
}

/** The entry of the first version. What was done then counts on the path too. */
export function migrate(text: string | null): Progress | null {
  const data = readEntry(text, 1);
  if (!data) return null;
  const rows = record(data.best);
  const best = forWorlds((id) => count(rows[id]));
  const lanterns = count(data.lanterns);
  const prints = WORLD_IDS.reduce((total, id) => total + printsOf(best[id], 0), lanterns * PRINTS.lantern);
  return dressed(withPath({ ...NOTHING, opened: known(HERO_IDS, data.opened), lanterns, best, prints }), data.hero, null, null);
}

/** Reads each field on its own: a damaged one counts as missing. Null when nothing can be read. */
export function parseProgress(text: string | null): Progress | null {
  const data = readEntry(text, VERSION);
  if (!data) return null;
  const rows = record(data.best);
  const progress = withPath({
    ...NOTHING,
    opened: known(HERO_IDS, data.opened), hats: known(HAT_IDS, data.hats), trails: known(TRAIL_IDS, data.trails), things: known(THING_IDS, data.things),
    worlds: known(WORLD_IDS, data.worlds), lanterns: count(data.lanterns), prints: count(data.prints), best: forWorlds((id) => count(rows[id])),
    missions: readMissions(data.missions), tossed: count(data.tossed),
  });
  return dressed(progress, data.hero, data.hat, data.trail);
}

const strangers = (value: unknown, ids: readonly string[]): string[] =>
  Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string' && !ids.includes(id)) : [];

/** The text of the entry: `next`, and all that a later game had written in `former`. */
function entryOf(next: Progress, former: Record<string, unknown> | null): string {
  if (!former) return JSON.stringify({ version: VERSION, ...next });
  const { counts } = record(former.missions);
  const others = Object.entries(record(counts)).filter(([id]) => !missionOf(id));
  return JSON.stringify({
    ...former, version: VERSION, ...next,
    opened: [...next.opened, ...strangers(former.opened, HERO_IDS)], hats: [...next.hats, ...strangers(former.hats, HAT_IDS)],
    trails: [...next.trails, ...strangers(former.trails, TRAIL_IDS)], things: [...next.things, ...strangers(former.things, THING_IDS)],
    worlds: [...next.worlds, ...strangers(former.worlds, WORLD_IDS)], best: { ...record(former.best), ...next.best },
    missions: { ...record(former.missions), ...next.missions, counts: { ...Object.fromEntries(others), ...next.missions.counts } },
  });
}

const union = <T extends string>(ids: readonly T[], a: readonly T[], b: readonly T[]) => ids.filter((id) => a.includes(id) || b.includes(id));

/** Both together: the most of each number, and all that is open on either side. The clothes and the missions are those of `a`. */
export const merge = (a: Progress, b: Progress): Progress => withPath({
  hero: a.hero, hat: a.hat, trail: a.trail, missions: a.missions,
  opened: union(HERO_IDS, a.opened, b.opened), hats: union(HAT_IDS, a.hats, b.hats), trails: union(TRAIL_IDS, a.trails, b.trails),
  things: union(THING_IDS, a.things, b.things), worlds: union(WORLD_IDS, a.worlds, b.worlds),
  lanterns: Math.max(a.lanterns, b.lanterns), prints: Math.max(a.prints, b.prints), tossed: Math.max(a.tossed, b.tossed), best: forWorlds((id) => Math.max(a.best[id], b.best[id])),
});

/** How far the player is from opening a hero by its own goal. The path opens it too. */
export function advanceOf({ lanterns, best }: Progress, id: HeroId): { done: number; goal: number } {
  const unlock = UNLOCKS[id];
  if (unlock.by === 'given') return { done: 1, goal: 1 };
  const done = unlock.by === 'lanterns' ? lanterns : unlock.world ? best[unlock.world] : Math.max(...Object.values(best));
  return { done: Math.min(done, unlock.goal), goal: unlock.goal };
}

export function isOpen(progress: Progress, id: HeroId): boolean {
  const { done, goal } = advanceOf(progress, id);
  const step = stepOf('hero', id);
  return done >= goal || progress.opened.includes(id) || (step >= 0 && PATH[step].at <= progress.prints);
}

/** A world that is not on the path is open from the first day. */
export const isWorldOpen = ({ worlds }: Progress, id: WorldId): boolean => worlds.includes(id) || stepOf('world', id) < 0;

/** What an outing has brought since the last call. */
export interface Gain {
  world: WorldId;
  /** Furthest row of the outing. */
  row: number;
  lanterns: number;
  /** Footprints, missions aside. */
  prints?: number;
  /** All the feats of the outing, now and at the last call. */
  feats?: Feats;
  before?: Feats;
  /** Things sent flying in a round as a giant. */
  tossed?: number;
}

export interface News {
  rewards: Reward[];
  missions: Mission[];
}

export interface ProgressStore {
  readonly current: Progress;
  /** False until the player has seen the heroes, once per visit. */
  introduced: boolean;
  choose(hero: HeroId): void;
  wear(hat: HatId | null): void;
  follow(trail: TrailId | null): void;
  /** Changes one of the three missions for the next one of the list. */
  change(place: number): void;
  /** Gives new missions in the place of the finished ones: once an outing is over. */
  renew(): void;
  /** True when a mission would be finished by these feats: nothing is written. */
  finishes(world: WorldId, feats: Feats, before: Feats): boolean;
  add(gain: Gain): News;
  /** Reads the device again. */
  reload(): void;
  /** Removes everything from the device. */
  erase(): void;
}

const NONE = noFeats();
const LISTS = { hero: 'opened', hat: 'hats', trail: 'trails', thing: 'things', world: 'worlds' } as const;

/** `storage` is a function because reading `localStorage` can throw. Without it, what is opened lasts for the visit. */
export function createProgress(storage: () => StorageEntries): ProgressStore {
  const attempt = <T>(use: (storage: StorageEntries) => T): T | null => {
    try {
      return use(storage());
    } catch {
      return null;
    }
  };
  /** Not in a world that is still closed. */
  const canPlay = ({ world }: Mission) => !world || isWorldOpen(current, world);
  const load = (key: string) => attempt((store) => store.getItem(key));
  const read = (): Progress => {
    const first = migrate(load(FIRST_KEY));
    const now = parseProgress(load(STORAGE_KEY)) ?? parseProgress(load(SPARE_KEY));
    return now && first ? merge(now, first) : now ?? first ?? NOTHING;
  };
  let current = read();
  const write = (next: Progress) => {
    current = next;
    const former = load(STORAGE_KEY);
    const data = readEntry(former, VERSION);
    const text = entryOf(next, data ?? readEntry(load(SPARE_KEY), VERSION));
    // Only a state that can be read again becomes the spare copy.
    if (data) attempt((store) => store.setItem(SPARE_KEY, former!));
    attempt((store) => store.setItem(STORAGE_KEY, text));
  };
  /** Another tab may have written since: nothing it gathered is lost. */
  const latest = (): Progress => merge(current, read());

  return {
    get current() {
      return current;
    },
    introduced: false,
    choose(hero) {
      if (hero !== current.hero && isOpen(current, hero)) write({ ...latest(), hero });
    },
    wear(hat) {
      if (hat !== current.hat && (hat === null || current.hats.includes(hat))) write({ ...latest(), hat });
    },
    follow(trail) {
      if (trail !== current.trail && (trail === null || current.trails.includes(trail))) write({ ...latest(), trail });
    },
    change(place) {
      write({ ...latest(), missions: change(current.missions, place, canPlay) });
    },
    renew() {
      const missions = renew(current.missions, canPlay);
      if (missions !== current.missions) write({ ...latest(), missions });
    },
    finishes: (world, feats, before) => advanceMissions(current.missions, world, feats, before).finished.length > 0,
    add({ world, row, lanterns, prints = printsOf(0, lanterns), feats = NONE, before = NONE, tossed = 0 }) {
      const { state: missions, finished } = advanceMissions(current.missions, world, feats, before);
      const moved = missions.active.some((id) => (missions.counts[id] ?? 0) !== (current.missions.counts[id] ?? 0));
      if (lanterns <= 0 && prints <= 0 && row <= current.best[world] && tossed <= current.tossed && !moved) return { rewards: [], missions: [] };
      const from = latest();
      const to = withPath({
        ...from,
        missions, lanterns: from.lanterns + lanterns, prints: from.prints + prints + finished.length * PRINTS.mission,
        best: { ...from.best, [world]: Math.max(from.best[world], row) }, tossed: Math.max(from.tossed, tossed),
      });
      write(to);
      const fresh = (type: RewardType) => (to[LISTS[type]] as readonly string[])
        .filter((id) => !(from[LISTS[type]] as readonly string[]).includes(id) && !(type === 'hero' && isOpen(from, id as HeroId)))
        .map((id) => ({ type, id }) as Reward);
      return { rewards: (['hero', 'hat', 'trail', 'thing', 'world'] as const).flatMap(fresh), missions: finished };
    },
    reload() {
      current = read();
    },
    erase() {
      current = NOTHING;
      this.introduced = false;
      for (const key of [FIRST_KEY, STORAGE_KEY, SPARE_KEY]) attempt((store) => store.removeItem(key));
    },
  };
}

export const progress = createProgress(profileStore);
