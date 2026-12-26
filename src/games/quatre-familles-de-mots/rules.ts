import { type BoardEntry, BOARDS_EN, BOARDS_FR, type LevelKey } from './words';

export type LevelId = LevelKey;
export type Lang = 'fr' | 'en';
export type PartyMode = 'libre' | 'jour';

export const BOARDS_PER_ROUND = 2;
export const BOARDS_PER_LEVEL = 10;
export const MAX_SEALS = 4;
export const MAX_STARS = 3;
export const MAX_SELECTED = 4;
export const WORDS_PER_FAMILY = 4;
export const FAMILIES_PER_BOARD = 4;
export const WORDS_PER_BOARD = 16;
export const MAX_WORD_CHARS = 12;
export const MAX_TRIED_KEEP = 32;

export interface WordItem {
  /** Index 0..15 inside the canonical board order (family * 4 + offset). */
  readonly idx: number;
  readonly text: string;
  readonly family: 0 | 1 | 2 | 3;
  readonly tier: 0 | 1 | 2 | 3;
}

export interface RoundState {
  readonly mode: PartyMode;
  readonly lang: Lang;
  readonly level: LevelId;
  readonly seed: number;
  readonly boardIndex: 0 | 1;
  readonly boardLocalIdx: number;
  readonly board: BoardEntry;
  readonly words: readonly WordItem[];
  /** Current display permutation of word indices 0..15. */
  order: number[];
  /** Bitmask (bit 0..3) of solved families. */
  solvedMask: number;
  /** Order in which families were solved (indices 0..3) for top banner slots. */
  solvedOrder: number[];
  /** Bitmask (bit 0..3) of families that already received a two-word hint. */
  hintMask: number;
  /** Currently selected word indices (0..4 unique values in 0..15). */
  selected: number[];
  /** Selection history order is tracked by `selected` itself (last picked = last item). */
  /** Canonical sorted keys "a,b,c,d" of previously submitted wrong 4-word sets. */
  tried: string[];
  sealsLeft: number;
  hintsUsed: number;
  /** Stars earned on board 0 (kept once board 0 is finished). */
  board0Stars: number;
  elapsedMs: number;
  boardWon: boolean;
  boardLost: boolean;
}

export interface ProgressData {
  /** Per language and level: array of length BOARDS_PER_LEVEL holding best stars 0..3. */
  fr: Record<LevelId, number[]>;
  en: Record<LevelId, number[]>;
}

