/** The look for grown-ups: a tournament set on a board of maple and walnut, in the soft light of a sitting room. */
import { STUFFS, toneOf } from '../../../gl3d/stuffs';
import { FEET, HEIGHTS, drawPiece3D, solidOf } from '../staunton';
import type { Skin } from '../view3d';

const { maple, walnut, mahogany } = STUFFS;

const salon: Skin = {
  heights: HEIGHTS,
  foot: Math.max(...Object.values(FEET)),
  drawPiece: drawPiece3D,
  solidOf,
  squares: [maple.color, walnut.color],
  border: mahogany.color,
  toneOf: (color, square) => toneOf({ color, material: maple.material, vary: 0.09 }, square),
  // A wide lamp, soft shadows that stay dark under the feet, and quieter colours.
  lookOf: (look) => (look.mood ? {
    ...look,
    mood: { ...look.mood, key: { ...look.mood.key, soft: 0.2 }, occlusion: { radius: 0.32, strength: 1 }, saturation: 0.98 },
  } : look),
};

export default salon;
