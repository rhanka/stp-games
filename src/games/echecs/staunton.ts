/**
 * A tournament set turned in boxwood and ebony, one unit per square, standing on the origin. The proportions are those of the usual tournament
 * pieces, known since 1849: a king of nearly one square and a half, a foot of two fifths of its height, and heights in the order pawn, rook,
 * knight, bishop, queen, king. The profiles are drawn for this site and copy no maker's set.
 */
import type { Color } from '../../gl/types';
import { type Mesh, type Point2, lathe, plate } from '../../gl3d/shapes';
import { type Solid, createSolid } from '../../gl3d/solid';
import { STUFFS, type Stuff, made } from '../../gl3d/stuffs';
import { type Section, carved, profile } from '../../gl3d/turning';
import type { Renderer3D } from '../../gl3d/types';
import { BISHOP, KING, KNIGHT, PAWN, QUEEN, ROOK, kindOf, type Kind } from './rules';

/** Height in squares, from the board to the top. */
export const HEIGHTS: Record<Kind, number> = { [PAWN]: 0.76, [ROOK]: 0.88, [KNIGHT]: 1, [BISHOP]: 1.1, [QUEEN]: 1.28, [KING]: 1.42 };
/** Radius of the foot. */
export const FEET: Record<Kind, number> = { [PAWN]: 0.25, [ROOK]: 0.285, [KNIGHT]: 0.285, [BISHOP]: 0.28, [QUEEN]: 0.31, [KING]: 0.32 };

/** Around a piece. The pawns are sixteen, and thin. */
const SIDES = 18;
const PAWN_SIDES = 14;
/** Of the felt under a piece: the wood never touches the board. */
const FELT = 0.012;
/** Where the foot ends and the stem begins. */
const STEM = 0.2;

/** The strokes of the foot are short: only the long ones need points between those that are written. */
const curve = (points: readonly Point2[]) => profile([points], 2);

type Strokes = readonly (readonly Point2[])[];
/** Plinth, step, bell and fillet: the same foot for the six, larger or smaller. */
const foot = (r: number): Strokes => [
  [[0, FELT], [r * 0.95, FELT]],
  [[r * 0.95, FELT], [r, 0.036], [r, 0.062], [r * 0.95, 0.084]],
  [[r * 0.89, 0.086], [r * 0.89, 0.098]],
  [[r * 0.87, 0.1], [r * 0.85, 0.125], [r * 0.76, 0.152], [r * 0.64, 0.172]],
  [[r * 0.67, 0.176], [r * 0.67, 0.192]],
];
/** A thin wide ring, then a smaller one over it. */
const collar = (y: number, r: number, neck: number): Strokes => [
  [[neck * 1.15, y], [r, y + 0.013], [r, y + 0.026], [neck * 1.35, y + 0.04]],
  [[r * 0.7, y + 0.043], [r * 0.74, y + 0.054], [r * 0.7, y + 0.065]],
];
const stem = (r: number, neck: number, y: number): Strokes => [curve([[r * 0.6, STEM - 0.006], [r * 0.46, STEM + (y - STEM) * 0.22], [neck * 1.12, STEM + (y - STEM) * 0.6], [neck, y - 0.02], [neck * 1.15, y]])];

const once = <T>(make: () => T) => {
  let kept: T | null = null;
  return () => (kept ??= make());
};
const turned = (strokes: Strokes, sides = SIDES) => once(() => lathe(strokes.flat(), sides));

const BALL = 0.122;
const ball = (middle: number, radius: number, from: number, steps = 4): Point2[] => Array.from({ length: steps + 1 }, (_, i) => {
  const angle = from + ((Math.PI / 2 - from) * i) / steps;
  return [i === steps ? 0 : radius * Math.cos(angle), middle + radius * Math.sin(angle)];
});

