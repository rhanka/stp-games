/**
 * Pure rules. A tile is free when nothing lies on it and one of its two sides, left or right, is open.
 *
 * Every deal can be won, by construction: the board is emptied on paper first, two free places at a time, and each two places
 * then receive the same drawing. Removing tiles never closes a free one, so that order, the plan, can always be played.
 */
import { randomInt, shuffled } from '../../core/random';
import type { Slot } from './layouts';
import type { Kind } from './tiles';

export type Pair = readonly [number, number];

export interface Layout {
  readonly slots: readonly Slot[];
  /** For each slot, the slots that lie on it, or that touch its left or right side. */
  readonly above: readonly (readonly number[])[];
  readonly left: readonly (readonly number[])[];
  readonly right: readonly (readonly number[])[];
  /** A known order that empties the whole board, two slots at a time. */
  readonly order: readonly Pair[];
}

/** One removal, or one shuffle. */
type Step =
  | { type: 'remove'; pair: Pair; slots: Pair; plan: readonly Pair[] | null }
  | { type: 'shuffle'; slotOf: readonly number[]; plan: readonly Pair[] | null };

export interface Board {
  readonly layout: Layout;
  /** Drawing of each tile. */
  readonly kinds: readonly Kind[];
  /** Slot of each tile, or -1 once it is removed. */
  slotOf: number[];
  /** Tile in each slot, or -1. */
  tileAt: number[];
  left: number;
  history: Step[];
  /** Pairs of tiles in an order that wins from here, or null when none is known. */
  plan: readonly Pair[] | null;
  /** Random games still to be tried to find a new plan. */
  tries: number;
  /** Changes with the position: lets a view keep what it derived from it. */
  version: number;
}

/** Random games tried before a position counts as having no known plan. */
export const PLAN_TRIES = 2000;
const ORDER_TRIES = 60;

const overlaps = (a: number, b: number) => Math.abs(a - b) < 2;

export function createLayout(slots: readonly Slot[]): Layout {
  const near = (test: (slot: Slot, other: Slot) => boolean) =>
    slots.map((slot) => slots.flatMap((other, index) => (test(slot, other) ? [index] : [])));
  const links = {
    slots,
    above: near((slot, other) => other.z === slot.z + 1 && overlaps(other.x, slot.x) && overlaps(other.y, slot.y)),
    left: near((slot, other) => other.z === slot.z && other.x === slot.x - 2 && overlaps(other.y, slot.y)),
    right: near((slot, other) => other.z === slot.z && other.x === slot.x + 2 && overlaps(other.y, slot.y)),
  };
  const order = steadyOrder(links);
  if (!order) throw new Error('This board cannot be emptied');
  return { ...links, order };
}

type Links = Omit<Layout, 'order'>;

const allEmpty = (slots: readonly number[], filled: (slot: number) => boolean) => {
  for (let i = 0; i < slots.length; i++) if (filled(slots[i])) return false;
  return true;
};

const isOpen = (links: Links, slot: number, filled: (slot: number) => boolean) =>
  allEmpty(links.above[slot], filled) && (allEmpty(links.left[slot], filled) || allEmpty(links.right[slot], filled));

/** Always takes the two free places of the highest layers, then of the longest rows. */
function steadyOrder(links: Links): Pair[] | null {
  const rest = new Set(links.slots.keys());
  const filled = (slot: number) => rest.has(slot);
  const length = (slot: number, side: 'left' | 'right'): number => {
    const next = links[side][slot].find(filled);
    return next === undefined ? 0 : 1 + length(next, side);
  };
  const order: Pair[] = [];
  while (rest.size > 0) {
    const open = [...rest].filter((slot) => isOpen(links, slot, filled));
    if (open.length < 2) return null;
    const weight = (slot: number) => links.slots[slot].z * 100 + length(slot, 'left') + length(slot, 'right');
    open.sort((a, b) => weight(b) - weight(a) || a - b);
    order.push([open[0], open[1]]);
    rest.delete(open[0]);
    rest.delete(open[1]);
  }
  return order;
}

