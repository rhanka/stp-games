import type { Outcome } from '../../core/contract';
import { shuffled } from '../../core/random';

/**
 * Pure rules for "Paires": no DOM, no renderer, no timers.
 * The game instance owns the mismatch timer and calls `resolveMismatch`
 * when the two revealed cards must turn back.
 */

export type FaceCategory = 'plante' | 'animal' | 'objet';

export interface FaceDef {
  /** Stable identifier, also used to pair cards. */
  id: string;
  /** French name shown on the revealed card. */
  name: string;
  /** Definite article agreeing with the name, for messages such as "paire du chat". */
  article: 'le' | 'la';
  category: FaceCategory;
  /** Index into `theme.pieces`; a hint only — shape and name always differ too. */
  colorIndex: number;
}

/** Original simple faces: six plants, six animals and six objects. */
export const FACES: readonly FaceDef[] = [
  { id: 'pomme', name: 'pomme', article: 'la', category: 'plante', colorIndex: 2 },
  { id: 'poire', name: 'poire', article: 'la', category: 'plante', colorIndex: 4 },
  { id: 'fleur', name: 'fleur', article: 'la', category: 'plante', colorIndex: 7 },
  { id: 'arbre', name: 'arbre', article: 'le', category: 'plante', colorIndex: 4 },
  { id: 'feuille', name: 'feuille', article: 'la', category: 'plante', colorIndex: 4 },
  { id: 'raisin', name: 'raisin', article: 'le', category: 'plante', colorIndex: 6 },
  { id: 'chat', name: 'chat', article: 'le', category: 'animal', colorIndex: 1 },
  { id: 'chien', name: 'chien', article: 'le', category: 'animal', colorIndex: 1 },
  { id: 'oiseau', name: 'oiseau', article: 'le', category: 'animal', colorIndex: 0 },
  { id: 'poisson', name: 'poisson', article: 'le', category: 'animal', colorIndex: 3 },
  { id: 'lapin', name: 'lapin', article: 'le', category: 'animal', colorIndex: 7 },
  { id: 'papillon', name: 'papillon', article: 'le', category: 'animal', colorIndex: 6 },
  { id: 'maison', name: 'maison', article: 'la', category: 'objet', colorIndex: 0 },
  { id: 'bateau', name: 'bateau', article: 'le', category: 'objet', colorIndex: 0 },
  { id: 'cle', name: 'clé', article: 'la', category: 'objet', colorIndex: 0 },
  { id: 'etoile', name: 'étoile', article: 'la', category: 'objet', colorIndex: 1 },
  { id: 'ballon', name: 'ballon', article: 'le', category: 'objet', colorIndex: 2 },
  { id: 'parapluie', name: 'parapluie', article: 'le', category: 'objet', colorIndex: 3 },
];

const faceById = new Map(FACES.map((face) => [face.id, face]));

/** Face definition for a card, falling back to the first face for safety. */
export function getFace(id: string): FaceDef {
  return faceById.get(id) ?? FACES[0];
}

export const ALLOWED_CARD_COUNTS = [12, 16, 24] as const;
export type CardCount = (typeof ALLOWED_CARD_COUNTS)[number];

/** Normalises any option value to an allowed grid size (default 12). */
export function parseCardCount(value: string | undefined): CardCount {
  const parsed = Number(value);
  if (parsed === 16 || parsed === 24) return parsed;
  return 12;
}

/** Normalises any option value to a player count (default 1). */
export function parsePlayerCount(value: string | undefined): 1 | 2 {
  return value === '2' ? 2 : 1;
}

export interface GridShape {
  cols: number;
  rows: number;
}

/** Portrait-friendly grid for each supported card count. */
export function gridForCards(cardCount: number): GridShape {
  if (cardCount === 16) return { cols: 4, rows: 4 };
  if (cardCount === 24) return { cols: 4, rows: 6 };
  return { cols: 3, rows: 4 };
}

export interface CardRect {
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
  row: number;
  col: number;
}

