/**
 * The way that a beginner learns, layer after layer, worked out from the cube as it is. `ideaOf` looks at any position, without knowing where
 * it comes from, and gives the next small thing to do: doing it again and again always ends with a solved cube (method.test.ts).
 *
 * Ivory stays below from the first turn to the last one: the cube never has to be turned over in the middle.
 */
import {
  B, type Cube, CUBIES, D, F, FRAMES, isSolved, L, type Move, movesOf, placeAt, placesOf, R, sidesOf, turnedBy, U, type Vec,
} from './rules';

/** The colour that the first layer has below, and the one that faces it. */
export const BASE = D;
export const CROWN = U;

export const STEPS = ['cross', 'corners', 'middle', 'topCross', 'place', 'turn'] as const;
export type Step = (typeof STEPS)[number];

export type Kind =
  | 'hold' // the ivory centre is not below
  | 'bring' | 'face' | 'over' // turn the whole cube, then the top, to bring a piece in front
  | 'lower' | 'lowerFlipped' | 'liftMiddle' | 'flippedBelow' | 'wrongBelow' // edges of the first cross
  | 'slot' | 'cornerOver' | 'cornerDown' | 'cornerTwisted' | 'cornerWrong' // corners of the first layer
  | 'edgeFace' | 'edgeOver' | 'edgeRight' | 'edgeLeft' | 'edgeFlipped' | 'edgeWrong' // the second layer
  | 'dot' | 'hook' | 'line' | 'hookHold' | 'lineHold' | 'align' | 'twoHold' | 'twoSide' | 'twoFacing' // the last cross
  | 'oneHold' | 'oneCorner' | 'noCorner' // the last corners, each in its place
  | 'twist' | 'nextCorner' | 'last'; // then turned

export interface Idea {
  readonly step: Step;
  readonly kind: Kind;
  /** The piece that it is about: its colours, ivory first, then where it is now. */
  readonly colors: readonly number[];
  readonly at: Vec | null;
  readonly moves: readonly Move[];
  /** How many times a series is in it. */
  readonly times: number;
}

export const SERIES = {
  four: 'R U R\' U\'',
  right: 'U R U\' R\' U\' F\' U F',
  left: 'U\' L\' U L U F U\' F\'',
  cross: 'F R U R\' U\' F\'',
  sides: 'R U R\' U R U2 R\' U',
  three: 'U R U\' L\' U R\' U\' L',
  twist: 'R\' D\' R D',
} as const;

const centreOf = (cube: Cube, color: number) => [U, R, F, D, L, B].find((face) => cube[face * 9 + 4] === color)!;
const UPWARDS: Vec = [0, 1, 0];
const colorsAt = (cube: Cube, at: Vec): number[] => placesOf(at).map((place) => cube[place]);
/** A small cube where it belongs, turned the right way. */
const PIECES = CUBIES.filter((at) => sidesOf(at) > 1).map((at) => ({ at, places: placesOf(at) }));
const isHome = (cube: Cube, at: Vec): boolean => placesOf(at).every((place) => cube[place] === cube[place - (place % 9) + 4]);
/** In its own corner, perhaps turned: the colours of the three sides, in any order. */
function isPlaced(cube: Cube, at: Vec): boolean {
  const places = placesOf(at);
  const sides = places.map((place) => cube[place - (place % 9) + 4]);
  return places.every((place) => sides.includes(cube[place]));
}
function find(cube: Cube, colors: readonly number[]): Vec {
  return PIECES.find(({ places }) => places.length === colors.length && places.every((place) => colors.includes(cube[place])))!.at;
}
const homeOf = (cube: Cube, colors: readonly number[]): Vec =>
  colors.map((color) => FRAMES[centreOf(cube, color)].normal).reduce((a, b): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]);
const same = (a: Vec, b: Vec) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
const looksUp = (cube: Cube, at: Vec, color: number) => cube[placeAt(at, UPWARDS)] === color;

const layer = (y: number, sides: number) => PIECES.filter(({ at, places }) => at[1] === y && places.length === sides).map(({ at }) => at);
const [LOW_EDGES, MIDDLE_EDGES, TOP_EDGES] = [layer(-1, 2), layer(0, 2), layer(1, 2)];
const [LOW_CORNERS, TOP_CORNERS] = [layer(-1, 3), layer(1, 3)];
const every = (cube: Cube, ats: readonly Vec[]) => ats.every((at) => isHome(cube, at));
const count = (ats: readonly Vec[], test: (at: Vec) => boolean) => ats.filter(test).length;

