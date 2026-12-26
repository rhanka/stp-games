import { SENTENCES_EN, SENTENCES_FR, type SentenceEntry } from './sentences';

export type LevelId = 'facile' | 'moyen' | 'difficile';
export type Lang = 'fr' | 'en';
export type PartyMode = 'libre' | 'jour';

export const ALPHA_SIZE = 26;
export const MESSAGES_PER_ROUND = 3;
export const MAX_UNDO = 120;
export const MAX_HINTS = 3;
export const UPRIGHT_COLS = 10;
export const WIDE_COLS = 16;

export interface LevelConfig {
  readonly code: 'f' | 'm' | 'd';
  readonly given: number;
  readonly autoCheck: boolean;
  readonly checks: number;
}

export const LEVELS: Readonly<Record<LevelId, LevelConfig>> = {
  facile: { code: 'f', given: 5, autoCheck: true, checks: 0 },
  moyen: { code: 'm', given: 2, autoCheck: false, checks: 3 },
  difficile: { code: 'd', given: 0, autoCheck: false, checks: 1 },
};

export interface MsgCell {
  /** -1 for punctuation shown as-is (apostrophe, comma, hyphen) or space. */
  readonly sym: number;
  /** Plain uppercase letter index 0..25, or -1. */
  readonly plain: number;
  /** Character shown directly when sym === -1 (',', '’', '-' or ' '). */
  readonly ch: string;
}

export interface WrappedRow {
  readonly cells: readonly MsgCell[];
}

export interface MessageData {
  readonly index: number;
  readonly sentence: string;
  readonly comment: string;
  /** cipher[plainLetter] = symIndex (derangement: cipher[i] !== i). */
  readonly cipher: readonly number[];
  /** plainOf[symIndex] = plainLetter. */
  readonly plainOf: readonly number[];
  /** Plain chars (0..25), spaces, commas and apostrophes in reading order. */
  readonly cells: readonly MsgCell[];
  /** Distinct symbol indices appearing in the sentence, in first-appearance order. */
  readonly usedSyms: readonly number[];
  /** Count of occurrences per symbol index (length 26). */
  readonly counts: readonly number[];
}

export interface UndoChange {
  readonly sym: number;
  readonly prev: number;
}

export interface FreqEntry {
  readonly sym: number;
  readonly count: number;
}

export interface RoundState {
  readonly mode: PartyMode;
  readonly lang: Lang;
  readonly level: LevelId;
  readonly seed: number;
  readonly msgIndex: number;
  readonly message: MessageData;
  /** pairs[sym] = guessed plain letter 0..25, or -1. */
  pairs: number[];
  /** locked[sym] = true for given letters (and hinted letters). */
  locked: boolean[];
  /** wrong[sym] = true when autoCheck or Vérifier marked this pair wrong. */
  wrong: boolean[];
  /** history of user edits (grouped so a letter move undoes in one step). */
  history: UndoChange[][];
  hintsLeft: number;
  checksLeft: number;
  score: number;
  wheelNotches: number;
  elapsedMs: number;
  msgWon: boolean;
}

export interface SavedRound {
  readonly mode: PartyMode;
  readonly lang: Lang;
  readonly level: LevelId;
  readonly seed: number;
  readonly msgIndex: number;
  readonly hintsLeft: number;
  readonly checksLeft: number;
  readonly score: number;
  readonly givenSyms: readonly number[];
  readonly pairs: readonly number[];
  readonly history: readonly (readonly UndoChange[])[];
}

export type BestScores = Partial<Record<LevelId, number>>;

export function mulberry32(seed: number): () => number {
  let a = (seed | 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic daily seed for a calendar day (UTC year, month, day). */
export function dailySeed(date: Date = new Date()): number {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + 1;
  const d = date.getUTCDate();
  const key = y * 10000 + m * 100 + d;
  return ((Math.imul(key, 0x85ebca6b) ^ 0x27d4eb2f) >>> 0) % 0x7ffffffe + 1;
}

/** Strip accents (é -> E, ç -> C) and map A..Z to 0..25, or -1 otherwise. */
export function plainLetterIndex(ch: string): number {
  const base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  if (base.length !== 1) return -1;
  const code = base.charCodeAt(0);
  return code >= 65 && code <= 90 ? code - 65 : -1;
}

export function plainStringOf(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z]/g, '');
}

export function letterChar(idx: number): string {
  return String.fromCharCode(65 + idx);
}

