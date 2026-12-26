/**
 * Pure rules of La foire aux noisettes / The Hazelnut Fair.
 * No DOM, no GL, no clock. Every opponent choice depends strictly on public state
 * and is committed before the player's pending card is read.
 */
import { shuffled } from '../../core/random';

export const HAND_SIZE = 12;
export const FULL_MASK = (1 << HAND_SIZE) - 1;
export const LOT_VALUES: readonly number[] = [-4, -3, -2, -1, 2, 3, 4, 5, 6, 7, 8, 10];
export const LOT_NET_SUM = 35;
export const MAX_ABS_SUM = 55;
export const HINT_LIMIT = 3;
export const SCORE_OFFSET = 50;
export const MAX_MARGIN_STORED = 105;

export type LevelId = 'facile' | 'moyen' | 'difficile';
export type ModeId = 'ordinateur' | 'duo' | 'jour';
export type Winner = 0 | 1 | -1;

export const LEVEL_IDS: readonly LevelId[] = ['facile', 'moyen', 'difficile'];
export const MODE_IDS: readonly ModeId[] = ['ordinateur', 'duo', 'jour'];

export interface TurnRecord {
  readonly turn: number;
  readonly crate: number;
  readonly crateSum: number;
  readonly card0: number;
  readonly card1: number;
  readonly winner: Winner;
}

export interface State {
  readonly mode: ModeId;
  readonly level: LevelId;
  readonly deck: readonly number[];
  readonly turn: number;
  readonly usedMask0: number;
  readonly usedMask1: number;
  readonly rollover: readonly number[];
  readonly score0: number;
  readonly score1: number;
  readonly hintsUsed: number;
  readonly rngState: number;
  readonly dayKey: string;
  readonly history: readonly TurnRecord[];
  /** Committed opponent card in solo/daily play (1..12), or 0 in duo/finished rounds. */
  readonly pendingAiCard: number;
  /** Hidden Seat 0 card while waiting for Seat 1 in duo play (1..12), or 0 otherwise. */
  readonly seat0Card: number;
  /** Turn index on which the active hint was used (0..11), or -1 if none is active. */
  readonly hintTurn: number;
  /** True once Seat 1 opens their hand in duo play, locking Seat 0's sealed card. */
  readonly seat0Locked: boolean;
  /** True after Seat 1 resolves a turn in duo play until Seat 0 confirms return handoff. */
  readonly returnToSeat0: boolean;
  /** True after a turn is committed until its reveal finishes. */
  readonly revealPending: boolean;
}

export interface LevelProgress {
  readonly wins: number;
  /** 0 when never won yet, else SCORE_OFFSET + best winning margin (51..105). */
  readonly best: number;
}

export interface Progress {
  readonly facile: LevelProgress;
  readonly moyen: LevelProgress;
  readonly difficile: LevelProgress;
  readonly dailyStars: number;
}

export const EMPTY_PROGRESS: Progress = {
  facile: { wins: 0, best: 0 },
  moyen: { wins: 0, best: 0 },
  difficile: { wins: 0, best: 0 },
  dailyStars: 0,
};

export interface HintAdvice {
  readonly crateValue: number;
  readonly low: number;
  readonly high: number;
  readonly kind: 'major' | 'medium' | 'small' | 'soaked' | 'neutral';
}

const PROGRESS_RE = /^v1:f=(\d{1,3})\/(\d{1,3}),m=(\d{1,3})\/(\d{1,3}),d=(\d{1,3})\/(\d{1,3}),j=([0-3])$/;
const DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const UINT_RE = /^\d{1,10}$/;
const MASK_RE = /^[0-9a-f]{1,3}$/;
const SIGNED_RE = /^-?\d{1,2}$/;
const PAIR_RE = /^(\d{1,2}):(\d{1,2})$/;
const HINT_TURN_RE = /^(?:-1|0|[1-9]|1[01])$/;
const DUO_FLAGS_RE = /^[01246]$/;

