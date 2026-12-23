/** The full round of the browser test, apart from Playwright so that a unit test can play it against the real game. */
import { createRandom } from '../../core/random';
import { VIEW } from './layout';
import { planShot } from './robot';
import { createGame, type GameState, LAUNCH, shoot, step, swap, WIDTH } from './rules';
import { createBoatCamera, createLens } from './space';
import { fr } from './texts';

/** The first five reefs, in 3D, at the easy level: the defaults. */
export const CHOICES = [fr.stages[0], fr.levels.facile, '3D'];

export interface PlannedShot {
  /** Share of the canvas, from 0 to 1. */
  x: number;
  y: number;
  /** Tap on the basket first. */
  swap: boolean;
  /** What the round is worth once this bubble has landed. */
  score: number;
  /** The status then, when this shot wins nothing: the score cannot tell that it has landed. */
  status: string | null;
  /** Status of the next reef, when this shot empties one. */
  next: string | null;
}

export interface Plan { shots: PlannedShot[]; message: string }

/** A place of the board in the direction of an angle, well between the sides. */
export function placeAt(angle: number): { x: number; y: number } {
  const way = Math.min(7, 3.2 / Math.max(1e-9, Math.abs(Math.sin(angle))));
  return { x: Math.min(WIDTH - 0.2, Math.max(0.2, LAUNCH.x + Math.sin(angle) * way)), y: LAUNCH.y - Math.cos(angle) * way };
}

/** Plays the round with the rules, and notes where to touch the screen and what must come out of it. */
export function planRound(seed: number): Plan {
  const { locate } = createLens(createBoatCamera());
  const state: GameState = createGame({ difficulty: 'facile', stage: 0, random: createRandom(seed) });
  const phase = () => state.phase;
  const shots: PlannedShot[] = [];
  while (phase() !== 'over') {
    const choice = planShot(state);
    if (choice.swap) swap(state);
    const place = placeAt(choice.angle);
    state.angle = Math.atan2(place.x - LAUNCH.x, LAUNCH.y - place.y);
    const { score: before, level } = state;
    const point = locate(place.x, place.y);
    shoot(state);
    while (phase() === 'flight') step(state, 1 / 60);
    const { score, left } = state;
    while (phase() !== 'aim' && phase() !== 'over') step(state, 1 / 60);
    shots.push({
      x: point.x / VIEW.width, y: point.y / VIEW.height, swap: choice.swap, score,
      status: score === before ? fr.state(level + 1, left ?? 0) : null,
      next: phase() === 'aim' && state.level !== level ? fr.state(state.level + 1, state.left ?? 0) : null,
    });
  }
  return { shots, message: fr.won(state.freed) };
}
