/**
 * Pure rules of Le mot mystère: no DOM, no drawing.
 *
 * Two modes over the same word entry.
 * - `deviner`: guess one letter at a time. A letter present in the word reveals every
 *   occurrence (accented letters are found by their plain letter, E for É, È, Ê...).
 *   A letter absent from the word costs one petal; MAX_MISTAKES misses end the round.
 *   (plain-letter matching is only for guessing; ordering mode compares the displayed letters)
 * - `ordonner`: the letters of the word lie shuffled in a tray. Tap letters in order
 *   to build the word; tap a placed letter, or ask for the last one to be removed, to
 *   take it back. The round is won when the placed letters spell the word.
 */
import { randomInt, shuffled } from '../../core/random';
import { WORDS_EN, WORDS_FR, type Band, type WordEntry } from './words';

export type { Band, WordEntry } from './words';
export type Lang = 'fr' | 'en';
export type Mode = 'deviner' | 'ordonner';
/** Band filter for picking a word: a band, or every band. */
export type BandChoice = Band | 'tous';

export const MAX_MISTAKES = 8;
/** Word lengths run from 3 to 10 letters, so every word fits the slot row. */
export const MIN_WORD_LENGTH = 3;
export const MAX_WORD_LENGTH = 10;
/** The on-screen keyboard rows, top to bottom. */
export const KEY_ROWS: readonly (readonly string[])[] = [
  [...'ABCDEFGHI'],
  [...'JKLMNOPQR'],
  [...'STUVWXYZ'],
];
export const ALPHABET: readonly string[] = KEY_ROWS.flat();

