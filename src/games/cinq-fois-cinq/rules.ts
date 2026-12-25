/**
 * Pure rules of Cinq fois cinq: a 5 x 5 card grid with 10 scored lines (5 rows, 5 columns).
 * No DOM, no GL, no clock. Every tuning constant lives at the top of this file.
 */
import { createRandom, shuffled } from '../../core/random';
import { type Card, cardOf, PACK, rankOf, SUITS, suitOf } from '../../patience/cards';

export const GRID = 5;
export const CELLS = GRID * GRID;
export const LINES = GRID * 2;
export const DECK_SIZE = CELLS;
export const MAX_SCORE = 750;

export type LevelId = 'facile' | 'moyen' | 'difficile';
export type ModeId = 'libre' | 'jour';
export const LEVEL_IDS: readonly LevelId[] = ['facile', 'moyen', 'difficile'];
export const MODE_IDS: readonly ModeId[] = ['libre', 'jour'];

export type FigureId = 'none' | 'pair' | 'twoPairs' | 'three' | 'straight' | 'flush' | 'full' | 'four' | 'straightFlush';

export const FIGURE_ORDER: readonly FigureId[] = [
  'none', 'pair', 'twoPairs', 'three', 'straight', 'flush', 'full', 'four', 'straightFlush',
];

/** Points awarded to each completed line. Single place to tune the scoring scale. */
export const FIGURE_POINTS: Readonly<Record<FigureId, number>> = {
  none: 0,
  pair: 2,
  twoPairs: 5,
  three: 10,
  straight: 15,
  flush: 20,
  full: 25,
  four: 50,
  straightFlush: 75,
};

export interface LevelRule {
  /** Number of upcoming cards visible after the card in hand. */
  readonly preview: number;
  /** Target score to reach at the end of the round. */
  readonly target: number;
  /** Maximum number of single-card undos per round. */
  readonly undoLimit: number;
  /** Maximum number of hints per round. */
  readonly hintLimit: number;
}

/** Per-level settings. Single place to tune targets, preview depth, undo and hint counts. */
export const LEVEL_CONFIG: Readonly<Record<LevelId, LevelRule>> = {
  facile: { preview: 3, target: 90, undoLimit: 3, hintLimit: 2 },
  moyen: { preview: 1, target: 80, undoLimit: 0, hintLimit: 2 },
  difficile: { preview: 0, target: 70, undoLimit: 0, hintLimit: 2 },
};

/** Ordered straight windows (ace low 1-2-3-4-5 through ace high 10-11-12-13-1). Never wraps. */
const STRAIGHT_WINDOWS: readonly (readonly number[])[] = [
  [1, 2, 3, 4, 5],
  [2, 3, 4, 5, 6],
  [3, 4, 5, 6, 7],
  [4, 5, 6, 7, 8],
  [5, 6, 7, 8, 9],
  [6, 7, 8, 9, 10],
  [7, 8, 9, 10, 11],
  [8, 9, 10, 11, 12],
  [9, 10, 11, 12, 13],
  [10, 11, 12, 13, 1],
];

const RANKS = 'A23456789TJQK';
const SIGNS = 'SHCD';
const CARD_RE = /^[A23456789TJQK][SHCD]$/;
const PROGRESS_RE = /^v1:f=(\d{1,3}),m=(\d{1,3}),d=(\d{1,3})$/;

export interface LineScore {
  readonly figure: FigureId;
  readonly points: number;
  readonly complete: boolean;
}

export interface LinePreview {
  readonly now: FigureId;
  readonly best: FigureId;
  readonly complete: boolean;
}

export interface State {
  readonly level: LevelId;
  readonly mode: ModeId;
  /** The 25 cards dealt in order for this round. */
  readonly deck: readonly Card[];
  /** Grid slots (row * 5 + col): card index 0..51 or -1 when empty. */
  readonly grid: readonly number[];
  /** How many cards from deck have been placed (0..25). */
  readonly placed: number;
  /** Number of undos already spent this round. */
  readonly undoUsed: number;
  /** True only immediately after a placement when undoLimit allows taking it back. */
  readonly canUndo: boolean;
  /** Index 0..24 of the most recently placed square, or -1 if none. */
  readonly lastSquare: number;
  /** Number of hints already spent this round. */
  readonly hintsUsed: number;
  /** Square 0..24 of the active paid hint for the current hand card, or -1 if none. */
  readonly hintSquare: number;
  /** Local date key (YYYY-MM-DD) captured at creation for a daily round, or ''. */
  readonly dayKey: string;
}

