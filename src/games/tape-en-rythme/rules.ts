/** Pure rhythm engine, scoring, headset calibration, anti-mash, save/progress codecs, and bots. Zero DOM or GL. */
import { ALL_TRACKS, cachedChart, type Chart, type Cue, type CueLane, LEVELS, MAIN_TRACKS } from './charts';
import type { HandsKey, LevelKey, TrackKey } from './texts';

export const JUSTE_SEC = 0.045;
export const PRES_SEC = 0.105;
export const MISS_PAST_SEC = 0.115;
export const ANTI_MASH_SEC = 0.22;
export const HOLD_RELEASE_TOL_SEC = 0.13;
export const APPROACH_BEATS = 2.0;
export const CADENCE_SEC = 1.8;
export const PASS_ACCURACY = 0.55;
export const TWO_STAR_ACCURACY = 0.78;
export const THREE_STAR_ACCURACY = 0.92;
export const RECOVERY_MISS_STREAK = 8;
export const MAX_OFFSET_MS = 240;
export const OFFSET_STEP_MS = 20;
export const CALIBRATION_TAPS = 4;
export const CALIBRATION_WINDOW_SEC = 0.28;

export const OFFSET_CHOICES: readonly string[] = Array.from(
  { length: MAX_OFFSET_MS / OFFSET_STEP_MS + 1 },
  (_, i) => String(i * OFFSET_STEP_MS),
);

export type JudgeKind = 'exact' | 'early' | 'late' | 'miss' | 'mash' | 'hold';

export interface ActiveHold {
  readonly cueIndex: number;
  readonly endBeat: number;
  readonly lane: 0 | 1;
  needsRegrip: boolean;
}

export interface CueRuntime {
  /** 0 = pending, 1 = hit left half of chord, 2 = hit right half of chord, 3 = judged/closed. */
  status: 0 | 1 | 2 | 3;
  /** Last judgement kind for visual flare feedback. */
  kind: 0 | 1 | 2 | 3; // 0 none, 1 exact, 2 close, 3 miss
}

export interface PlayState {
  chart: Chart;
  dayIndex: number;
  offsetMs: number;
  mains: HandsKey;
  beat: number;
  score: number;
  perfect: number;
  close: number;
  missed: number;
  overTaps: number;
  combo: number;
  bestCombo: number;
  consecutiveMisses: number;
  recoveryBeats: number;
  holdBonus: number;
  errSumMs: number;
  errCount: number;
  lastErrMs: number;
  lastJudge: JudgeKind | null;
  lastJudgeLane: CueLane;
  lastJudgeAge: number;
  /** Timestamp (in round beats) when each resonator was last struck, for animation. */
  hitBeatL: number;
  hitBeatR: number;
  hitExactL: boolean;
  hitExactR: boolean;
  mashBeatL: number;
  mashBeatR: number;
  /** Active held bows per hand slot. */
  holdL: ActiveHold | null;
  holdR: ActiveHold | null;
  /** True during gentle 1-bar resume count-in before first active cue. */
  resumeUntilBeat: number;
  /** Finished playing cues; waiting CADENCE_SEC before outcome. */
  cadenceLeft: number;
  finished: boolean;
  /** Per-cue mutable status array (sized once per chart; zero per-frame allocations). */
  cues: CueRuntime[];
  /** Monotonic scan cursor so update() runs in O(1) amortized time. */
  cursor: number;
}

export interface JudgeEvent {
  readonly kind: JudgeKind;
  readonly lane: CueLane;
  readonly note: number;
  readonly errMs: number;
  readonly holdStarted: boolean;
}

export function isTrackKey(value: string | undefined): value is TrackKey {
  return value === 'atelier' || value === 'fanfare' || value === 'neons' || value === 'phare' || value === 'canyon' || value === 'jour';
}

export function isLevelKey(value: string | undefined): value is LevelKey {
  return value === 'facile' || value === 'moyen' || value === 'difficile';
}

export function isHandsKey(value: string | undefined): value is HandsKey {
  return value === 'deux' || value === 'une';
}

export function parseOffsetMs(value: string | undefined): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  const clamped = Math.max(0, Math.min(MAX_OFFSET_MS, Math.round(num / OFFSET_STEP_MS) * OFFSET_STEP_MS));
  return clamped;
}

export function comboMultFor(combo: number): 1 | 2 | 3 | 4 {
  if (combo >= 36) return 4;
  if (combo >= 20) return 3;
  if (combo >= 8) return 2;
  return 1;
}

