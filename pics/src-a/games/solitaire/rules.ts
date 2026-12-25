/** Klondike patience: pure rules, no DOM and no GL. A state is never changed in place, so undo keeps the old ones. */

/** 0 to 51: thirteen cards per suit, from ace to king. */
export type Card = number;
/** 0 spades, 1 hearts, 2 clubs, 3 diamonds: an odd suit is red. */
export type Suit = 0 | 1 | 2 | 3;
export type DrawCount = 1 | 3;

export const SUITS: readonly Suit[] = [0, 1, 2, 3];
export const COLUMNS = 7;
export const KING = 13;
export const DECK: readonly Card[] = Array.from({ length: 52 }, (_, card) => card);

export const suitOf = (card: Card) => Math.floor(card / 13) as Suit;
/** 1 for the ace, 11, 12 and 13 for the jack, the queen and the king. */
export const rankOf = (card: Card) => (card % 13) + 1;
export const isRed = (card: Card) => suitOf(card) % 2 === 1;
export const cardOf = (suit: Suit, rank: number): Card => suit * 13 + rank - 1;

export interface Column {
  /** Face-down cards, the deepest first. */
  readonly down: readonly Card[];
  /** Face-up cards: always one descending run of alternating colours. The last one is free. */
  readonly up: readonly Card[];
}

export interface State {
  readonly drawCount: DrawCount;
  /** Face-down cards; the last one is on top. */
  readonly stock: readonly Card[];
  /** Face-up cards; only the last one can be played. */
  readonly waste: readonly Card[];
  /** Number of cards on each foundation, by suit. */
  readonly foundations: readonly number[];
  readonly columns: readonly Column[];
}

export type Source =
  | { pile: 'waste' }
  | { pile: 'foundation'; suit: Suit }
  /** The last `count` cards of a column. */
  | { pile: 'column'; index: number; count: number };
/** Each foundation belongs to one suit, so that the card alone tells which one. */
export type Target = { pile: 'foundation' } | { pile: 'column'; index: number };
export type Move = { type: 'draw' } | { type: 'recycle' } | { type: 'move'; from: Source; to: Target };

/** Deals column i with i face-down cards and one face-up card. The rest is the stock. */
export function deal(deck: readonly Card[], drawCount: DrawCount): State {
  let next = 0;
  const columns = Array.from({ length: COLUMNS }, (_, index): Column => {
    const down = deck.slice(next, next + index);
    next += index + 1;
    return { down, up: [deck[next - 1]] };
  });
  return { drawCount, stock: deck.slice(next), waste: [], foundations: [0, 0, 0, 0], columns };
}

/** The cards that a source holds, the one that leads the run first. Empty when the source does not exist. */
export function cardsAt(state: State, from: Source): readonly Card[] {
  if (from.pile === 'waste') return state.waste.slice(-1);
  if (from.pile === 'foundation') {
    const count = state.foundations[from.suit];
    return count > 0 ? [cardOf(from.suit, count)] : [];
  }
  const { up } = state.columns[from.index];
  return from.count >= 1 && from.count <= up.length ? up.slice(up.length - from.count) : [];
}

export const fitsFoundation = (state: State, card: Card) => state.foundations[suitOf(card)] === rankOf(card) - 1;

export function fitsColumn(state: State, card: Card, index: number): boolean {
  const { down, up } = state.columns[index];
  if (up.length === 0) return down.length === 0 && rankOf(card) === KING;
  const last = up[up.length - 1];
  return rankOf(card) === rankOf(last) - 1 && isRed(card) !== isRed(last);
}

/** The cards of the columns as they are dealt: row after row, without those that a move has taken away. */
export function dealt({ columns }: State): Card[] {
  const all = columns.map(({ down, up }) => [...down, ...up]);
  return DECK.slice(0, COLUMNS).flatMap((row) => all.slice(row).map((cards) => cards[row])).filter((card) => card !== undefined);
}

/** Every legal place for a source, columns from left to right and then the foundation. */
export function targetsOf(state: State, from: Source): Target[] {
  const cards = cardsAt(state, from);
  if (cards.length === 0) return [];
  const targets: Target[] = [];
  for (let index = 0; index < COLUMNS; index++) {
    if (from.pile === 'column' && from.index === index) continue;
    if (fitsColumn(state, cards[0], index)) targets.push({ pile: 'column', index });
  }
  if (from.pile !== 'foundation' && cards.length === 1 && fitsFoundation(state, cards[0])) targets.push({ pile: 'foundation' });
  return targets;
}

