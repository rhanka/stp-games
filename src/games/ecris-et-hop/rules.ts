/**
 * Écris, et hop ! : a word made of pieces makes a thing, and some things help the snail to get past an obstacle. Nothing can be lost:
 * a thing that does not help stays in the landscape.
 */
import { shuffled } from '../../core/random';
import { drawStories } from './memory';
import { joined, type Lang, OBSTACLES, partsOf, spells, type Thing, thingOf, type Tray, trayOf } from './words';

export type Level = 'images' | 'libre' | 'deux';
export type Help = 0 | 1 | 2;

export interface Written {
  readonly kind: 'helps' | 'appears' | 'real' | 'rare' | 'backwards' | 'nothing';
  /** As it must be written, with its accents, then as the pieces wrote it. */
  readonly word: string;
  readonly text: string;
  readonly thing?: Thing;
  /** The pieces lacked an accent. */
  readonly accentAdded: boolean;
}
export type Answer = Written | { readonly kind: 'again' | 'alone' | 'empty'; readonly word: string; readonly text: string; readonly thing?: Thing; readonly accentAdded: false };

export const MOST = 3;
/** Pieces of the shortest word: one alone is never enough. */
const LEAST = 2;
/** Seconds of play in front of a snail before its bubble opens by itself. */
export const HINT_AFTER = 10;
/** Six hundred steps of a sixtieth make a hair less, or more, than ten seconds. */
const HAIR = 1e-6;
/** Snails in front of each obstacle: the round grows little by little. A second snail needs another word. */
const SNAILS: Readonly<Record<Level, readonly number[]>> = { images: [1, 2, 2, 2, 2, 2], libre: [1, 2, 2, 2, 2, 2], deux: [2, 2, 2, 2, 2, 2] };
/** Pieces of the first two trays, then of the others. 0: the whole tray. */
const PIECES: Readonly<Record<Level, readonly [number, number]>> = { images: [5, 6], libre: [6, 0], deux: [0, 0] };
const FIRST = 2;
/** Words of a round without a mistake. */
export const wordsOf = ({ snails }: Pick<Round, 'snails'>): number => snails.reduce((sum, count) => sum + count, 0);

/** What pieces give when they are read from left to right. */
export function write(lang: Lang, tray: Tray, pieces: readonly string[]): Written {
  const read = (list: readonly string[]): Written | null => {
    const text = joined(list);
    const thing = thingOf(lang, text);
    if (thing) {
      const helps = tray.helps.some((word) => thingOf(lang, joined(partsOf(word))) === thing);
      return { kind: helps ? 'helps' : 'appears', word: thing.word, text, thing, accentAdded: thing.word !== text };
    }
    const real = [...tray.real, ...tray.more].find((word) => spells(text, word));
    const word = real ?? tray.rare.find((one) => spells(text, one));
    return word ? { kind: real ? 'real' : 'rare', word, text, accentAdded: word !== text } : null;
  };
  const found = read(pieces);
  if (found) return found;
  const back = pieces.length > 1 ? read([...pieces].reverse()) : null;
  const text = joined(pieces);
  return { kind: back && back.kind !== 'rare' ? 'backwards' : 'nothing', word: text, text, accentAdded: false };
}

export interface Round {
  readonly lang: Lang;
  readonly level: Level;
  /** Pieces in the order of the screen. */
  readonly trays: readonly Tray[];
  /** Two words that a small tray can make for sure: the snail thinks of them first. */
  readonly shown: readonly (readonly string[])[];
  readonly snails: readonly number[];
}