export function judgedBeatOf(state: Pick<PlayState, 'beat' | 'offsetMs' | 'chart'>): number {
  return state.beat - (state.offsetMs / 60000) * state.chart.tempo;
}

export function accuracyOf(state: Pick<PlayState, 'perfect' | 'close' | 'overTaps' | 'chart'>): number {
  const total = state.chart.cues.length;
  if (total === 0) return 0;
  const denom = total + state.overTaps * 1.5;
  return Math.max(0, Math.min(1, (state.perfect + state.close * 0.8) / denom));
}

export function starsForAccuracy(acc: number): 0 | 1 | 2 | 3 {
  if (acc >= THREE_STAR_ACCURACY) return 3;
  if (acc >= TWO_STAR_ACCURACY) return 2;
  if (acc >= PASS_ACCURACY) return 1;
  return 0;
}

export function meanErrorMs(state: Pick<PlayState, 'errSumMs' | 'errCount'>): number {
  return state.errCount > 0 ? Math.round(state.errSumMs / state.errCount) : 0;
}

export function maxScoreForChart(chart: Chart): number {
  let score = 0;
  let combo = 0;
  for (let i = 0; i < chart.cues.length; i++) {
    combo++;
    const mult = comboMultFor(combo);
    score += 100 * mult;
    if (chart.cues[i].holdBeats > 0) score += 50 * mult;
  }
  return score;
}

export function createPlayState(
  track: TrackKey,
  level: LevelKey,
  offsetMs = 0,
  mains: HandsKey = 'deux',
  dayIndex = 0,
): PlayState {
  const chart = cachedChart(track, level, dayIndex);
  const cues: CueRuntime[] = new Array(chart.cues.length);
  for (let i = 0; i < chart.cues.length; i++) cues[i] = { status: 0, kind: 0 };
  return {
    chart,
    dayIndex,
    offsetMs: parseOffsetMs(String(offsetMs)),
    mains,
    beat: 0,
    score: 0,
    perfect: 0,
    close: 0,
    missed: 0,
    overTaps: 0,
    combo: 0,
    bestCombo: 0,
    consecutiveMisses: 0,
    recoveryBeats: 0,
    holdBonus: 0,
    errSumMs: 0,
    errCount: 0,
    lastErrMs: 0,
    lastJudge: null,
    lastJudgeLane: 0,
    lastJudgeAge: 99,
    hitBeatL: -99,
    hitBeatR: -99,
    hitExactL: false,
    hitExactR: false,
    mashBeatL: -99,
    mashBeatR: -99,
    holdL: null,
    holdR: null,
    resumeUntilBeat: 0,
    cadenceLeft: -1,
    finished: false,
    cues,
    cursor: 0,
  };
}

function recordMiss(state: PlayState, cue: Cue, events: JudgeEvent[]): void {
  state.cues[cue.index].status = 3;
  state.cues[cue.index].kind = 3;
  state.missed++;
  state.combo = 0;
  state.consecutiveMisses++;
  state.lastJudge = 'miss';
  state.lastJudgeLane = cue.lane;
  state.lastJudgeAge = 0;
  if (state.consecutiveMisses >= RECOVERY_MISS_STREAK) {
    state.consecutiveMisses = 0;
    state.recoveryBeats = state.chart.barBeats;
  }
  events.push({ kind: 'miss', lane: cue.lane, note: cue.note, errMs: 0, holdStarted: false });
}

function awardHit(state: PlayState, cue: Cue, errSec: number, lane: CueLane, events: JudgeEvent[]): void {
  const absErr = Math.abs(errSec);
  const isExact = absErr <= JUSTE_SEC;
  const errMs = Math.round(errSec * 1000);
  state.combo++;
  if (state.combo > state.bestCombo) state.bestCombo = state.combo;
  state.consecutiveMisses = 0;
  const mult = comboMultFor(state.combo);
  state.score += (isExact ? 100 : 60) * mult;
  if (isExact) state.perfect++;
  else state.close++;
  state.errSumMs += errMs;
  state.errCount++;
  state.lastErrMs = errMs;
  const kind: JudgeKind = isExact ? 'exact' : errSec < 0 ? 'early' : 'late';
  state.lastJudge = kind;
  state.lastJudgeLane = lane;
  state.lastJudgeAge = 0;
  state.cues[cue.index].kind = isExact ? 1 : 2;
  if (lane === 0 || lane === 2) {
    state.hitBeatL = state.beat;
    state.hitExactL = isExact;
  }
  if (lane === 1 || lane === 2) {
    state.hitBeatR = state.beat;
    state.hitExactR = isExact;
  }
  let holdStarted = false;
  if (cue.holdBeats > 0) {
    const endBeat = cue.beat + cue.holdBeats;
    if (lane === 0 || lane === 2) state.holdL = { cueIndex: cue.index, endBeat, lane: 0, needsRegrip: false };
    if (lane === 1 || lane === 2) state.holdR = { cueIndex: cue.index, endBeat, lane: 1, needsRegrip: false };
    holdStarted = true;
  }
  events.push({ kind, lane, note: cue.note, errMs, holdStarted });
}

