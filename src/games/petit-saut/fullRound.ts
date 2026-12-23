/**
 * Script of the full rounds, played in the browser by play.e2e.ts and against the rules by rules.test.ts.
 *
 * It needs no luck. The first round of a visit shows the heroes first; the second one asks for them. Rows 0 and 1 are meadows open
 * in the start column and row 2 is always a lane, so two hops lead there. Whoever then stays still is met by a cart, or loses
 * what floats when it leaves the view or dives. On a meadow, waiting would never end.
 */
import { CHOOSE, FIELD_HEIGHT, VIEW } from './layout';

/** A place on the canvas, as shares of its size. */
export interface Spot {
  x: number;
  y: number;
}
export interface Area extends Spot {
  width: number;
  height: number;
}

/** Where to tap to hop forward, or to take the hero that is shown. */
export const FORWARD: Spot = { x: 0.5, y: 0.4 };
/** The button that shows the heroes, then the hero that stands on the right. */
const HEROES: Spot = { x: (CHOOSE.x + CHOOSE.width / 2) / VIEW.width, y: (CHOOSE.y + CHOOSE.height / 2) / VIEW.height };
const NEXT_HERO: Spot = { x: 0.94, y: 0.45 };

export interface Step {
  /** What the status says before the tap. */
  when: RegExp;
  tap: Spot;
}

export interface Round {
  /** Labels of the options. The lively pace has the shortest traffic periods, so the shortest wait. */
  choices: readonly string[];
  /** Until the hero stands at the start. */
  hero: readonly Step[];
  /** One tap for each of the two hops. Then the hero waits. */
  hops: readonly Step[];
}

/** Between the two rounds: some hops as a giant. Its minute is too long for the script, which leaves it from the pause. */
export const GIANT_ROUND: Round = {
  choices: ['Géant'],
  hero: [],
  hops: [{ when: /^Hérisson géant/, tap: FORWARD }, { when: /^Encore \d+ secondes de géant/, tap: FORWARD }],
};

export const ROUNDS: readonly Round[] = [
  {
    choices: ['Vif', '3D'],
    hero: [{ when: /^Hérisson\s: prêt/, tap: FORWARD }],
    hops: [{ when: /^Prairie devant/, tap: FORWARD }, { when: /^(Chemin|Ruisseau) devant/, tap: FORWARD }],
  },
  {
    choices: ['Balade', 'Vallée d’avant', 'Doux', 'Vif', '3D'],
    hero: [
      { when: /^Clairière devant/, tap: HEROES },
      { when: /^Hérisson\s: prêt/, tap: NEXT_HERO },
      { when: /^Lapin\s: prêt/, tap: FORWARD },
    ],
    hops: [{ when: /^Clairière devant/, tap: FORWARD }, { when: /^(Piste|Rivière) devant|^Dos qui plongent/, tap: FORWARD }],
  },
];

/** Seconds of play from the last tap of a round to its end, at most: rules.test.ts checks it. */
export const LONGEST_WAIT = 9;

/** The scene without the buttons under it. */
export const FIELD: Area = { x: 0, y: 0, width: 1, height: FIELD_HEIGHT / VIEW.height };
/** Around the hero before the first hop, in 3D. */
export const HERO_AREA: Area = { x: 0.43, y: 0.57, width: 0.14, height: 0.14 };