/** The shortest of the four ways first. */
const waysOf = (letter: string) => ['', letter, `${letter}'`, `${letter}2`].map(movesOf);
const AROUND = waysOf('y');
const TOP = waysOf('U');
const HOLD = ['', 'x', 'x\'', 'z', 'z\'', 'x2'].map(movesOf);
const until = (cube: Cube, ways: readonly Move[][], test: (cube: Cube) => boolean): Move[] => ways.find((way) => test(turnedBy(cube, way))) ?? [];
/** How many times a series brings what is asked: they all come back to the start after six. */
const FOUR = movesOf(SERIES.four);
const TWIST = movesOf(SERIES.twist);
function repeated(cube: Cube, series: readonly Move[], test: (cube: Cube) => boolean): number {
  let now = cube;
  for (let times = 0; times < 6; times++) {
    if (test(now)) return times;
    now = turnedBy(now, series);
  }
  return -1;
}
const times = (series: readonly Move[], count: number): Move[] => Array.from({ length: count }, () => series).flat();

export interface Progress { readonly step: Step | 'done'; /** What is already right in this step, out of four. */ readonly right: number; /** The ivory centre is below. */ readonly held: boolean }

const TWISTED_AT: Vec = [1, 1, 1];
/** All is right but the way that the last corners look, once the series that turns them has gone round: the low layers look broken meanwhile. */
function isTurning(cube: Cube): boolean {
  let now = cube;
  for (let i = 0; i < 6; i++) {
    if (every(now, MIDDLE_EDGES) && every(now, LOW_EDGES) && every(now, LOW_CORNERS)
      && TOP.some((way) => { const aligned = turnedBy(now, way); return every(aligned, TOP_EDGES) && TOP_CORNERS.every((at) => isPlaced(aligned, at)); })) return true;
    now = turnedBy(now, TWIST);
  }
  return false;
}

/** The step that a cube has reached. It never asks for more than the player has to know. */
export function progressOf(cube: Cube): Progress {
  if (isSolved(cube)) return { step: 'done', right: 4, held: true };
  const held = centreOf(cube, BASE) === D;
  const now = held ? cube : turnedBy(cube, until(cube, HOLD, (next) => centreOf(next, BASE) === D));
  const at = (step: Step, right: number): Progress => ({ step, right, held });
  if (isTurning(now)) return at('turn', count(TOP_CORNERS, (corner) => looksUp(now, corner, CROWN)));
  const cross = count(LOW_EDGES, (edge) => isHome(now, edge));
  if (cross < 4) return at('cross', cross);
  const corners = count(LOW_CORNERS, (corner) => isHome(now, corner));
  if (corners < 4) return at('corners', corners);
  const middle = count(MIDDLE_EDGES, (edge) => isHome(now, edge));
  if (middle < 4) return at('middle', middle);
  if (!every(now, TOP_EDGES)) return at('topCross', count(TOP_EDGES, (edge) => looksUp(now, edge, CROWN)));
  return at('place', count(TOP_CORNERS, (corner) => isPlaced(now, corner)));
}

const FRONT_TOP: Vec = [0, 1, 1];
const FRONT_LOW: Vec = [0, -1, 1];
const RIGHT_MIDDLE: Vec = [1, 0, 1];
const RIGHT_LOW: Vec = [1, -1, 1];
const RIGHT_TOP: Vec = [1, 1, 1];