function laneMatches(cueLane: CueLane, status: number, inputLane: CueLane, mains: HandsKey): boolean {
  if (mains === 'une') return status !== 3;
  if (cueLane === 0) return inputLane === 0 || inputLane === 2;
  if (cueLane === 1) return inputLane === 1 || inputLane === 2;
  if (inputLane === 2) return status !== 3;
  if (inputLane === 0) return status === 0 || status === 2;
  return status === 0 || status === 1;
}

/** Handles a tap/press on Left (0), Right (1), or Both (2). Populates `events` (cleared first) for zero allocation. */
export function strike(state: PlayState, inputLane: CueLane, events: JudgeEvent[], atBeat?: number): void {
  events.length = 0;
  if (state.finished || state.cadenceLeft >= 0) return;

  const secPerBeat = 60 / state.chart.tempo;
  const beat = atBeat !== undefined ? atBeat : state.beat;
  const judgedBeat = beat - (state.offsetMs / 60000) * state.chart.tempo;
  const cues = state.chart.cues;
  const maxBeatDist = ANTI_MASH_SEC / secPerBeat;

  let bestIdx = -1;
  let bestAbs = Infinity;
  let bestErrSec = 0;

  for (let i = state.cursor; i < cues.length; i++) {
    const cue = cues[i];
    const diffBeat = judgedBeat - cue.beat;
    if (diffBeat < -maxBeatDist) break;
    const rt = state.cues[i];
    if (rt.status === 3) continue;
    if (!laneMatches(cue.lane, rt.status, inputLane, state.mains)) continue;
    const errSec = diffBeat * secPerBeat;
    const absErr = Math.abs(errSec);
    if (absErr < bestAbs) {
      bestAbs = absErr;
      bestIdx = i;
      bestErrSec = errSec;
    }
  }

  if (bestIdx < 0) {
    // Allow tapping along to the resume count-in bar without breaking the saved combo.
    if (state.resumeUntilBeat > 0 && judgedBeat < state.resumeUntilBeat) return;
    // Anti-mash: tapping empty air more than 220 ms away from any pending note breaks streak.
    state.combo = 0;
    state.overTaps++;
    state.lastJudge = 'mash';
    state.lastJudgeLane = inputLane;
    state.lastJudgeAge = 0;
    if (inputLane === 0 || inputLane === 2) state.mashBeatL = state.beat;
    if (inputLane === 1 || inputLane === 2) state.mashBeatR = state.beat;
    events.push({ kind: 'mash', lane: inputLane, note: 0, errMs: 0, holdStarted: false });
    return;
  }

  const cue = cues[bestIdx];
  const rt = state.cues[bestIdx];

  if (bestAbs > PRES_SEC) {
    // Allow tapping along to the resume count-in bar without marking the first resumed note missed.
    if (state.resumeUntilBeat > 0 && judgedBeat < state.resumeUntilBeat) return;
    // Pressed in the 105..220 ms zone: registers as a miss on this cue instead of harvesting credit.
    recordMiss(state, cue, events);
    return;
  }

  if (state.mains === 'deux' && inputLane === 2 && cue.lane !== 2) {
    // Both hands pressed on a single-lane note hits the note, while the empty extra hand triggers an anti-mash penalty.
    state.overTaps++;
  }

  if (cue.lane === 2 && state.mains === 'deux' && inputLane !== 2) {
    const needStatus: 1 | 2 = inputLane === 0 ? 1 : 2;
    if (rt.status === 0) {
      rt.status = needStatus;
      if (inputLane === 0) {
        state.hitBeatL = state.beat;
        state.hitExactL = bestAbs <= JUSTE_SEC;
      } else {
        state.hitBeatR = state.beat;
        state.hitExactR = bestAbs <= JUSTE_SEC;
      }
      if (cue.holdBeats > 0) {
        const endBeat = cue.beat + cue.holdBeats;
        if (inputLane === 0) state.holdL = { cueIndex: cue.index, endBeat, lane: 0, needsRegrip: false };
        else state.holdR = { cueIndex: cue.index, endBeat, lane: 1, needsRegrip: false };
      }
      events.push({ kind: bestAbs <= JUSTE_SEC ? 'exact' : bestErrSec < 0 ? 'early' : 'late', lane: inputLane, note: cue.note, errMs: Math.round(bestErrSec * 1000), holdStarted: cue.holdBeats > 0 });
      return;
    }
    // Second half of the chord arrived: complete the cue.
    rt.status = 3;
    awardHit(state, cue, bestErrSec, 2, events);
    return;
  }

  rt.status = 3;
  awardHit(state, cue, bestErrSec, cue.lane, events);
}

