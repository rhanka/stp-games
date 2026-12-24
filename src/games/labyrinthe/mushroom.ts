import type { Color } from '../../gl/types';
import type { Renderer3D } from '../../gl3d/types';

/** Under this size, a mushroom is a few points on the screen: a pointed cap is enough. */
const SMALL = 0.14;

/** A mushroom with its own light, standing at height `y`. `size`: half the width of its cap. */
export function mushroom(r3: Renderer3D, { words: stem, cap }: { words: Color; cap: Color }, x: number, y: number, z: number, size: number): void {
  const small = size < SMALL;
  r3.push();
  // Seen from high above, only a tall stalk shows under its cap.
  r3.translate(x, y + size * (small ? 1 : 2.1), z);
  r3.scale(size, size * (small ? 0.62 : 0.42), size);
  // Less than the player, who stays the brightest thing on the screen.
  r3.glow(0.4);
  if (small) r3.cone(0, 0, 0, 1, 1.5, cap);
  else r3.sphere(0, 0, 0, 1, cap);
  r3.pop();
  if (!small) r3.cylinder(x, y + size, z, size * 0.3, size * 2, stem);
}