export interface Progress {
  readonly facile: number;
  readonly moyen: number;
  readonly difficile: number;
}

export const EMPTY_PROGRESS: Progress = { facile: 0, moyen: 0, difficile: 0 };

export const isLevelId = (value: string): value is LevelId =>
  value === 'facile' || value === 'moyen' || value === 'difficile';

export const isModeId = (value: string): value is ModeId =>
  value === 'libre' || value === 'jour';

export const rowOf = (square: number): number => Math.floor(square / GRID);
export const colOf = (square: number): number => square % GRID;
export const squareOf = (row: number, col: number): number => row * GRID + col;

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

export function dealDeck(random: () => number): Card[] {
  return shuffled(random, PACK).slice(0, DECK_SIZE);
}

export function createState(level: LevelId, mode: ModeId, deck: readonly Card[], dayKey = ''): State {
  return {
    level,
    mode,
    deck: deck.slice(0, DECK_SIZE),
    grid: Array.from({ length: CELLS }, () => -1),
    placed: 0,
    undoUsed: 0,
    canUndo: false,
    lastSquare: -1,
    hintsUsed: 0,
    hintSquare: -1,
    dayKey,
  };
}

export const currentCard = (state: State): Card | null =>
  (state.placed < DECK_SIZE ? state.deck[state.placed] : null);

export function previewCards(state: State): Card[] {
  const count = LEVEL_CONFIG[state.level].preview;
  if (count <= 0 || state.placed >= DECK_SIZE) return [];
  return state.deck.slice(state.placed + 1, Math.min(DECK_SIZE, state.placed + 1 + count));
}

export const remainingCount = (state: State): number => Math.max(0, DECK_SIZE - state.placed);

export const canUndoNow = (state: State): boolean =>
  state.canUndo && state.lastSquare >= 0 && state.undoUsed < LEVEL_CONFIG[state.level].undoLimit;

export const hintsLeft = (state: State): number =>
  Math.max(0, LEVEL_CONFIG[state.level].hintLimit - state.hintsUsed);

export const undosLeft = (state: State): number =>
  Math.max(0, LEVEL_CONFIG[state.level].undoLimit - state.undoUsed);

export const isComplete = (state: State): boolean => state.placed >= DECK_SIZE;

export function lineSquares(line: number): number[] {
  if (line < GRID) return Array.from({ length: GRID }, (_, c) => line * GRID + c);
  const col = line - GRID;
  return Array.from({ length: GRID }, (_, r) => r * GRID + col);
}

export function lineCards(grid: readonly number[], line: number): Card[] {
  const cards: Card[] = [];
  if (line < GRID) {
    const start = line * GRID;
    for (let c = 0; c < GRID; c++) {
      const card = grid[start + c];
      if (card >= 0) cards.push(card);
    }
  } else {
    const col = line - GRID;
    for (let r = 0; r < GRID; r++) {
      const card = grid[r * GRID + col];
      if (card >= 0) cards.push(card);
    }
  }
  return cards;
}

/** Places the card in hand into an empty square. Returns null if the move is illegal. */
export function placeCard(state: State, square: number): State | null {
  if (state.placed >= DECK_SIZE || square < 0 || square >= CELLS || state.grid[square] >= 0) return null;
  const grid = state.grid.slice();
  grid[square] = state.deck[state.placed];
  const rule = LEVEL_CONFIG[state.level];
  return {
    ...state,
    grid,
    placed: state.placed + 1,
    canUndo: rule.undoLimit > 0 && state.undoUsed < rule.undoLimit,
    lastSquare: square,
    hintSquare: -1,
  };
}

/** Undoes the single most recent placement when allowed at this level. */
export function undoLast(state: State): State | null {
  if (!canUndoNow(state)) return null;
  const grid = state.grid.slice();
  grid[state.lastSquare] = -1;
  return {
    ...state,
    grid,
    placed: state.placed - 1,
    undoUsed: state.undoUsed + 1,
    canUndo: false,
    lastSquare: -1,
    hintSquare: -1,
  };
}

