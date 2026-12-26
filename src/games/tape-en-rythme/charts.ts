/** Pure authored multi-section rhythm charts and deterministic daily medleys. Zero DOM or GL. */
import type { LevelKey, TrackKey } from './texts';

export type MainTrackKey = Exclude<TrackKey, 'jour'>;
export type CueLane = 0 | 1 | 2;

export interface Cue {
  readonly index: number;
  /** Beat from round start (0-based). Every cue sits on a rational 1, 1/2, 1/3, or 1/4 beat grid. */
  readonly beat: number;
  /** Exact numerator in 1/12 beat units, for drift-free math and verification. */
  readonly tick12: number;
  /** 0 = left brass bell, 1 = right steel string, 2 = both hands chord. */
  readonly lane: CueLane;
  /** 0 = tap cue, > 0 = held bow duration in beats. */
  readonly holdBeats: number;
  /** Musical voice degree (0..10) passed to ctx.sound. */
  readonly note: number;
}

export interface Chart {
  readonly track: TrackKey;
  readonly place: MainTrackKey;
  readonly level: LevelKey;
  readonly tempo: number;
  readonly barBeats: 3 | 4;
  readonly bars: number;
  readonly totalBeats: number;
  readonly durationSec: number;
  readonly cues: readonly Cue[];
}

export const MAIN_TRACKS: readonly MainTrackKey[] = ['atelier', 'fanfare', 'neons', 'phare', 'canyon'];
export const ALL_TRACKS: readonly TrackKey[] = ['atelier', 'fanfare', 'neons', 'phare', 'canyon', 'jour'];
export const LEVELS: readonly LevelKey[] = ['facile', 'moyen', 'difficile'];

interface TrackSpec {
  readonly tempo: number;
  readonly barBeats: 3 | 4;
  readonly bars: Readonly<Record<LevelKey, number>>;
  readonly scale: readonly number[];
}

export const TRACK_SPECS: Readonly<Record<MainTrackKey, TrackSpec>> = {
  atelier: { tempo: 100, barBeats: 4, bars: { facile: 44, moyen: 48, difficile: 52 }, scale: [0, 2, 4, 7, 9] },
  fanfare: { tempo: 114, barBeats: 4, bars: { facile: 50, moyen: 54, difficile: 58 }, scale: [2, 4, 6, 7, 9] },
  neons: { tempo: 122, barBeats: 4, bars: { facile: 52, moyen: 56, difficile: 60 }, scale: [0, 3, 5, 7, 10] },
  phare: { tempo: 96, barBeats: 4, bars: { facile: 42, moyen: 46, difficile: 50 }, scale: [1, 3, 5, 8, 10] },
  canyon: { tempo: 108, barBeats: 3, bars: { facile: 60, moyen: 66, difficile: 72 }, scale: [0, 2, 5, 7, 9] },
};

/** 1/12-beat tuple: [offsetTick12, lane, holdTick12, scaleIdx]. */
type StepPattern = readonly (readonly [number, CueLane, number, number])[];

const PATTERNS_4_FACILE: readonly StepPattern[] = [
  [[0, 0, 0, 0], [24, 1, 0, 2]],
  [[0, 0, 0, 1], [12, 1, 0, 3]],
  [[0, 1, 0, 4], [24, 0, 0, 2]],
  [[0, 0, 0, 0], [24, 0, 0, 1]],
  [[0, 1, 0, 3], [24, 1, 0, 4]],
  [[0, 0, 0, 0], [12, 1, 0, 2], [24, 0, 0, 1]],
  [[0, 0, 0, 2]],
  [[0, 1, 0, 3], [36, 0, 0, 0]],
];

const PATTERNS_4_MOYEN: readonly StepPattern[] = [
  [[0, 0, 0, 0], [18, 1, 0, 2], [36, 0, 0, 1]],
  [[0, 0, 18, 0], [24, 1, 0, 3], [36, 1, 0, 4]],
  [[0, 1, 0, 4], [6, 0, 0, 2], [24, 1, 18, 3]],
  [[0, 0, 0, 1], [12, 1, 0, 2], [30, 0, 0, 0], [36, 1, 0, 3]],
  [[6, 1, 0, 2], [18, 0, 0, 1], [30, 1, 12, 4]],
  [[0, 0, 24, 0], [30, 1, 0, 3], [42, 0, 0, 2]],
  [[0, 1, 0, 3], [12, 0, 12, 1], [30, 1, 0, 4]],
  [[0, 0, 0, 0], [24, 1, 18, 2]],
];