/** A random order that empties `slots` two by two, or null after some dead ends, such as a pile of two tiles left alone. */
function randomOrder(layout: Layout, slots: readonly number[], random: () => number): Pair[] | null {
  for (let attempt = 0; attempt < ORDER_TRIES; attempt++) {
    const rest = new Set(slots);
    const filled = (slot: number) => rest.has(slot);
    const order: Pair[] = [];
    while (rest.size > 0) {
      const open = [...rest].filter((slot) => isOpen(layout, slot, filled));
      if (open.length < 2) break;
      const first = open.splice(randomInt(random, open.length), 1)[0];
      const second = open[randomInt(random, open.length)];
      order.push([first, second]);
      rest.delete(first);
      rest.delete(second);
    }
    if (rest.size === 0) return order;
  }
  return null;
}

/** `pairs` holds one drawing for each two slots of the board. */
export function deal(layout: Layout, pairs: readonly Kind[], random: () => number): Board {
  const count = layout.slots.length;
  if (pairs.length * 2 !== count) throw new Error('A deal needs one drawing for each two places');
  const order = randomOrder(layout, [...layout.slots.keys()], random) ?? layout.order;
  const kinds = new Array<Kind>(count);
  shuffled(random, pairs).forEach((kind, i) => {
    for (const slot of order[i]) kinds[slot] = kind;
  });
  const all = [...layout.slots.keys()];
  return { layout, kinds, slotOf: [...all], tileAt: [...all], left: count, history: [], plan: order, tries: 0, version: 0 };
}

export const isFree = (board: Board, tile: number): boolean =>
  board.slotOf[tile] >= 0 && isOpen(board.layout, board.slotOf[tile], (slot) => board.tileAt[slot] >= 0);

/** Tiles still on the board. */
export const remaining = ({ slotOf }: Board): number[] => slotOf.flatMap((slot, tile) => (slot >= 0 ? [tile] : []));

export const freeTiles = (board: Board): number[] => remaining(board).filter((tile) => isFree(board, tile));

/** What keeps a tile from being free: the tiles on it, otherwise those on both of its sides. */
export function blockers(board: Board, tile: number): { over: boolean; tiles: number[] } {
  const slot = board.slotOf[tile];
  const { above, left, right } = board.layout;
  const present = (slots: readonly number[]) => slots.map((other) => board.tileAt[other]).filter((other) => other >= 0);
  const over = present(above[slot]);
  return over.length > 0 ? { over: true, tiles: over } : { over: false, tiles: [...present(left[slot]), ...present(right[slot])] };
}

/** Every pair that can be removed now. */
export function freePairs(board: Board): Pair[] {
  const free = freeTiles(board);
  return free.flatMap((a, i) => free.slice(i + 1).flatMap((b): Pair[] => (board.kinds[a] === board.kinds[b] ? [[a, b]] : [])));
}

export const canRemove = (board: Board, a: number, b: number): boolean =>
  a !== b && board.kinds[a] === board.kinds[b] && isFree(board, a) && isFree(board, b);

/** Order in which pairs chosen in advance can all be removed, or null. Taking a free pair at once never closes another one. */
function playable(board: Board, pairs: readonly Pair[]): Pair[] | null {
  const { layout, slotOf } = board;
  const present = board.tileAt.map((tile) => tile >= 0);
  const filled = (slot: number) => present[slot];
  const order: Pair[] = [];
  let waiting = [...pairs];
  while (waiting.length > 0) {
    const later = waiting.filter((pair) => {
      if (!pair.every((tile) => isOpen(layout, slotOf[tile], filled))) return true;
      for (const tile of pair) present[slotOf[tile]] = false;
      order.push(pair);
      return false;
    });
    if (later.length === waiting.length) return null;
    waiting = later;
  }
  return order;
}

/** The plan once `a` and `b` are gone. When they had other partners, those now go together, if the board allows it. */
function adaptPlan(board: Board, plan: readonly Pair[], a: number, b: number): Pair[] | null {
  const rest = plan.filter((pair) => !pair.includes(a) && !pair.includes(b));
  if (rest.length === plan.length - 1) return rest;
  const partner = (tile: number) => plan.find((pair) => pair.includes(tile))!.find((other) => other !== tile)!;
  return playable(board, [...rest, [partner(a), partner(b)]]);
}