/** Random permutation of 0..25 with no fixed point (cipher[i] !== i for every i). */
export function makeDerangement(rng: () => number): number[] {
  const arr = Array.from({ length: ALPHA_SIZE }, (_, i) => i);
  for (let attempt = 0; attempt < 24; attempt++) {
    for (let i = ALPHA_SIZE - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = arr[i];
      arr[i] = arr[j];
      arr[j] = t;
    }
    if (arr.every((v, i) => v !== i)) return arr;
  }
  // Sattolo's cycle guarantees a single cycle, hence a derangement.
  const out = Array.from({ length: ALPHA_SIZE }, (_, i) => i);
  for (let i = ALPHA_SIZE - 1; i > 0; i--) {
    const j = Math.floor(rng() * i);
    const t = out[i];
    out[i] = out[j];
    out[j] = t;
  }
  return out;
}

export function sentencesFor(lang: Lang): readonly SentenceEntry[] {
  return lang === 'en' ? SENTENCES_EN : SENTENCES_FR;
}

/** Picks 3 distinct sentence indices for a round from the seed. */
export function pickRoundSentences(lang: Lang, seed: number): readonly number[] {
  const pool = sentencesFor(lang);
  const rng = mulberry32(Math.imul(seed | 0, 0x9e3779b1) || 1);
  const chosen: number[] = [];
  while (chosen.length < MESSAGES_PER_ROUND) {
    const idx = Math.floor(rng() * pool.length);
    if (!chosen.includes(idx)) chosen.push(idx);
  }
  return chosen;
}

export function buildMessage(lang: Lang, seed: number, msgIndex: number): MessageData {
  const indices = pickRoundSentences(lang, seed);
  const entry = sentencesFor(lang)[indices[msgIndex % MESSAGES_PER_ROUND]];
  const mix = (Math.imul(seed | 0, 0x85ebca6b) ^ Math.imul((msgIndex + 1) | 0, 0xc2b2ae35)) | 0;
  const cipher = makeDerangement(mulberry32(mix || 1));
  const plainOf = new Array<number>(ALPHA_SIZE).fill(0);
  for (let l = 0; l < ALPHA_SIZE; l++) plainOf[cipher[l]] = l;

  const cells: MsgCell[] = [];
  const usedSyms: number[] = [];
  const counts = new Array<number>(ALPHA_SIZE).fill(0);
  for (const raw of entry.text) {
    const p = plainLetterIndex(raw);
    if (p >= 0) {
      const sym = cipher[p];
      cells.push({ sym, plain: p, ch: '' });
      counts[sym]++;
      if (!usedSyms.includes(sym)) usedSyms.push(sym);
    } else if (raw === ' ') {
      cells.push({ sym: -1, plain: -1, ch: ' ' });
    } else if (raw === ',' || raw === '\'' || raw === '’' || raw === '-') {
      cells.push({ sym: -1, plain: -1, ch: raw === '\'' ? '’' : raw });
    }
  }
  return {
    index: msgIndex,
    sentence: entry.text,
    comment: entry.comment,
    cipher,
    plainOf,
    cells,
    usedSyms,
    counts,
  };
}

/** Picks `count` given symbol indices present in the message, favouring frequent ones with a seeded shuffle. */
export function pickGivenSyms(msg: MessageData, level: LevelId, seed: number): number[] {
  const count = LEVELS[level].given;
  if (count <= 0) return [];
  const mix = (Math.imul(seed | 0, 0x27d4eb2f) ^ Math.imul((msg.index + 3) | 0, 0x165667b1)) | 0;
  const rng = mulberry32(mix || 1);
  const scored = msg.usedSyms.map((sym) => ({ sym, weight: msg.counts[sym] + rng() * 1.4 }));
  scored.sort((a, b) => b.weight - a.weight);
  return scored.slice(0, Math.min(count, scored.length)).map((x) => x.sym);
}

