/**
 * Original low-poly set, one unit per square, standing on the origin. The six outlines follow the public-domain idea of the
 * usual pieces: ball, horse, slit head, battlements, ring of points, cross. Each one is known by its outline from a chair:
 * it stands on a wide foot, narrows to a stem, and its head has its own shape and its own height.
 *
 * As in 2D, the two sides differ by more than their colour: White stands on a round foot, Black on a square one with
 * a corner towards the player, and each wears a belt in the tone of the other.
 */
import type { Color } from '../../gl/types';
import { type Solid, createSolid } from '../../gl3d/solid';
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

/** Wide end up. */
function funnel(r3: Renderer3D, y: number, radius: number, height: number, color: Color): void {
  r3.push();
  r3.translate(0, y, 0);
  r3.rotateX(Math.PI);
  r3.cone(0, 0, 0, radius, height, color);
  r3.pop();
}

/** A sphere pressed to this height. */
function bulb(r3: Renderer3D, y: number, radius: number, height: number, color: Color): void {
  r3.push();
  r3.translate(0, y, 0);
  r3.scale(1, height / (2 * radius), 1);
  r3.sphere(0, 0, 0, radius, color);
  r3.pop();
}

function drawFoot(r3: Renderer3D, isWhite: boolean, { body, trim }: PieceColors): void {
  if (isWhite) {
    r3.cylinder(0, 0.045, 0, FOOT_RADIUS, 0.09, body);
    r3.cylinder(0, 0.11, 0, 0.275, 0.05, trim);
    bulb(r3, 0.135, 0.265, 0.17, body);
  } else {
    r3.push();
    r3.rotateY(Math.PI / 4);
    r3.box(0, 0.045, 0, 0.5, 0.09, 0.5, body);
    r3.box(0, 0.11, 0, 0.42, 0.05, 0.42, trim);
    r3.box(0, 0.165, 0, 0.36, 0.07, 0.36, body, 0.03);
    r3.pop();
  }
}

/** Three shapes, one inside the other, curve inwards from the foot: a turned stem, hidden above `top` by what stands on it. */
function drawStem(r3: Renderer3D, top: number, neck: number, color: Color): void {
  r3.cone(0, 0.36, 0, 0.25, 0.42, color);
  r3.cone(0, (0.15 + top) / 2 + 0.05, 0, 0.19, top - 0.05, color);
  r3.cylinder(0, (0.2 + top) / 2, 0, neck, top - 0.2, color);
}

function drawPawn(r3: Renderer3D, { body }: PieceColors): void {
  drawStem(r3, 0.66, 0.085, body);
  bulb(r3, 0.55, 0.165, 0.08, body);
  r3.sphere(0, 0.71, 0, 0.17, body);
}

/** From the side towards the other player: one sees both the profile of the horse and where it goes. */
const KNIGHT_TURN = 0.62;
function drawKnight(r3: Renderer3D, { body, trim }: PieceColors): void {
  // Chest, then a neck in two parts that comes forward.
  r3.box(0.03, 0.3, 0, 0.42, 0.26, 0.29, body, 0.1);
  r3.push();
  r3.translate(0.08, 0.52, 0);
  r3.rotateZ(0.12);
  r3.box(0, 0, 0, 0.33, 0.42, 0.25, body, 0.1);
  r3.pop();
  r3.push();
  r3.translate(0.03, 0.79, 0);
  r3.rotateZ(0.5);
  r3.box(0, 0, 0, 0.27, 0.42, 0.22, body, 0.09);
  r3.pop();
  // Mane: a crest in three locks along the back of the neck.
  for (let i = 0; i < 3; i++) {
    r3.push();
    r3.translate(0.235 - 0.045 * i, 0.55 + 0.17 * i, 0);
    r3.rotateZ(0.15 + 0.25 * i);
    r3.box(0, 0, 0, 0.09, 0.2, 0.1, trim, 0.03);
    r3.pop();
  }
  // Head, then the muzzle lower and thinner.
  r3.push();
  r3.translate(-0.1, 0.89, 0);
  r3.rotateZ(0.5);
  r3.box(0, 0, 0, 0.34, 0.24, 0.22, body, 0.08);
  r3.box(-0.17, -0.02, 0, 0.24, 0.17, 0.17, body, 0.06);
  r3.pop();
  for (let side = -1; side <= 1; side += 2) {
    r3.push();
    r3.translate(0.02, 1.06, side * 0.07);
    r3.rotateZ(-0.15);
    r3.cone(0, 0, 0, 0.055, 0.2, body);
    r3.pop();
    r3.sphere(-0.11, 0.94, side * 0.1, 0.034, trim);
  }
}