export function mulberry32(seed: number): () => number {
  let a = (seed | 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic daily seed for a calendar day (UTC). */
export function dailySeed(date: Date = new Date()): number {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + 1;
  const d = date.getUTCDate();
  const key = y * 10000 + m * 100 + d;
  return (((Math.imul(key, 0x85ebca6b) ^ 0x27d4eb2f) >>> 0) % 0x7ffffffe) + 1;
}

/** Case- and accent-normalized comparison key for duplicate checking. */
export function normalizeWord(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

export function boardsFor(lang: Lang, level: LevelId): readonly BoardEntry[] {
  const all = lang === 'en' ? BOARDS_EN : BOARDS_FR;
  return all.filter((b) => b.level === level);
}

/** Picks 2 distinct board indices (0..BOARDS_PER_LEVEL-1) deterministically from the seed. */
export function pickRoundBoards(lang: Lang, level: LevelId, seed: number): readonly [number, number] {
  const pool = boardsFor(lang, level);
  const rng = mulberry32((Math.imul(seed | 0, 0x9e3779b1) ^ (lang === 'en' ? 0x517cc1b7 : 0x27d4eb2f)) || 1);
  const first = Math.floor(rng() * pool.length);
  let second = Math.floor(rng() * (pool.length - 1));
  if (second >= first) second++;
  return [first, second];
}

export function buildWords(board: BoardEntry): readonly WordItem[] {
  const items: WordItem[] = [];
  for (let f = 0; f < FAMILIES_PER_BOARD; f++) {
    const fam = board.families[f];
    for (let j = 0; j < WORDS_PER_FAMILY; j++) {
      items.push({
        idx: f * WORDS_PER_FAMILY + j,
        text: fam.words[j].text,
        family: f as 0 | 1 | 2 | 3,
        tier: fam.tier,
      });
    }
  }
  return items;
}

export function shuffleArray<T>(list: readonly T[], rng: () => number): T[] {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function createBoardState(
  mode: PartyMode,
  lang: Lang,
  level: LevelId,
  seed: number,
  boardIndex: 0 | 1,
  board0Stars = 0,
  elapsedMs = 0,
): RoundState {
  const picked = pickRoundBoards(lang, level, seed);
  const localIdx = picked[boardIndex];
  const board = boardsFor(lang, level)[localIdx];
  const words = buildWords(board);
  const mix = (Math.imul(seed | 0, 0x85ebca6b) ^ Math.imul((boardIndex + 1) | 0, 0xc2b2ae35)) | 0;
  const order = shuffleArray(Array.from({ length: WORDS_PER_BOARD }, (_, i) => i), mulberry32(mix || 1));
  return {
    mode,
    lang,
    level,
    seed,
    boardIndex,
    boardLocalIdx: localIdx,
    board,
    words,
    order,
    solvedMask: 0,
    solvedOrder: [],
    hintMask: 0,
    selected: [],
    tried: [],
    sealsLeft: MAX_SEALS,
    hintsUsed: 0,
    board0Stars,
    elapsedMs: Math.max(0, Math.round(elapsedMs)),
    boardWon: false,
    boardLost: false,
  };
}

export function isFamilySolved(state: Pick<RoundState, 'solvedMask'>, family: number): boolean {
  return (state.solvedMask & (1 << family)) !== 0;
}

/** Word indices currently visible in the unsolved lower rows, preserving display order. */
export function remainingWordIndices(state: Pick<RoundState, 'order' | 'words' | 'solvedMask'>): number[] {
  const out: number[] = [];
  for (let i = 0; i < state.order.length; i++) {
    const idx = state.order[i];
    if (!isFamilySolved(state, state.words[idx].family)) out.push(idx);
  }
  return out;
}

/** Canonical sorted key for a 4-word combination so order never bypasses the duplicate guard. */
export function comboKey(indices: readonly number[]): string {
  const sorted = indices.slice().sort((a, b) => a - b);
  return `${sorted[0]},${sorted[1]},${sorted[2]},${sorted[3]}`;
}

/** Stars remaining on the current board (mistakes reduce base stars; each hint costs 1 star). */
export function currentBoardStars(sealsLeft: number, hintsUsed: number): number {
  const mistakes = MAX_SEALS - Math.max(0, Math.min(MAX_SEALS, sealsLeft));
  const base = mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1;
  return Math.max(0, base - hintsUsed);
}

/** Exact-cover partition counter over each word's declared candidate families (stops at 2). */
export function countPartitions(board: BoardEntry): number {
  const candidates: number[][] = [];
  for (let f = 0; f < FAMILIES_PER_BOARD; f++) {
    const fam = board.families[f];
    for (let j = 0; j < WORDS_PER_FAMILY; j++) {
      const also = fam.words[j].also ?? [];
      const set = new Set<number>([f, ...also]);
      candidates.push([...set]);
    }
  }
  const counts = [0, 0, 0, 0];
  let solutions = 0;

  const backtrack = (wi: number) => {
    if (solutions >= 2) return;
    if (wi === WORDS_PER_BOARD) {
      solutions++;
      return;
    }
    const opts = candidates[wi];
    for (let k = 0; k < opts.length; k++) {
      const fam = opts[k];
      if (counts[fam] >= WORDS_PER_FAMILY) continue;
      counts[fam]++;
      backtrack(wi + 1);
      counts[fam]--;
      if (solutions >= 2) return;
    }
  };
  backtrack(0);
  return solutions;
}

const HINT_PAIRS: readonly (readonly [number, number])[] = [
  [0, 1],
  [WORDS_PER_FAMILY, WORDS_PER_FAMILY + 1],
  [WORDS_PER_FAMILY * 2, WORDS_PER_FAMILY * 2 + 1],
  [WORDS_PER_FAMILY * 3, WORDS_PER_FAMILY * 3 + 1],
];

/** The 2 word indices that receive a brass link-pin hint for a given family. */
export function hintPairOf(family: number): readonly [number, number] {
  return HINT_PAIRS[family];
}

export type ToggleResult =
  | { readonly kind: 'picked'; readonly word: string; readonly count: number }
  | { readonly kind: 'unpicked'; readonly word: string; readonly count: number }
  | { readonly kind: 'full' }
  | { readonly kind: 'ignored' };

export function toggleWord(state: RoundState, wordIdx: number): ToggleResult {
  if (state.boardWon || state.boardLost || wordIdx < 0 || wordIdx >= WORDS_PER_BOARD) return { kind: 'ignored' };
  const item = state.words[wordIdx];
  if (isFamilySolved(state, item.family)) return { kind: 'ignored' };
  const pos = state.selected.indexOf(wordIdx);
  if (pos >= 0) {
    state.selected.splice(pos, 1);
    return { kind: 'unpicked', word: item.text, count: state.selected.length };
  }
  if (state.selected.length >= MAX_SELECTED) return { kind: 'full' };
  state.selected.push(wordIdx);
  return { kind: 'picked', word: item.text, count: state.selected.length };
}

export function undoSelection(state: RoundState): string | null {
  if (state.boardWon || state.boardLost || state.selected.length === 0) return null;
  const idx = state.selected.pop()!;
  return state.words[idx].text;
}

export function shuffleRemaining(state: RoundState, rng: () => number): void {
  if (state.boardWon || state.boardLost) return;
  const rem = remainingWordIndices(state);
  const shuffled = shuffleArray(rem, rng);
  let k = 0;
  for (let i = 0; i < state.order.length; i++) {
    if (!isFamilySolved(state, state.words[state.order[i]].family)) {
      state.order[i] = shuffled[k++];
    }
  }
}

export type HintResult =
  | { readonly kind: 'hinted'; readonly family: number; readonly words: readonly [string, string]; readonly starsLeft: number }
  | { readonly kind: 'no-star' }
  | { readonly kind: 'none' };

/** Links 2 words from an unsolved family without an active hint yet; costs 1 star. */
export function applyHint(state: RoundState): HintResult {
  if (state.boardWon || state.boardLost) return { kind: 'none' };
  const starsNow = currentBoardStars(state.sealsLeft, state.hintsUsed);
  if (starsNow <= 0) return { kind: 'no-star' };
  for (let f = 0; f < FAMILIES_PER_BOARD; f++) {
    if (isFamilySolved(state, f)) continue;
    if ((state.hintMask & (1 << f)) !== 0) continue;
    state.hintMask |= 1 << f;
    state.hintsUsed++;
    const [a, b] = hintPairOf(f);
    return {
      kind: 'hinted',
      family: f,
      words: [state.words[a].text, state.words[b].text],
      starsLeft: currentBoardStars(state.sealsLeft, state.hintsUsed),
    };
  }
  return { kind: 'none' };
}

export type SubmitResult =
  | { readonly kind: 'need-four' }
  | { readonly kind: 'duplicate' }
  | { readonly kind: 'solved'; readonly family: number; readonly boardWon: boolean; readonly autoFamily: number }
  | { readonly kind: 'one-away'; readonly sealsLeft: number; readonly lost: boolean; readonly shaken: readonly number[] }
  | { readonly kind: 'miss'; readonly sealsLeft: number; readonly lost: boolean; readonly shaken: readonly number[] };

export function submitSelection(state: RoundState): SubmitResult {
  if (state.boardWon || state.boardLost) return { kind: 'need-four' };
  if (state.selected.length !== MAX_SELECTED) return { kind: 'need-four' };
  const key = comboKey(state.selected);
  if (state.tried.includes(key)) return { kind: 'duplicate' };

  const counts = [0, 0, 0, 0];
  let bestFam = 0;
  let bestCount = 0;
  for (let i = 0; i < MAX_SELECTED; i++) {
    const f = state.words[state.selected[i]].family;
    counts[f]++;
    if (counts[f] > bestCount) {
      bestCount = counts[f];
      bestFam = f;
    }
  }

  if (bestCount === WORDS_PER_FAMILY) {
    state.solvedMask |= 1 << bestFam;
    state.solvedOrder.push(bestFam);
    state.selected = [];
    let autoFamily = -1;
    // Solving the 3rd family automatically clasps the 4th family immediately.
    if (state.solvedOrder.length === FAMILIES_PER_BOARD - 1) {
      for (let f = 0; f < FAMILIES_PER_BOARD; f++) {
        if (!isFamilySolved(state, f)) {
          autoFamily = f;
          state.solvedMask |= 1 << f;
          state.solvedOrder.push(f);
        }
      }
      state.boardWon = true;
    }
    return { kind: 'solved', family: bestFam, boardWon: state.boardWon, autoFamily };
  }

  const shaken = state.selected.slice();
  state.tried.push(key);
  if (state.tried.length > MAX_TRIED_KEEP) state.tried.shift();
  state.sealsLeft = Math.max(0, state.sealsLeft - 1);
  if (state.sealsLeft === 0) {
    state.boardLost = true;
    state.selected = [];
  }
  if (bestCount === WORDS_PER_FAMILY - 1) {
    return { kind: 'one-away', sealsLeft: state.sealsLeft, lost: state.boardLost, shaken };
  }
  return { kind: 'miss', sealsLeft: state.sealsLeft, lost: state.boardLost, shaken };
}

const FOUR_BIT_RE = /^(?:0|[1-9]|1[0-5])$/;
const BASE36_RE = /^(?:0|[1-9a-z][0-9a-z]*)$/;
const SEED_RE = /^[1-9a-z][0-9a-z]*$/;
const FAMILY_RE = /^[0-3]$/;

export function encodeSave(state: RoundState): string {
  const orderStr = state.order.join(',');
  const triedStr = state.tried.join(';');
  const solvedStr = state.solvedOrder.join(',');
  const selectedStr = state.selected.join(',');
  const elapsedStr = Math.min(86_400_000, Math.max(0, Math.round(state.elapsedMs))).toString(36);
  const levelCode = state.level === 'moyen' ? 'm' : state.level === 'difficile' ? 'd' : 'f';
  return [
    '1',
    state.mode === 'jour' ? 'j' : 'l',
    state.lang === 'en' ? 'e' : 'f',
    levelCode,
    state.seed.toString(36),
    String(state.boardIndex),
    state.board.id,
    String(state.sealsLeft),
    String(state.hintsUsed),
    String(state.board0Stars),
    solvedStr,
    String(state.hintMask),
    selectedStr,
    orderStr,
    triedStr,
    elapsedStr,
  ].join('|');
}

export function decodeSave(raw: string | undefined): RoundState | null {
  if (!raw || raw.length > 1024) return null;
  const parts = raw.split('|');
  if (parts.length !== 16 || parts[0] !== '1') return null;

  const mode: PartyMode | null = parts[1] === 'l' ? 'libre' : parts[1] === 'j' ? 'jour' : null;
  const lang: Lang | null = parts[2] === 'f' ? 'fr' : parts[2] === 'e' ? 'en' : null;
  const level: LevelId | null = parts[3] === 'f' ? 'facile' : parts[3] === 'm' ? 'moyen' : parts[3] === 'd' ? 'difficile' : null;
  if (!mode || !lang || !level) return null;

  if (!SEED_RE.test(parts[4])) return null;
  const seed = parseInt(parts[4], 36);
  if (!Number.isSafeInteger(seed) || seed < 1 || seed > 0x7ffffffe) return null;

  if (!/^[01]$/.test(parts[5])) return null;
  const boardIndex = (Number(parts[5]) as 0 | 1);

  const picked = pickRoundBoards(lang, level, seed);
  const localIdx = picked[boardIndex];
  const board = boardsFor(lang, level)[localIdx];
  if (parts[6] !== board.id) return null;
  const words = buildWords(board);

  if (!/^[0-4]$/.test(parts[7])) return null;
  const sealsLeft = Number(parts[7]);

  if (!/^[0-3]$/.test(parts[8])) return null;
  const hintsUsed = Number(parts[8]);

  if (!/^[0-3]$/.test(parts[9])) return null;
  const board0Stars = Number(parts[9]);

  // Validate solvedOrder strictly (unique 0..3; 3 found is impossible because the 4th clasps automatically).
  const solvedOrder: number[] = [];
  let solvedMask = 0;
  if (parts[10] !== '') {
    const famToks = parts[10].split(',');
    if (famToks.length > FAMILIES_PER_BOARD || famToks.length === FAMILIES_PER_BOARD - 1) return null;
    for (let i = 0; i < famToks.length; i++) {
      if (!FAMILY_RE.test(famToks[i])) return null;
      const f = Number(famToks[i]);
      if ((solvedMask & (1 << f)) !== 0) return null;
      solvedMask |= 1 << f;
      solvedOrder.push(f);
    }
  }
  const boardWon = solvedOrder.length === FAMILIES_PER_BOARD;
  if (boardWon && sealsLeft === 0) return null;
  const boardLost = sealsLeft === 0 && !boardWon;

  if (boardIndex === 0) {
    if (!boardWon && board0Stars !== 0) return null;
    if (boardWon && board0Stars !== 0 && board0Stars !== currentBoardStars(sealsLeft, hintsUsed)) return null;
  }

  if (!FOUR_BIT_RE.test(parts[11])) return null;
  const hintMask = Number(parts[11]);
  let hintBits = 0;
  for (let f = 0; f < FAMILIES_PER_BOARD; f++) {
    if ((hintMask & (1 << f)) !== 0) hintBits++;
  }
  if (hintBits !== hintsUsed) return null;

  // Validate currently selected words (preserve pick order, unique, unsolved, empty once board ends).
  const selected: number[] = [];
  if (parts[12] !== '') {
    if (boardWon || boardLost) return null;
    const selToks = parts[12].split(',');
    if (selToks.length > MAX_SELECTED) return null;
    const seenSel = new Uint8Array(WORDS_PER_BOARD);
    for (let i = 0; i < selToks.length; i++) {
      if (!FOUR_BIT_RE.test(selToks[i])) return null;
      const v = Number(selToks[i]);
      if (seenSel[v] || (solvedMask & (1 << words[v].family)) !== 0) return null;
      seenSel[v] = 1;
      selected.push(v);
    }
  }

  // Validate exact permutation of 0..15.
  const ordTokens = parts[13].split(',');
  if (ordTokens.length !== WORDS_PER_BOARD) return null;
  const seen = new Uint8Array(WORDS_PER_BOARD);
  const order: number[] = [];
  for (let i = 0; i < WORDS_PER_BOARD; i++) {
    if (!FOUR_BIT_RE.test(ordTokens[i])) return null;
    const v = Number(ordTokens[i]);
    if (seen[v]) return null;
    seen[v] = 1;
    order.push(v);
  }

  // Validate tried combos strictly (ascending 4 distinct words, no duplicates, never a true family, exact lost-seal count).
  const tried: string[] = [];
  if (parts[14] !== '') {
    const groups = parts[14].split(';');
    if (groups.length > MAX_SEALS) return null;
    const seenKeys = new Set<string>();
    for (let g = 0; g < groups.length; g++) {
      const toks = groups[g].split(',');
      if (toks.length !== MAX_SELECTED) return null;
      const vals: number[] = [];
      for (let t = 0; t < MAX_SELECTED; t++) {
        if (!FOUR_BIT_RE.test(toks[t])) return null;
        const v = Number(toks[t]);
        if (t > 0 && v <= vals[t - 1]) return null;
        vals.push(v);
      }
      const f0 = words[vals[0]].family;
      if (words[vals[1]].family === f0 && words[vals[2]].family === f0 && words[vals[3]].family === f0) return null;
      const key = `${vals[0]},${vals[1]},${vals[2]},${vals[3]}`;
      if (seenKeys.has(key)) return null;
      seenKeys.add(key);
      tried.push(key);
    }
  }
  if (tried.length !== MAX_SEALS - sealsLeft) return null;

  if (!BASE36_RE.test(parts[15])) return null;
  const elapsedMs = parseInt(parts[15], 36);
  if (!Number.isSafeInteger(elapsedMs) || elapsedMs < 0 || elapsedMs > 86_400_000) return null;

  return {
    mode,
    lang,
    level,
    seed,
    boardIndex,
    boardLocalIdx: localIdx,
    board,
    words,
    order,
    solvedMask,
    solvedOrder,
    hintMask,
    selected,
    tried,
    sealsLeft,
    hintsUsed,
    board0Stars,
    elapsedMs,
    boardWon,
    boardLost,
  };
}

function emptyStars(): number[] {
  return new Array<number>(BOARDS_PER_LEVEL).fill(0);
}

export function decodeProgress(raw: string | undefined): ProgressData {
  const empty: ProgressData = {
    fr: { facile: emptyStars(), moyen: emptyStars(), difficile: emptyStars() },
    en: { facile: emptyStars(), moyen: emptyStars(), difficile: emptyStars() },
  };
  if (!raw) return empty;
  const parts = raw.split('|');
  if (parts.length !== 7 || parts[0] !== '1') return empty;
  const slots: readonly [Lang, LevelId][] = [
    ['fr', 'facile'], ['fr', 'moyen'], ['fr', 'difficile'],
    ['en', 'facile'], ['en', 'moyen'], ['en', 'difficile'],
  ];
  const pattern = new RegExp(`^[0-3]{${BOARDS_PER_LEVEL}}$`);
  for (let i = 0; i < slots.length; i++) {
    const str = parts[i + 1];
    if (!pattern.test(str)) return empty;
    const [lg, lv] = slots[i];
    for (let b = 0; b < BOARDS_PER_LEVEL; b++) {
      empty[lg][lv][b] = str.charCodeAt(b) - 48;
    }
  }
  return empty;
}

export function recordBoardStars(
  raw: string | undefined,
  lang: Lang,
  level: LevelId,
  boardLocalIdx: number,
  stars: number,
): string {
  const data = decodeProgress(raw);
  if (boardLocalIdx >= 0 && boardLocalIdx < BOARDS_PER_LEVEL) {
    const clamped = Math.max(0, Math.min(MAX_STARS, Math.round(stars)));
    if (clamped > data[lang][level][boardLocalIdx]) {
      data[lang][level][boardLocalIdx] = clamped;
    }
  }
  return [
    '1',
    data.fr.facile.join(''),
    data.fr.moyen.join(''),
    data.fr.difficile.join(''),
    data.en.facile.join(''),
    data.en.moyen.join(''),
    data.en.difficile.join(''),
  ].join('|');
}

export function summarizeProgress(data: ProgressData, lang: Lang): { cleared: number; total: number; stars: number } {
  const levels: readonly LevelId[] = ['facile', 'moyen', 'difficile'];
  let cleared = 0;
  let stars = 0;
  for (let i = 0; i < levels.length; i++) {
    const arr = data[lang][levels[i]];
    for (let b = 0; b < arr.length; b++) {
      if (arr[b] > 0) {
        cleared++;
        stars += arr[b];
      }
    }
  }
  return { cleared, total: BOARDS_PER_LEVEL * 3, stars };
}