export interface BoardLayout {
  cols: number;
  rows: number;
  gap: number;
  /** Y of the board panel drawn behind the cards. */
  panelY: number;
  panelHeight: number;
  cards: CardRect[];
}

/** How long two unmatched cards stay visible so children can read both names. */
export const MISMATCH_VISIBLE_SECONDS = 2.5;

/** How long the last matched pair stays on show before the outcome is set. */
export const FINISH_VISIBLE_SECONDS = 0.3;

/**
 * Board geometry in logical units for a `viewWidth` x `viewHeight` view.
 * Cards fill the width, are at most 1.3x taller than wide, and any leftover
 * height is spread between the rows so the board fills its panel.
 */
export function layoutBoard(cardCount: number, viewWidth: number, viewHeight: number): BoardLayout {
  const { cols, rows } = gridForCards(cardCount);
  const gap = 8;
  const panelY = 76;
  const panelHeight = viewHeight - panelY - 8;
  const areaX = 16;
  const areaY = panelY + 8;
  const areaWidth = viewWidth - areaX * 2;
  const areaHeight = viewHeight - 16 - areaY;
  const cardWidth = (areaWidth - (cols - 1) * gap) / cols;
  const rawHeight = (areaHeight - (rows - 1) * gap) / rows;
  const cardHeight = Math.min(rawHeight, cardWidth * 1.3);
  const rowGap = rows > 1 ? Math.max(gap, (areaHeight - rows * cardHeight) / (rows - 1)) : gap;
  const totalHeight = rows * cardHeight + (rows - 1) * rowGap;
  const originY = areaY + Math.max(0, (areaHeight - totalHeight) / 2);
  const cards: CardRect[] = [];
  for (let index = 0; index < cardCount; index++) {
    const row = Math.floor(index / cols);
    const col = index % cols;
    cards.push({
      index,
      x: areaX + col * (cardWidth + gap),
      y: originY + row * (cardHeight + rowGap),
      width: cardWidth,
      height: cardHeight,
      row,
      col,
    });
  }
  return { cols, rows, gap, panelY, panelHeight, cards };
}

/**
 * Fair seeded deck: shuffle the face catalogue, take `pairCount` distinct
 * faces, duplicate each once, then shuffle the whole deck again (Fisher-Yates
 * on the seeded generator). Every face in the deck appears exactly twice.
 */
export function createDeck(random: () => number, pairCount: number): string[] {
  const wanted = Math.max(1, Math.min(pairCount, FACES.length));
  const chosen = shuffled(random, FACES).slice(0, wanted);
  const deck: string[] = [];
  for (const face of chosen) deck.push(face.id, face.id);
  return shuffled(random, deck);
}

export type CardPhase = 'hidden' | 'revealed' | 'matched';

export interface MemoryCard {
  faceId: string;
  phase: CardPhase;
}

export type RoundPhase = 'await-first' | 'await-second' | 'resolving' | 'finished';

export interface MemoryState {
  cards: MemoryCard[];
  pairCount: number;
  playerCount: 1 | 2;
  currentPlayer: 0 | 1;
  /** Matched pairs won by each player. */
  pairs: readonly [number, number];
  /** Completed attempts (pairs of flips) by each player. */
  attempts: readonly [number, number];
  matchedPairs: number;
  phase: RoundPhase;
  firstIndex: number | null;
  secondIndex: number | null;
}

export interface CreateStateOptions {
  cardCount: number;
  playerCount: 1 | 2;
}

export function createState(random: () => number, options: CreateStateOptions): MemoryState {
  const cardCount = parseCardCount(String(options.cardCount));
  const pairCount = cardCount / 2;
  const deck = createDeck(random, pairCount);
  return {
    cards: deck.map((faceId) => ({ faceId, phase: 'hidden' as CardPhase })),
    pairCount,
    playerCount: options.playerCount === 2 ? 2 : 1,
    currentPlayer: 0,
    pairs: [0, 0],
    attempts: [0, 0],
    matchedPairs: 0,
    phase: 'await-first',
    firstIndex: null,
    secondIndex: null,
  };
}

/** Total completed attempts, both players combined. */
export function totalAttempts(state: MemoryState): number {
  return state.attempts[0] + state.attempts[1];
}