export interface State {
  readonly round: Round;
  readonly at: number;
  /** Snails that have passed this obstacle. */
  readonly passed: number;
  /** Indices in the pieces of the tray, in the order of the word. */
  readonly picked: readonly number[];
  /** Things written at this obstacle, then in the whole round, once each. */
  readonly here: readonly Thing[];
  readonly written: readonly Thing[];
  readonly help: Help;
  /** This tray has its extra piece. It keeps it until the next obstacle, whatever the help becomes. */
  readonly extended: boolean;
  readonly streak: number;
  /** Wrong words for this snail, and those written with the most help. */
  readonly misses: number;
  readonly late: number;
  readonly tries: number;
  readonly firstTry: number;
  readonly served: number;
  readonly helps: number;
  /** Obstacles passed without a wrong word, and whether there was one in front of this one. */
  readonly stars: number;
  readonly wrong: boolean;
  /** The snail has said that a piece alone, even if it is a word, is not enough. It says so once in a round, and it costs nothing. */
  readonly told: boolean;
  /** Seconds of play that this snail has waited for a word, while its bubble is closed. */
  readonly waited: number;
  /** For each snail whose bubble is open, which of the things that help it thinks of: see `turnOf`. Not there: its bubble is still closed. */
  readonly ideas: Ideas;
}
export type Ideas = Readonly<Record<number, number>>;

/** Stars that win a round: more than chance finds. Every round comes to its end without them too. */
export const WINNING = 2;
export const isWon = ({ stars }: State): boolean => stars >= WINNING;

/** Whether a piece is part of a word that these pieces can make, of two pieces at least, that a child knows. */
export function makesSense(lang: Lang, tray: Tray, pieces: readonly string[], piece: string): boolean {
  const good = (word: readonly string[]): boolean =>
    (word.length > 1 && word.includes(piece) && ['helps', 'appears', 'real'].includes(write(lang, tray, word).kind)) ||
    (word.length < MOST && pieces.some((other) => !word.includes(other) && good([...word, other])));
  return good([]);
}

/** Letters of two words that help, each cut counted as one more. */
const lengthOf = (pair: readonly string[]): number => pair.join('').length;
const pairsOf = ({ helps }: Tray): string[][] => helps.flatMap((one, i) => helps.slice(i + 1).map((other) => [one, other]));
/** Letters of the two shortest words that help: the smaller, the easier. */
export const easeOf = (tray: Tray): number => Math.min(...pairsOf(tray).map(lengthOf));

/** Two words with few pieces between them, four if there are any, `short` ones on request, and other pieces up to `size`, that make words too if there are any: a tray to begin with. */
function easyTray(random: () => number, lang: Lang, tray: Tray, size: number, short: boolean): { tray: Tray; shown: string[] } {
  const pairs = pairsOf(tray);
  const sizeOf = (pair: readonly string[]) => new Set(pair.flatMap(partsOf)).size;
  const few = Math.max(4, Math.min(...pairs.map(sizeOf)));
  const possible = pairs.filter((pair) => sizeOf(pair) <= few);
  const least = Math.min(...possible.map(lengthOf));
  const small = possible.filter((pair) => !short || lengthOf(pair) <= least + 2);
  const shown = small[Math.floor(random() * small.length)];
  const pieces = [...new Set(shown.flatMap(partsOf))];
  const others = shuffled(random, tray.pieces.filter((piece) => !pieces.includes(piece)));
  while (pieces.length < size) {
    const next = others.findIndex((piece) => makesSense(lang, tray, [...pieces, piece], piece));
    // None is of use alone: the two of a word come together, one more than asked for.
    const both = next < 0 && [...tray.helps, ...tray.appears].map((word) => partsOf(word).filter((part) => others.includes(part))).find(({ length }) => length === 2);
    for (const piece of both || [others[Math.max(0, next)]]) pieces.push(...others.splice(others.indexOf(piece), 1));
  }
  return { tray: { ...tray, pieces }, shown };
}

/** The stories of a round among all of them, the easy ones first. `seenAt` gives those that the player has seen, for a number that names the round. */
export function drawRound(random: () => number, lang: Lang, all: readonly string[], seenAt: (key: number) => readonly string[]): readonly string[] {
  const seen = seenAt(random());
  const ease = (id: string) => easeOf(trayOf(lang, id));
  return [...drawStories((list) => shuffled(random, list), all, seen)].sort((a, b) => ease(a) - ease(b));
}