const PATTERNS_4_DIFFICILE: readonly StepPattern[] = [
  [[0, 2, 0, 0], [12, 1, 0, 3], [24, 0, 0, 1], [36, 1, 0, 4]],
  // Alternating-hand triplet turnaround: same-hand gap >= 8/12 beat (>= 327 ms even at 122 BPM).
  [[0, 0, 0, 0], [4, 1, 0, 2], [8, 0, 0, 1], [24, 2, 0, 4], [36, 1, 0, 3]],
  // Independent hold-left ostinato while tapping right.
  [[0, 0, 24, 0], [12, 1, 0, 2], [24, 1, 0, 3], [36, 2, 0, 4]],
  // 3-against-2 hemiola feel across four beats (ticks 0, 16, 32 against 0, 24).
  [[0, 2, 0, 1], [16, 1, 0, 3], [24, 0, 0, 0], [32, 1, 0, 4]],
  [[0, 1, 18, 4], [12, 0, 0, 1], [24, 2, 12, 2], [42, 1, 0, 3]],
  [[0, 2, 0, 0], [18, 1, 0, 2], [24, 0, 0, 1], [30, 1, 0, 3], [40, 0, 0, 0]],
  [[0, 0, 0, 2], [6, 1, 0, 4], [24, 2, 0, 3], [36, 0, 0, 1]],
  [[0, 1, 0, 3], [4, 0, 0, 1], [8, 1, 0, 4], [24, 0, 18, 0]],
];

const PATTERNS_3_FACILE: readonly StepPattern[] = [
  [[0, 0, 0, 0], [24, 1, 0, 2]],
  [[0, 1, 0, 3], [12, 0, 0, 1]],
  [[0, 0, 0, 0]],
  [[0, 0, 0, 2], [24, 0, 0, 1]],
  [[0, 1, 0, 4], [24, 1, 0, 2]],
  [[0, 0, 0, 1], [12, 1, 0, 3]],
];

const PATTERNS_3_MOYEN: readonly StepPattern[] = [
  [[0, 0, 0, 0], [18, 1, 0, 2], [24, 0, 0, 1]],
  [[0, 0, 12, 0], [18, 1, 0, 3], [30, 0, 0, 2]],
  [[0, 1, 0, 4], [12, 0, 0, 1], [24, 1, 0, 3]],
  [[6, 1, 0, 2], [18, 0, 0, 0], [24, 1, 12, 4]],
  [[0, 0, 18, 1], [24, 1, 0, 3]],
  [[0, 1, 0, 3], [12, 1, 0, 4], [24, 0, 0, 1]],
];

const PATTERNS_3_DIFFICILE: readonly StepPattern[] = [
  [[0, 2, 0, 0], [12, 1, 0, 3], [24, 0, 0, 1]],
  // Waltz hemiola: 3-against-2 across a 3/4 bar (0, 18 vs 0, 12, 24).
  [[0, 2, 0, 1], [12, 1, 0, 4], [18, 0, 0, 0], [24, 1, 0, 2]],
  [[0, 0, 24, 0], [12, 1, 0, 2], [24, 1, 0, 3]],
  [[0, 0, 0, 1], [4, 1, 0, 3], [8, 0, 0, 2], [24, 2, 0, 4]],
  [[0, 1, 12, 4], [18, 0, 0, 1], [24, 2, 0, 2]],
  [[0, 2, 0, 0], [16, 1, 0, 3], [28, 0, 0, 1]],
];

/** Track-specific phrase forms so every composition has its own musical identity. */
const PHRASE_ORDER: Readonly<Record<MainTrackKey, readonly number[]>> = {
  atelier: [0, 1, 2, 5, 0, 3, 4, 6, 1, 2, 7, 5, 0, 4, 2, 6],
  fanfare: [5, 0, 1, 7, 2, 5, 3, 6, 4, 1, 5, 7, 0, 2, 4, 6],
  neons: [1, 4, 2, 7, 0, 5, 1, 6, 4, 2, 5, 7, 3, 1, 4, 6],
  phare: [6, 0, 7, 2, 1, 6, 4, 3, 0, 5, 2, 6, 7, 1, 4, 6],
  canyon: [0, 1, 2, 3, 0, 4, 5, 2, 1, 3, 0, 5, 4, 1, 3, 2],
};

function patternList(barBeats: 3 | 4, level: LevelKey): readonly StepPattern[] {
  if (barBeats === 3) {
    return level === 'facile' ? PATTERNS_3_FACILE : level === 'moyen' ? PATTERNS_3_MOYEN : PATTERNS_3_DIFFICILE;
  }
  return level === 'facile' ? PATTERNS_4_FACILE : level === 'moyen' ? PATTERNS_4_MOYEN : PATTERNS_4_DIFFICILE;
}

/** Ensures every same-hand inter-onset gap stays safely above 190 ms (target >= 210 ms). */
function appendSafeBar(
  out: Cue[],
  barStartTick: number,
  pattern: StepPattern,
  scale: readonly number[],
  lastHandTick: [number, number],
  secPerTick: number,
  shift: number,
): void {
  const minGapSec = 0.21;
  for (let i = 0; i < pattern.length; i++) {
    const [offsetTick, lane, holdTick, deg] = pattern[i];
    const tick12 = barStartTick + offsetTick;
    const checkL = lane === 0 || lane === 2;
    const checkR = lane === 1 || lane === 2;
    if (checkL && (tick12 - lastHandTick[0]) * secPerTick < minGapSec) continue;
    if (checkR && (tick12 - lastHandTick[1]) * secPerTick < minGapSec) continue;
    const baseNote = scale[(deg + shift) % scale.length];
    const note = lane === 0 ? Math.min(4, baseNote) : lane === 1 ? Math.min(10, baseNote + 3) : Math.min(8, baseNote + 2);
    out.push({
      index: out.length,
      beat: tick12 / 12,
      tick12,
      lane,
      holdBeats: holdTick / 12,
      note,
    });
    if (checkL) lastHandTick[0] = tick12;
    if (checkR) lastHandTick[1] = tick12;
  }
}

