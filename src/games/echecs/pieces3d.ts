/**
 * Original low-poly set, one unit per square, standing on the origin. The six outlines follow the public-domain idea of the
 * usual pieces: ball, horse, slit head, battlements, ring of points, cross.
 *
 * As in 2D, the two sides differ by more than their colour: White stands on a round foot, Black on a square one with
 * a corner towards the player, and each wears a belt in the tone of the other.
 */
import type { Color } from '../../gl/types';
import type { Renderer3D } from '../../gl3d/types';
import { BISHOP, KING, KNIGHT, PAWN, QUEEN, ROOK, kindOf, type Kind } from './rules';

/** Height in squares, from the board to the top. */
export const HEIGHTS: Record<Kind, number> = {
  [PAWN]: 0.66, [KNIGHT]: 0.96, [BISHOP]: 1, [ROOK]: 0.77, [QUEEN]: 1.03, [KING]: 1.18,
};
/** Of the foot. */
export const FOOT_RADIUS = 0.3;

export interface PieceColors {
  body: Color;
  /** Belt, slit, eyes: the tone of the other side. */
  trim: Color;
}

/** Wide end up. */
function funnel(r3: Renderer3D, y: number, radius: number, height: number, color: Color): void {
  r3.push();
  r3.translate(0, y, 0);
  r3.rotateX(Math.PI);
  r3.cone(0, 0, 0, radius, height, color);
  r3.pop();
}

function drawFoot(r3: Renderer3D, isWhite: boolean, { body, trim }: PieceColors): void {
  if (isWhite) {
    r3.cylinder(0, 0.05, 0, FOOT_RADIUS, 0.1, body);
    r3.cylinder(0, 0.12, 0, 0.25, 0.05, trim);
    r3.cylinder(0, 0.16, 0, 0.21, 0.06, body);
  } else {
    r3.push();
    r3.rotateY(Math.PI / 4);
    r3.box(0, 0.05, 0, 0.48, 0.1, 0.48, body);
    r3.box(0, 0.12, 0, 0.4, 0.05, 0.4, trim);
    r3.box(0, 0.16, 0, 0.33, 0.06, 0.33, body);
    r3.pop();
  }
}

function drawPawn(r3: Renderer3D, { body }: PieceColors): void {
  r3.cone(0, 0.36, 0, 0.18, 0.4, body);
  r3.sphere(0, 0.51, 0, 0.15, body);
}

/** Seen from the side by both players: the outline of a horse is in its profile. */
function drawKnight(r3: Renderer3D, { body, trim }: PieceColors): void {
  // Chest, then the neck leaning forward.
  r3.box(0.04, 0.29, 0, 0.32, 0.24, 0.24, body, 0.08);
  r3.push();
  r3.translate(0.06, 0.53, 0);
  r3.rotateZ(0.32);
  r3.box(0, 0, 0, 0.22, 0.5, 0.2, body, 0.07);
  // Mane.
  r3.box(0.12, 0.02, 0, 0.06, 0.44, 0.09, trim, 0.02);
  r3.pop();
  // Head, with the muzzle down.
  r3.push();
  r3.translate(-0.13, 0.68, 0);
  r3.rotateZ(0.55);
  r3.box(0, 0, 0, 0.42, 0.18, 0.19, body, 0.06);
  r3.pop();
  for (let side = -1; side <= 1; side += 2) {
    r3.cone(0, 0.87, side * 0.06, 0.05, 0.18, body);
    r3.sphere(-0.09, 0.73, side * 0.09, 0.03, trim);
  }
}

function drawBishop(r3: Renderer3D, { body, trim }: PieceColors): void {
  r3.cone(0, 0.44, 0, 0.18, 0.56, body);
  r3.cylinder(0, 0.5, 0, 0.16, 0.05, body);
  r3.push();
  r3.translate(0, 0.7, 0);
  r3.scale(1, 1.4, 1);
  r3.sphere(0, 0, 0, 0.16, body);
  // The slit goes around the head, leaning, so both players see it.
  r3.rotateZ(-0.75);
  r3.cylinder(0, 0.035, 0, 0.163, 0.04, trim);
  r3.pop();
  r3.sphere(0, 0.95, 0, 0.05, body);
}

function drawRook(r3: Renderer3D, { body, trim }: PieceColors): void {
  r3.cylinder(0, 0.36, 0, 0.18, 0.4, body);
  r3.cylinder(0, 0.59, 0, 0.25, 0.14, body);
  r3.cylinder(0, 0.665, 0, 0.16, 0.02, trim);
  for (let i = 0; i < 6; i++) {
    r3.push();
    r3.rotateY((i * Math.PI) / 3);
    r3.box(0, 0.71, 0.2, 0.14, 0.12, 0.1, body);
    r3.pop();
  }
}

const POINTS = 8;
function drawQueen(r3: Renderer3D, { body, trim }: PieceColors): void {
  r3.cone(0, 0.45, 0, 0.2, 0.6, body);
  r3.cylinder(0, 0.54, 0, 0.15, 0.05, trim);
  funnel(r3, 0.67, 0.28, 0.34, body);
  for (let i = 0; i < POINTS; i++) {
    r3.push();
    r3.rotateY(((i + 0.5) * 2 * Math.PI) / POINTS);
    r3.translate(0, 0.9, 0.23);
    r3.rotateX(0.35);
    r3.cone(0, 0, 0, 0.07, 0.22, body);
    r3.pop();
  }
  r3.cylinder(0, 0.845, 0, 0.18, 0.02, trim);
  r3.sphere(0, 0.93, 0, 0.1, body);
}

function drawKing(r3: Renderer3D, { body, trim }: PieceColors): void {
  r3.cone(0, 0.45, 0, 0.21, 0.6, body);
  r3.cylinder(0, 0.54, 0, 0.15, 0.05, trim);
  funnel(r3, 0.64, 0.23, 0.34, body);
  // The cross stands on a cap in the other tone, and faces both players.
  r3.cylinder(0, 0.83, 0, 0.19, 0.05, trim);
  r3.box(0, 1, 0, 0.1, 0.36, 0.08, body);
  r3.box(0, 1.03, 0, 0.3, 0.1, 0.08, body);
}

const DRAW: Record<Kind, (r3: Renderer3D, colors: PieceColors) => void> = {
  [PAWN]: drawPawn, [KNIGHT]: drawKnight, [BISHOP]: drawBishop, [ROOK]: drawRook, [QUEEN]: drawQueen, [KING]: drawKing,
};

/** Draws a signed piece in the current group. */
export function drawPiece3D(r3: Renderer3D, piece: number, colors: PieceColors): void {
  drawFoot(r3, piece > 0, colors);
  DRAW[kindOf(piece)](r3, colors);
}