/** The next idea, or null for a solved cube. */
export function ideaOf(cube: Cube): Idea | null {
  const { step, held } = progressOf(cube);
  if (step === 'done') return null;
  const make = (kind: Kind, colors: readonly number[], at: Vec | null, moves: readonly Move[], many = 1): Idea => ({ step, kind, colors, at, moves, times: many });
  const about = (kind: Kind, colors: readonly number[], moves: readonly Move[], many = 1) => make(kind, colors, find(cube, colors), moves, many);
  if (!held) return make('hold', [BASE], null, until(cube, HOLD, (next) => centreOf(next, BASE) === D));
  /** Turns the whole cube, the shortest way, until a test is true. */
  const around = (test: (cube: Cube) => boolean) => until(cube, AROUND, test);
  const top = (test: (cube: Cube) => boolean) => until(cube, TOP, test);
  const sides = [cube[F * 9 + 4], cube[R * 9 + 4], cube[L * 9 + 4], cube[B * 9 + 4]];
  /** Of several pieces, the one that asks for the fewest turns of the whole cube, then of the top: the same one after each of them. */
  const nearest = (pieces: readonly number[][], brought: (cube: Cube, colors: number[]) => boolean, over: (cube: Cube, colors: number[]) => boolean) => pieces
    .map((colors) => {
      const way = around((next) => brought(next, colors));
      const lift = until(turnedBy(cube, way), TOP, (next) => over(next, colors));
      return { colors, way, lift, cost: AROUND.findIndex((one) => one.length === way.length && one[0]?.quarters === way[0]?.quarters) * 4 + TOP.findIndex((one) => one[0]?.quarters === lift[0]?.quarters) };
    })
    .sort((a, b) => a.cost - b.cost)[0];

  if (step === 'cross') {
    const wrong = sides.map((side) => [BASE, side]).filter((colors) => !(same(find(cube, colors), homeOf(cube, colors)) && isHome(cube, find(cube, colors))));
    const high = wrong.filter((colors) => find(cube, colors)[1] === 1);
    if (high.length > 0) {
      const { colors, way, lift } = nearest(high, (next, [, side]) => centreOf(next, side) === F, (next, one) => same(find(next, one), FRONT_TOP));
      if (way.length > 0) return about('face', colors, way);
      if (lift.length > 0) return about('over', colors, lift);
      return looksUp(cube, FRONT_TOP, BASE) ? about('lower', colors, movesOf('F2')) : about('lowerFlipped', colors, movesOf('U\' R\' F R'));
    }
    const middle = wrong.filter((colors) => find(cube, colors)[1] === 0);
    if (middle.length > 0) {
      const { colors, way } = nearest(middle, (next, one) => same(find(next, one), RIGHT_MIDDLE), () => true);
      if (way.length > 0) return about('bring', colors, way);
      const lifts = ['R U R\'', 'F\' U\' F'].map(movesOf);
      return about('liftMiddle', colors, lifts.find((lift) => { const next = turnedBy(cube, lift); const at = find(next, colors); return at[1] === 1 && looksUp(next, at, BASE); })!);
    }
    const { colors, way } = nearest(wrong, (next, one) => same(find(next, one), FRONT_LOW), () => true);
    if (way.length > 0) return about('bring', colors, way);
    return about(same(homeOf(cube, colors), FRONT_LOW) ? 'flippedBelow' : 'wrongBelow', colors, movesOf('F2'));
  }

  if (step === 'corners') {
    const [front, right, left, back] = sides;
    const wrong = [[BASE, front, right], [BASE, right, back], [BASE, left, front], [BASE, back, left]].filter((colors) => !isHome(cube, homeOf(cube, colors)));
    const high = wrong.filter((colors) => find(cube, colors)[1] === 1);
    if (high.length > 0) {
      const { colors, way, lift } = nearest(high, (next, one) => same(homeOf(next, one), RIGHT_LOW), (next, one) => same(find(next, one), RIGHT_TOP));
      if (way.length > 0) return about('slot', colors, way);
      if (lift.length > 0) return about('cornerOver', colors, lift);
      const many = repeated(cube, FOUR, (next) => isHome(next, RIGHT_LOW));
      return about('cornerDown', colors, times(FOUR, many), many);
    }
    const { colors, way } = nearest(wrong, (next, one) => same(find(next, one), RIGHT_LOW), () => true);
    if (way.length > 0) return about('bring', colors, way);
    if (!same(homeOf(cube, colors), RIGHT_LOW)) return about('cornerWrong', colors, FOUR);
    const many = repeated(cube, FOUR, (next) => isHome(next, RIGHT_LOW));
    return about('cornerTwisted', colors, times(FOUR, many), many);
  }

  if (step === 'middle') {
    const [front, right, left, back] = sides;
    const wrong = [[front, right], [right, back], [left, front], [back, left]].filter((colors) => !isHome(cube, homeOf(cube, colors)));
    const high = wrong.filter((colors) => find(cube, colors)[1] === 1);
    if (high.length > 0) {
      /** The colour that looks to the side: its centre is the one to go to. */
      const sideColor = (now: Cube, colors: number[]) => { const at = find(now, colors); return colors.find((color) => !looksUp(now, at, color))!; };
      const { colors, way, lift } = nearest(high, (next, one) => centreOf(next, sideColor(cube, one)) === F, (next, one) => same(find(next, one), FRONT_TOP));
      if (way.length > 0) return about('edgeFace', colors, way);
      if (lift.length > 0) return about('edgeOver', colors, lift);
      const toRight = centreOf(cube, cube[placeAt(FRONT_TOP, UPWARDS)]) === R;
      return about(toRight ? 'edgeRight' : 'edgeLeft', colors, movesOf(toRight ? SERIES.right : SERIES.left));
    }
    const { colors, way } = nearest(wrong, (next, one) => same(find(next, one), RIGHT_MIDDLE), () => true);
    if (way.length > 0) return about('bring', colors, way);
    return about(same(homeOf(cube, colors), RIGHT_MIDDLE) ? 'edgeFlipped' : 'edgeWrong', colors, movesOf(SERIES.right));
  }

  if (step === 'topCross') {
    const up = (now: Cube, x: number, z: number) => looksUp(now, [x, 1, z], CROWN);
    const bright = count(TOP_EDGES, (edge) => looksUp(cube, edge, CROWN));
    if (bright === 0) return make('dot', [CROWN], null, movesOf(SERIES.cross));
    if (bright === 2) {
      const isLine = up(cube, 0, 1) === up(cube, 0, -1);
      const lift = top((next) => up(next, -1, 0) && (isLine ? up(next, 1, 0) : up(next, 0, -1)));
      if (lift.length > 0) return make(isLine ? 'lineHold' : 'hookHold', [CROWN], null, lift);
      return isLine ? make('line', [CROWN], null, movesOf(SERIES.cross)) : make('hook', [CROWN], null, times(movesOf(SERIES.cross), 2), 2);
    }
    const home = (now: Cube) => TOP_EDGES.map((edge) => isHome(now, edge));
    const whole = top((next) => home(next).every(Boolean));
    if (whole.length > 0) return make('align', [CROWN], null, whole);
    /** Behind and on the right. */
    const pair = (now: Cube) => isHome(now, [0, 1, -1]) && isHome(now, [1, 1, 0]);
    const two = TOP.find((way) => AROUND.some((turn) => pair(turnedBy(turnedBy(cube, way), turn))));
    if (!two) return make('twoFacing', [CROWN], null, movesOf(SERIES.sides));
    if (two.length > 0) return make('align', [CROWN], null, two);
    const hold = around(pair);
    if (hold.length > 0) return make('twoHold', [CROWN], null, hold);
    return make('twoSide', [CROWN], null, movesOf(SERIES.sides));
  }

  if (step === 'place') {
    if (!TOP_CORNERS.some((at) => isPlaced(cube, at))) return make('noCorner', [], null, movesOf(SERIES.three));
    const hold = around((next) => isPlaced(next, RIGHT_TOP));
    const colors = colorsAt(cube, TOP_CORNERS.find((at) => isPlaced(cube, at))!);
    return hold.length > 0 ? about('oneHold', colors, hold) : about('oneCorner', colors, movesOf(SERIES.three));
  }

  const isTurned = (now: Cube) => looksUp(now, TWISTED_AT, CROWN);
  const colors = colorsAt(cube, TWISTED_AT);
  if (!isTurned(cube)) {
    const many = repeated(cube, TWIST, isTurned);
    return make('twist', colors, TWISTED_AT, times(TWIST, many), many);
  }
  const next = TOP.slice(1).find((way) => !isTurned(turnedBy(cube, way)));
  if (next) return make('nextCorner', colorsAt(turnedBy(cube, next), TWISTED_AT), find(cube, colorsAt(turnedBy(cube, next), TWISTED_AT)), next);
  return make('last', [CROWN], null, top(isSolved));
}

/** Longer than any solution: a cube that cannot be solved never ends. */
const MOST_IDEAS = 90;
/** Every idea, from this cube to the end, or to the first cube that `stop` accepts. Null for a cube that no turn can solve. */
export function solutionOf(cube: Cube, stop: (cube: Cube) => boolean = isSolved): { readonly ideas: readonly Idea[]; readonly cube: Cube } | null {
  const ideas: Idea[] = [];
  let now = cube;
  while (!stop(now)) {
    const idea = ideas.length < MOST_IDEAS ? ideaOf(now) : null;
    if (!idea || idea.moves.length === 0) return null;
    ideas.push(idea);
    now = turnedBy(now, idea.moves);
  }
  return { ideas, cube: now };
}

/** The colours that a player sees on a piece, ivory first and the others as they come. */
export const piecesOfColors = (cube: Cube, at: Vec): number[] => colorsAt(cube, at).sort((a, b) => Number(b === BASE) - Number(a === BASE));
