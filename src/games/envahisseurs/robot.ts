/**
 * A player made of rules, to measure the levels. It sees the field as it was `reaction` seconds ago, as a child does, moves its
 * finger at a limited speed, and misses its aim by a few centimetres. Used by the tests only.
 */
import { STEP } from '../../core/loop';
import { createRandom } from '../../core/random';
import {
  CART_REACH, clamp, createGame, type Game, LANES, laneX, sendBouquet, SHELTER_D, SHELTERS, steerTo, stepGame,
} from './rules';
import type { Level, Night } from './waves';

export interface RobotInit {
  seed: number;
  level: Level;
  night: Night;
  /** Seconds between what happens and the answer of the finger. */
  reaction: number;
  /** Largest error of aim, in metres. */
  error?: number;
  /** Metres per second. */
  speed?: number;
  /** Uses the big firework. */
  bouquet?: boolean;
  /** Longest round, in seconds. */
  limit?: number;
  each?: (game: Game) => void;
}

/** What a player remembers of a moment. */
interface Glimpse {
  targets: { x: number; d: number; value: number }[];
  dangers: { x: number; d: number; speed: number }[];
  drops: { x: number; d: number }[];
  shelters: number[][];
  full: boolean;
}

function look(game: Game): Glimpse {
  const { giant, ships, puffs, rules } = game;
  const dangers = puffs.map(({ x, d }) => ({ x, d, speed: rules.puffSpeed }));
  for (const ship of ships) {
    if (ship.mode === 'dive') dangers.push({ x: ship.x, d: ship.d, speed: rules.dive });
    if (ship.blow > 0) dangers.push({ x: ship.x, d: ship.d + ship.blow * rules.puffSpeed, speed: rules.puffSpeed });
  }
  for (const lane of giant?.lanes ?? []) dangers.push({ x: laneX(lane), d: giant!.d + giant!.blow * rules.puffSpeed, speed: rules.puffSpeed });
  return {
    targets: [
      ...ships.map(({ x, d, kind }) => ({ x, d, value: kind === 'golden' ? 2 : 0 })),
      ...(giant?.points ?? []).filter(({ hint, hits }) => hint > 0 && hits > 0).map(({ offset }) => ({ x: giant!.x + offset, d: giant!.d, value: 1 })),
    ],
    dangers,
    drops: game.drops.map(({ x, d }) => ({ x, d })),
    shelters: game.shelters.map((columns) => [...columns]),
    full: game.gauge >= rules.gauge,
  };
}

/** Choice of a place, the finger being at `x`, from a memory that is `late` seconds old. */
function choose(view: Glimpse, x: number, late: number): number {
  let best = x;
  let most = -Infinity;
  for (let i = 0; i < LANES * 2 - 1; i++) {
    const place = laneX(i / 2);
    let value = -Math.abs(place - x) * 0.25;
    for (const danger of view.dangers) {
      const time = danger.d / danger.speed - late;
      const covered = danger.d > SHELTER_D && view.shelters.some((columns, s) => Math.abs(danger.x - SHELTERS[s]) < 0.6 && columns[1] + columns[2] > 0);
      if (time < -0.2 || time > 1.3 || covered) continue;
      if (Math.abs(danger.x - place) < 1.6) value -= 30;
      // Not through the danger either.
      else if (time < 0.35 && (danger.x - x) * (danger.x - place) < 0) value -= 12;
    }
    for (const target of view.targets) {
      const far = Math.abs(target.x - place);
      if (far < 0.75) value += 3 - target.d * 0.06 + target.value;
      else if (far < 2.1) value += 0.7;
    }
    for (const drop of view.drops) if (Math.abs(drop.x - place) < 1 && drop.d < 5) value += 3.5;
    if (value > most) {
      most = value;
      best = place;
    }
  }
  return best;
}

export interface Report { won: boolean; score: number; waves: number; lanterns: number; seconds: number; lost: Record<string, number> }

export function playRobot({ seed, level, night, reaction, error = 0.3, speed = 9, bouquet = true, limit = 1500, each }: RobotInit): Report {
  const game = createGame({ random: createRandom(seed), level, night });
  // Any other seed than the one of the game; this number is the multiplier of MurmurHash2.
  const hand = createRandom(seed ^ 0x5bd1e995);
  const memory: Glimpse[] = [];
  const delay = Math.round(reaction / STEP);
  const lost: Record<string, number> = {};
  let finger = 0;
  let goal = 0;
  let steps = 0;
  while (game.phase !== 'won' && game.phase !== 'lost' && steps * STEP < limit) {
    memory.push(look(game));
    if (memory.length > delay) {
      const seen = memory.shift()!;
      if (steps % 9 === 0) goal = clamp(choose(seen, game.cart, reaction) + (hand() * 2 - 1) * error, -CART_REACH, CART_REACH);
      if (bouquet && seen.full && steps % 30 === 0 && (game.ships.length > 3 || game.giant || game.puffs.length > 1)) sendBouquet(game);
    }
    finger += clamp(goal - finger, -speed * STEP, speed * STEP);
    steerTo(game, finger);
    stepGame(game, STEP);
    for (const event of game.events) if (event.type === 'lost') lost[`${game.waveIndex + 1} ${event.why}`] = (lost[`${game.waveIndex + 1} ${event.why}`] ?? 0) + 1;
    each?.(game);
    game.events.length = 0;
    steps++;
  }
  return { won: game.phase === 'won', score: game.score, waves: game.waveIndex + (game.phase === 'won' ? 1 : 0), lanterns: game.lanterns, seconds: steps * STEP, lost };
}