/** Silently clears an active hold without awarding a bonus (e.g. when released during calibration). */
export function clearHold(state: PlayState, lane: 0 | 1): void {
  if (lane === 0) state.holdL = null;
  else state.holdR = null;
}

/** Marks an active hold as cancelled so it cannot earn a bonus hands-free without a re-grip. */
export function cancelHold(state: PlayState, lane: 0 | 1): void {
  const hold = lane === 0 ? state.holdL : state.holdR;
  if (hold) hold.needsRegrip = true;
}

/** Restores grip on a cancelled hold before it expires. Returns true if a cancelled hold was re-gripped. */
export function regripHold(state: PlayState, lane: 0 | 1): boolean {
  const hold = lane === 0 ? state.holdL : state.holdR;
  if (!hold || !hold.needsRegrip) return false;
  hold.needsRegrip = false;
  return true;
}

/** Handles releasing a held resonator (0 or 1). Completing a hold awards a clean bonus. */
export function releaseLane(state: PlayState, lane: 0 | 1, events: JudgeEvent[], atBeat?: number): void {
  events.length = 0;
  const hold = lane === 0 ? state.holdL : state.holdR;
  if (!hold) return;
  if (lane === 0) state.holdL = null;
  else state.holdR = null;
  if (hold.needsRegrip) return;
  const secPerBeat = 60 / state.chart.tempo;
  const beat = atBeat !== undefined ? atBeat : state.beat;
  const judgedBeat = beat - (state.offsetMs / 60000) * state.chart.tempo;
  if ((hold.endBeat - judgedBeat) * secPerBeat <= HOLD_RELEASE_TOL_SEC) {
    const bonus = 50 * comboMultFor(state.combo);
    state.score += bonus;
    state.holdBonus += bonus;
    state.lastJudge = 'hold';
    state.lastJudgeLane = lane;
    state.lastJudgeAge = 0;
    events.push({ kind: 'hold', lane, note: lane === 0 ? 4 : 9, errMs: 0, holdStarted: false });
  }
}

/** Advances clock by `dt` seconds. Populates `events` (cleared first) for zero allocation. */
export function stepPlay(state: PlayState, dt: number, events: JudgeEvent[]): void {
  events.length = 0;
  if (state.finished || !Number.isFinite(dt) || dt <= 0) return;

  const dBeats = (dt * state.chart.tempo) / 60;
  state.beat += dBeats;
  state.lastJudgeAge += dt;
  if (state.recoveryBeats > 0) state.recoveryBeats = Math.max(0, state.recoveryBeats - dBeats);

  const secPerBeat = 60 / state.chart.tempo;
  const judgedBeat = judgedBeatOf(state);

  // Auto-complete held notes once their tail ring closes cleanly (never hands-free after cancel).
  if (state.holdL && judgedBeat >= state.holdL.endBeat) {
    const cancelled = state.holdL.needsRegrip;
    state.holdL = null;
    if (!cancelled) {
      const bonus = 50 * comboMultFor(state.combo);
      state.score += bonus;
      state.holdBonus += bonus;
      state.lastJudge = 'hold';
      state.lastJudgeLane = 0;
      state.lastJudgeAge = 0;
      events.push({ kind: 'hold', lane: 0, note: 4, errMs: 0, holdStarted: false });
    }
  }
  if (state.holdR && judgedBeat >= state.holdR.endBeat) {
    const cancelled = state.holdR.needsRegrip;
    state.holdR = null;
    if (!cancelled) {
      const bonus = 50 * comboMultFor(state.combo);
      state.score += bonus;
      state.holdBonus += bonus;
      state.lastJudge = 'hold';
      state.lastJudgeLane = 1;
      state.lastJudgeAge = 0;
      events.push({ kind: 'hold', lane: 1, note: 9, errMs: 0, holdStarted: false });
    }
  }

  const cues = state.chart.cues;
  const missBeatOffset = MISS_PAST_SEC / secPerBeat;
  while (state.cursor < cues.length) {
    const cue = cues[state.cursor];
    const rt = state.cues[state.cursor];
    if (rt.status === 3) {
      state.cursor++;
      continue;
    }
    if (judgedBeat - cue.beat > missBeatOffset) {
      recordMiss(state, cue, events);
      state.cursor++;
      continue;
    }
    break;
  }

  if (state.cadenceLeft < 0 && state.cursor >= cues.length && !state.holdL && !state.holdR && state.beat >= state.chart.totalBeats - 0.5) {
    state.cadenceLeft = CADENCE_SEC;
  }
  if (state.cadenceLeft >= 0) {
    state.cadenceLeft -= dt;
    if (state.cadenceLeft <= 0) {
      state.cadenceLeft = 0;
      state.finished = true;
    }
  }
}