export function removePair(board: Board, a: number, b: number): boolean {
  if (!canRemove(board, a, b)) return false;
  const slots: Pair = [board.slotOf[a], board.slotOf[b]];
  const { plan } = board;
  board.history.push({ type: 'remove', pair: [a, b], slots, plan });
  for (const slot of slots) board.tileAt[slot] = -1;
  board.slotOf[a] = board.slotOf[b] = -1;
  board.left -= 2;
  board.plan = plan && adaptPlan(board, plan, a, b);
  board.tries = board.plan ? 0 : PLAN_TRIES;
  board.version++;
  return true;
}

function placeTiles(board: Board, slotOf: readonly number[]): void {
  board.slotOf = [...slotOf];
  board.tileAt.fill(-1);
  slotOf.forEach((slot, tile) => {
    if (slot >= 0) board.tileAt[slot] = tile;
  });
}

/**
 * Puts the tiles that are left in new places, in a way that can be won. When their places cannot be emptied two by two, such as a
 * single pile, the tiles move to the last places of the known order of the board, which can.
 */
export function shuffleTiles(board: Board, random: () => number): void {
  const { layout, left } = board;
  if (left === 0) return;
  board.history.push({ type: 'shuffle', slotOf: board.slotOf, plan: board.plan });
  const order = randomOrder(layout, board.slotOf.filter((slot) => slot >= 0), random) ?? layout.order.slice(layout.order.length - left / 2);
  // Tiles leave in pairs, so an even number of each drawing is left.
  const groups = new Map<Kind, number[]>();
  for (const tile of shuffled(random, remaining(board))) {
    const kind = board.kinds[tile];
    groups.set(kind, [...(groups.get(kind) ?? []), tile]);
  }
  const pairs = shuffled(random, [...groups.values()].flatMap((tiles) =>
    Array.from({ length: tiles.length / 2 }, (_, i): Pair => [tiles[2 * i], tiles[2 * i + 1]])));
  const slotOf = board.slotOf.map(() => -1);
  pairs.forEach(([a, b], i) => {
    [slotOf[a], slotOf[b]] = order[i];
  });
  placeTiles(board, slotOf);
  board.plan = pairs;
  board.tries = 0;
  board.version++;
}

/** Takes back the last removal or the last shuffle, and returns it. */
export function undo(board: Board): Step | null {
  const step = board.history.pop();
  if (!step) return null;
  if (step.type === 'remove') {
    step.pair.forEach((tile, i) => {
      board.slotOf[tile] = step.slots[i];
      board.tileAt[step.slots[i]] = tile;
    });
    board.left += 2;
  } else {
    placeTiles(board, step.slotOf);
  }
  board.plan = step.plan;
  board.tries = step.plan ? 0 : PLAN_TRIES;
  board.version++;
  return step;
}

/** One quick random game from the position. Returns its pairs when it empties the board. */
function tryGame(board: Board, random: () => number): Pair[] | null {
  const { layout, kinds, slotOf } = board;
  const present = board.tileAt.map((tile) => tile >= 0);
  const filled = (slot: number) => present[slot];
  let rest = remaining(board);
  const count = new Map<Kind, number>();
  for (const tile of rest) count.set(kinds[tile], (count.get(kinds[tile]) ?? 0) + 1);
  const pairs: Pair[] = [];
  while (rest.length > 0) {
    const free = new Map<Kind, number[]>();
    for (const tile of rest) {
      if (!isOpen(layout, slotOf[tile], filled)) continue;
      const same = free.get(kinds[tile]);
      if (same) same.push(tile);
      else free.set(kinds[tile], [tile]);
    }
    const choices = [...free.values()].filter((tiles) => tiles.length > 1);
    if (choices.length === 0) return null;
    // When every tile of a drawing is free, taking two of them cannot be a mistake.
    const safe = choices.find((tiles) => tiles.length === count.get(kinds[tiles[0]]));
    const tiles = safe ?? choices[randomInt(random, choices.length)];
    const first = safe ? 0 : randomInt(random, tiles.length);
    const second = safe ? 1 : (first + 1 + randomInt(random, tiles.length - 1)) % tiles.length;
    const pair: Pair = [tiles[first], tiles[second]];
    pairs.push(pair);
    count.set(kinds[pair[0]], count.get(kinds[pair[0]])! - 2);
    for (const tile of pair) present[slotOf[tile]] = false;
    rest = rest.filter((tile) => !pair.includes(tile));
  }
  return pairs;
}