function drawBishop(r3: Renderer3D, { body, trim }: PieceColors): void {
  drawStem(r3, 0.72, 0.09, body);
  bulb(r3, 0.66, 0.185, 0.09, body);
  r3.push();
  r3.translate(0, 0.9, 0);
  r3.scale(1, 1.45, 1);
  r3.sphere(0, 0, 0, 0.17, body);
  // The slit goes around the head, leaning, so both players see it.
  r3.rotateZ(-0.7);
  r3.cylinder(0, 0.035, 0, 0.172, 0.035, trim);
  r3.pop();
  r3.sphere(0, 1.165, 0, 0.055, body);
}

const WALLS = 6;
function drawRook(r3: Renderer3D, { body, shade }: PieceColors): void {
  r3.cone(0, 0.38, 0, 0.27, 0.46, body);
  r3.cylinder(0, 0.42, 0, 0.175, 0.54, body);
  funnel(r3, 0.63, 0.25, 0.3, body);
  r3.cylinder(0, 0.82, 0, 0.255, 0.1, body);
  r3.cylinder(0, 0.865, 0, 0.18, 0.02, shade);
  for (let i = 0; i < WALLS; i++) {
    r3.push();
    r3.rotateY((i * 2 * Math.PI) / WALLS);
    r3.box(0, 0.92, 0.205, 0.155, 0.14, 0.1, body);
    r3.pop();
  }
}

const POINTS = 8;
function drawQueen(r3: Renderer3D, { body, trim, shade }: PieceColors): void {
  drawStem(r3, 0.82, 0.095, body);
  bulb(r3, 0.7, 0.19, 0.09, body);
  r3.cylinder(0, 0.77, 0, 0.14, 0.05, trim);
  funnel(r3, 0.89, 0.27, 0.42, body);
  for (let i = 0; i < POINTS; i++) {
    r3.push();
    r3.rotateY(((i + 0.5) * 2 * Math.PI) / POINTS);
    r3.translate(0, 1.15, 0.24);
    r3.rotateX(0.35);
    r3.cone(0, 0, 0, 0.08, 0.24, body);
    r3.pop();
  }
  // A ball in the hollow of the crown.
  r3.cylinder(0, 1.095, 0, 0.2, 0.02, shade);
  r3.sphere(0, 1.19, 0, 0.125, body);
}

function drawKing(r3: Renderer3D, { body, trim }: PieceColors): void {
  drawStem(r3, 0.82, 0.1, body);
  bulb(r3, 0.7, 0.2, 0.09, body);
  r3.cylinder(0, 0.77, 0, 0.145, 0.05, trim);
  funnel(r3, 0.87, 0.21, 0.4, body);
  bulb(r3, 1.06, 0.2, 0.2, body);
  // The cross faces both players.
  r3.box(0, 1.26, 0, 0.09, 0.32, 0.1, body);
  r3.box(0, 1.29, 0, 0.27, 0.09, 0.1, body);
}

const DRAW: Record<Kind, (r3: Renderer3D, colors: PieceColors) => void> = {
  [PAWN]: drawPawn, [KNIGHT]: drawKnight, [BISHOP]: drawBishop, [ROOK]: drawRook, [QUEEN]: drawQueen, [KING]: drawKing,
};

/** Draws a signed piece in the current group. */
export function drawPiece3D(r3: Renderer3D, piece: number, colors: PieceColors): void {
  const kind = kindOf(piece);
  drawFoot(r3, piece > 0, colors);
  if (kind !== KNIGHT) {
    DRAW[kind](r3, colors);
    return;
  }
  r3.push();
  r3.rotateY((piece > 0 ? 0 : Math.PI) - KNIGHT_TURN);
  drawKnight(r3, colors);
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