/** 4-tap headset calibrator state machine. Runs isolated from the chart clock so it can never score or win alone. */
export interface Calibrator {
  active: boolean;
  elapsedSec: number;
  intervalSec: number;
  taps: number;
  sumMs: number;
  lastFlashAge: number;
  lastPulseIndex: number;
  lastTappedPulseIndex: number;
  lastSampleMs: number;
  lastPulseSpoiled: boolean;
}

export function createCalibrator(tempo: number): Calibrator {
  return {
    active: false,
    elapsedSec: 0,
    intervalSec: 60 / tempo,
    taps: 0,
    sumMs: 0,
    lastFlashAge: 99,
    lastPulseIndex: -1,
    lastTappedPulseIndex: -1,
    lastSampleMs: 0,
    lastPulseSpoiled: false,
  };
}

export function startCalibrator(cal: Calibrator, tempo: number): void {
  cal.active = true;
  cal.elapsedSec = 0;
  cal.intervalSec = 60 / tempo;
  cal.taps = 0;
  cal.sumMs = 0;
  cal.lastFlashAge = 99;
  cal.lastPulseIndex = -1;
  cal.lastTappedPulseIndex = -1;
  cal.lastSampleMs = 0;
  cal.lastPulseSpoiled = false;
}

export function calibratorOffsetMs(cal: Calibrator): number {
  if (cal.taps <= 0) return 0;
  return Math.max(0, Math.min(MAX_OFFSET_MS, Math.round(cal.sumMs / cal.taps / OFFSET_STEP_MS) * OFFSET_STEP_MS));
}

export function stepCalibrator(cal: Calibrator, dt: number): boolean {
  if (!cal.active || !Number.isFinite(dt) || dt <= 0) return false;
  cal.elapsedSec += dt;
  cal.lastFlashAge += dt;
  const idx = Math.floor(cal.elapsedSec / cal.intervalSec);
  if (idx > cal.lastPulseIndex) {
    if (cal.taps >= CALIBRATION_TAPS) {
      cal.active = false;
      return false;
    }
    cal.lastPulseIndex = idx;
    cal.lastFlashAge = 0;
    return true;
  }
  return false;
}

/** Records at most one tap per emitted pulse inside CALIBRATION_WINDOW_SEC; discards a pulse's sample on a second tap. Stays active until the 4th pulse ends so a duplicate tap can invalidate it. */
export function tapCalibrator(cal: Calibrator, elapsedSec = cal.elapsedSec): number | null {
  if (!cal.active || cal.lastPulseIndex < 0) return null;
  if (cal.lastPulseIndex <= cal.lastTappedPulseIndex) {
    if (!cal.lastPulseSpoiled) {
      cal.lastPulseSpoiled = true;
      cal.taps--;
      cal.sumMs = cal.taps === 0 ? 0 : cal.sumMs - cal.lastSampleMs;
      cal.lastSampleMs = 0;
    }
    return null;
  }
  const pulseTime = cal.lastPulseIndex * cal.intervalSec;
  const errSec = elapsedSec - pulseTime;
  if (errSec < 0 || errSec > CALIBRATION_WINDOW_SEC) return null;
  const sampleMs = errSec * 1000;
  cal.lastTappedPulseIndex = cal.lastPulseIndex;
  cal.lastSampleMs = sampleMs;
  cal.lastPulseSpoiled = false;
  cal.sumMs += sampleMs;
  cal.taps++;
  return null;
}

