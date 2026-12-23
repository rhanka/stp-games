/**
 * The full round of the browser test, apart from Playwright so that a unit test can play it against the real game.
 *
 * A browser is never on time to a hundredth of a second, so nothing here depends on it: the cart only moves while a wave is
 * announced, when nothing can be shot or lost, then it stays on its lane until the next announcement. For the seed of the round,
 * the rules tell which lanes clear the first wave and end the round soonest, and the exact score.
 */
import { STEP } from '../../core/loop';
import { createRandom } from '../../core/random';
import { project } from '../../gl3d/picking';
import type { MutableVec3 } from '../../gl3d/types';
import { VIEW } from './layout';
import { createGame, type Game, LANES, laneX, stepGame, steerTo } from './rules';
import { fr } from './texts';
import { createBayCamera } from './view3d';
import { waveAt, waveCount } from './waves';

/** Labels of the options: a short night, at the level where a cart that stays still loses its lanterns. */
export const CHOICES = [fr.nights.courte, fr.levels.difficile, '3D'] as const;
const NIGHT = 'courte';
const LEVEL = 'difficile';
/** Longest round to look for, in seconds of play. */
const LIMIT = 60;

export interface PlannedTap {
  lane: number;
  /** Share of the canvas, from 0 to 1. */
  x: number;
  y: number;
  /** The announcement during which to tap. */
  status: string;
}
export interface Plan { taps: PlannedTap[]; seconds: number; score: number; waves: number; won: boolean; message: string }

/** Stays on one lane for each wave. Null when a further lane has to be chosen, or when it takes too long. */
function playLanes(seed: number, lanes: readonly number[]): { game: Game; seconds: number } | null {
  const game = createGame({ random: createRandom(seed), level: LEVEL, night: NIGHT });
  for (let steps = 1; steps * STEP < LIMIT; steps++) {
    if (game.phase === 'announce') {
      if (game.waveIndex >= lanes.length) return null;
      steerTo(game, laneX(lanes[game.waveIndex]));
    }
    stepGame(game, STEP);
    game.events.length = 0;
    if (game.phase === 'won' || game.phase === 'lost') return { game, seconds: steps * STEP };
  }
  return null;
}

/** Where to tap so that the cart goes to a lane, in 3D. */
export function tapFor(lane: number): { x: number; y: number } {
  const point: MutableVec3 = [0, 0, 0];
  if (!project(createBayCamera(), laneX(lane), 1.4, 0, point)) throw new Error(`Lane ${lane} is out of sight`);
  return { x: point[0] / VIEW.width, y: point[1] / VIEW.height };
}

export function planOf(seed: number): Plan {
  let best: { lanes: number[]; game: Game; seconds: number } | null = null;
  for (let first = 0; first < LANES; first++) {
    for (let second = 0; second < LANES; second++) {
      const lanes = [first, second];
      const round = playLanes(seed, lanes);
      // The first wave has to be cleared: a game where rockets do nothing must not pass.
      if (round && round.game.waveIndex > 0 && (!best || round.seconds < best.seconds)) best = { lanes, ...round };
    }
  }
  if (!best) throw new Error(`No short round for the seed ${seed}`);
  const { lanes, game, seconds } = best;
  const won = game.phase === 'won';
  return {
    seconds, won, score: game.score, waves: game.waveIndex,
    message: won ? fr.won(game.lanterns) : fr.lostRound(game.waveIndex),
    taps: lanes.slice(0, game.waveIndex + 1).map((lane, i) => ({
      lane, ...tapFor(lane), status: fr.announce(i + 1, waveCount(NIGHT), fr.waves[waveAt(NIGHT, i, () => 0).name]),
    })),
  };
}