/** Plain a-z form of a text: accents removed (É -> E, Ç -> C), lower case. */
export function plainForm(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/** The plain letter (a-z, lower case) of one typed letter, or null when it is not one letter a-z. */
export function plainLetter(value: string): string | null {
  const plain = plainForm(value.trim());
  return /^[a-z]$/.test(plain) ? plain : null;
}

/** Display letters of a word, one per slot. */
export function lettersOf(word: string): string[] {
  return [...word];
}

export function wordsFor(lang: Lang, band: BandChoice): WordEntry[] {
  const all = lang === 'en' ? WORDS_EN : WORDS_FR;
  return band === 'tous' ? all : all.filter((entry) => entry.band === band);
}

/** One shuffled tray for the ordering mode: a permutation of the word letters, never the word order. */
export function scrambleTray(random: () => number, letters: readonly string[]): string[] {
  const plain = letters.map((letter) => plainForm(letter)).join('');
  for (let attempt = 0; attempt < 12; attempt++) {
    const tray = shuffled(random, letters);
    if (tray.map((letter) => plainForm(letter)).join('') !== plain) return tray;
  }
  // Last resort: rotate by one place (still a permutation, and different unless every letter is the same).
  return letters.map((_, index) => letters[(index + 1) % letters.length]);
}

export interface TrayTile {
  /** Stable identity, follows the tile between the tray and the answer. */
  id: number;
  letter: string;
  plain: string;
}

export interface RoundState {
  readonly mode: Mode;
  readonly lang: Lang;
  readonly entry: WordEntry;
  /** Plain a-z form of the whole word. */
  readonly plain: string;
  /** Display letters of the word, one per slot. */
  readonly letters: readonly string[];
  /** Distinct plain letters tried, in order (guessing mode). */
  readonly guessed: string[];
  mistakes: number;
  /** Shuffled tiles (ordering mode), in display order. Tile ids are their display index. */
  readonly tray: readonly TrayTile[];
  /** Tile ids placed in the answer, in placement order. */
  readonly placed: number[];
  removals: number;
  over: boolean;
  won: boolean;
}

/** Builds a round over a given entry. `random` only shuffles the tray. */
export function buildRound(entry: WordEntry, lang: Lang, mode: Mode, random: () => number): RoundState {
  const letters = lettersOf(entry.word);
  const trayLetters = mode === 'ordonner' ? scrambleTray(random, letters) : [];
  return {
    mode,
    lang,
    entry,
    plain: plainForm(entry.word),
    letters,
    guessed: [],
    mistakes: 0,
    tray: trayLetters.map((letter, id) => ({ id, letter, plain: plainForm(letter) })),
    placed: [],
    removals: 0,
    over: false,
    won: false,
  };
}

/** Picks a word for the language and band, seeded by `random`. */
export function createRound(random: () => number, lang: Lang, band: BandChoice, mode: Mode): RoundState {
  const pool = wordsFor(lang, band);
  const entry = pool[randomInt(random, pool.length)];
  return buildRound(entry, lang, mode, random);
}

export type GuessResult = 'found' | 'missed' | 'already' | 'invalid' | 'over' | 'wrong-mode';

/** Guesses one letter in guessing mode. `letter` may carry an accent; it is read plain. */
export function guessLetter(state: RoundState, letter: string): GuessResult {
  if (state.over) return 'over';
  if (state.mode !== 'deviner') return 'wrong-mode';
  const plain = plainLetter(letter);
  if (plain === null) return 'invalid';
  if (state.guessed.includes(plain)) return 'already';
  state.guessed.push(plain);
  if (state.plain.includes(plain)) {
    if (isRevealed(state)) {
      state.over = true;
      state.won = true;
    }
    return 'found';
  }
  state.mistakes += 1;
  if (state.mistakes >= MAX_MISTAKES) {
    state.over = true;
    state.won = false;
  }
  return 'missed';
}

/** Per-slot visibility in guessing mode: a slot shows once its plain letter was guessed. */
export function revealedSlots(state: RoundState): boolean[] {
  return state.letters.map((letter) => state.guessed.includes(plainForm(letter)));
}

/** Every slot revealed (the word is fully found). */
export function isRevealed(state: RoundState): boolean {
  return revealedSlots(state).every(Boolean);
}

/** Petals still on the flower in guessing mode. */
export function petalsLeft(state: RoundState): number {
  return MAX_MISTAKES - state.mistakes;
}

export type ToggleResult = 'placed' | 'removed' | 'over' | 'wrong-mode';

/**
 * Toggles one tray tile (by display index) in ordering mode: an unplaced tile joins the
 * end of the answer, a placed tile leaves it. Returns what happened.
 */
export function toggleTile(state: RoundState, tileIndex: number): ToggleResult {
  if (state.over) return 'over';
  if (state.mode !== 'ordonner') return 'wrong-mode';
  const tile = state.tray[tileIndex];
  if (!tile) return 'wrong-mode';
  const at = state.placed.indexOf(tile.id);
  if (at >= 0) {
    state.placed.splice(at, 1);
    state.removals += 1;
    return 'removed';
  }
  state.placed.push(tile.id);
  if (state.placed.length === state.letters.length && placedLetters(state).join('') === state.entry.word) {
    state.over = true;
    state.won = true;
  }
  return 'placed';
}

/** Removes the last placed tile in ordering mode. False when nothing is placed. */
export function removeLast(state: RoundState): boolean {
  if (state.over || state.mode !== 'ordonner') return false;
  if (state.placed.length === 0) return false;
  state.placed.pop();
  state.removals += 1;
  return true;
}

/** Removes every placed tile. False when nothing is placed. */
export function clearPlaced(state: RoundState): boolean {
  if (state.over || state.mode !== 'ordonner') return false;
  if (state.placed.length === 0) return false;
  state.removals += state.placed.length;
  state.placed.length = 0;
  return true;
}

/** Plain letters of the answer built so far, in placement order. */
export function placedPlain(state: RoundState): string {
  return state.placed.map((id) => state.tray[id].plain).join('');
}

/** True when the answer is full but does not spell the word. */
export function isWrongOrder(state: RoundState): boolean {
  return (
    state.mode === 'ordonner' &&
    !state.over &&
    state.placed.length === state.letters.length &&
    placedLetters(state).join('') !== state.entry.word
  );
}

/** Other real words the tiles can spell, accents included: « génie » is not « genie ». */
const EXTRA_REAL_WORDS = new Set(['niche', 'loin', 'génie', 'source', 'melon', 'barre', 'charme', 'care', 'shore', 'palm']);

/** True when the full answer spells a different real word (from the game lists or common words). */
export function isPlacedRealWord(state: RoundState): boolean {
  if (state.mode !== 'ordonner' || state.placed.length !== state.letters.length) return false;
  const placed = placedLetters(state).join('');
  if (placed === state.entry.word) return false;
  if (EXTRA_REAL_WORDS.has(placed)) return true;
  return wordsFor(state.lang, 'tous').some((entry) => entry.word === placed);
}

/** Display letters of the answer built so far, in placement order. */
export function placedLetters(state: RoundState): string[] {
  return state.placed.map((id) => state.tray[id].letter);
}

/** Score of a round in progress or finished. */
export function scoreOf(state: RoundState): number {
  if (state.mode === 'deviner') {
    const foundLetters = state.guessed.filter((letter) => state.plain.includes(letter)).length;
    return foundLetters * 10 + (state.won ? petalsLeft(state) * 5 : 0);
  }
  return Math.max(0, state.placed.length * 10 - state.removals * 2 + (state.won ? 50 : 0));
}