/** Wraps a message into rows of at most `maxCols` cells without breaking words shorter than `maxCols`. */
export function wrapMessage(cells: readonly MsgCell[], maxCols: number): WrappedRow[] {
  const words: MsgCell[][] = [];
  let cur: MsgCell[] = [];
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    if (c.ch === ' ') {
      if (cur.length > 0) {
        words.push(cur);
        cur = [];
      }
    } else {
      cur.push(c);
    }
  }
  if (cur.length > 0) words.push(cur);

  const spaceCell: MsgCell = { sym: -1, plain: -1, ch: ' ' };
  const rows: WrappedRow[] = [];
  let row: MsgCell[] = [];
  for (let w = 0; w < words.length; w++) {
    const word = words[w];
    if (word.length > maxCols) {
      if (row.length > 0) {
        rows.push({ cells: row });
        row = [];
      }
      for (let i = 0; i < word.length; i += maxCols) rows.push({ cells: word.slice(i, i + maxCols) });
      continue;
    }
    const needed = row.length > 0 ? row.length + 1 + word.length : word.length;
    if (needed > maxCols && row.length > 0) {
      rows.push({ cells: row });
      row = word.slice();
    } else {
      if (row.length > 0) row.push(spaceCell);
      for (let i = 0; i < word.length; i++) row.push(word[i]);
    }
  }
  if (row.length > 0) rows.push({ cells: row });
  return rows;
}

/** Distinct signs sorted by frequency descending (ties broken by first appearance). */
export function frequencyTable(msg: MessageData): FreqEntry[] {
  return msg.usedSyms
    .map((sym) => ({ sym, count: msg.counts[sym] }))
    .sort((a, b) => b.count - a.count || msg.usedSyms.indexOf(a.sym) - msg.usedSyms.indexOf(b.sym));
}

export function createMessageState(
  mode: PartyMode,
  lang: Lang,
  level: LevelId,
  seed: number,
  msgIndex: number,
  score = 0,
  elapsedMs = 0,
): RoundState {
  const message = buildMessage(lang, seed, msgIndex);
  const pairs = new Array<number>(ALPHA_SIZE).fill(-1);
  const locked = new Array<boolean>(ALPHA_SIZE).fill(false);
  const wrong = new Array<boolean>(ALPHA_SIZE).fill(false);
  for (const sym of pickGivenSyms(message, level, seed)) {
    pairs[sym] = message.plainOf[sym];
    locked[sym] = true;
  }
  const cfg = LEVELS[level];
  return {
    mode,
    lang,
    level,
    seed,
    msgIndex,
    message,
    pairs,
    locked,
    wrong,
    history: [],
    hintsLeft: MAX_HINTS,
    checksLeft: cfg.checks,
    score,
    wheelNotches: 0,
    elapsedMs: Math.max(0, Math.round(elapsedMs)),
    msgWon: false,
  };
}

export function isMessageSolved(state: Pick<RoundState, 'message' | 'pairs'>): boolean {
  for (let i = 0; i < state.message.usedSyms.length; i++) {
    const sym = state.message.usedSyms[i];
    if (state.pairs[sym] !== state.message.plainOf[sym]) return false;
  }
  return true;
}

/** First unlocked empty sign in reading order, starting after `afterSym` if provided. */
export function nextEmptySym(state: Pick<RoundState, 'message' | 'pairs' | 'locked'>, afterSym = -1): number {
  const list = state.message.usedSyms;
  const start = afterSym >= 0 ? list.indexOf(afterSym) : -1;
  for (let step = 1; step <= list.length; step++) {
    const sym = list[(start + step) % list.length];
    if (!state.locked[sym] && state.pairs[sym] < 0) return sym;
  }
  // Fallback: first unlocked wrong/filled sign if all signs have letters.
  for (let step = 1; step <= list.length; step++) {
    const sym = list[(start + step) % list.length];
    if (!state.locked[sym]) return sym;
  }
  return -1;
}

export type AssignResult =
  | { readonly kind: 'assigned'; readonly right: boolean | null; readonly movedFrom: number; readonly solved: boolean }
  | { readonly kind: 'locked-letter' }
  | { readonly kind: 'locked-sym' }
  | { readonly kind: 'same' }
  | { readonly kind: 'ignored' };