export function createRound(random: () => number, level: Level, lang: Lang, stories: readonly string[] = shuffled(random, OBSTACLES)): Round {
  const trays: Tray[] = [];
  const shown: string[][] = [];
  for (const obstacle of stories) {
    const whole = trayOf(lang, obstacle);
    const size = PIECES[level][trays.length < FIRST ? 0 : 1];
    const made = size > 0 ? easyTray(random, lang, whole, size, level === 'images') : { tray: whole, shown: [] };
    trays.push({ ...made.tray, pieces: shuffled(random, made.tray.pieces) });
    shown.push(made.shown);
  }
  return { lang, level, trays, shown, snails: SNAILS[level] };
}

export const start = (round: Round, ideas: Ideas = {}): State =>
  ({ round, at: 0, passed: 0, picked: [], here: [], written: [], help: 1, extended: false, streak: 0, misses: 0, late: 0, tries: 0, firstTry: 0, served: 0, helps: 0, stars: 0, wrong: false, told: false, waited: 0, ideas });

export const isDone = ({ at, round }: State): boolean => at >= round.trays.length;
/** Another snail waits behind the one that looks for a way. */
export const isFollowed = ({ round, at, passed }: State): boolean => passed + 1 < round.snails[at];

/** The pieces on the tray: one more, from elsewhere, for a player who needs no help. It comes last, so that the others keep their place. */
export function piecesOf({ round, at, extended }: State): readonly string[] {
  const { pieces, extra } = round.trays[Math.min(at, round.trays.length - 1)];
  return extended ? [...pieces, extra] : pieces;
}

/** The words that would help, that these pieces can make and that are not there yet: the snail thinks of one of them. */
export function helpful({ round, at, here }: State): readonly string[] {
  const { helps, pieces } = round.trays[at];
  return [...new Set([...round.shown[at], ...helps])].filter((word) => partsOf(word).every((part) => pieces.includes(part)) && !here.includes(thingOf(round.lang, joined(partsOf(word)))!));
}
/** A number for each snail of the round. */
const turnOf = ({ at, passed }: State): number => at * OBSTACLES.length + passed;
const ideaOf = (state: State): number => state.ideas[turnOf(state)] ?? 0;
/** The word of the thing that the snail thinks of. */
export function wanted(state: State): string {
  const words = helpful(state);
  return words[ideaOf(state) % words.length];
}
/** The snail shows what it thinks of, until a word helps it. */
export const isOpen = (state: State): boolean => turnOf(state) in state.ideas;
const opened = (state: State): State => (isOpen(state) ? state : { ...state, ideas: { ...state.ideas, [turnOf(state)]: 0 } });
/** The player asks for the hint: it costs nothing. Null: it is already there. */
export const ask = (state: State): State | null => (isDone(state) || isOpen(state) ? null : opened(state));
/** Time goes by in front of the snail. */
export function wait(state: State, seconds: number): State {
  if (isDone(state) || isOpen(state)) return state;
  const waited = state.waited + seconds;
  return waited > HINT_AFTER - HAIR ? opened(state) : { ...state, waited };
}

export interface Thought {
  readonly thing: Thing;
  /** With its word. */
  readonly written: boolean;
  /** Pieces of its word: as many boxes to fill. */
  readonly pieces: number;
  /** Something else would help too. */
  readonly others: boolean;
}
/** What the snail thinks of, at every level. The player sees it once the bubble is open. */
export function thoughtOf(state: State): Thought {
  const parts = partsOf(wanted(state));
  return { thing: thingOf(state.round.lang, joined(parts))!, written: state.round.level === 'images' || state.help === 2, pieces: parts.length, others: helpful(state).length > 1 };
}
/** Empty boxes to fill: before the hint, as many for every word, so that they tell nothing of the one of the thought. */
export const boxesOf = (state: State): number => (isOpen(state) ? thoughtOf(state).pieces : LEAST);
/** After two more misses with the most help, the first piece of a useful word is put in place. */
const LATE = 2;
const settled = (state: State): State => {
  if (isDone(state) || state.late < LATE || state.picked.length > 0) return state;
  return { ...state, picked: [piecesOf(state).indexOf(partsOf(wanted(state))[0])] };
};

