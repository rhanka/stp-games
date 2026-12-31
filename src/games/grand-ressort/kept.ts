/** What is kept: a round that was left, at its last lamp, and the best of each level. Read with care: what is damaged counts for nothing. */
import { type Level, type LevelData, readLevel, type State } from '../../platform';
import { CLASSIC_SLOTS, isSlotPublished, PILOT_ID, priorGearsCap, worldManifest } from './manifest';
import { LAST } from './part';
import { LEVELS } from './levels';
import { type Pace, PACES } from './toy';

export interface Round {
  /** Place of the level in the course. */
  readonly place: number;
  /** It is taken up at its own pace: its time counts among those of that pace. */
  readonly pace: Pace;
  /** Its last lamp among the marks of the level, -1 for the start, and all that is taken or lit. */
  readonly lamp: number;
  readonly taken: readonly boolean[];
  /** From 0 to 1. */
  readonly wound: number;
  /** Steps of the level, then of the round before it. */
  readonly steps: number;
  readonly before: number;
  /** Gears taken in the levels before it. */
  readonly got: number;
}

export type AdventureMode = 's' | 'r';
export type AdventurePhase = 'p' | 'e' | 'f';

export interface AdventureHeader {
  readonly world: number;
  readonly slot: number;
  readonly revision: number;
  readonly mode: AdventureMode;
  readonly start: number;
  readonly end: number;
  readonly pace: Pace;
  readonly phase: AdventurePhase;
  readonly lamp: number;
  readonly wound: number;
  readonly steps: number;
  readonly before: number;
  readonly got: number;
  readonly marksText: string;
  readonly trick: 0 | 1;
}

export interface AdventureRound extends Omit<AdventureHeader, 'marksText'> {
  readonly taken: readonly boolean[];
}

/** `1 horloge vif 4 87 1204 2310 21 0110`: its form, the level, the pace, its lamp, hundredths of the spring, steps, steps before, gears before, and one sign for each mark. */
export const writeRound = (id: string, { pace, lamp, wound, steps, before, got, taken }: Omit<Round, 'place'>): string =>
  ['1', id, pace, lamp, Math.round(wound * 100), steps, before, got, taken.map(Number).join('')].join(' ');

const LONGEST = 60 * 60 * 60 * 10;
const MAX_ADVENTURE_LENGTH = 512;
const CLASSIC_RE = /^1 ([a-z]+) ([a-z]+) (-1|\d{1,3}) (\d{1,3}) (\d{1,8}) (\d{1,8}) (\d{1,4}) ([01]+)$/;
const ADVENTURE_RE = /^2 ([1-8]) ([1-8]) ([1-9]\d{0,2}) ([sr]) ([1-8]) ([1-8]) (calme|normal|vif) ([pef]) (-1|0|[1-9]\d{0,2}) (0|[1-9]\d{0,2}) (0|[1-9]\d{0,7}) (0|[1-9]\d{0,7}) (0|[1-9]\d{0,3}) ([01]+) ([01])$/;

export function readRound(text: string, road: readonly LevelData[], levelOf: (data: LevelData) => Level): Round | null {
  const found = CLASSIC_RE.exec(text);
  if (!found) return null;
  const place = road.findIndex(({ id }) => id === found[1]);
  if (place < 0 || !Object.hasOwn(PACES, found[2])) return null;
  const [lamp, wound, steps, before, got] = found.slice(3, 8).map(Number);
  const taken = [...found[8]].map((sign) => sign === '1');
  const { marks } = levelOf(road[place]);
  const whole = taken.length === marks.length && (lamp === -1 || (marks[lamp]?.name === 'lamp' && taken[lamp])) && !marks.some(({ name }, i) => taken[i] && name !== 'lamp' && name !== 'piece');
  return whole && wound <= 100 && steps <= LONGEST && before <= LONGEST ? { place, pace: found[2] as Pace, lamp, taken, wound: wound / 100, steps, before, got } : null;
}

/** `2 w n rev mode start end pace phase lamp wound100 steps before got marks trick`, ASCII <= 512 chars. */
export function writeAdventureRound(round: AdventureRound): string {
  const wound100 = Math.max(0, Math.min(100, Math.round(round.wound * 100)));
  const steps = Math.max(0, Math.min(LONGEST, Math.round(round.steps)));
  const before = Math.max(0, Math.min(LONGEST, Math.round(round.before)));
  const got = Math.max(0, Math.min(9999, Math.round(round.got)));
  const trick = round.slot === 7 && round.trick ? 1 : 0;
  return [
    '2', round.world, round.slot, round.revision, round.mode, round.start, round.end,
    round.pace, round.phase, round.lamp, wound100, steps, before, got, round.taken.map(Number).join(''), trick,
  ].join(' ');
}