export function buildChart(track: MainTrackKey, level: LevelKey): Chart {
  const spec = TRACK_SPECS[track];
  const { tempo, barBeats } = spec;
  const bars = spec.bars[level];
  const barTicks = barBeats * 12;
  const secPerTick = 60 / (tempo * 12);
  const patterns = patternList(barBeats, level);
  const order = PHRASE_ORDER[track];
  const cues: Cue[] = [];
  const lastHandTick: [number, number] = [-1000, -1000];

  // Bars 0 and 1 are count-in and lead-in bars so the player reads incoming rings before beat 0 of music.
  for (let bar = 2; bar < bars - 1; bar++) {
    const section = Math.floor((bar - 2) / 8);
    const inSection = (bar - 2) % 8;
    // Clear breathing bar between sections for musical pacing and mash separation.
    if (inSection === 7 && bar < bars - 2) continue;
    if (level === 'facile' && inSection === 3) continue;
    const patIdx = order[(bar - 2 + section * 3) % order.length] % patterns.length;
    appendSafeBar(cues, bar * barTicks, patterns[patIdx], spec.scale, lastHandTick, secPerTick, section);
  }

  // Final cadence chord/accent on the downbeat of the penultimate bar.
  const endTick = (bars - 1) * barTicks;
  const endLane: CueLane = level === 'difficile' ? 2 : 0;
  cues.push({
    index: cues.length,
    beat: endTick / 12,
    tick12: endTick,
    lane: endLane,
    holdBeats: level === 'moyen' ? 1 : 0,
    note: endLane === 0 ? 2 : 7,
  });

  const totalBeats = bars * barBeats;
  return {
    track,
    place: track,
    level,
    tempo,
    barBeats,
    bars,
    totalBeats,
    durationSec: (totalBeats * 60) / tempo,
    cues,
  };
}

/** Deterministic daily 2-movement medley combining two 4/4 compositions. */
export function buildDailyChart(dayIndex: number, level: LevelKey): Chart {
  const fourFour: readonly MainTrackKey[] = ['atelier', 'fanfare', 'neons', 'phare'];
  const norm = ((Math.floor(dayIndex) % 30) + 30) % 30;
  const first = fourFour[norm % fourFour.length];
  const second = fourFour[(norm + 1 + Math.floor(norm / fourFour.length)) % fourFour.length];
  const specA = TRACK_SPECS[first];
  const specB = TRACK_SPECS[second];
  const tempo = Math.round((specA.tempo + specB.tempo) / 2);
  const barBeats = 4 as const;
  const bars = Math.max(specA.bars[level], Math.ceil((98 * tempo) / (60 * barBeats)));
  const barTicks = barBeats * 12;
  const secPerTick = 60 / (tempo * 12);
  const patterns = patternList(barBeats, level);
  const half = Math.floor(bars / 2);
  const cues: Cue[] = [];
  const lastHandTick: [number, number] = [-1000, -1000];

  for (let bar = 2; bar < bars - 1; bar++) {
    const inSecond = bar >= half;
    const inSection = (bar - 2) % 8;
    if (inSection === 7 && bar < bars - 2) continue;
    if (level === 'facile' && inSection === 3) continue;
    const active = inSecond ? second : first;
    const order = PHRASE_ORDER[active];
    const patIdx = order[(bar + norm) % order.length] % patterns.length;
    appendSafeBar(cues, bar * barTicks, patterns[patIdx], inSecond ? specB.scale : specA.scale, lastHandTick, secPerTick, norm % 5);
  }

  const endTick = (bars - 1) * barTicks;
  cues.push({
    index: cues.length,
    beat: endTick / 12,
    tick12: endTick,
    lane: level === 'difficile' ? 2 : 0,
    holdBeats: level === 'moyen' ? 1 : 0,
    note: 4,
  });

  const totalBeats = bars * barBeats;
  return {
    track: 'jour',
    place: first,
    level,
    tempo,
    barBeats,
    bars,
    totalBeats,
    durationSec: (totalBeats * 60) / tempo,
    cues,
  };
}

export function getChart(track: TrackKey, level: LevelKey, dayIndex = 0): Chart {
  return track === 'jour' ? buildDailyChart(dayIndex, level) : buildChart(track, level);
}

/** Pre-built lookup cache for main 15 charts so repeated calls allocate zero objects. */
const CACHE = new Map<string, Chart>();
export function cachedChart(track: TrackKey, level: LevelKey, dayIndex = 0): Chart {
  const key = track === 'jour' ? `j:${((Math.floor(dayIndex) % 30) + 30) % 30}:${level}` : `${track}:${level}`;
  let found = CACHE.get(key);
  if (!found) {
    found = getChart(track, level, dayIndex);
    CACHE.set(key, found);
  }
  return found;
}