/** Writes plain letter `letter` (0..25) onto `sym`. Moves the letter if already used elsewhere. */
export function assignLetter(state: RoundState, sym: number, letter: number): AssignResult {
  if (state.msgWon || sym < 0 || sym >= ALPHA_SIZE || letter < 0 || letter >= ALPHA_SIZE) return { kind: 'ignored' };
  if (!state.message.usedSyms.includes(sym)) return { kind: 'ignored' };
  if (state.locked[sym]) return { kind: 'locked-sym' };
  if (state.pairs[sym] === letter) return { kind: 'same' };
  // Refuse moving a letter that is locked (given or hinted).
  for (let s = 0; s < ALPHA_SIZE; s++) {
    if (state.locked[s] && state.pairs[s] === letter) return { kind: 'locked-letter' };
  }

  const changes: UndoChange[] = [];
  let movedFrom = -1;
  for (let s = 0; s < ALPHA_SIZE; s++) {
    if (s !== sym && state.pairs[s] === letter) {
      changes.push({ sym: s, prev: state.pairs[s] });
      state.pairs[s] = -1;
      state.wrong[s] = false;
      movedFrom = s;
    }
  }
  changes.push({ sym, prev: state.pairs[sym] });
  state.pairs[sym] = letter;
  state.wheelNotches++;
  state.history.push(changes);
  if (state.history.length > MAX_UNDO) state.history.shift();

  let right: boolean | null = null;
  if (LEVELS[state.level].autoCheck) {
    right = state.message.plainOf[sym] === letter;
    state.wrong[sym] = !right;
  } else {
    state.wrong[sym] = false;
  }

  const solved = isMessageSolved(state);
  if (solved) completeMessage(state);
  return { kind: 'assigned', right, movedFrom, solved };
}

export function eraseSym(state: RoundState, sym: number): boolean {
  if (state.msgWon || sym < 0 || sym >= ALPHA_SIZE) return false;
  if (state.locked[sym] || state.pairs[sym] < 0) return false;
  state.history.push([{ sym, prev: state.pairs[sym] }]);
  if (state.history.length > MAX_UNDO) state.history.shift();
  state.pairs[sym] = -1;
  state.wrong[sym] = false;
  return true;
}

/** Undoes the last edit group and returns the restored primary symbol index, or -1 if empty. */
export function undoEdit(state: RoundState): number {
  if (state.msgWon) return -1;
  const group = state.history.pop();
  if (!group || group.length === 0) return -1;
  for (let i = group.length - 1; i >= 0; i--) {
    const ch = group[i];
    if (!state.locked[ch.sym]) {
      state.pairs[ch.sym] = ch.prev;
      state.wrong[ch.sym] = LEVELS[state.level].autoCheck && ch.prev >= 0 ? ch.prev !== state.message.plainOf[ch.sym] : false;
    }
  }
  return group[group.length - 1].sym;
}

/** Best hint: the unguessed or wrong sign appearing most often in the message. Never picks a right pair. */
export function findBestHint(state: Pick<RoundState, 'message' | 'pairs' | 'locked'>): { sym: number; letter: number } | null {
  let bestSym = -1;
  let bestCount = -1;
  for (let i = 0; i < state.message.usedSyms.length; i++) {
    const sym = state.message.usedSyms[i];
    if (state.locked[sym]) continue;
    const truth = state.message.plainOf[sym];
    if (state.pairs[sym] === truth) continue;
    const count = state.message.counts[sym];
    if (count > bestCount) {
      bestCount = count;
      bestSym = sym;
    }
  }
  if (bestSym < 0) return null;
  return { sym: bestSym, letter: state.message.plainOf[bestSym] };
}

export function applyHint(state: RoundState): { sym: number; letter: number; solved: boolean } | null {
  if (state.msgWon || state.hintsLeft <= 0) return null;
  const hint = findBestHint(state);
  if (!hint) return null;
  state.hintsLeft--;
  // Free this letter if it was wrongly placed elsewhere.
  for (let s = 0; s < ALPHA_SIZE; s++) {
    if (s !== hint.sym && !state.locked[s] && state.pairs[s] === hint.letter) {
      state.pairs[s] = -1;
      state.wrong[s] = false;
    }
  }
  state.pairs[hint.sym] = hint.letter;
  state.locked[hint.sym] = true;
  state.wrong[hint.sym] = false;
  const nextHistory: UndoChange[][] = [];
  for (let g = 0; g < state.history.length; g++) {
    const group = state.history[g];
    const cleaned: UndoChange[] = [];
    for (let i = 0; i < group.length; i++) {
      const ch = group[i];
      if (ch.sym === hint.sym) continue;
      cleaned.push(ch.prev === hint.letter ? { sym: ch.sym, prev: -1 } : ch);
    }
    if (cleaned.length > 0) nextHistory.push(cleaned);
  }
  state.history = nextHistory;
  state.wheelNotches++;
  const solved = isMessageSolved(state);
  if (solved) completeMessage(state);
  return { sym: hint.sym, letter: hint.letter, solved };
}

