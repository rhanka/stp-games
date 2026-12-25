/**
 * A disc with two sides, one unit per square, lying on the origin: ebony with a point on one side, ivory with a diamond on the other, as in 2D.
 * Turned over, it shows its other side: nothing is painted again.
 */
import type { Color } from '../../gl/types';
import { lathe, type Mesh } from '../../gl3d/shapes';
import type { Renderer3D } from '../../gl3d/types';
import { WOODS } from '../../gl3d/places/table';

export const RADIUS = 0.41;
/** Of each half; the groove between them is thin. */
const HALF = 0.12;
export const HEIGHT = 2 * HALF;

let turned: Mesh | null = null;
/** One half, its face up: a rounded rim, and a slight hollow for the sign. Open below, where the other half is. */
const half = () => (turned ??= lathe([
  [RADIUS - 0.02, 0.008], [RADIUS, 0.022], [RADIUS, HALF - 0.035], [RADIUS - 0.012, HALF - 0.012], [RADIUS - 0.045, HALF],
  [RADIUS - 0.09, HALF], [RADIUS - 0.115, HALF - 0.016], [0, HALF - 0.016],
], 24));

/** `line`: let into the dark side, near its rim, where the cloth is too dark to show its edge. */
export interface DiscColors { ebony: Color; ivory: Color; line?: Color }

let inlay: Mesh | null = null;
const ring = () => (inlay ??= lathe([[RADIUS - 0.012, HALF - 0.009], [RADIUS - 0.045, HALF + 0.003], [RADIUS - 0.1, HALF + 0.003]], 24));
export const COLORS: DiscColors = { ebony: WOODS.ebony, ivory: WOODS.boxwood };

function drawSide(r3: Renderer3D, dark: boolean, signed: boolean, { ebony, ivory, line }: DiscColors): void {
  r3.mesh(half(), 0, 0, 0, dark ? ebony : ivory);
  if (!signed) return;
  if (dark) {
    if (line) {
      r3.push();
      r3.material('brass');
      r3.mesh(ring(), 0, 0, 0, line);
      r3.pop();
    }
    r3.cylinder(0, HALF - 0.008, 0, 0.115, 0.03, ivory);
    return;
  }
  r3.push();
  r3.rotateY(Math.PI / 4);
  r3.box(0, HALF - 0.008, 0, 0.225, 0.03, 0.225, ebony, 0.01);
  r3.pop();
}

/** Piece 1 shows its ebony side, piece 2 its ivory one. `lies`: the sign below is under the disc, and no one sees it. */
export function drawDisc3D(r3: Renderer3D, piece: number, colors: DiscColors, lies = false): void {
  r3.push();
  r3.material('turned', piece);
  r3.translate(0, HALF, 0);
  drawSide(r3, piece === 1, true, colors);
  r3.rotateX(Math.PI);
  drawSide(r3, piece !== 1, !lies, colors);
  r3.pop();
}
