/**
 * Thick discs, one unit per square, lying on the origin. As in 2D, White carries a ring and Black four studs, and each wears a
 * belt in the tone of the other: seen from the side too, colour is never the only clue. A king is two discs and a crown.
 */
import type { Color } from '../../gl/types';
import { type Solid, createSolid } from '../../gl3d/solid';
import { type Mesh, lathe } from '../../gl3d/shapes';
import type { Renderer3D } from '../../gl3d/types';
import { isKing } from './rules';

export const DISC_RADIUS = 0.4;
const THICKNESS = 0.34;
/** Between the two discs of a king. */
const GAP = 0.04;
const SECOND = THICKNESS - 0.02 + GAP;
const CROWN = 0.17;
/** Height in squares, from the board to the top. */
export const MAN_HEIGHT = THICKNESS + 0.02;
export const KING_HEIGHT = SECOND + THICKNESS + CROWN;
export const heightOf = (cell: number): number => (isKing(cell) ? KING_HEIGHT : MAN_HEIGHT);

export interface DiscColors {
  body: Color;
  /** The tone of the other side: belt, ring, studs, crown. */
  trim: Color;
  /** Let into the top, near the rim: where the square is too dark to show the edge of the disc. */
  line?: Color;
}

let inlay: Mesh | null = null;
const ring = () => (inlay ??= lathe([[DISC_RADIUS - 0.03, 0.003], [DISC_RADIUS - 0.11, 0.003]]));

/** Turned in wood: soft edges, and a groove around it for the belt. */
let turnedDisc: Mesh | null = null;
const disc = () => (turnedDisc ??= lathe([
  [0, 0], [DISC_RADIUS - 0.03, 0], [DISC_RADIUS, 0.03], [DISC_RADIUS, 0.1], [DISC_RADIUS - 0.013, 0.113], [DISC_RADIUS - 0.04, 0.113],
  [DISC_RADIUS - 0.04, 0.227], [DISC_RADIUS - 0.013, 0.227], [DISC_RADIUS, 0.24], [DISC_RADIUS, 0.31], [DISC_RADIUS - 0.03, THICKNESS], [0, THICKNESS],
]));

function drawDisc(r3: Renderer3D, y: number, { body, trim }: DiscColors): void {
  r3.mesh(disc(), 0, y, 0, body);
  r3.cylinder(0, y + THICKNESS / 2, 0, DISC_RADIUS - 0.025, 0.114, trim);
}

const POINTS = 5;

/** Draws a cell of the board: a man or a king, of either side. */
export function drawPiece3D(r3: Renderer3D, cell: number, colors: DiscColors): void {
  const king = isKing(cell);
  r3.push();
  r3.material('turned', cell);
  drawShapes(r3, cell, king, colors);
  r3.pop();
}

function drawShapes(r3: Renderer3D, cell: number, king: boolean, colors: DiscColors): void {
  drawDisc(r3, 0, colors);
  if (king) {
    r3.cylinder(0, THICKNESS, 0, DISC_RADIUS - 0.08, 2 * GAP, colors.trim);
    drawDisc(r3, SECOND, colors);
  }
  const top = king ? SECOND + THICKNESS : THICKNESS;
  if (colors.line) {
    r3.push();
    r3.material('brass');
    r3.mesh(ring(), 0, top, 0, colors.line);
    r3.pop();
  }
  if (cell > 0) {
    r3.cylinder(0, top, 0, 0.31, 0.02, colors.trim);
    r3.cylinder(0, top + 0.005, 0, 0.265, 0.03, colors.body);
  } else {
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2;
      const at = colors.line ? 0.19 : 0.31;
      r3.cylinder(at * Math.sin(angle), top, at * Math.cos(angle), 0.045, 0.04, colors.trim);
    }
  }
  if (!king) return;
  r3.cylinder(0, top + 0.05, 0, 0.21, 0.1, colors.trim);
  for (let i = 0; i < POINTS; i++) {
    const angle = (i * 2 * Math.PI) / POINTS;
    r3.cone(0.15 * Math.sin(angle), top + CROWN / 2 + 0.01, 0.15 * Math.cos(angle), 0.07, CROWN - 0.02, colors.trim);
  }
}

const solids = new Map<number, Solid>();
const ANY: Color = [0, 0, 0, 1];
/** The volume of a cell, for the touch: made once, from the drawing above. */
export function solidOf(cell: number): Solid {
  let solid = solids.get(cell);
  if (!solid) solids.set(cell, (solid = createSolid((r3) => drawPiece3D(r3, cell, { body: ANY, trim: ANY }))));
  return solid;
}