/** Inside the crown of the rook, and where its battlements stand. */
const TOWER = { floor: 0.79, wall: 0.8, outside: 0.205, inside: 0.145 };
const BODIES: Record<Kind, () => Mesh> = {
  [PAWN]: turned([...foot(FEET[PAWN]), ...stem(FEET[PAWN], 0.078, 0.47), ...collar(0.47, 0.152, 0.078), ball(HEIGHTS[PAWN] - BALL, BALL, -0.95, 6)], PAWN_SIDES),
  [ROOK]: turned([
    ...foot(FEET[ROOK]), ...stem(FEET[ROOK], 0.125, 0.58), ...collar(0.58, 0.19, 0.125),
    [[0.135, 0.646], [0.155, 0.67], [0.195, 0.69], [0.205, 0.715]], [[TOWER.outside, 0.715], [TOWER.outside, TOWER.wall]],
    [[TOWER.outside, TOWER.wall], [TOWER.inside, TOWER.wall]], [[TOWER.inside, TOWER.wall], [TOWER.inside, TOWER.floor]], [[TOWER.inside, TOWER.floor], [0, TOWER.floor]],
  ]),
  [KNIGHT]: turned([...foot(FEET[KNIGHT]), [[FEET[KNIGHT] * 0.67, 0.192], [0, 0.196]]]),
  [BISHOP]: turned([
    ...foot(FEET[BISHOP]), ...stem(FEET[BISHOP], 0.08, 0.66), ...collar(0.66, 0.168, 0.08),
    curve([[0.088, 0.73], [0.128, 0.79], [0.138, 0.85], [0.115, 0.93], [0.068, 1], [0.024, 1.03]]), ball(1.066, 0.034, -0.8),
  ]),
  [QUEEN]: turned([
    ...foot(FEET[QUEEN]), ...stem(FEET[QUEEN], 0.09, 0.87), ...collar(0.87, 0.19, 0.09),
    curve([[0.098, 0.94], [0.108, 1], [0.14, 1.08], [0.196, 1.162]]), [[0.196, 1.162], [0.15, 1.158]],
    [[0.15, 1.158], [0.13, 1.19], [0.08, 1.215], [0.022, 1.225]], ball(1.25, 0.03, -0.75),
  ]),
  [KING]: turned([
    ...foot(FEET[KING]), ...stem(FEET[KING], 0.1, 0.94), ...collar(0.94, 0.202, 0.1),
    curve([[0.106, 1.01], [0.118, 1.07], [0.15, 1.15], [0.19, 1.225]]), [[0.19, 1.225], [0.186, 1.237]],
    [[0.186, 1.237], [0.13, 1.262], [0.06, 1.277], [0.03, 1.29]], [[0.03, 1.29], [0, 1.292]],
  ]),
};
const felts = once(() => lathe([[0, 0], [0.93, 0], [0.93, FELT], [0, FELT]], SIDES));

/** One battlement: a piece of a ring, cut in the wall. It lies in x and y, and is turned up when drawn. */
const WALLS = 6;
const battlement = once(() => {
  const half = (0.68 * Math.PI) / WALLS;
  const arc = (radius: number, way: number) => Array.from({ length: 4 }, (_, i): Point2 => {
    const angle = way * (-half + (2 * half * i) / 3);
    return [radius * Math.cos(angle), radius * Math.sin(angle)];
  });
  return plate([...arc(TOWER.outside, 1), ...arc(TOWER.inside, -1)], HEIGHTS[ROOK] - TOWER.wall + 0.02, 0.008);
});

/** The head of the horse, from the chest over the poll to the muzzle; it looks to the left. */
const HORSE: readonly Section[] = [
  [-0.17, 0.19, 0.175, 0.19, 0.15], [-0.183, 0.27, 0.193, 0.3, 0.136], [-0.165, 0.38, 0.198, 0.43, 0.118], [-0.105, 0.49, 0.186, 0.57, 0.104],
  [-0.058, 0.58, 0.158, 0.7, 0.096], [-0.058, 0.635, 0.112, 0.82, 0.093], [-0.08, 0.655, 0.042, 0.91, 0.091], [-0.122, 0.645, -0.042, 0.925, 0.086],
  [-0.175, 0.62, -0.125, 0.85, 0.073], [-0.222, 0.588, -0.2, 0.757, 0.06], [-0.26, 0.56, -0.262, 0.685, 0.056], [-0.284, 0.566, -0.296, 0.64, 0.038],
];
const horse = once(() => carved(HORSE, 14, 2));
/** The mane: locks cut one under the other along the back of the neck. */
const mane = once(() => {
  const back: readonly Point2[] = [[0.17, 0.26], [0.185, 0.4], [0.175, 0.54], [0.15, 0.68], [0.105, 0.8], [0.04, 0.89]];
  const locks = back.slice(1).flatMap(([x, y], i): Point2[] => {
    const [fromX, fromY] = back[i];
    const length = Math.hypot(x - fromX, y - fromY);
    const [outX, outY] = [(y - fromY) / length, (fromX - x) / length];
    return [[fromX + outX * 0.042, fromY + outY * 0.042], [x + outX * 0.026, y + outY * 0.026]];
  });
  return plate([...locks, ...[...back].reverse().map(([x, y]): Point2 => [x - 0.05, y])], 0.064, 0.022);
});
/** A small round tip, one high and as wide, on its own foot: a point of the crown, an ear. */
const bud = once(() => lathe([[0.5, 0], [0.48, 0.3], [0.36, 0.62], [0.18, 0.88], [0, 1]], 6));
/** A cross with arms that widen, over the king. */
const cross = once(() => {
  const [middle, arm, narrow, wide] = [1.352, 0.068, 0.014, 0.032];
  const quarter: readonly Point2[] = [[narrow, narrow], [arm, wide], [arm, -wide], [narrow, -narrow]];
  // Four arms, one after the other around the middle.
  return plate([0, 1, 2, 3].flatMap((turn) => quarter.slice(1).map(([x, y]): Point2 => {
    const [cos, sin] = [[1, 0], [0, -1], [-1, 0], [0, 1]][turn];
    return [x * cos - y * sin, middle + x * sin + y * cos];
  })), 0.042, 0.008);
});

