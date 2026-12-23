/**
 * The full round of the browser test, apart from Playwright so that a unit test can play it against the real game.
 * Nothing moves before the launch, and a launch only takes steps of 5 degrees: from there the rules give the whole drift, blow by
 * blow, however slow the browser is. The hammer strikes by itself what comes in front, and the line hooks what the tug meets.
 */
import { createRandom } from '../../core/random';
import { STEP } from '../../core/loop';
import { project } from '../../gl3d/picking';
import type { MutableVec3 } from '../../gl3d/types';
import { createEye, locate2D, locate3D, sceneX, sceneZ } from './eye';
import { VIEW } from './layout';
import { AIM_STEP, angleOf, aimAt, createGame, createHelm, type Helm, isOver, launch, type Point, START, stepGame, turnTo } from './rules';
import type { Trip } from './sectors';
import { fr } from './texts';

/** Seconds of the longest drift that the plan takes, when another one is shorter. */
const LONG = 20;
const GIVE_UP = 60;
const LEVEL = 'difficile';
const TRIPS: readonly Trip[] = ['proche', 'anneaux', 'large'];

export interface PlannedRound {
  /** Labels of the options. */
  choices: string[];
  trip: Trip;
  /** What the game says before the launch. */
  ready: string;
  /** Seconds from the launch to the end panel. */
  seconds: number;
  crystals: number;
  outcome: string;
}
/** The place to tap, from 0 to 1 on the canvas. */
export interface PlannedLaunch extends PlannedRound, Point {}

function drift(seed: number, trip: Trip, hammer: Helm['hammer'], aim: Point | null): PlannedRound {
  const game = createGame({ random: createRandom(seed), level: LEVEL, trip });
  const ready = fr.sector(fr.sectors[game.sector.id][0], 1);
  const helm = { ...createHelm(), hammer };
  if (aim) aimAt(game, aim.x, aim.y);
  launch(game);
  let steps = 0;
  while (!isOver(game) && steps * STEP < GIVE_UP) {
    stepGame(game, helm, STEP);
    game.events.length = 0;
    steps++;
  }
  return {
    choices: [fr.trips[trip], fr.levels[LEVEL]], trip, ready, seconds: isOver(game) ? steps * STEP : Infinity,
    crystals: game.total, outcome: fr.lost(game.index + 1, game.total),
  };
}

/** Places of the canvas that launch the tug the same way in both views, far from the limit between two steps. */
function launchPlaces(): (Point & { aim: Point })[] {
  const eye = createEye();
  const point: MutableVec3 = [0, 0, 0];
  const places: (Point & { aim: Point })[] = [];
  for (let step = 0; step * AIM_STEP < 2 * Math.PI; step++) {
    const angle = step * AIM_STEP;
    for (const far of [6, 5, 4, 3, 2]) {
      project(eye, sceneX(START.x + Math.sin(angle) * far), 0, sceneZ(START.y - Math.cos(angle) * far), point);
      const [x, y] = point;
      if (x < 20 || x > VIEW.width - 20 || y < 70 || y > 455) continue;
      const aim = locate3D(eye, x, y);
      const off = [aim, locate2D(x, y)].map((place) => Math.abs(turnTo(angle, angleOf(place.x - START.x, place.y - START.y))));
      if (Math.max(...off) > AIM_STEP * 0.32) continue;
      places.push({ x: x / VIEW.width, y: y / VIEW.height, aim });
      break;
    }
  }
  return places;
}

const better = (a: PlannedRound, b: PlannedRound): boolean => {
  const [longA, longB] = [a.seconds > LONG, b.seconds > LONG];
  if (longA !== longB) return longB;
  return !longA && a.crystals !== b.crystals ? a.crystals > b.crystals : a.seconds < b.seconds;
};
const best = <T extends PlannedRound>(rounds: T[]): T => rounds.reduce((first, round) => (better(round, first) ? round : first));

/** The launch that brings the most crystals to the lighthouse before the tug goes home, among the short rounds of this seed. */
export function planOf(seed: number): PlannedLaunch {
  const places = launchPlaces();
  const rounds = TRIPS.flatMap((trip) => places.map(({ x, y, aim }) => ({ ...drift(seed, trip, 'ahead', aim), x, y })));
  const { choices, ...round } = best(rounds);
  return { ...round, choices: [...choices, fr.ways.barre] };
}

/** With the keyboard: Enter launches straight ahead, and no key is held after it. */
export const keyboardPlanOf = (seed: number): PlannedRound => best(TRIPS.map((trip) => drift(seed, trip, 'hand', null)));