/** Looks a little further for a plan, when none is known. Call it once per step of the game. */
export function searchPlan(board: Board, random: () => number, games: number): void {
  for (let i = 0; i < games && board.tries > 0; i++) {
    board.tries--;
    const plan = tryGame(board, random);
    if (!plan) continue;
    board.plan = plan;
    board.tries = 0;
  }
}

/** A pair to show. `sure` when removing it keeps a known way to the end. Null when no pair is left. */
export function findHint(board: Board): { pair: Pair; sure: boolean } | null {
  if (board.plan && board.plan.length > 0) return { pair: board.plan[0], sure: true };
  const [pair] = freePairs(board);
  return pair ? { pair, sure: false } : null;
}

// --- The round: what a player asks for, and what comes of it -------------------------------------------------------------

export type RoundEvent =
  | { type: 'picked'; tile: number }
  | { type: 'dropped'; tile: number }
  | { type: 'blocked'; tile: number; over: boolean; by: readonly number[] }
  | { type: 'removed'; pair: Pair; slots: Pair }
  | { type: 'returned'; pair: Pair }
  | { type: 'moved'; from: readonly number[]; back: boolean }
  | { type: 'hinted'; pair: Pair; sure: boolean }
  | { type: 'refused'; what: 'table' | 'undo' }
  | { type: 'stuck' }
  | { type: 'won' };

export interface Round {
  readonly board: Board;
  /** First tile of a pair, or -1. */
  selected: number;
  hint: Pair | null;
  /** No pair is left on the board. */
  stuck: boolean;
  hints: number;
  shuffles: number;
}

export type Request = { type: 'tile'; tile: number } | { type: 'table' | 'undo' | 'hint' | 'shuffle' };

export const createRound = (board: Board): Round => ({ board, selected: -1, hint: null, stuck: false, hints: 0, shuffles: 0 });

/** Plays a request. There is always at least one event, so every request gets an answer. */
export function play(round: Round, request: Request, random: () => number): RoundEvent[] {
  const { board } = round;
  if (board.left === 0) return [];
  // A shuffle, or its undo, replaces this array and leaves the old one as it was.
  const { version, slotOf: from } = board;
  const events: RoundEvent[] = [];
  if (request.type === 'tile') events.push(touch(round, request.tile));
  else if (request.type === 'table') events.push(letGo(round) ?? { type: 'refused', what: 'table' });
  else if (request.type === 'undo') {
    const step = undo(board);
    if (!step) events.push({ type: 'refused', what: 'undo' });
    else if (step.type === 'remove') events.push({ type: 'returned', pair: step.pair });
    else events.push({ type: 'moved', from, back: true });
  } else if (request.type === 'shuffle') {
    shuffleTiles(board, random);
    round.shuffles++;
    events.push({ type: 'moved', from, back: false });
  } else {
    const found = findHint(board);
    if (found) {
      round.hint = found.pair;
      round.selected = -1;
      round.hints++;
      events.push({ type: 'hinted', ...found });
    } else {
      events.push({ type: 'stuck' });
    }
  }
  if (board.version !== version) {
    round.selected = -1;
    round.hint = null;
    round.stuck = board.left > 0 && freePairs(board).length === 0;
    if (board.left === 0) events.push({ type: 'won' });
    else if (round.stuck) events.push({ type: 'stuck' });
  }
  return events;
}

function letGo(round: Round): RoundEvent | null {
  const tile = round.selected;
  round.selected = -1;
  return tile < 0 ? null : { type: 'dropped', tile };
}

function touch(round: Round, tile: number): RoundEvent {
  const { board, selected } = round;
  if (!isFree(board, tile)) {
    const { over, tiles } = blockers(board, tile);
    return { type: 'blocked', tile, over, by: tiles };
  }
  if (tile === selected) return letGo(round)!;
  if (selected >= 0 && canRemove(board, selected, tile)) {
    const slots: Pair = [board.slotOf[selected], board.slotOf[tile]];
    removePair(board, selected, tile);
    return { type: 'removed', pair: [selected, tile], slots };
  }
  round.selected = tile;
  return { type: 'picked', tile };
}
