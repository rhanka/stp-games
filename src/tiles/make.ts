/**
 * Makes the levels of a game of tiles: boards drawn by chance, changed little by little while they become better, kept when the measures accept them. No level comes
 * from anywhere else. For `npm run levels` (scripts/levels.mjs), never in the page.
 */
import { createRandom, randomInt } from '../core/random';
import { hardness, luck, type Measure, measure } from './measure';
import { type Board, nameOfBoard, readBoard, type Rules, writeBoard } from './rules';

/** What a game gives to have its levels made. */
export interface Maker {
  rulesOf(board: Board): Rules;
  /** A first board, which can be bad. */
  sketch(random: () => number): Board;
  /** The same one with a small change. */
  change(random: () => number, board: Board): Board;
  /** Removes what serves nothing, and refuses a board that is ugly or badly formed. */
  tidy?(board: Board): Board | null;
  /** Positions that a level may have: the hint of the page has to look at them too. */
  limit: number;
  /** Moves of the shortest answer, at the least and at the most. */
  length: readonly [least: number, most: number];
  /** Added to the hardness: what this game likes. */
  taste?(board: Board, measure: Measure): number;
}

export interface Made { readonly board: string; readonly measure: Measure; readonly hard: number }

/** The floor of docs/GAME_FACTORY.md: one false way for each three moves, choices, and no round won by chance. */
export const isGood = (rules: Rules, { length, traps, choices, forced }: Measure): boolean =>
  traps * 3 >= length && (length < 4 || (choices >= 1.8 && forced <= 0.5)) && luck(rules, length) <= 0.34;

function read(maker: Maker, board: Board): { measure: Measure; score: number; rules: Rules } | null {
  let rules: Rules;
  try {
    rules = maker.rulesOf(board);
  } catch {
    return null;
  }
  if (rules.isDone(rules.start)) return null;
  const seen = measure(rules, maker.limit);
  if (!seen || seen.length > maker.length[1]) return null;
  return { rules, measure: seen, score: hardness(seen) + (maker.taste?.(board, seen) ?? 0) };
}

/** Climbs from a sketch, and gives every good board met on the way: a path needs easy levels too. */
export function climb(maker: Maker, seed: number, steps: number, isLate = () => false): Made[] {
  const random = createRandom(seed);
  let board = maker.sketch(random);
  let now = read(maker, board);
  const kept = new Map<number, Made>();
  for (let i = 0; i < steps && !isLate(); i++) {
    let next = now ? maker.change(random, board) : maker.sketch(random);
    if (now && randomInt(random, 3) === 0) next = maker.change(random, next);
    const seen = read(maker, next);
    if (!seen || (now && seen.score < now.score - 1.2 * random())) continue;
    [board, now] = [next, seen];
    const tidy = maker.tidy ? maker.tidy(board) : board;
    if (!tidy || seen.measure.length < maker.length[0]) continue;
    const last = tidy === board ? seen : read(maker, tidy);
    if (!last || !isGood(last.rules, last.measure)) continue;
    // One for each step of hardness: the last one of a climb is the best shaped.
    kept.set(Math.floor(last.score / 3), { board: writeBoard(tidy), measure: last.measure, hard: last.score });
  }
  return [...kept.values()];
}

/** Two boards that differ by a tile or two are the same level for a player. */
export function differ(a: string, b: string): number {
  if (a.length !== b.length || a.indexOf('/') !== b.indexOf('/')) return Infinity;
  let count = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) count++;
  return count;
}

/** `count` levels whose hardness rises evenly from the easiest to the hardest, all different. */
export function choose(pool: readonly Made[], count: number, taken: readonly string[] = [], from = 0, to = 1): Made[] {
  const names = new Set(taken.map((text) => nameOfBoard(readBoard(text))));
  const sorted = [...pool].sort((a, b) => a.hard - b.hard);
  const [low, high] = [sorted[0].hard, sorted[Math.max(0, sorted.length - 1 - Math.floor(count / 12))].hard];
  const chosen: Made[] = [];
  for (let i = 0; i < count; i++) {
    const want = low + (high - low) * (from + ((to - from) * i) / Math.max(1, count - 1));
    const best = sorted.filter(({ board }) => !names.has(nameOfBoard(readBoard(board))) && chosen.every((one) => differ(one.board, board) > 6))
      .sort((a, b) => Math.abs(a.hard - want) - Math.abs(b.hard - want))[0];
    if (!best) throw new Error(`Only ${i} different levels of the ${count} asked for`);
    names.add(nameOfBoard(readBoard(best.board)));
    chosen.push(best);
  }
  return chosen.sort((a, b) => a.hard - b.hard);
}