export function spendHint(state: State, square = -1): State | null {
  if (hintsLeft(state) <= 0 || state.placed >= DECK_SIZE) return null;
  if (square >= 0 && (square >= CELLS || state.grid[square] >= 0)) return null;
  return { ...state, hintsUsed: state.hintsUsed + 1, hintSquare: square };
}

// Reusable scratch buffers for allocation-free hand evaluation and heuristic search.
const rankBuf = new Int32Array(14);
const suitBuf = new Int32Array(4);
const unseenRankBuf = new Int32Array(14);
const unseenSuitBuf = new Int32Array(4);
const unseenCardBuf = new Uint8Array(52);
const extraRankBuf = new Int32Array(14);

function isFiveCardStraight(counts: Int32Array): boolean {
  let min = 14;
  let max = 0;
  for (let r = 1; r <= 13; r++) {
    if (counts[r] !== 1) {
      if (counts[r] > 1) return false;
      continue;
    }
    if (r < min) min = r;
    if (r > max) max = r;
  }
  if (max - min === 4) return true;
  return counts[1] === 1 && counts[10] === 1 && counts[11] === 1 && counts[12] === 1 && counts[13] === 1;
}

/** Evaluates any line of 0..5 cards. Straight, one suit, full house and suit straight need 5 cards. */
export function evaluateLine(cards: readonly Card[]): LineScore {
  const n = cards.length;
  if (n === 0) return { figure: 'none', points: 0, complete: false };
  rankBuf.fill(0);
  suitBuf.fill(0);
  for (let i = 0; i < n; i++) {
    const c = cards[i];
    rankBuf[rankOf(c)]++;
    suitBuf[suitOf(c)]++;
  }
  let maxCount = 0;
  let pairs = 0;
  for (let r = 1; r <= 13; r++) {
    const k = rankBuf[r];
    if (k > maxCount) maxCount = k;
    if (k === 2) pairs++;
  }
  let figure: FigureId = 'none';
  if (n === GRID) {
    const sameSuit = suitBuf[0] === GRID || suitBuf[1] === GRID || suitBuf[2] === GRID || suitBuf[3] === GRID;
    const straight = isFiveCardStraight(rankBuf);
    if (sameSuit && straight) figure = 'straightFlush';
    else if (maxCount === 4) figure = 'four';
    else if (maxCount === 3 && pairs === 1) figure = 'full';
    else if (sameSuit) figure = 'flush';
    else if (straight) figure = 'straight';
    else if (maxCount === 3) figure = 'three';
    else if (pairs === 2) figure = 'twoPairs';
    else if (pairs === 1) figure = 'pair';
  } else {
    if (maxCount >= 4) figure = 'four';
    else if (maxCount === 3) figure = 'three';
    else if (pairs >= 2) figure = 'twoPairs';
    else if (pairs === 1) figure = 'pair';
  }
  return { figure, points: FIGURE_POINTS[figure], complete: n === GRID };
}

export function scoreAllLines(grid: readonly number[]): LineScore[] {
  const scores: LineScore[] = [];
  for (let line = 0; line < LINES; line++) scores.push(evaluateLine(lineCards(grid, line)));
  return scores;
}

export function totalScore(grid: readonly number[]): number {
  let sum = 0;
  for (let line = 0; line < LINES; line++) {
    const cards = lineCards(grid, line);
    if (cards.length === GRID) sum += evaluateLine(cards).points;
  }
  return sum;
}

/** Fills scratch unseen buffers from the 52-card pack minus visible known cards. */
function fillUnseen(grid: readonly number[], hand: Card | null, extra: readonly Card[] = []): number {
  unseenCardBuf.fill(1);
  unseenRankBuf.fill(4);
  unseenRankBuf[0] = 0;
  unseenSuitBuf.fill(13);
  let total = 52;
  const mark = (card: Card) => {
    if (card < 0 || card >= 52 || unseenCardBuf[card] === 0) return;
    unseenCardBuf[card] = 0;
    unseenRankBuf[rankOf(card)]--;
    unseenSuitBuf[suitOf(card)]--;
    total--;
  };
  for (let i = 0; i < CELLS; i++) if (grid[i] >= 0) mark(grid[i]);
  if (hand !== null) mark(hand);
  for (let i = 0; i < extra.length; i++) mark(extra[i]);
  return total;
}