/** Marks wrong placed pairs. Returns wrong count, -1 if no checks left, or -2 if no player letter to judge. */
export function checkPairs(state: RoundState): number {
  if (state.msgWon) return 0;
  const cfg = LEVELS[state.level];
  if (!cfg.autoCheck && state.checksLeft <= 0) return -1;
  let placed = 0;
  for (let i = 0; i < state.message.usedSyms.length; i++) {
    const sym = state.message.usedSyms[i];
    if (!state.locked[sym] && state.pairs[sym] >= 0) placed++;
  }
  if (placed === 0) return -2;
  if (!cfg.autoCheck) state.checksLeft--;
  let wrongs = 0;
  for (let i = 0; i < state.message.usedSyms.length; i++) {
    const sym = state.message.usedSyms[i];
    if (state.locked[sym] || state.pairs[sym] < 0) {
      state.wrong[sym] = false;
      continue;
    }
    const isBad = state.pairs[sym] !== state.message.plainOf[sym];
    state.wrong[sym] = isBad;
    if (isBad) wrongs++;
  }
  return wrongs;
}

export function messageScoreBonus(hintsLeft: number, checksLeft: number): number {
  return 100 + hintsLeft * 25 + checksLeft * 15;
}

function completeMessage(state: RoundState): void {
  state.msgWon = true;
  state.wrong.fill(false);
  state.score += messageScoreBonus(state.hintsLeft, state.checksLeft);
}

export function encodeSave(state: RoundState): string {
  const givenSyms: number[] = [];
  const wrongSyms: number[] = [];
  for (let s = 0; s < ALPHA_SIZE; s++) {
    if (state.locked[s]) givenSyms.push(s);
    if (state.wrong[s]) wrongSyms.push(s);
  }
  const kept = state.history.slice(-MAX_UNDO);
  const hist = kept
    .filter((g) => g.length > 0)
    .map((g) => g.map((e) => `${e.sym}:${e.prev}`).join(','))
    .join(';');
  const pairStr = state.pairs.map((p) => (p < 0 ? '-' : letterChar(p))).join('');
  const givenStr = givenSyms.map((s) => letterChar(s)).join('');
  const wrongStr = wrongSyms.map((s) => letterChar(s)).join('');
  const elapsedStr = Math.min(86_400_000, Math.max(0, Math.round(state.elapsedMs))).toString(36);
  return [
    '1',
    state.mode === 'jour' ? 'j' : 'l',
    state.lang === 'en' ? 'e' : 'f',
    LEVELS[state.level].code,
    state.seed.toString(36),
    String(state.msgIndex),
    String(state.hintsLeft),
    String(state.checksLeft),
    Math.max(0, state.score).toString(36),
    givenStr,
    pairStr,
    hist,
    wrongStr,
    elapsedStr,
  ].join('|');
}

