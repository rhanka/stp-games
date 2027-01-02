/** Preview-only adventure v2 position codec and resume option derivation (not imported by the published classic game). */
import type { Level } from '../../platform';
import { CLASSIC_SLOTS, isSlotPublished, PILOT_ID, priorGearsCap, worldManifest } from './manifest';
import { type Pace, PACES } from './toy';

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

const LONGEST = 60 * 60 * 60 * 10;
const MAX_ADVENTURE_LENGTH = 512;
const CLASSIC_RE = /^1 ([a-z]+) ([a-z]+) (-1|\d{1,3}) (\d{1,3}) (\d{1,8}) (\d{1,8}) (\d{1,4}) ([01]+)$/;
const ADVENTURE_RE = /^2 ([1-8]) ([1-8]) ([1-9]\d{0,2}) ([sr]) ([1-8]) ([1-8]) (calme|normal|vif) ([pef]) (-1|0|[1-9]\d{0,2}) (0|[1-9]\d{0,2}) (0|[1-9]\d{0,7}) (0|[1-9]\d{0,7}) (0|[1-9]\d{0,3}) ([01]+) ([01])$/;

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