// ---------------------------------------------------------------------------
// Save & Resume (strict validation; no Object prototype lookup)
// ---------------------------------------------------------------------------

export interface SavedRound {
  track: TrackKey;
  level: LevelKey;
  dayIndex: number;
  offsetMs: number;
  mains: HandsKey;
  barIndex: number;
  score: number;
  perfect: number;
  close: number;
  missed: number;
  overTaps: number;
  combo: number;
  bestCombo: number;
  errSumMs: number;
  errCount: number;
  firstOpen: number;
  cueStates: string;
}

const SAVE_MAX_LEN = 512;

export function encodeSave(state: PlayState): string {
  if (state.finished || state.cadenceLeft >= 0 || state.beat < state.chart.barBeats) return '';
  // Not below the bar the round was resumed at: the count-in before it must not move the saved place back.
  const barIndex = Math.max(1, Math.min(state.chart.bars - 2, Math.floor(Math.max(state.beat, state.resumeUntilBeat) / state.chart.barBeats)));
  const tIdx = ALL_TRACKS.indexOf(state.chart.track);
  const lIdx = LEVELS.indexOf(state.chart.level);
  const mCode = state.mains === 'une' ? '1' : '0';
  const len = state.cues.length;
  let firstOpen = len;
  for (let i = 0; i < len; i++) {
    if (state.cues[i].status !== 3) {
      firstOpen = i;
      break;
    }
  }
  let lastNonZero = firstOpen - 1;
  for (let i = len - 1; i >= firstOpen; i--) {
    if (state.cues[i].status !== 0) {
      lastNonZero = i;
      break;
    }
  }
  let cueStates = '';
  for (let i = firstOpen; i <= lastNonZero; i++) cueStates += String(state.cues[i].status);
  return `r2|${tIdx}.${lIdx}.${state.dayIndex}.${state.offsetMs}.${mCode}.${barIndex}.${state.score}.${state.perfect}.${state.close}.${state.missed}.${state.overTaps}.${state.combo}.${state.bestCombo}.${Math.round(state.errSumMs)}.${state.errCount}.${firstOpen}.${cueStates}`;
}

export function decodeSave(raw: string): SavedRound | null {
  if (raw.length === 0 || raw.length > SAVE_MAX_LEN) return null;
  const m = /^r2\|([0-5])\.([0-2])\.(\d{1,2})\.(\d{1,3})\.([01])\.(\d{1,2})\.(\d{1,7})\.(\d{1,4})\.(\d{1,4})\.(\d{1,4})\.(\d{1,4})\.(\d{1,4})\.(\d{1,4})\.(-?\d{1,7})\.(\d{1,4})\.(\d{1,4})\.([0-3]*)$/.exec(raw);
  if (!m) return null;
  const tIdx = Number(m[1]);
  const lIdx = Number(m[2]);
  const dayIndex = Number(m[3]);
  const offsetMs = Number(m[4]);
  const mains: HandsKey = m[5] === '1' ? 'une' : 'deux';
  const barIndex = Number(m[6]);
  const score = Number(m[7]);
  const perfect = Number(m[8]);
  const close = Number(m[9]);
  const missed = Number(m[10]);
  const overTaps = Number(m[11]);
  const combo = Number(m[12]);
  const bestCombo = Number(m[13]);
  const errSumMs = Number(m[14]);
  const errCount = Number(m[15]);
  const firstOpen = Number(m[16]);
  const cueStates = m[17];
  if (tIdx < 0 || tIdx >= ALL_TRACKS.length) return null;
  if (lIdx < 0 || lIdx >= LEVELS.length) return null;
  if (dayIndex < 0 || dayIndex >= 30) return null;
  if (offsetMs < 0 || offsetMs > MAX_OFFSET_MS || offsetMs % OFFSET_STEP_MS !== 0) return null;
  const track = ALL_TRACKS[tIdx];
  const level = LEVELS[lIdx];
  const chart = cachedChart(track, level, dayIndex);
  if (barIndex < 1 || barIndex >= chart.bars - 1) return null;
  if (combo > bestCombo) return null;
  if (firstOpen < 0 || firstOpen > chart.cues.length) return null;
  if (firstOpen + cueStates.length > chart.cues.length) return null;
  let closedCount = firstOpen;
  for (let i = 0; i < cueStates.length; i++) {
    if (cueStates[i] === '3') closedCount++;
  }
  if (perfect + close + missed > chart.cues.length || perfect + close + missed !== closedCount) return null;
  if (errCount > perfect + close) return null;
  if (score > maxScoreForChart(chart)) return null;
  return { track, level, dayIndex, offsetMs, mains, barIndex, score, perfect, close, missed, overTaps, combo, bestCombo, errSumMs, errCount, firstOpen, cueStates };
}