/** From the side towards the other player: one sees both the profile of the horse and where it goes. */
const KNIGHT_TURN = 0.62;

interface Tones { wood: Color; deep: Color }
const NOTHING = () => {};
/** What the lathe does not make. `deep`: the same wood where the tool has gone in. */
const DETAILS: Record<Kind, (r3: Renderer3D, tones: Tones) => void> = {
  [PAWN]: NOTHING,
  [ROOK](r3, { wood }) {
    for (let i = 0; i < WALLS; i++) {
      r3.push();
      r3.translate(0, (HEIGHTS[ROOK] + TOWER.wall - 0.02) / 2, 0);
      r3.rotateY((i * 2 * Math.PI) / WALLS);
      r3.rotateX(-Math.PI / 2);
      r3.mesh(battlement(), 0, 0, 0, wood);
      r3.pop();
    }
  },
  [KNIGHT](r3, { wood, deep }) {
    r3.mesh(horse(), 0, 0, 0, wood);
    r3.mesh(mane(), 0, 0, 0, wood);
    for (let side = -1; side <= 1; side += 2) {
      r3.sphere(-0.1, 0.815, side * 0.076, 0.016, deep);
      r3.push();
      r3.translate(0.012, 0.88, side * 0.046);
      r3.scale(0.064, 0.12, 0.064);
      r3.mesh(bud(), 0, 0, 0, wood);
      r3.pop();
    }
  },
  [BISHOP](r3, { deep }) {
    // The cut goes in from one side only, leaning.
    r3.push();
    r3.translate(0.052, 0.905, 0);
    r3.rotateZ(0.62);
    r3.box(0, 0, 0, 0.142, 0.016, 0.17, deep);
    r3.pop();
  },
  [QUEEN](r3, { wood }) {
    // The points of her crown: they stand on its rim, half in the wood.
    for (let i = 0; i < 9; i++) {
      const angle = (i * 2 * Math.PI) / 9;
      r3.push();
      r3.translate(0.171 * Math.sin(angle), 1.15, 0.171 * Math.cos(angle));
      r3.scale(0.06, 0.05, 0.06);
      r3.mesh(bud(), 0, 0, 0, wood);
      r3.pop();
    }
  },
  [KING](r3, { wood }) {
    r3.mesh(cross(), 0, 0, 0, wood);
  },
};

const WOODS_OF = (piece: number): Stuff => (piece > 0 ? STUFFS.boxwood : STUFFS.ebony);

const woods = new Map<number, Tones>();
/** Made once for each piece. */
function tonesOf(piece: number, index: number, wood: Color): Tones {
  const key = piece * 64 + index;
  let tones = woods.get(key);
  if (!tones) woods.set(key, (tones = { wood, deep: [wood[0] * 0.3, wood[1] * 0.25, wood[2] * 0.2, 1] }));
  return tones;
}

/** Draws a signed piece in the current group. `index` tells two pieces of the same kind apart: their wood is not quite the same. */
export function drawPiece3D(r3: Renderer3D, piece: number, index = 0): void {
  const kind = kindOf(piece);
  r3.push();
  r3.push();
  r3.scale(FEET[kind], 1, FEET[kind]);
  r3.mesh(felts(), 0, 0, 0, made(r3, STUFFS.felt));
  r3.pop();
  const tones = tonesOf(piece, index, made(r3, WOODS_OF(piece), kind * 9 + index));
  if (kind === KNIGHT) r3.rotateY((piece > 0 ? 0 : Math.PI) - KNIGHT_TURN);
  r3.mesh(BODIES[kind](), 0, 0, 0, tones.wood);
  DETAILS[kind](r3, tones);
  r3.pop();
}

const solids = new Map<number, Solid>();
/** The volume of a signed piece, for the touch: made once, from the drawing above. */
export function solidOf(piece: number): Solid {
  let solid = solids.get(piece);
  if (!solid) solids.set(piece, (solid = createSolid((r3) => drawPiece3D(r3, piece))));
  return solid;
}