/** True for a whole column led by a king: another empty column would change nothing. */
function isSettledKing(state: State, from: Source): boolean {
  if (from.pile !== 'column') return false;
  const { down, up } = state.columns[from.index];
  return down.length === 0 && from.count === up.length && rankOf(up[0]) === KING;
}

/** The targets that are worth a tap: everything legal, less a king that would only change its empty column. */
export function usefulTargets(state: State, from: Source): Target[] {
  const targets = targetsOf(state, from);
  return isSettledKing(state, from) ? targets.filter((target) => target.pile === 'foundation') : targets;
}

/** Where a tap sends the cards: the foundation, else the column with the most cards left to turn over. */
export function bestTarget(state: State, from: Source): Target | null {
  let best: Target | null = null;
  let bestDepth = -1;
  for (const target of usefulTargets(state, from)) {
    if (target.pile === 'foundation') return target;
    const depth = state.columns[target.index].down.length;
    if (depth > bestDepth) {
      best = target;
      bestDepth = depth;
    }
  }
  return best;
}

/** Removes the last `count` face-up cards; a face-down card left on top is turned over. */
function takeFrom({ down, up }: Column, count: number): Column {
  const rest = up.slice(0, up.length - count);
  return rest.length === 0 && down.length > 0 ? { down: down.slice(0, -1), up: down.slice(-1) } : { down, up: rest };
}

/** The state after a move, or null when the rules do not allow it. */
export function play(state: State, move: Move): State | null {
  if (move.type === 'draw') {
    if (state.stock.length === 0) return null;
    const kept = Math.max(0, state.stock.length - state.drawCount);
    return { ...state, stock: state.stock.slice(0, kept), waste: [...state.waste, ...state.stock.slice(kept).reverse()] };
  }
  if (move.type === 'recycle') {
    if (state.stock.length > 0 || state.waste.length === 0) return null;
    return { ...state, stock: [...state.waste].reverse(), waste: [] };
  }

  const { from, to } = move;
  const cards = cardsAt(state, from);
  if (cards.length === 0) return null;
  if (to.pile === 'foundation') {
    if (from.pile === 'foundation' || cards.length !== 1 || !fitsFoundation(state, cards[0])) return null;
  } else if ((from.pile === 'column' && from.index === to.index) || !fitsColumn(state, cards[0], to.index)) return null;

  const foundations = [...state.foundations];
  const columns = [...state.columns];
  let { waste } = state;
  if (from.pile === 'waste') waste = waste.slice(0, -1);
  else if (from.pile === 'foundation') foundations[from.suit]--;
  else columns[from.index] = takeFrom(columns[from.index], from.count);
  if (to.pile === 'foundation') foundations[suitOf(cards[0])]++;
  else columns[to.index] = { down: columns[to.index].down, up: [...columns[to.index].up, ...cards] };
  return { ...state, waste, foundations, columns };
}

/** What a tap on the stock does, or null when both the stock and the waste are empty. */
export function stockMove(state: State): Move | null {
  if (state.stock.length > 0) return { type: 'draw' };
  return state.waste.length > 0 ? { type: 'recycle' } : null;
}

export const placedCount = (state: State) => state.foundations.reduce((sum, count) => sum + count, 0);
export const hiddenCount = (state: State) => state.columns.reduce((sum, column) => sum + column.down.length, 0);
export const isWon = (state: State) => placedCount(state) === 52;

/** A foundation move that is available now, the lowest rank first. */
function foundationMove(state: State): Move | null {
  let best: Move | null = null;
  let bestRank = Infinity;
  const sources: Source[] = [{ pile: 'waste' }];
  for (let index = 0; index < COLUMNS; index++) sources.push({ pile: 'column', index, count: 1 });
  for (const from of sources) {
    const [card] = cardsAt(state, from);
    if (card === undefined || !fitsFoundation(state, card) || rankOf(card) >= bestRank) continue;
    best = { type: 'move', from, to: { pile: 'foundation' } };
    bestRank = rankOf(card);
  }
  return best;
}

/**
 * The moves that finish the game with nothing but draws and foundation moves, once no column hides a card.
 * Null when a card is still hidden, or when the draws of three keep a needed card out of reach.
 */
export function finishMoves(state: State): Move[] | null {
  if (hiddenCount(state) > 0 || isWon(state)) return null;
  const moves: Move[] = [];
  let current = state;
  let recycled = false; // since the last card placed
  while (!isWon(current)) {
    let move = foundationMove(current);
    if (move) {
      recycled = false;
    } else {
      move = stockMove(current);
      if (!move || (move.type === 'recycle' && recycled)) return null;
      if (move.type === 'recycle') recycled = true;
    }
    moves.push(move);
    current = play(current, move)!;
  }
  return moves;
}