export function decodeSave(raw: string | undefined): RoundState | null {
  if (!raw) return null;
  const parts = raw.split('|');
  if (parts.length !== 14 || parts[0] !== '1') return null;
  const mode: PartyMode | null = parts[1] === 'l' ? 'libre' : parts[1] === 'j' ? 'jour' : null;
  const lang: Lang | null = parts[2] === 'f' ? 'fr' : parts[2] === 'e' ? 'en' : null;
  const level: LevelId | null = parts[3] === 'f' ? 'facile' : parts[3] === 'm' ? 'moyen' : parts[3] === 'd' ? 'difficile' : null;
  if (!mode || !lang || !level) return null;
  if (!/^[0-9a-z]+$/.test(parts[4]) || !/^[0-2]$/.test(parts[5])) return null;
  if (!/^[0-3]$/.test(parts[6]) || !/^[0-3]$/.test(parts[7]) || !/^[0-9a-z]+$/.test(parts[8])) return null;
  const seed = parseInt(parts[4], 36);
  const msgIndex = Number(parts[5]);
  const hintsLeft = Number(parts[6]);
  const checksLeft = Number(parts[7]);
  const score = parseInt(parts[8], 36);
  if (!Number.isSafeInteger(seed) || seed < 1 || seed > 0x7ffffffe) return null;
  if (!Number.isSafeInteger(score) || score > 100_000) return null;
  if (checksLeft > LEVELS[level].checks) return null;

  const message = buildMessage(lang, seed, msgIndex);
  const givenStr = parts[9];
  if (!/^[A-Z]*$/.test(givenStr)) return null;
  const locked = new Array<boolean>(ALPHA_SIZE).fill(false);
  for (let i = 0; i < givenStr.length; i++) {
    const sym = givenStr.charCodeAt(i) - 65;
    if (locked[sym] || !message.usedSyms.includes(sym)) return null;
    locked[sym] = true;
  }

  const pairStr = parts[10];
  if (pairStr.length !== ALPHA_SIZE || !/^[A-Z-]{26}$/.test(pairStr)) return null;
  const pairs = new Array<number>(ALPHA_SIZE).fill(-1);
  const usedLetters = new Uint8Array(ALPHA_SIZE);
  for (let s = 0; s < ALPHA_SIZE; s++) {
    const ch = pairStr[s];
    if (ch === '-') {
      if (locked[s]) return null;
      continue;
    }
    const l = ch.charCodeAt(0) - 65;
    if (usedLetters[l]) return null;
    usedLetters[l] = 1;
    if (locked[s] && l !== message.plainOf[s]) return null;
    pairs[s] = l;
  }

  const history: UndoChange[][] = [];
  if (parts[11] !== '') {
    const groups = parts[11].split(';');
    if (groups.length > MAX_UNDO) return null;
    for (let g = 0; g < groups.length; g++) {
      const grp = groups[g];
      if (!grp) return null;
      const changes: UndoChange[] = [];
      const toks = grp.split(',');
      if (toks.length > 2) return null;
      for (let t = 0; t < toks.length; t++) {
        const m = /^(\d{1,2}):(-1|\d{1,2})$/.exec(toks[t]);
        if (!m) return null;
        const sym = Number(m[1]);
        const prev = Number(m[2]);
        if (sym >= ALPHA_SIZE || prev < -1 || prev >= ALPHA_SIZE) return null;
        changes.push({ sym, prev });
      }
      history.push(changes);
    }
  }

  const wrongStr = parts[12];
  if (!/^[A-Z]*$/.test(wrongStr)) return null;
  const wrong = new Array<boolean>(ALPHA_SIZE).fill(false);
  for (let i = 0; i < wrongStr.length; i++) {
    const sym = wrongStr.charCodeAt(i) - 65;
    if (wrong[sym] || !message.usedSyms.includes(sym) || locked[sym] || pairs[sym] < 0) return null;
    if (pairs[sym] === message.plainOf[sym]) return null;
    wrong[sym] = true;
  }
  if (LEVELS[level].autoCheck) {
    for (let i = 0; i < message.usedSyms.length; i++) {
      const s = message.usedSyms[i];
      if (!locked[s] && pairs[s] >= 0 && pairs[s] !== message.plainOf[s]) wrong[s] = true;
    }
  }

  if (!/^[0-9a-z]+$/.test(parts[13])) return null;
  const elapsedMs = parseInt(parts[13], 36);
  if (!Number.isSafeInteger(elapsedMs) || elapsedMs < 0 || elapsedMs > 86_400_000) return null;

  const state: RoundState = {
    mode,
    lang,
    level,
    seed,
    msgIndex,
    message,
    pairs,
    locked,
    wrong,
    history,
    hintsLeft,
    checksLeft,
    score,
    wheelNotches: history.length,
    elapsedMs,
    msgWon: false,
  };
  state.msgWon = isMessageSolved(state);
  return state;
}

export function decodeProgress(raw: string | undefined): BestScores {
  const best: BestScores = {};
  if (!raw) return best;
  const parts = raw.split('|');
  if (parts.length !== 4 || parts[0] !== '1') return best;
  const keys: readonly LevelId[] = ['facile', 'moyen', 'difficile'];
  for (let i = 0; i < 3; i++) {
    if (/^\d+$/.test(parts[i + 1])) {
      const val = Number(parts[i + 1]);
      if (Number.isSafeInteger(val) && val > 0) best[keys[i]] = val;
    }
  }
  return best;
}

export function recordBest(progress: string | undefined, level: LevelId, score: number): string {
  const best = decodeProgress(progress);
  const rounded = Math.max(0, Math.round(score));
  if (rounded > 0 && (!best[level] || rounded > best[level]!)) best[level] = rounded;
  return [
    '1',
    best.facile ? String(best.facile) : '',
    best.moyen ? String(best.moyen) : '',
    best.difficile ? String(best.difficile) : '',
  ].join('|');
}
