/** The pieces of the family. Never the colour alone: the dark ones have a point, the light ones a diamond, in both views. */
import { type Sign, drawDisc, drawSign, woodsOf } from '../gl/wood';
import type { Renderer } from '../gl/types';
import { WOODS } from '../gl3d/places/table';
import type { Material } from '../gl3d/materials';
import { type Mesh, type Point2, lathe } from '../gl3d/shapes';
import type { Renderer3D } from '../gl3d/types';
import type { DiscTones, PieceLook, Side } from './types';

export const SIGNS: readonly [Sign, Sign] = ['point', 'diamond'];
export const sideOf = (piece: number): Side => (piece % 2 === 1 ? 0 : 1);

/** A round piece seen from above, with its sign. */
export function drawFlatPiece(r: Renderer, x: number, y: number, radius: number, piece: number): void {
  const side = sideOf(piece);
  const { ebony, ivory } = woodsOf(r.theme);
  const tone = side === 0 ? ebony : ivory;
  drawDisc(r, x, y, radius, tone);
  drawSign(r, x, y, radius, SIGNS[side], tone);
}

/** A piece turned on a lathe, its sign laid in the top at `top`, as wide as `sign`. */
function turned(profile: readonly Point2[], top: number, sign: number, material: Material, segments = 24, tones?: DiscTones, inlay?: readonly Point2[]): PieceLook['drawSolid'] {
  let mesh: Mesh | null = null;
  let ring: Mesh | null = null;
  return (r3: Renderer3D, piece: number) => {
    const dark = sideOf(piece) === 0;
    const { dark: ebony, light: boxwood, line } = tones ?? { dark: WOODS.ebony, light: WOODS.boxwood };
    r3.push();
    r3.material(material, piece);
    r3.mesh((mesh ??= lathe(profile, segments)), 0, 0, 0, dark ? ebony : boxwood);
    if (dark && line && inlay) {
      r3.push();
      r3.material('brass');
      r3.mesh((ring ??= lathe(inlay, segments)), 0, 0, 0, line);
      r3.pop();
    }
    if (dark) r3.cylinder(0, top, 0, sign * 0.72, 0.03, boxwood);
    else {
      r3.rotateY(Math.PI / 4);
      r3.box(0, top, 0, sign * 1.3, 0.03, sign * 1.3, ebony, 0.01);
    }
    r3.pop();
  };
}

/** A stone between two fingers: a lens of slate or of shell. A board can hold 169 of them, so it has few faces. */
export const STONE: PieceLook = {
  radius: 0.46,
  height: 0.3,
  drawFlat: drawFlatPiece,
  drawSolid: turned([[0, 0], [0.3, 0.03], [0.455, 0.15], [0.43, 0.2], [0.32, 0.255], [0.16, 0.29], [0, 0.3]], 0.285, 0.17, 'turned', 18),
};

/** A thick disc of wood, with a hollow for its sign. */
export const discOf = (tones?: DiscTones): PieceLook => ({
  radius: 0.36,
  height: 0.26,
  drawFlat: drawFlatPiece,
  drawSolid: turned([[0, 0], [0.33, 0], [0.36, 0.03], [0.36, 0.2], [0.345, 0.24], [0.31, 0.26], [0.26, 0.26], [0.235, 0.235], [0, 0.235]], 0.24, 0.13, 'turned', 24, tones,
    [[0.348, 0.243], [0.31, 0.263], [0.262, 0.263]]),
});
export const DISC = discOf();