// Reusable scratch buffers for allocation-free quantal-response search.
const MY_DOM = new Float64Array(HAND_SIZE);
const OPP_DOM = new Float64Array(HAND_SIZE);
const PRIOR_COL = new Float64Array(HAND_SIZE);
const EV_ROW = new Float64Array(HAND_SIZE);
const PROB_ROW = new Float64Array(HAND_SIZE);
const ALL_ABS = new Float64Array(HAND_SIZE);

const OPP_PRIOR_SIGMA = 0.9;
const QRE_TEMP = 0.7;

export const isLevelId = (value: string): value is LevelId =>
  value === 'facile' || value === 'moyen' || value === 'difficile';

export const isModeId = (value: string): value is ModeId =>
  value === 'ordinateur' || value === 'duo' || value === 'jour';

export const cardBit = (card: number): number => 1 << (card - 1);

export const isCardAvailable = (usedMask: number, card: number): boolean =>
  card >= 1 && card <= HAND_SIZE && (usedMask & cardBit(card)) === 0;

export function popCount(mask: number): number {
  let n = mask & FULL_MASK;
  let count = 0;
  while (n !== 0) {
    n &= n - 1;
    count++;
  }
  return count;
}

export function remainingCards(usedMask: number): number[] {
  const out: number[] = [];
  for (let c = 1; c <= HAND_SIZE; c++) {
    if ((usedMask & cardBit(c)) === 0) out.push(c);
  }
  return out;
}

export function sumOf(values: readonly number[]): number {
  let s = 0;
  for (let i = 0; i < values.length; i++) s += values[i];
  return s;
}

export const isComplete = (state: State): boolean => state.turn >= HAND_SIZE;

export const activeCrates = (state: State): number[] =>
  (state.turn >= HAND_SIZE ? [] : [...state.rollover, state.deck[state.turn]]);

export const currentCrateValue = (state: State): number =>
  (state.turn >= HAND_SIZE ? 0 : sumOf(state.rollover) + state.deck[state.turn]);

export const remainingDeck = (state: State): number[] =>
  (state.turn >= HAND_SIZE ? [] : state.deck.slice(state.turn + 1));

export const hintsLeft = (state: State): number =>
  (state.mode === 'duo' ? 0 : Math.max(0, HINT_LIMIT - state.hintsUsed));

/** Public opponent ledger: only cards revealed in completed turns are shown. */
export const publicUsedMask0 = (state: State): number => state.usedMask0;
export const publicUsedMask1 = (state: State): number => state.usedMask1;

export const outcomeScoreOf = (state: State): number =>
  Math.max(0, Math.min(100, SCORE_OFFSET + state.score0 - state.score1));

export function dailyStarsOf(margin: number, hintsUsed: number): number {
  if (margin >= 12 && hintsUsed === 0) return 3;
  if (margin >= 5) return 2;
  if (margin > 0) return 1;
  return 0;
}

/** Deterministic seed from a local calendar date key (YYYY-MM-DD). */
export function dailySeedOf(dateKey: string): number {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) || 1;
}

