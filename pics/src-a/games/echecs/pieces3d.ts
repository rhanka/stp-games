/**
 * Original turned set, one unit per square, standing on the origin. The six outlines follow the public-domain idea of the
 * usual pieces: ball, horse, slit head, battlements, ring of points, cross. Each one is known by its outline from a chair:
 * it stands on a wide foot, narrows to a stem, and its head has its own shape and its own height.
 *
 * As in 2D, the two sides differ by more than their colour: White stands on a round foot, Black on a square one with
 * a corner towards the player, and each wears a belt in the tone of the other.
 */
import type { Color } from '../../gl/types';
import { type Solid, createSolid } from '../../gl3d/solid';
import { type Mesh, type Point2, lathe, plate } from '../../gl3d/shapes';
import type { Renderer3D } from '../../gl3d/types';
import { BISHOP, KING, KNIGHT, PAWN, QUEEN, ROOK, kindOf, type Kind } from './rules';

/** Height in squares, from the board to the top. */
export const HEIGHTS: Record<Kind, number> = {
  [PAWN]: 0.88, [KNIGHT]: 1.16, [BISHOP]: 1.22, [ROOK]: 0.99, [QUEEN]: 1.32, [KING]: 1.42,
};
/** Of the foot. */
export const FOOT_RADIUS = 0.32;

export interface PieceColors {
  body: Color;
  /** Belt, slit, eyes: the tone of the other side. */
  trim: Color;
  /** The body where no light comes: inside the walls of the rook. */
  shade: Color;
}

const FOOT = [[0, 0], [0.3, 0], [0.32, 0.018], [0.32, 0.07], [0.3, 0.085], [0.25, 0.085], [0.25, 0.135], [0.268, 0.142], [0.262, 0.165], [0, 0.165]] as const;
/** On the square foot of Black. */
const COLLAR = [[0, 0.13], [0.25, 0.13], [0.262, 0.142], [0.255, 0.165], [0, 0.165]] as const;
/** Where every stem begins. */
const STEM = 0.15;

/** The stems, as radius and height on a taller drawing: `turned` brings each one to its height. */
const PROFILES = {
  [PAWN]: [
    [0.28, 0.175], [0.26, 0.21], [0.19, 0.27], [0.135, 0.38], [0.112, 0.5], [0.125, 0.56], [0.2, 0.58], [0.21, 0.6], [0.2, 0.62], [0.125, 0.645],
    [0.155, 0.69], [0.185, 0.75], [0.19, 0.8], [0.175, 0.86], [0.13, 0.92], [0.07, 0.95], [0, 0.96],
  ],
  [ROOK]: [
    [0.28, 0.175], [0.26, 0.21], [0.215, 0.27], [0.18, 0.4], [0.165, 0.6], [0.175, 0.7], [0.235, 0.735], [0.24, 0.76], [0.205, 0.785], [0.235, 0.83],
    [0.255, 0.86], [0.255, 0.93], [0.175, 0.93], [0.175, 0.87], [0, 0.87],
  ],
  [BISHOP]: [
    [0.28, 0.175], [0.26, 0.21], [0.19, 0.29], [0.13, 0.44], [0.105, 0.6], [0.115, 0.68], [0.2, 0.705], [0.205, 0.73], [0.135, 0.755], [0.16, 0.775],
    [0.125, 0.8], [0, 0.81],
  ],
  [QUEEN]: [
    [0.28, 0.175], [0.26, 0.21], [0.21, 0.29], [0.145, 0.46], [0.115, 0.72], [0.12, 0.88], [0.205, 0.905], [0.215, 0.93], [0.14, 0.955], [0.175, 0.98],
    [0.13, 1.005], [0.145, 1.1], [0.19, 1.2], [0.27, 1.315], [0.255, 1.335], [0.17, 1.32], [0.125, 1.365], [0.06, 1.395], [0.05, 1.41], [0.07, 1.435],
    [0.06, 1.475], [0, 1.49],
  ],
  [KING]: [
    [0.28, 0.175], [0.26, 0.21], [0.215, 0.29], [0.155, 0.48], [0.125, 0.76], [0.13, 0.94], [0.215, 0.965], [0.225, 0.99], [0.15, 1.015], [0.185, 1.045],
    [0.14, 1.07], [0.155, 1.17], [0.19, 1.28], [0.225, 1.37], [0.215, 1.4], [0.14, 1.435], [0.07, 1.455], [0, 1.46],
  ],
} as const;
/** The body of the king ends under his cross, the one of the rook under its battlements. */
const TOPS = { [PAWN]: HEIGHTS[PAWN], [ROOK]: 0.92, [BISHOP]: 0.72, [QUEEN]: HEIGHTS[QUEEN], [KING]: 1.15 } as const;
const NARROW = 0.93;

