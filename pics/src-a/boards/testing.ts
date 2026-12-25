/** For the tests of the family: whole rounds between two levels, and what every set of rules has to respect. */
import { createRandom, randomInt } from '../core/random';
import { strengthOf } from './game';
import { type Strength, Thinker } from './search';
import type { BoardGame, End, LevelName, Position, Side } from './types';

/** A child of six, as a guess: sees what a move does at once, nothing of the answer, and overlooks one thing in four. */
const CHILD: Strength = { depth: 1, nodes: 2000, spread: 30, slip: 0.25 };
export type Player = LevelName | 'enfant';
const playerOf = (game: BoardGame, player: Player, side: Side) => (player === 'enfant' ? CHILD : strengthOf(game, player, side));

export interface Round { end: End | null; moves: number; thought: number; longest: number; /** As `replay` reads it. */ text: string }

const known = (game: BoardGame, position: Position, random: () => number) => {
  const move = game.opening?.(position, random) ?? null;
  return move === null ? undefined : [move];
};

/** One round between two levels, without the screen. `limit`: moves before it is given up. */
export function playRound(game: BoardGame, levels: readonly [Player, Player], seed: number, limit = 400): Round {
  const random = createRandom(seed);
  // The child plays against a level, which can be easier.
  const side = levels[0] === 'enfant' ? 1 : 0;
  const level = levels[side];
  const rival = levels.includes('enfant') && level !== 'enfant' ? ({ level, side } as const) : undefined;
  const position = game.start(rival);
  const played: number[] = [];
  const said: string[] = [];
  let thought = 0;
  let longest = 0;
  for (let end = position.end(); ; end = position.end()) {
    if (end || played.length >= limit) return { end, moves: played.length, thought, longest, text: said.join(' ') };
    const copy = game.start(rival);
    for (const move of played) copy.play(move);
    const from = performance.now();
    const search = new Thinker(copy, playerOf(game, levels[position.turn], position.turn), random, known(game, position, random));
    while (!search.run(1_000_000));
    const time = performance.now() - from;
    thought += time;
    longest = Math.max(longest, time);
    said.push(position.steps(search.choice).map(({ cell }) => cell).join('-'));
    position.play(search.choice);
    played.push(search.choice);
  }
}

/** `rounds` rounds, each level starting half of them: what the first one wins, a draw for one half, and how long the rounds are. */
export function measure(game: BoardGame, strong: Player, weak: Player, rounds: number, seed = 1) {
  let points = 0;
  let draws = 0;
  let starts = 0;
  /** What the first level wins on each side. */
  const bySide = [0, 0];
  const lengths: number[] = [];
  let longest = 0;
  for (let i = 0; i < rounds; i++) {
    const side = (i % 2) as Side;
    const round = playRound(game, side === 0 ? [strong, weak] : [weak, strong], seed + i);
    const winner = round.end?.winner ?? null;
    const won = winner === null ? 0.5 : winner === side ? 1 : 0;
    points += won;
    bySide[side] += (2 * won) / rounds;
    draws += winner === null ? 1 : 0;
    starts += winner === 0 ? 1 : winner === null ? 0.5 : 0;
    lengths.push(round.moves);
    longest = Math.max(longest, round.longest);
  }
  lengths.sort((a, b) => a - b);
  return { share: points / rounds, bySide, draws, starts: starts / rounds, middle: lengths[rounds >> 1], shortest: lengths[0], longestRound: lengths[rounds - 1], slowest: Math.round(longest) };
}

const pictureOf = (position: Position) => JSON.stringify([Array.from(position.board), position.turn, position.key?.() ?? 0, position.end(), position.value(), position.moves()]);

/** Plays at random, and lists what is wrong: a move that does not come back, or two moves that the same gestures would make. */
export function faultsOf(start: () => Position, rounds: number, limit = 300): string[] {
  const faults = new Set<string>();
  const random = createRandom(7);
  for (let round = 0; round < rounds; round++) {
    const position = start();
    const past: string[] = [];
    while (!position.end() && past.length < limit) {
      const moves = position.moves();
      if (moves.length === 0) {
        faults.add('no move, and no end');
        break;
      }
      const ways = moves.map((move) => position.steps(move).map(({ cell }) => cell).join('-'));
      if (new Set(ways).size < ways.length) faults.add('two moves with the same gestures');
      if (ways.some((way) => ways.some((other) => other.startsWith(`${way}-`)))) faults.add('a move is the beginning of another');
      past.push(pictureOf(position));
      position.play(moves[randomInt(random, moves.length)]);
    }
    for (let before = past.pop(); before !== undefined; before = past.pop()) {
      position.undo();
      if (pictureOf(position) !== before) faults.add('undo does not give the position back');
    }
  }
  return [...faults];
}

/** Every game of the family, by the file that describes it. */
export const boardGames = Object.values(import.meta.glob<BoardGame>('../games/*/family.ts', { import: 'board', eager: true }));