export function todayKey(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Pure mulberry32 step returning [0, 1) and the next uint32 seed. */
export function nextRng(state: number): { readonly value: number; readonly state: number } {
  const next = (state + 0x6d2b79f5) >>> 0;
  let t = Math.imul(next ^ (next >>> 15), 1 | next);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return { value: ((t ^ (t >>> 14)) >>> 0) / 0x100000000, state: next };
}

export function seedFromRandom(random: () => number): number {
  return (Math.floor(random() * 0xffffffff) >>> 0) || 1;
}

export function dealDeck(random: () => number): number[] {
  return shuffled(random, LOT_VALUES);
}

/** Pure resolution of one simultaneous reveal against `crateSum`. */
export function resolveDuel(crateSum: number, card0: number, card1: number): Winner {
  if (crateSum === 0 || card0 === card1) return -1;
  if (crateSum > 0) return card0 > card1 ? 0 : 1;
  return card0 < card1 ? 0 : 1;
}

function clamp(n: number, low: number, high: number): number {
  return n < low ? low : n > high ? high : n;
}


function rankAmongAbs(target: number, rem: readonly number[]): number {
  const total = rem.length + 1;
  ALL_ABS[0] = target;
  for (let i = 0; i < rem.length; i++) ALL_ABS[i + 1] = Math.abs(rem[i]);
  for (let i = 1; i < total; i++) {
    const key = ALL_ABS[i];
    let j = i - 1;
    while (j >= 0 && ALL_ABS[j] > key) {
      ALL_ABS[j + 1] = ALL_ABS[j];
      j--;
    }
    ALL_ABS[j + 1] = key;
  }
  let first = -1;
  let last = -1;
  for (let i = 0; i < total; i++) {
    if (ALL_ABS[i] === target) {
      if (first < 0) first = i;
      last = i;
    }
  }
  return first < 0 ? 0 : (first + last) / 2;
}


/**
 * Pure opponent decision function. Receives ONLY public state (both remaining hands
 * are public because starting hands were 1..12 and past reveals are public).
 * Never receives or reads the player's pending unrevealed card.
 */
export function chooseComputerCard(
  level: LevelId,
  crateValue: number,
  remainingCrates: readonly number[],
  myHand: readonly number[],
  oppHand: readonly number[],
  random: () => number,
): number {
  const k = myHand.length;
  if (k <= 0) return 0;
  if (k === 1) return myHand[0];

  if (level === 'facile') {
    if (crateValue === 0) {
      const cap = Math.max(1, Math.ceil(k / 2));
      return myHand[Math.floor(random() * cap)];
    }
    const eff = crateValue < 0 ? Math.abs(crateValue) * 0.55 : crateValue;
    const rank = rankAmongAbs(eff, remainingCrates);
    const baseIdx = Math.round(rank);
    const jitter = Math.floor(random() * 7) - 3;
    return myHand[clamp(baseIdx + jitter, 0, k - 1)];
  }

  if (level === 'moyen') {
    if (crateValue === 0) return myHand[0];
    const rank = rankAmongAbs(Math.abs(crateValue), remainingCrates);
    const baseIdx = clamp(Math.round(rank), 0, k - 1);
    const altIdx = baseIdx > 0 ? baseIdx - 1 : Math.min(k - 1, baseIdx + 1);
    return myHand[random() < 0.65 ? baseIdx : altIdx];
  }

  const oppLen = oppHand.length;
  if (oppLen <= 0 || crateValue === 0) return myHand[0];

  // Difficile: quantal-response solver over exact immediate margin plus pairwise
  // remaining-hand continuation value scaled by remaining pot magnitude.
  let remAbsSum = 0;
  for (let i = 0; i < remainingCrates.length; i++) remAbsSum += Math.abs(remainingCrates[i]);

  let baseDom = 0;
  for (let j = 0; j < oppLen; j++) OPP_DOM[j] = 0;
  for (let i = 0; i < k; i++) {
    const ci = myHand[i];
    let rowDom = 0;
    for (let j = 0; j < oppLen; j++) {
      const cj = oppHand[j];
      if (ci > cj) {
        rowDom += 1;
        OPP_DOM[j] += 1;
      } else if (ci < cj) {
        rowDom -= 1;
        OPP_DOM[j] -= 1;
      }
    }
    MY_DOM[i] = rowDom;
    baseDom += rowDom;
  }

  const absCrate = Math.abs(crateValue);
  const rank = clamp(rankAmongAbs(absCrate, remainingCrates), 0, oppLen - 1);
  let priorSum = 0;
  for (let j = 0; j < oppLen; j++) {
    const w = Math.exp(-Math.abs(j - rank) / OPP_PRIOR_SIGMA);
    PRIOR_COL[j] = w;
    priorSum += w;
  }
  const invPrior = 1 / priorSum;
  for (let j = 0; j < oppLen; j++) PRIOR_COL[j] *= invPrior;

  const canContinue = k > 1 && oppLen > 1 && remAbsSum > 0;
  const contScale = canContinue ? remAbsSum / ((k - 1) * (oppLen - 1)) : 0;

  let maxEv = -Infinity;
  for (let i = 0; i < k; i++) {
    const ci = myHand[i];
    const rowDom = MY_DOM[i];
    let ev = 0;
    for (let j = 0; j < oppLen; j++) {
      const cj = oppHand[j];
      const sgn = ci > cj ? 1 : ci < cj ? -1 : 0;
      const imm = sgn * absCrate;
      const cont = canContinue ? contScale * (baseDom - rowDom - OPP_DOM[j] + sgn) : 0;
      ev += PRIOR_COL[j] * (imm + cont - 1e-4 * (ci - cj));
    }
    EV_ROW[i] = ev;
    if (ev > maxEv) maxEv = ev;
  }

  let probSum = 0;
  for (let i = 0; i < k; i++) {
    const p = Math.exp((EV_ROW[i] - maxEv) / QRE_TEMP);
    PROB_ROW[i] = p;
    probSum += p;
  }
  const roll = random() * probSum;
  let acc = 0;
  for (let i = 0; i < k; i++) {
    acc += PROB_ROW[i];
    if (roll <= acc) return myHand[i];
  }
  return myHand[k - 1];
}

/** Human-style quantile + occasional switch player used in tournament verification. */
export function chooseQuantileBot(
  crateValue: number,
  remainingCrates: readonly number[],
  myHand: readonly number[],
  random: () => number,
): number {
  const k = myHand.length;
  if (k <= 1) return myHand[0] ?? 0;
  if (crateValue === 0) return myHand[0];
  const rank = rankAmongAbs(Math.abs(crateValue), remainingCrates);
  const idx = clamp(Math.round(rank), 0, k - 1);
  if (random() < 0.14 && k >= 3 && idx === k - 1) return myHand[0];
  return myHand[idx];
}

function commitNextAi(state: State): State {
  if (state.mode === 'duo' || state.turn >= HAND_SIZE) {
    return { ...state, pendingAiCard: 0 };
  }
  const crateVal = currentCrateValue(state);
  const rem = remainingDeck(state);
  const aiHand = remainingCards(state.usedMask1);
  const oppHand = remainingCards(state.usedMask0);
  let rng = state.rngState;
  const pull = () => {
    const step = nextRng(rng);
    rng = step.state;
    return step.value;
  };
  const aiLevel: LevelId = state.mode === 'jour' ? 'difficile' : state.level;
  const card = chooseComputerCard(aiLevel, crateVal, rem, aiHand, oppHand, pull);
  return { ...state, rngState: rng, pendingAiCard: card };
}

export function createState(
  mode: ModeId,
  level: LevelId,
  deck: readonly number[],
  rngState = 1,
  dayKey = '',
  fixedAiCard?: number,
): State {
  const effectiveLevel: LevelId = mode === 'jour' ? 'difficile' : level;
  const base: State = {
    mode,
    level: effectiveLevel,
    deck: deck.slice(0, HAND_SIZE),
    turn: 0,
    usedMask0: 0,
    usedMask1: 0,
    rollover: [],
    score0: 0,
    score1: 0,
    hintsUsed: 0,
    rngState: rngState >>> 0,
    dayKey,
    history: [],
    pendingAiCard: 0,
    seat0Card: 0,
    hintTurn: -1,
    seat0Locked: false,
    returnToSeat0: false,
    revealPending: false,
  };
  if (fixedAiCard !== undefined && mode !== 'duo' && isCardAvailable(0, fixedAiCard)) {
    return { ...base, pendingAiCard: fixedAiCard };
  }
  return commitNextAi(base);
}

/** Resolves a simultaneous turn for both seats. Returns null if either card is illegal. */
export function resolveTurn(state: State, card0: number, card1: number): State | null {
  if (state.turn >= HAND_SIZE) return null;
  if (!isCardAvailable(state.usedMask0, card0) || !isCardAvailable(state.usedMask1, card1)) return null;
  const crate = state.deck[state.turn];
  const crateSum = sumOf(state.rollover) + crate;
  const winner = resolveDuel(crateSum, card0, card1);
  let score0 = state.score0;
  let score1 = state.score1;
  let rollover: number[];
  if (winner === 0) {
    score0 += crateSum;
    rollover = [];
  } else if (winner === 1) {
    score1 += crateSum;
    rollover = [];
  } else {
    rollover = state.turn === HAND_SIZE - 1 ? [] : [...state.rollover, crate];
  }
  const record: TurnRecord = { turn: state.turn, crate, crateSum, card0, card1, winner };
  const next: State = {
    ...state,
    turn: state.turn + 1,
    usedMask0: state.usedMask0 | cardBit(card0),
    usedMask1: state.usedMask1 | cardBit(card1),
    rollover,
    score0,
    score1,
    history: [...state.history, record],
    pendingAiCard: 0,
    seat0Card: 0,
    hintTurn: -1,
    seat0Locked: false,
    returnToSeat0: state.mode === 'duo' && state.turn + 1 < HAND_SIZE,
    revealPending: false,
  };
  return commitNextAi(next);
}

/** Plays the player's card against the already-committed computer card. */
export function playVsComputer(state: State, card0: number): State | null {
  if (state.mode === 'duo' || state.turn >= HAND_SIZE || state.pendingAiCard <= 0) return null;
  return resolveTurn(state, card0, state.pendingAiCard);
}

/** Seat 0 lays a hidden card in two-player pass-and-play mode. */
export function layDuoSeat0(state: State, card0: number): State | null {
  if (state.mode !== 'duo' || state.turn >= HAND_SIZE || state.seat0Card !== 0 || state.returnToSeat0) return null;
  if (!isCardAvailable(state.usedMask0, card0)) return null;
  return { ...state, seat0Card: card0, seat0Locked: false, returnToSeat0: false };
}

/** Seat 0 takes back an unrevealed face-down card before Seat 1 views the screen. */
export function undoDuoSeat0(state: State): State | null {
  if (state.mode !== 'duo' || state.turn >= HAND_SIZE || state.seat0Card === 0 || state.seat0Locked) return null;
  return { ...state, seat0Card: 0 };
}

/** Locks Seat 0's sealed card once Seat 1 opens their hand in duo mode. */
export function lockDuoSeat0(state: State): State | null {
  if (state.mode !== 'duo' || state.turn >= HAND_SIZE || state.seat0Card === 0) return null;
  return state.seat0Locked ? state : { ...state, seat0Locked: true };
}

/** Confirms that Seat 0 has taken back the device before starting the next duo turn. */
export function confirmDuoReturn(state: State): State | null {
  if (state.mode !== 'duo' || state.turn >= HAND_SIZE || !state.returnToSeat0) return null;
  return { ...state, returnToSeat0: false };
}

/** Seat 1 chooses a card in duo mode and reveals both cards simultaneously. */
export function playDuoSeat1(state: State, card1: number): State | null {
  if (state.mode !== 'duo' || state.turn >= HAND_SIZE || state.seat0Card === 0) return null;
  return resolveTurn(state, state.seat0Card, card1);
}

export function spendHint(state: State): State | null {
  if (state.mode === 'duo' || state.turn >= HAND_SIZE || hintsLeft(state) <= 0) return null;
  return { ...state, hintsUsed: state.hintsUsed + 1, hintTurn: state.turn };
}

/** Tactical 2-to-3-card bracket based strictly on public crates and remaining hand. */
export function computeHint(state: State): HintAdvice | null {
  if (state.turn >= HAND_SIZE) return null;
  const hand = remainingCards(state.usedMask0);
  if (hand.length === 0) return null;
  const crateValue = currentCrateValue(state);
  if (crateValue === 0) {
    return { crateValue, low: hand[0], high: hand[Math.min(1, hand.length - 1)], kind: 'neutral' };
  }
  const rem = remainingDeck(state);
  const rank = Math.round(rankAmongAbs(Math.abs(crateValue), rem));
  const loIdx = clamp(rank - 1, 0, hand.length - 1);
  const hiIdx = clamp(rank + 1, 0, hand.length - 1);
  const kind: HintAdvice['kind'] = crateValue < 0
    ? 'soaked'
    : crateValue >= 7
      ? 'major'
      : crateValue >= 4
        ? 'medium'
        : 'small';
  return { crateValue, low: hand[loIdx], high: hand[hiIdx], kind };
}

/** Runs paired duplicate-seed rounds comparing two strategies with zero seat bias. */
export function measureMatchup(
  stratA: (crateValue: number, rem: readonly number[], myHand: readonly number[], oppHand: readonly number[], rng: () => number) => number,
  stratB: (crateValue: number, rem: readonly number[], myHand: readonly number[], oppHand: readonly number[], rng: () => number) => number,
  deals = 200,
  seed = 1337,
): { readonly aWinRate: number; readonly seat0WinRate: number; readonly draws: number; readonly rounds: number } {
  let rngState = seed >>> 0;
  const draw = () => {
    const step = nextRng(rngState);
    rngState = step.state;
    return step.value;
  };
  let aWins = 0;
  let seat0Wins = 0;
  let draws = 0;
  const total = deals * 2;
  for (let d = 0; d < deals; d++) {
    const deck = dealDeck(draw);
    const dealRngA = seedFromRandom(draw);
    const dealRngB = seedFromRandom(draw);
    for (let swap = 0; swap < 2; swap++) {
      let sA = dealRngA;
      let sB = dealRngB;
      const rngA = () => {
        const step = nextRng(sA);
        sA = step.state;
        return step.value;
      };
      const rngB = () => {
        const step = nextRng(sB);
        sB = step.state;
        return step.value;
      };
      let st = createState('duo', 'moyen', deck, 1);
      while (!isComplete(st)) {
        const val = currentCrateValue(st);
        const rem = remainingDeck(st);
        const h0 = remainingCards(st.usedMask0);
        const h1 = remainingCards(st.usedMask1);
        const c0 = swap === 0 ? stratA(val, rem, h0, h1, rngA) : stratB(val, rem, h0, h1, rngB);
        const c1 = swap === 0 ? stratB(val, rem, h1, h0, rngB) : stratA(val, rem, h1, h0, rngA);
        st = resolveTurn(st, c0, c1)!;
      }
      if (st.score0 === st.score1) {
        draws++;
      } else {
        const s0Won = st.score0 > st.score1;
        if (s0Won) seat0Wins++;
        const aWon = swap === 0 ? s0Won : !s0Won;
        if (aWon) aWins++;
      }
    }
  }
  const decisive = Math.max(1, total - draws);
  return { aWinRate: aWins / decisive, seat0WinRate: seat0Wins / decisive, draws, rounds: total };
}

// Serialization & strict parsing -----------------------------------------------------------------

function isExactDeck(values: readonly number[]): boolean {
  if (values.length !== HAND_SIZE) return false;
  const counts = new Map<number, number>();
  for (const v of LOT_VALUES) counts.set(v, (counts.get(v) ?? 0) + 1);
  for (const v of values) {
    const left = counts.get(v) ?? 0;
    if (left <= 0) return false;
    counts.set(v, left - 1);
  }
  return true;
}

/** Encodes the full round state including RNG state, hints used, history and hidden pending card. */
export function writeSave(state: State): string {
  const deck = state.deck.join(',');
  const roll = state.rollover.length > 0 ? state.rollover.join(',') : '-';
  const hist = state.history.length > 0 ? state.history.map((h) => `${h.card0}:${h.card1}`).join(',') : '-';
  const day = state.dayKey || '-';
  const duoFlags = (state.seat0Locked ? 1 : 0) | (state.returnToSeat0 ? 2 : 0) | (state.revealPending ? 4 : 0);
  return [
    'v2',
    state.mode,
    state.level,
    String(state.turn),
    deck,
    state.usedMask0.toString(16),
    state.usedMask1.toString(16),
    roll,
    String(state.score0),
    String(state.score1),
    String(state.hintsUsed),
    String(state.rngState >>> 0),
    day,
    hist,
    String(state.pendingAiCard),
    String(state.seat0Card),
    String(state.hintTurn),
    String(duoFlags),
  ].join('|') + '.';
}

/** Strictly parses and replays saved state; returns null on any malformed or forged field. */
export function parseSave(text: string): State | null {
  if (text.length > 600 || !text.endsWith('.')) return null;
  const parts = text.slice(0, -1).split('|');
  if (parts.length !== 18 || parts[0] !== 'v2') return null;
  const [
    , modeRaw, levelRaw, turnRaw, deckRaw, mask0Raw, mask1Raw, rollRaw,
    score0Raw, score1Raw, hintsRaw, rngRaw, dayRaw, histRaw, aiRaw, seat0Raw,
    hintTurnRaw, duoFlagsRaw,
  ] = parts;
  if (!isModeId(modeRaw) || !isLevelId(levelRaw)) return null;
  if (modeRaw === 'jour' && levelRaw !== 'difficile') return null;
  if (!/^\d{1,2}$/.test(turnRaw)) return null;
  const turn = Number(turnRaw);
  if (turn < 0 || turn > HAND_SIZE) return null;

  const deckParts = deckRaw.split(',');
  if (deckParts.length !== HAND_SIZE || !deckParts.every((p) => SIGNED_RE.test(p))) return null;
  const deck = deckParts.map(Number);
  if (!isExactDeck(deck)) return null;

  if (!MASK_RE.test(mask0Raw) || !MASK_RE.test(mask1Raw)) return null;
  const usedMask0 = Number.parseInt(mask0Raw, 16);
  const usedMask1 = Number.parseInt(mask1Raw, 16);
  if (usedMask0 > FULL_MASK || usedMask1 > FULL_MASK) return null;
  if (popCount(usedMask0) !== turn || popCount(usedMask1) !== turn) return null;

  if (!SIGNED_RE.test(score0Raw) || !SIGNED_RE.test(score1Raw)) return null;
  const score0 = Number(score0Raw);
  const score1 = Number(score1Raw);
  if (score0 < -MAX_ABS_SUM || score0 > MAX_ABS_SUM || score1 < -MAX_ABS_SUM || score1 > MAX_ABS_SUM) return null;

  if (!/^\d$/.test(hintsRaw)) return null;
  const hintsUsed = Number(hintsRaw);
  if (hintsUsed > HINT_LIMIT || (modeRaw === 'duo' && hintsUsed > 0)) return null;

  if (!UINT_RE.test(rngRaw)) return null;
  const rngState = Number(rngRaw);
  if (!Number.isInteger(rngState) || rngState < 0 || rngState > 0xffffffff) return null;

  let dayKey = '';
  if (dayRaw !== '-') {
    if (!DATE_RE.test(dayRaw)) return null;
    dayKey = dayRaw;
  }

  let rollover: number[] = [];
  if (rollRaw !== '-') {
    const rParts = rollRaw.split(',');
    if (rParts.length > HAND_SIZE || !rParts.every((p) => SIGNED_RE.test(p))) return null;
    rollover = rParts.map(Number);
  }

  const histTokens = histRaw === '-' ? [] : histRaw.split(',');
  if (histTokens.length !== turn) return null;

  // Replay history from turn 0 to guarantee masks, scores and rollover are authentic.
  let replayMask0 = 0;
  let replayMask1 = 0;
  let replayScore0 = 0;
  let replayScore1 = 0;
  let replayRoll: number[] = [];
  const history: TurnRecord[] = [];
  for (let t = 0; t < turn; t++) {
    const m = PAIR_RE.exec(histTokens[t]);
    if (!m) return null;
    const c0 = Number(m[1]);
    const c1 = Number(m[2]);
    if (!isCardAvailable(replayMask0, c0) || !isCardAvailable(replayMask1, c1)) return null;
    const crate = deck[t];
    const crateSum = sumOf(replayRoll) + crate;
    const winner = resolveDuel(crateSum, c0, c1);
    if (winner === 0) {
      replayScore0 += crateSum;
      replayRoll = [];
    } else if (winner === 1) {
      replayScore1 += crateSum;
      replayRoll = [];
    } else {
      replayRoll = t === HAND_SIZE - 1 ? [] : [...replayRoll, crate];
    }
    replayMask0 |= cardBit(c0);
    replayMask1 |= cardBit(c1);
    history.push({ turn: t, crate, crateSum, card0: c0, card1: c1, winner });
  }
  if (replayMask0 !== usedMask0 || replayMask1 !== usedMask1) return null;
  if (replayScore0 !== score0 || replayScore1 !== score1) return null;
  if (replayRoll.length !== rollover.length || replayRoll.some((v, i) => v !== rollover[i])) return null;

  if (!/^\d{1,2}$/.test(aiRaw) || !/^\d{1,2}$/.test(seat0Raw)) return null;
  const pendingAiCard = Number(aiRaw);
  const seat0Card = Number(seat0Raw);
  if (modeRaw === 'duo' || turn >= HAND_SIZE) {
    if (pendingAiCard !== 0) return null;
  } else if (!isCardAvailable(usedMask1, pendingAiCard)) {
    return null;
  }
  if (modeRaw !== 'duo' || turn >= HAND_SIZE) {
    if (seat0Card !== 0) return null;
  } else if (seat0Card !== 0 && !isCardAvailable(usedMask0, seat0Card)) {
    return null;
  }

  if (!HINT_TURN_RE.test(hintTurnRaw)) return null;
  const hintTurn = Number(hintTurnRaw);
  if (hintTurn !== -1 && (modeRaw === 'duo' || turn >= HAND_SIZE || hintsUsed <= 0 || hintTurn !== turn)) {
    return null;
  }

  if (!DUO_FLAGS_RE.test(duoFlagsRaw)) return null;
  const duoFlags = Number(duoFlagsRaw);
  const seat0Locked = (duoFlags & 1) !== 0;
  const returnToSeat0 = (duoFlags & 2) !== 0;
  const revealPending = (duoFlags & 4) !== 0;
  if (seat0Locked && (modeRaw !== 'duo' || turn >= HAND_SIZE || seat0Card === 0)) return null;
  if (returnToSeat0 && (modeRaw !== 'duo' || turn === 0 || turn >= HAND_SIZE || seat0Card !== 0)) return null;
  if (revealPending && (turn === 0 || seat0Card !== 0 || hintTurn !== -1 || (modeRaw === 'duo' && turn < HAND_SIZE && !returnToSeat0))) return null;

  return {
    mode: modeRaw,
    level: levelRaw,
    deck,
    turn,
    usedMask0,
    usedMask1,
    rollover,
    score0,
    score1,
    hintsUsed,
    rngState: rngState >>> 0,
    dayKey,
    history,
    pendingAiCard,
    seat0Card,
    hintTurn,
    seat0Locked,
    returnToSeat0,
    revealPending,
  };
}

export function writeProgress(p: Progress): string {
  return `v1:f=${p.facile.wins}/${p.facile.best},m=${p.moyen.wins}/${p.moyen.best},d=${p.difficile.wins}/${p.difficile.best},j=${p.dailyStars}`;
}

export function parseProgress(text: string): Progress {
  const m = PROGRESS_RE.exec(text);
  if (!m) return EMPTY_PROGRESS;
  const nums = m.slice(1).map(Number);
  const [fw, fb, mw, mb, dw, db, j] = nums;
  if (fw > 999 || mw > 999 || dw > 999) return EMPTY_PROGRESS;
  if (fb > MAX_MARGIN_STORED || mb > MAX_MARGIN_STORED || db > MAX_MARGIN_STORED) return EMPTY_PROGRESS;
  return {
    facile: { wins: fw, best: fb },
    moyen: { wins: mw, best: mb },
    difficile: { wins: dw, best: db },
    dailyStars: j,
  };
}

export function recordResult(progress: Progress, mode: ModeId, level: LevelId, margin: number, hintsUsed: number): Progress {
  if (mode === 'duo') return progress;
  const effective: LevelId = mode === 'jour' ? 'difficile' : level;
  const prev = progress[effective];
  const won = margin > 0;
  const stored = won ? Math.min(MAX_MARGIN_STORED, SCORE_OFFSET + margin) : prev.best;
  const nextLevel: LevelProgress = {
    wins: won ? Math.min(999, prev.wins + 1) : prev.wins,
    best: Math.max(prev.best, stored),
  };
  const nextStars = mode === 'jour' ? Math.max(progress.dailyStars, dailyStarsOf(margin, hintsUsed)) : progress.dailyStars;
  return {
    ...progress,
    [effective]: nextLevel,
    dailyStars: nextStars,
  };
}