function canFormWindow(counts: Int32Array, suitOnly: number): boolean {
  for (let w = 0; w < STRAIGHT_WINDOWS.length; w++) {
    const win = STRAIGHT_WINDOWS[w];
    let ok = true;
    for (let r = 1; r <= 13; r++) {
      if (counts[r] === 0) continue;
      if (counts[r] > 1 || (win[0] !== r && win[1] !== r && win[2] !== r && win[3] !== r && win[4] !== r)) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;
    for (let i = 0; i < win.length; i++) {
      const r = win[i];
      if (counts[r] > 0) continue;
      if (suitOnly >= 0) {
        if (unseenCardBuf[cardOf(suitOnly as 0 | 1 | 2 | 3, r)] === 0) {
          ok = false;
          break;
        }
      } else if (unseenRankBuf[r] === 0) {
        ok = false;
        break;
      }
    }
    if (ok) return true;
  }
  return false;
}

/** Computes the best still-reachable figure for a line using only visible cards. */
function bestReachableFigure(cards: readonly Card[], now: FigureId, complete: boolean): FigureId {
  if (complete) return now;
  const n = cards.length;
  const open = GRID - n;
  rankBuf.fill(0);
  suitBuf.fill(0);
  let distinct = 0;
  let singleSuit = -1;
  let sameSuit = true;
  for (let i = 0; i < n; i++) {
    const r = rankOf(cards[i]);
    const s = suitOf(cards[i]);
    if (rankBuf[r] === 0) distinct++;
    rankBuf[r]++;
    suitBuf[s]++;
    if (singleSuit < 0) singleSuit = s;
    else if (singleSuit !== s) sameSuit = false;
  }
  // 1. Suit straight
  if (n === 0) {
    for (const s of SUITS) if (canFormWindow(rankBuf, s)) return 'straightFlush';
  } else if (sameSuit && canFormWindow(rankBuf, singleSuit)) {
    return 'straightFlush';
  }
  // 2. Four of a kind
  for (let r = 1; r <= 13; r++) {
    const need = Math.max(0, 4 - rankBuf[r]);
    if (need <= open && unseenRankBuf[r] >= need) return 'four';
  }
  // 3. Full house (at most 2 distinct ranks already in line)
  if (distinct <= 2) {
    const present: number[] = [];
    for (let r = 1; r <= 13; r++) if (rankBuf[r] > 0) present.push(r);
    if (present.length === 2) {
      const [a, b] = present;
      const needA = Math.max(0, 3 - rankBuf[a]);
      const needB = Math.max(0, 2 - rankBuf[b]);
      if (needA + needB <= open && unseenRankBuf[a] >= needA && unseenRankBuf[b] >= needB) return 'full';
      const needA2 = Math.max(0, 2 - rankBuf[a]);
      const needB2 = Math.max(0, 3 - rankBuf[b]);
      if (needA2 + needB2 <= open && unseenRankBuf[a] >= needA2 && unseenRankBuf[b] >= needB2) return 'full';
    } else if (present.length === 1) {
      const a = present[0];
      const needA = Math.max(0, 3 - rankBuf[a]);
      if (needA <= open && unseenRankBuf[a] >= needA) {
        for (let b = 1; b <= 13; b++) if (b !== a && unseenRankBuf[b] >= 2) return 'full';
      }
      const needA2 = Math.max(0, 2 - rankBuf[a]);
      if (needA2 <= open && unseenRankBuf[a] >= needA2) {
        for (let b = 1; b <= 13; b++) if (b !== a && unseenRankBuf[b] >= 3) return 'full';
      }
    } else {
      let has3 = false;
      let pairRanks = 0;
      for (let r = 1; r <= 13; r++) {
        if (unseenRankBuf[r] >= 3) has3 = true;
        if (unseenRankBuf[r] >= 2) pairRanks++;
      }
      if (has3 && pairRanks >= 2) return 'full';
    }
  }
  // 4. Five of one suit
  if (n === 0) {
    if (SUITS.some((s) => unseenSuitBuf[s] >= GRID)) return 'flush';
  } else if (sameSuit && unseenSuitBuf[singleSuit] >= open) {
    return 'flush';
  }
  // 5. Straight
  if (canFormWindow(rankBuf, -1)) return 'straight';
  // 6. Three of a kind
  for (let r = 1; r <= 13; r++) {
    const need = Math.max(0, 3 - rankBuf[r]);
    if (need <= open && unseenRankBuf[r] >= need) return 'three';
  }
  // 7. Two pairs
  let pairs = 0;
  let singlesWithMate = 0;
  let freshPairs = 0;
  for (let r = 1; r <= 13; r++) {
    if (rankBuf[r] >= 2) pairs++;
    else if (rankBuf[r] === 1 && unseenRankBuf[r] >= 1) singlesWithMate++;
    else if (rankBuf[r] === 0 && unseenRankBuf[r] >= 2) freshPairs++;
  }
  const needPairs = Math.max(0, 2 - pairs);
  const matesUsed = Math.min(needPairs, singlesWithMate);
  const freshUsed = Math.min(needPairs - matesUsed, freshPairs);
  if (matesUsed + freshUsed >= needPairs && matesUsed + freshUsed * 2 <= open) return 'twoPairs';
  // 8. Pair
  if (pairs >= 1 || (open >= 1 && singlesWithMate >= 1) || (open >= 2 && freshPairs >= 1)) return 'pair';
  return 'none';
}

/**
 * Preview of what a row or column holds right now and what it can still become.
 * If `card` is provided, evaluates the line with that card hypothetically placed in it.
 */
export function linePreview(state: State, line: number, card?: Card): LinePreview {
  const existing = lineCards(state.grid, line);
  const cards = card === undefined ? existing : [...existing, card];
  const scored = evaluateLine(cards);
  fillUnseen(state.grid, card ?? currentCard(state));
  const best = bestReachableFigure(cards, scored.figure, scored.complete);
  return { now: scored.figure, best, complete: scored.complete };
}

function choose(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  if (k === 0 || k === n) return 1;
  const m = Math.min(k, n - k);
  let res = 1;
  for (let i = 1; i <= m; i++) res = (res * (n - m + i)) / i;
  return res;
}

/**
 * Expected point value (hope) of a line of 0..5 cards given the remaining unseen pack.
 * Reads only visible cards (placed cards, hand, and level preview cards).
 */
function lineHope(cards: readonly Card[], unseenTotal: number, previewCount: number): number {
  const n = cards.length;
  if (n === GRID) return evaluateLine(cards).points;
  const open = GRID - n;
  const denom = choose(unseenTotal, open);
  if (n === 0) return 1.44;
  rankBuf.fill(0);
  suitBuf.fill(0);
  let distinct = 0;
  let singleSuit = -1;
  let sameSuit = true;
  for (let i = 0; i < n; i++) {
    const r = rankOf(cards[i]);
    const s = suitOf(cards[i]);
    if (rankBuf[r] === 0) distinct++;
    rankBuf[r]++;
    suitBuf[s]++;
    if (singleSuit < 0) singleSuit = s;
    else if (singleSuit !== s) sameSuit = false;
  }
  let hope = 0;
  const hasDenom = denom > 0;
  const drawProb = (pool: number) => (hasDenom ? choose(pool, open) / denom : 0);

  // Five-of-one-suit expectation (boosted when known upcoming cards share this suit).
  if (sameSuit && singleSuit >= 0) {
    const avail = unseenSuitBuf[singleSuit];
    if (avail >= open) {
      const suitP = drawProb(avail);
      const boost = previewCount > 0 ? Math.min(0.4, previewCount * 0.14) : 0;
      hope += FIGURE_POINTS.flush * (suitP + (1 - suitP) * boost * (n / GRID) * (n / GRID));
    }
    if (distinct === n && canFormWindow(rankBuf, singleSuit)) {
      hope += (FIGURE_POINTS.straightFlush - FIGURE_POINTS.flush) * (open <= 1 ? 0.09 : 0.008 * n);
    }
  }

  // Straight expectation across the 10 valid windows.
  if (distinct === n) {
    let ways = 0;
    for (let w = 0; w < STRAIGHT_WINDOWS.length; w++) {
      const win = STRAIGHT_WINDOWS[w];
      let valid = true;
      for (let r = 1; r <= 13; r++) {
        if (rankBuf[r] > 0 && win[0] !== r && win[1] !== r && win[2] !== r && win[3] !== r && win[4] !== r) {
          valid = false;
          break;
        }
      }
      if (!valid) continue;
      let prod = 1;
      for (let i = 0; i < win.length; i++) {
        const r = win[i];
        if (rankBuf[r] === 0) prod *= unseenRankBuf[r];
      }
      ways += prod;
    }
    if (ways > 0 && hasDenom) {
      const fact = open === 1 ? 1 : open === 2 ? 2 : open === 3 ? 6 : 24;
      hope += FIGURE_POINTS.straight * Math.min(1, (ways / fact) / denom);
    }
  }

  // Rank-multiplicity expectations (pair, two pairs, three, full house, four).
  let maxCount = 0;
  let pairs = 0;
  let singles = 0;
  for (let r = 1; r <= 13; r++) {
    const k = rankBuf[r];
    if (k > maxCount) maxCount = k;
    if (k === 2) pairs++;
    else if (k === 1) singles++;
  }
  const restProb = (need: number, pool: number) => (need <= open && pool >= need && hasDenom
    ? (choose(pool, need) * choose(Math.max(0, unseenTotal - pool), open - need)) / denom
    : 0);

  if (maxCount === 4) {
    hope += FIGURE_POINTS.four;
  } else if (maxCount === 3) {
    if (distinct === 1) {
      const p4 = restProb(1, unseenRankBuf[rankOf(cards[0])]);
      hope += FIGURE_POINTS.four * p4 + FIGURE_POINTS.full * 0.08 + FIGURE_POINTS.three * Math.max(0, 1 - p4 - 0.08);
    } else {
      let r3 = 0;
      let r1 = 0;
      for (let r = 1; r <= 13; r++) {
        if (rankBuf[r] === 3) r3 = r;
        else if (rankBuf[r] === 1) r1 = r;
      }
      const p4 = restProb(1, unseenRankBuf[r3]);
      const pFull = restProb(1, unseenRankBuf[r1]);
      hope += FIGURE_POINTS.four * p4 + FIGURE_POINTS.full * pFull + FIGURE_POINTS.three * Math.max(0, 1 - p4 - pFull);
    }
  } else if (pairs === 2) {
    let pool = 0;
    for (let r = 1; r <= 13; r++) if (rankBuf[r] === 2) pool += unseenRankBuf[r];
    const pFull = restProb(1, pool);
    hope += FIGURE_POINTS.full * pFull + FIGURE_POINTS.twoPairs * (1 - pFull);
  } else if (pairs === 1) {
    let p3 = 0;
    let p2p = 0;
    let p4 = 0;
    for (let r = 1; r <= 13; r++) {
      if (rankBuf[r] === 2) {
        p4 += restProb(2, unseenRankBuf[r]);
        p3 += restProb(1, unseenRankBuf[r]) * 0.85;
      } else if (rankBuf[r] === 1) {
        p2p += restProb(1, unseenRankBuf[r]);
      }
    }
    const clamped = Math.min(1, p4 + p3 + p2p);
    hope += FIGURE_POINTS.four * p4 + FIGURE_POINTS.full * p3 * 0.14 + FIGURE_POINTS.three * p3
      + FIGURE_POINTS.twoPairs * p2p + FIGURE_POINTS.pair * Math.max(0, 1 - clamped);
  } else {
    let matePool = 0;
    let tripScore = 0;
    for (let r = 1; r <= 13; r++) {
      if (rankBuf[r] === 1) {
        matePool += unseenRankBuf[r];
        if (open >= 2 && unseenRankBuf[r] >= 2) tripScore += restProb(2, unseenRankBuf[r]) * FIGURE_POINTS.three;
        if (open >= 3 && unseenRankBuf[r] >= 3) tripScore += restProb(3, unseenRankBuf[r]) * FIGURE_POINTS.four;
      }
    }
    const pNoMate = open <= unseenTotal - matePool && hasDenom ? choose(unseenTotal - matePool, open) / denom : 0;
    hope += (1 - pNoMate) * (FIGURE_POINTS.pair * (1 + singles * 0.12)) + tripScore;
  }

  if (previewCount > 0 && sameSuit && singleSuit >= 0) {
    const knownSuitMatches = extraRankBuf[0];
    if (knownSuitMatches > 0) hope += knownSuitMatches * (0.4 + n * 0.25);
  }
  return hope;
}

/**
 * Simple careful player: picks the free square where the sum of the gains in hope of its
 * row and its column is best. Reads only visible cards (placed, hand, and level preview).
 */
export function bestSquare(state: State): number {
  const hand = currentCard(state);
  if (hand === null) return -1;
  const preview = previewCards(state);
  const handSuit = suitOf(hand);
  const handRank = rankOf(hand);
  const unseenTotal = fillUnseen(state.grid, hand);
  extraRankBuf.fill(0);
  let sameSuitPreview = 0;
  for (let i = 0; i < preview.length; i++) {
    extraRankBuf[rankOf(preview[i])]++;
    if (suitOf(preview[i]) === handSuit) sameSuitPreview++;
  }
  extraRankBuf[0] = sameSuitPreview;

  const base = new Float64Array(LINES);
  const after = new Float64Array(LINES);
  for (let line = 0; line < LINES; line++) {
    const cards = lineCards(state.grid, line);
    if (cards.length === GRID) continue;
    base[line] = lineHope(cards, unseenTotal, 0);
    cards.push(hand);
    const previewBoost = extraRankBuf[handRank] > 0 || sameSuitPreview > 0 ? preview.length : 0;
    after[line] = lineHope(cards, unseenTotal, previewBoost);
  }

  let best = -1;
  let bestGain = -Infinity;
  for (let sq = 0; sq < CELLS; sq++) {
    if (state.grid[sq] >= 0) continue;
    const r = rowOf(sq);
    const c = colOf(sq);
    const gain = (after[r] - base[r]) + (after[GRID + c] - base[GRID + c]);
    if (gain > bestGain) {
      bestGain = gain;
      best = sq;
    }
  }
  return best;
}

/** Random player: picks uniformly among remaining free squares. */
export function randomSquare(state: State, random: () => number): number {
  const free: number[] = [];
  for (let sq = 0; sq < CELLS; sq++) if (state.grid[sq] < 0) free.push(sq);
  if (free.length === 0) return -1;
  return free[Math.floor(random() * free.length)];
}

/** Measures target-reach rates over `rounds` games (used by rules.test.ts). */
export function measureTargets(level: LevelId, rounds = 200, seed = 101): { carefulRate: number; randomRate: number } {
  const target = LEVEL_CONFIG[level].target;
  const rng = createRandom(seed);
  let carefulHits = 0;
  let randomHits = 0;
  for (let i = 0; i < rounds; i++) {
    const deck = dealDeck(rng);
    let s1 = createState(level, 'libre', deck);
    while (!isComplete(s1)) s1 = placeCard(s1, bestSquare(s1))!;
    if (totalScore(s1.grid) >= target) carefulHits++;
    let s2 = createState(level, 'libre', deck);
    while (!isComplete(s2)) s2 = placeCard(s2, randomSquare(s2, rng))!;
    if (totalScore(s2.grid) >= target) randomHits++;
  }
  return { carefulRate: carefulHits / rounds, randomRate: randomHits / rounds };
}

// Serialization & strict parsing ------------------------------------------------------------------

const encodeCard = (card: Card): string => RANKS[rankOf(card) - 1] + SIGNS[suitOf(card)];

function decodeCard(token: string): Card | null {
  if (!CARD_RE.test(token)) return null;
  const rank = RANKS.indexOf(token[0]) + 1;
  const suit = SIGNS.indexOf(token[1]);
  if (rank < 1 || suit < 0) return null;
  return cardOf(suit as 0 | 1 | 2 | 3, rank);
}

/** Encodes the full round state for `saves`. Includes a trailing dot to detect truncation. */
export function writeSave(state: State): string {
  const deck = state.deck.map(encodeCard).join(',');
  const grid = state.grid.map((c) => (c < 0 ? '-' : encodeCard(c))).join(',');
  const last = state.lastSquare >= 0 ? String(state.lastSquare) : '-';
  const hint = state.hintSquare >= 0 ? String(state.hintSquare) : '-';
  const day = state.dayKey || '-';
  return `v1|${state.level}|${state.mode}|${deck}|${grid}|${state.placed}|${state.undoUsed}|${state.canUndo ? '1' : '0'}|${last}|${state.hintsUsed}|${hint}|${day}.`;
}

/** Strictly validates a saved round string. Returns null if any field is missing or inconsistent. */
export function parseSave(text: string): State | null {
  if (!text.endsWith('.')) return null;
  const parts = text.slice(0, -1).split('|');
  if ((parts.length !== 10 && parts.length !== 11 && parts.length !== 12) || parts[0] !== 'v1') return null;
  const [, levelRaw, modeRaw, deckRaw, gridRaw, placedRaw, undoUsedRaw, canUndoRaw, lastRaw, hintsUsedRaw, hintRaw = '-', dayRaw = '-'] = parts;
  if (!isLevelId(levelRaw) || !isModeId(modeRaw)) return null;
  const deckTokens = deckRaw.split(',');
  if (deckTokens.length !== DECK_SIZE) return null;
  const deck: Card[] = [];
  const deckSet = new Set<Card>();
  for (const token of deckTokens) {
    const card = decodeCard(token);
    if (card === null || deckSet.has(card)) return null;
    deck.push(card);
    deckSet.add(card);
  }
  if (!/^\d{1,2}$/.test(placedRaw)) return null;
  const placed = Number(placedRaw);
  if (placed < 0 || placed > DECK_SIZE) return null;
  const gridTokens = gridRaw.split(',');
  if (gridTokens.length !== CELLS) return null;
  const grid: number[] = [];
  const seenOnGrid = new Set<Card>();
  const placedSet = new Set(deck.slice(0, placed));
  for (const token of gridTokens) {
    if (token === '-') {
      grid.push(-1);
      continue;
    }
    const card = decodeCard(token);
    if (card === null || !placedSet.has(card) || seenOnGrid.has(card)) return null;
    seenOnGrid.add(card);
    grid.push(card);
  }
  if (seenOnGrid.size !== placed) return null;
  const rule = LEVEL_CONFIG[levelRaw];
  if (!/^\d$/.test(undoUsedRaw) || !/^\d$/.test(hintsUsedRaw)) return null;
  const undoUsed = Number(undoUsedRaw);
  const hintsUsed = Number(hintsUsedRaw);
  if (undoUsed > rule.undoLimit || hintsUsed > rule.hintLimit) return null;
  if (canUndoRaw !== '0' && canUndoRaw !== '1') return null;
  const canUndo = canUndoRaw === '1';
  let lastSquare = -1;
  if (lastRaw !== '-') {
    if (!/^\d{1,2}$/.test(lastRaw)) return null;
    lastSquare = Number(lastRaw);
    if (lastSquare < 0 || lastSquare >= CELLS || placed === 0 || grid[lastSquare] !== deck[placed - 1]) return null;
  }
  if (canUndo && (lastSquare < 0 || rule.undoLimit === 0 || undoUsed >= rule.undoLimit || placed === 0)) return null;
  let hintSquare = -1;
  if (hintRaw !== '-') {
    if (!/^\d{1,2}$/.test(hintRaw)) return null;
    hintSquare = Number(hintRaw);
    if (hintSquare < 0 || hintSquare >= CELLS || grid[hintSquare] >= 0 || hintsUsed === 0 || placed >= DECK_SIZE) return null;
  }
  let dayKey = '';
  if (dayRaw !== '-') {
    if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(dayRaw)) return null;
    dayKey = dayRaw;
  }
  return { level: levelRaw, mode: modeRaw, deck, grid, placed, undoUsed, canUndo, lastSquare, hintsUsed, hintSquare, dayKey };
}

export function writeProgress(progress: Progress): string {
  return `v1:f=${progress.facile},m=${progress.moyen},d=${progress.difficile}`;
}

export function parseProgress(text: string): Progress {
  const match = PROGRESS_RE.exec(text);
  if (!match) return EMPTY_PROGRESS;
  const [f, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (f > MAX_SCORE || m > MAX_SCORE || d > MAX_SCORE) return EMPTY_PROGRESS;
  return { facile: f, moyen: m, difficile: d };
}

export function withBest(progress: Progress, level: LevelId, score: number): Progress {
  if (score <= progress[level]) return progress;
  return { ...progress, [level]: score };
}