function withCards(state: MemoryState, patch: (card: MemoryCard, index: number) => MemoryCard): MemoryCard[] {
  return state.cards.map((card, index) => patch(card, index));
}

/**
 * Flips one hidden card. Returns the same state object (unchanged) when the
 * flip is not allowed: round finished, two cards already resolving, card out
 * of range, or card already revealed/matched. In particular a third card can
 * never be opened while a mismatch is visible.
 *
 * A completed attempt increments the current player's attempt counter. A match
 * keeps the turn with the same player; a mismatch enters `resolving` and the
 * turn only changes in {@link resolveMismatch}, after both cards turn back.
 */
export function flipCard(state: MemoryState, index: number): MemoryState {
  if (state.phase === 'finished' || state.phase === 'resolving') return state;
  const card = state.cards[index];
  if (!card || card.phase !== 'hidden') return state;

  if (state.phase === 'await-first') {
    return {
      ...state,
      cards: withCards(state, (c, i) => (i === index ? { ...c, phase: 'revealed' } : c)),
      phase: 'await-second',
      firstIndex: index,
    };
  }

  // await-second: this flip completes an attempt.
  const firstIndex = state.firstIndex;
  if (firstIndex === null || firstIndex === index) return state;
  const attempts: [number, number] = [state.attempts[0], state.attempts[1]];
  attempts[state.currentPlayer] += 1;
  const isMatch = state.cards[firstIndex].faceId === card.faceId;

  if (isMatch) {
    const pairs: [number, number] = [state.pairs[0], state.pairs[1]];
    pairs[state.currentPlayer] += 1;
    const matchedPairs = state.matchedPairs + 1;
    return {
      ...state,
      cards: withCards(state, (c, i) =>
        i === index || i === firstIndex ? { ...c, phase: 'matched' } : c,
      ),
      attempts,
      pairs,
      matchedPairs,
      phase: matchedPairs >= state.pairCount ? 'finished' : 'await-first',
      firstIndex: null,
      secondIndex: null,
    };
  }

  return {
    ...state,
    cards: withCards(state, (c, i) => (i === index ? { ...c, phase: 'revealed' } : c)),
    attempts,
    phase: 'resolving',
    secondIndex: index,
  };
}

/**
 * Turns the two mismatched cards back face down and, with two players, hands
 * the turn to the other player. No-op unless the round is `resolving`.
 */
export function resolveMismatch(state: MemoryState): MemoryState {
  if (state.phase !== 'resolving' || state.firstIndex === null || state.secondIndex === null) {
    return state;
  }
  const first = state.firstIndex;
  const second = state.secondIndex;
  return {
    ...state,
    cards: withCards(state, (c, i) => (i === first || i === second ? { ...c, phase: 'hidden' } : c)),
    currentPlayer: state.playerCount === 2 ? ((1 - state.currentPlayer) as 0 | 1) : 0,
    phase: 'await-first',
    firstIndex: null,
    secondIndex: null,
  };
}

function plural(count: number, singular: string, pluralForm: string): string {
  return `${count} ${count > 1 ? pluralForm : singular}`;
}

/** Final outcome once every pair is matched, or null while playing. */
export function outcomeFor(state: MemoryState): Outcome | null {
  if (state.matchedPairs < state.pairCount) return null;
  if (state.playerCount === 1) {
    const attempts = state.attempts[0];
    return {
      result: 'won',
      score: attempts,
      message: `Bravo, toutes les paires en ${plural(attempts, 'essai', 'essais')}.`,
    };
  }
  const [first, second] = state.pairs;
  if (first === second) {
    return {
      result: 'draw',
      score: first,
      message: `Égalité : ${plural(first, 'paire', 'paires')} partout !`,
    };
  }
  const winner = first > second ? 0 : 1;
  const winning = Math.max(first, second);
  const losing = Math.min(first, second);
  return {
    result: 'won',
    score: winning,
    message: `Joueur ${winner + 1} gagne : ${winning} contre ${losing} !`,
  };
}