export function resumePlayState(saved: SavedRound): PlayState {
  const state = createPlayState(saved.track, saved.level, saved.offsetMs, saved.mains, saved.dayIndex);
  const resumeBarBeat = saved.barIndex * state.chart.barBeats;
  // Give one full count-in bar before resuming the paused bar so the player never starts cold.
  const startBeat = Math.max(0, resumeBarBeat - state.chart.barBeats);
  state.beat = startBeat;
  state.resumeUntilBeat = resumeBarBeat;
  state.score = saved.score;
  state.perfect = saved.perfect;
  state.close = saved.close;
  state.missed = saved.missed;
  state.overTaps = saved.overTaps;
  state.combo = saved.combo;
  state.bestCombo = saved.bestCombo;
  state.errSumMs = saved.errSumMs;
  state.errCount = saved.errCount;
  // Restore exact judged status for every cue so early downbeat hits are never reopened for double credit.
  for (let i = 0; i < saved.firstOpen; i++) state.cues[i].status = 3;
  for (let i = 0; i < saved.cueStates.length; i++) {
    const code = saved.cueStates.charCodeAt(i) - 48;
    state.cues[saved.firstOpen + i].status = (code === 1 || code === 2 || code === 3 ? code : 0);
  }
  state.cursor = saved.firstOpen;
  return state;
}

// ---------------------------------------------------------------------------
// Progress (personal best scores, stars per track+level, calibrated headset offset)
// ---------------------------------------------------------------------------

export const SLOT_COUNT = ALL_TRACKS.length * LEVELS.length; // 18 slots (15 main + 3 daily)

export interface Progress {
  stars: number[];
  best: number[];
  offsetMs: number;
}

export function emptyProgress(): Progress {
  return {
    stars: new Array(SLOT_COUNT).fill(0),
    best: new Array(SLOT_COUNT).fill(0),
    offsetMs: 0,
  };
}

export function slotIndex(track: TrackKey, level: LevelKey): number {
  return ALL_TRACKS.indexOf(track) * LEVELS.length + LEVELS.indexOf(level);
}

export function encodeProgress(prog: Progress): string {
  const starStr = prog.stars.map((s) => Math.max(0, Math.min(3, Math.floor(s)))).join('');
  const bestStr = prog.best.map((b) => Math.max(0, Math.floor(b))).join(',');
  return `p1|${prog.offsetMs}|${starStr}|${bestStr}`;
}

export function decodeProgress(raw: string): Progress {
  const empty = emptyProgress();
  if (raw.length === 0 || raw.length > 512) return empty;
  const parts = raw.split('|');
  if (parts.length !== 4 || parts[0] !== 'p1') return empty;
  if (!/^\d{1,3}$/.test(parts[1])) return empty;
  const offsetMs = Number(parts[1]);
  if (offsetMs < 0 || offsetMs > MAX_OFFSET_MS || offsetMs % OFFSET_STEP_MS !== 0) return empty;
  if (!new RegExp(`^[0-3]{${SLOT_COUNT}}$`).test(parts[2])) return empty;
  const bestParts = parts[3].split(',');
  if (bestParts.length !== SLOT_COUNT) return empty;
  const best: number[] = [];
  for (let i = 0; i < SLOT_COUNT; i++) {
    if (!/^\d{1,7}$/.test(bestParts[i])) return empty;
    best.push(Number(bestParts[i]));
  }
  return {
    offsetMs,
    stars: [...parts[2]].map(Number),
    best,
  };
}

export function totalMainStars(prog: Progress): number {
  let sum = 0;
  const count = MAIN_TRACKS.length * LEVELS.length;
  for (let i = 0; i < count; i++) sum += prog.stars[i];
  return sum;
}