const once = (make: () => Mesh) => {
  let mesh: Mesh | null = null;
  return () => (mesh ??= make());
};
const turned = (kind: keyof typeof PROFILES) => once(() => {
  const profile: readonly Point2[] = PROFILES[kind];
  const highest = Math.max(...profile.map(([, height]) => height));
  const scale = (TOPS[kind] - STEM) / (highest - profile[0][1]);
  return lathe([[0, STEM], ...profile.map(([radius, height]): Point2 => [radius * NARROW, STEM + (height - profile[0][1]) * scale])]);
});
const roundFoot = once(() => lathe(FOOT));
const collar = once(() => lathe(COLLAR));
const stems = { [PAWN]: turned(PAWN), [ROOK]: turned(ROOK), [BISHOP]: turned(BISHOP), [QUEEN]: turned(QUEEN), [KING]: turned(KING) };
/** The head of the bishop: an egg with a small ball on its tip. */
const MITRE = { middle: 0.9, radius: 0.17, tall: 1.45 };
const mitre = once(() => {
  const egg = Array.from({ length: 11 }, (_, i): Point2 => {
    const angle = -Math.PI / 2 + (i * 0.93 * Math.PI) / 10;
    return [i === 0 ? 0 : MITRE.radius * Math.cos(angle), MITRE.middle + MITRE.radius * MITRE.tall * Math.sin(angle)];
  });
  return lathe([...egg, [0.036, 1.15], [0.05, 1.165], [0.055, 1.185], [0.043, 1.21], [0, HEIGHTS[BISHOP]]]);
});
/** The profile of a horse that looks to the left. */
const HORSE: readonly Point2[] = [
  [0.195, 0.15], [0.22, 0.29], [0.18, 0.425], [0.12, 0.525], [0.14, 0.562], [0.215, 0.558], [0.285, 0.575], [0.33, 0.635], [0.327, 0.71], [0.275, 0.777],
  [0.215, 0.867], [0.17, 0.977], [0.156, 1.066], [0.124, 1.16], [0.068, 1.076], [0, 1.054], [-0.09, 0.994], [-0.17, 0.878], [-0.215, 0.724], [-0.23, 0.547],
  [-0.216, 0.349], [-0.195, 0.15],
].map(([x, y]) => [-x, y] as const);
const horse = once(() => plate(HORSE, 0.24, 0.045));

function drawFoot(r3: Renderer3D, isWhite: boolean, { body, trim }: PieceColors): void {
  if (isWhite) {
    r3.mesh(roundFoot(), 0, 0, 0, body);
    r3.cylinder(0, 0.11, 0, 0.275, 0.05, trim);
  } else {
    r3.push();
    r3.rotateY(Math.PI / 4);
    r3.box(0, 0.045, 0, 0.5, 0.09, 0.5, body, 0.018);
    r3.box(0, 0.11, 0, 0.42, 0.05, 0.42, trim);
    r3.pop();
    r3.mesh(collar(), 0, 0, 0, body);
  }
}