/** Validates an adventure position header against the immutable manifest before loading level marks. */
export function readAdventureHeader(text: string): AdventureHeader | null {
  if (!text || text.length > MAX_ADVENTURE_LENGTH) return null;
  const found = ADVENTURE_RE.exec(text);
  if (!found) return null;
  const [world, slot, revision] = found.slice(1, 4).map(Number);
  const mode = found[4] as AdventureMode;
  const [start, end] = found.slice(5, 7).map(Number);
  const pace = found[7] as Pace;
  const phase = found[8] as AdventurePhase;
  const [lamp, wound, steps, before, got] = found.slice(9, 14).map(Number);
  const marksText = found[14];
  const trick = Number(found[15]) as 0 | 1;
  const entry = worldManifest(world);
  if (!entry || revision !== entry.revision) return null;
  if (mode === 's' ? start !== slot || end !== slot : start > slot || slot > end) return null;
  for (let s = start; s <= end; s++) if (!isSlotPublished(entry.publishedMask, s)) return null;
  if (trick === 1 && slot !== 7) return null;
  if (wound > 100 || steps > LONGEST || before > LONGEST) return null;
  return {
    world, slot, revision, mode, start, end, pace, phase, lamp,
    wound: wound / 100, steps, before, got: Math.min(got, priorGearsCap(world, start, slot)), marksText, trick,
  };
}

/** Full validation of an adventure v2 position against the loaded level, expected world and layout revision. */
export function readAdventureRound(
  text: string, level: Level, expectedWorld: number, expectedRevision: number, publishedMask: number,
): AdventureRound | null {
  const header = readAdventureHeader(text);
  if (!header || header.world !== expectedWorld || header.revision !== expectedRevision) return null;
  for (let s = header.start; s <= header.end; s++) if (!isSlotPublished(publishedMask, s)) return null;
  const taken = [...header.marksText].map((sign) => sign === '1');
  const { marks } = level;
  const validMarks = taken.length === marks.length
    && (header.lamp === -1 || (marks[header.lamp]?.name === 'lamp' && taken[header.lamp]))
    && !marks.some(({ name }, i) => taken[i] && name !== 'lamp' && name !== 'piece');
  if (!validMarks) return null;
  const { marksText: _, ...rest } = header;
  return { ...rest, taken };
}

/** Derives resume options from a classic v1 or adventure v2 position before the shell resolves parts or opens the round. */
export function restoreRoundOptions(
  options: Readonly<Record<string, string>>, position: string, allowAdventure = false,
): Readonly<Record<string, string>> {
  const classic = CLASSIC_RE.exec(position);
  if (classic) {
    const [, id, pace, , woundText, stepsText, beforeText, gotText] = classic;
    const [wound, steps, before, got] = [woundText, stepsText, beforeText, gotText].map(Number);
    if (Object.hasOwn(CLASSIC_SLOTS, id) && Object.hasOwn(PACES, pace) && wound <= 100 && steps <= LONGEST && before <= LONGEST) {
      const niveau = options.niveau === 'tout' ? 'tout' : options.niveau === id ? id : before > 0 || got > 0 ? 'tout' : id;
      return { ...options, ...(options.monde !== undefined && { monde: 'atelier' }), niveau, allure: pace };
    }
    return options;
  }
  if (!allowAdventure) return options;
  const header = readAdventureHeader(position);
  if (!header) return options;
  const entry = worldManifest(header.world);
  if (!entry) return options;
  return {
    ...options,
    ...(options.monde !== undefined && { monde: entry.id }),
    ...(header.world === 1 && header.slot === 1 && header.mode === 's' && { niveau: PILOT_ID }),
    allure: header.pace,
  };
}

export const piecesOf = (level: Level): number => level.marks.filter(({ name }) => name === 'piece').length;

/** What is taken for good: a key that is touched now is not. */
export const keptOf = (level: Level, state: State): boolean[] => level.marks.map(({ name }, i) => state.taken[i] && (name === 'piece' || name === 'lamp'));

/** By level and pace, `etabli/normal`: the shortest time in steps, and the most gears; not always in the same round. */
export type Best = Record<string, readonly [steps: number, gears: number]>;
export function readBest(text: string | undefined): Best {
  const best: Best = {};
  try {
    const data = JSON.parse(text || '{}') as { version?: unknown; best?: unknown };
    if (data?.version !== 1 || typeof data.best !== 'object' || data.best === null) return best;
    for (const [key, value] of Object.entries(data.best).slice(0, 60)) {
      const [id, pace] = key.split('/');
      const level = LEVELS.find((one) => one.id === id);
      const gears = level ? piecesOf(readLevel(level)) : id === LAST.id ? LAST.gears : -1;
      if (gears >= 0 && key === `${id}/${pace}` && Object.hasOwn(PACES, pace) && Array.isArray(value) && value.length === 2 && value.every((one) => Number.isInteger(one) && one >= 0 && one <= LONGEST) && value[0] > 0 && value[1] <= gears) best[key] = [value[0], value[1]];
    }
  } catch {
    // Unreadable: the next level that is finished writes it again.
  }
  return best;
}
export const writeBest = (best: Best): string => JSON.stringify({ version: 1, best });