export function totalBestScore(prog: Progress): number {
  let best = 0;
  for (let i = 0; i < prog.best.length; i++) if (prog.best[i] > best) best = prog.best[i];
  return best;
}

// ---------------------------------------------------------------------------
// Headless bot simulation for rules.test.ts proof
// ---------------------------------------------------------------------------

export interface BotResult {
  readonly accuracy: number;
  readonly stars: 0 | 1 | 2 | 3;
  readonly score: number;
  readonly scoreRatio: number;
  readonly perfect: number;
  readonly close: number;
  readonly missed: number;
  readonly overTaps: number;
}

export function runTimedBot(
  track: TrackKey,
  level: LevelKey,
  options: { offsetMs?: number; delayMs?: number; jitterPatternMs?: readonly number[]; dayIndex?: number } = {},
): BotResult {
  const { offsetMs = 0, delayMs = 0, jitterPatternMs = [0], dayIndex = 0 } = options;
  const state = createPlayState(track, level, offsetMs, 'deux', dayIndex);
  const cues = state.chart.cues;
  const secPerBeat = 60 / state.chart.tempo;
  const events: JudgeEvent[] = [];

  // Schedule exact strike timestamps per cue.
  const queue: { timeSec: number; lane: CueLane; holdEndSec: number }[] = [];
  for (let i = 0; i < cues.length; i++) {
    const cue = cues[i];
    const jitterMs = jitterPatternMs[i % jitterPatternMs.length];
    const timeSec = cue.beat * secPerBeat + (delayMs + jitterMs) / 1000;
    const holdEndSec = cue.holdBeats > 0 ? (cue.beat + cue.holdBeats) * secPerBeat + delayMs / 1000 : -1;
    queue.push({ timeSec, lane: cue.lane, holdEndSec });
  }
  queue.sort((a, b) => a.timeSec - b.timeSec);

  const dt = 1 / 60;
  let qIdx = 0;
  let nowSec = 0;
  const activeReleases: { endSec: number; lane: 0 | 1 }[] = [];

  while (!state.finished && nowSec < state.chart.durationSec + 6) {
    while (qIdx < queue.length && queue[qIdx].timeSec <= nowSec + 1e-6) {
      const item = queue[qIdx++];
      strike(state, item.lane, events);
      if (item.holdEndSec > 0) {
        if (item.lane === 0 || item.lane === 2) activeReleases.push({ endSec: item.holdEndSec, lane: 0 });
        if (item.lane === 1 || item.lane === 2) activeReleases.push({ endSec: item.holdEndSec, lane: 1 });
      }
    }
    for (let r = activeReleases.length - 1; r >= 0; r--) {
      if (activeReleases[r].endSec <= nowSec + 1e-6) {
        releaseLane(state, activeReleases[r].lane, events);
        activeReleases.splice(r, 1);
      }
    }
    stepPlay(state, dt, events);
    nowSec += dt;
  }

  const acc = accuracyOf(state);
  const maxS = maxScoreForChart(state.chart);
  return {
    accuracy: acc,
    stars: starsForAccuracy(acc),
    score: state.score,
    scoreRatio: maxS > 0 ? state.score / maxS : 0,
    perfect: state.perfect,
    close: state.close,
    missed: state.missed,
    overTaps: state.overTaps,
  };
}

export function runMasherBot(track: TrackKey, level: LevelKey, dayIndex = 0, hz = 4): BotResult {
  const state = createPlayState(track, level, 0, 'deux', dayIndex);
  const dt = 1 / 60;
  const period = 1 / hz;
  let nextTap = period * 0.5;
  let tapCount = 0;
  let nowSec = 0;
  const events: JudgeEvent[] = [];

  while (!state.finished && nowSec < state.chart.durationSec + 6) {
    while (nextTap <= nowSec + 1e-6 && state.cadenceLeft < 0) {
      strike(state, (tapCount % 2) as CueLane, events);
      tapCount++;
      nextTap += period;
    }
    stepPlay(state, dt, events);
    nowSec += dt;
  }

  const acc = accuracyOf(state);
  const maxS = maxScoreForChart(state.chart);
  return {
    accuracy: acc,
    stars: starsForAccuracy(acc),
    score: state.score,
    scoreRatio: maxS > 0 ? state.score / maxS : 0,
    perfect: state.perfect,
    close: state.close,
    missed: state.missed,
    overTaps: state.overTaps,
  };
}