/** From the side towards the other player: one sees both the profile of the horse and where it goes. */
const KNIGHT_TURN = 0.62;
/** Locks of the mane, along the back of the neck: x, y and how much each one leans. */
const LOCKS = [[0.218, 0.62, 0.08], [0.19, 0.79, 0.3], [0.128, 0.93, 0.62]] as const;
function drawKnight(r3: Renderer3D, { body, trim }: PieceColors): void {
  r3.mesh(horse(), 0, 0, 0, body);
  for (let i = 0; i < LOCKS.length; i++) {
    r3.push();
    r3.translate(LOCKS[i][0], LOCKS[i][1], 0);
    r3.rotateZ(LOCKS[i][2]);
    r3.box(0, 0, 0, 0.05, 0.15, 0.1, trim, 0.02);
    r3.pop();
  }
  for (let side = -1; side <= 1; side += 2) r3.sphere(-0.175, 0.855, side * 0.112, 0.03, trim);
}

function drawBishop(r3: Renderer3D, { body, trim }: PieceColors): void {
  r3.mesh(mitre(), 0, 0, 0, body);
  r3.push();
  r3.translate(0, MITRE.middle, 0);
  r3.scale(1, MITRE.tall, 1);
  // The slit goes around the head, leaning, so both players see it.
  r3.rotateZ(-0.7);
  r3.cylinder(0, 0.035, 0, 0.172, 0.03, trim);
  r3.pop();
}

const WALLS = 6;
function drawRook(r3: Renderer3D, { body, shade }: PieceColors): void {
  r3.cylinder(0, 0.868, 0, 0.16, 0.01, shade);
  for (let i = 0; i < WALLS; i++) {
    r3.push();
    r3.rotateY((i * 2 * Math.PI) / WALLS);
    r3.box(0, 0.945, 0.2, 0.14, 0.09, 0.075, body);
    r3.pop();
  }
}

const POINTS = 8;
function drawQueen(r3: Renderer3D, { body, trim }: PieceColors): void {
  r3.cylinder(0, 0.83, 0, 0.142, 0.035, trim);
  for (let i = 0; i < POINTS; i++) {
    const angle = ((i + 0.5) * 2 * Math.PI) / POINTS;
    r3.sphere(0.238 * Math.sin(angle), 1.19, 0.238 * Math.cos(angle), 0.045, body);
  }
}

function drawKing(r3: Renderer3D, { body, trim }: PieceColors): void {
  r3.cylinder(0, 0.83, 0, 0.155, 0.035, trim);
  // The cross faces both players.
  r3.box(0, 1.26, 0, 0.09, 0.32, 0.09, body);
  r3.box(0, 1.29, 0, 0.27, 0.09, 0.09, body);
}

/** What is not turned with the stem. */
const DRAW: Record<Kind, (r3: Renderer3D, colors: PieceColors) => void> = {
  [PAWN]: () => {}, [KNIGHT]: drawKnight, [BISHOP]: drawBishop, [ROOK]: drawRook, [QUEEN]: drawQueen, [KING]: drawKing,
};

/** Draws a signed piece in the current group. */
export function drawPiece3D(r3: Renderer3D, piece: number, colors: PieceColors): void {
  const kind = kindOf(piece);
  r3.push();
  r3.material('turned', kind);
  drawFoot(r3, piece > 0, colors);
  if (kind === KNIGHT) r3.rotateY((piece > 0 ? 0 : Math.PI) - KNIGHT_TURN);
  else r3.mesh(stems[kind](), 0, 0, 0, colors.body);
  DRAW[kind](r3, colors);
  r3.pop();
}

const solids = new Map<number, Solid>();
const ANY: Color = [0, 0, 0, 1];
const ANY_COLORS: PieceColors = { body: ANY, trim: ANY, shade: ANY };
/** The volume of a signed piece, for the touch: made once, from the drawing above. */
export function solidOf(piece: number): Solid {
  let solid = solids.get(piece);
  if (!solid) solids.set(piece, (solid = createSolid((r3) => drawPiece3D(r3, piece, ANY_COLORS))));
  return solid;
}