/** The snail thinks of another thing that helps. The pieces in place stay if its word begins with them; otherwise they go back. Null: nothing else helps, or the bubble is closed. */
export function rethink(state: State): State | null {
  if (isDone(state) || !isOpen(state) || helpful(state).length < 2) return null;
  const next = { ...state, ideas: { ...state.ideas, [turnOf(state)]: ideaOf(state) + 1 } };
  const [parts, pieces] = [partsOf(wanted(next)), piecesOf(next)];
  return state.picked.every((piece, i) => pieces[piece] === parts[i]) ? next : settled({ ...next, picked: [] });
}

export function pick(state: State, piece: number): State | null {
  const { picked } = state;
  if (isDone(state) || picked.includes(piece) || picked.length >= MOST || piece >= piecesOf(state).length) return null;
  return { ...state, picked: [...picked, piece] };
}
export const drop = (state: State, slot: number): State | null =>
  (slot >= 0 && slot < state.picked.length ? { ...state, picked: state.picked.filter((_, i) => i !== slot) } : null);
export const clear = (state: State): State => settled({ ...state, picked: [] });

const more = (help: Help): Help => Math.min(2, help + 1) as Help;

/** Makes the word appear. */
export function hop(state: State): { state: State; answer: Answer } {
  const { round, at, here, help, picked } = state;
  if (isDone(state) || picked.length === 0) return { state, answer: { kind: 'empty', word: '', text: '', accentAdded: false } };
  const pieces = piecesOf(state);
  const answer = write(round.lang, round.trays[at], picked.map((i) => pieces[i]));
  const { thing } = answer;
  // The piece stays: another one can be joined to it.
  if (picked.length === 1 && !state.told && (answer.kind === 'real' || answer.kind === 'rare')) {
    return { state: { ...state, told: true }, answer: { kind: 'alone', word: answer.word, text: answer.text, accentAdded: false } };
  }
  if (thing && here.includes(thing)) return { state: clear(state), answer: { kind: 'again', word: thing.word, text: thing.word, thing, accentAdded: false } };
  const tries = state.tries + 1;
  const written = thing && !state.written.includes(thing) ? [...state.written, thing] : state.written;
  if (answer.kind !== 'helps') {
    const after: State = {
      ...state, tries, written, here: thing ? [...here, thing] : here, streak: 0, wrong: true, misses: state.misses + 1, help: more(help), late: help === 2 ? state.late + 1 : 0, picked: [],
    };
    // A mistake opens the bubble.
    return { state: settled(opened(after)), answer };
  }
  const atOnce = state.misses === 0;
  const streak = atOnce ? state.streak + 1 : 0;
  const lowest = round.level === 'deux' ? 0 : 1;
  const last = !isFollowed(state);
  const now = streak === 2 ? (Math.max(lowest, help - 1) as Help) : help;
  return {
    state: {
      ...state, tries, written, picked: [], misses: 0, late: 0, waited: 0, firstTry: state.firstTry + (atOnce ? 1 : 0), served: state.served + 1, helps: state.helps + help,
      stars: state.stars + (last && !state.wrong ? 1 : 0), wrong: !last && state.wrong,
      streak: streak % 2, help: now, extended: last ? now === 0 : state.extended,
      at: last ? at + 1 : at, passed: last ? 0 : state.passed + 1, here: last ? [] : [...here, thing!],
    },
    answer,
  };
}

export interface Evidence { readonly skill: string; readonly tries: number; readonly firstTry: number; readonly help: number }
/** The French pieces are syllables; the English ones are the first sound of a word and the rest of it. */
const SKILLS: Readonly<Record<Lang, readonly string[]>> = {
  fr: ['skill_read_syllables', 'skill_read_words', 'skill_spell_sounds', 'skill_blend_syllables'],
  en: ['skill_read_first_sound_and_rest', 'skill_read_words', 'skill_spell_sounds', 'skill_blend_first_sound_and_rest'],
};
/** What the round showed: counts only. */
export function evidence({ tries, firstTry, served, helps, round }: State): Evidence[] {
  const help = round.level === 'images' ? 2 : served ? Math.round(helps / served) : 1;
  return SKILLS[round.lang].map((skill) => ({ skill, tries, firstTry, help }));
}
