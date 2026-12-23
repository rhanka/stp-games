/** Shadow and light on the road. The wet road is translucent, drawn after the shadows and halos of the engine: these marks come after it. */
import { type Mesh, type Renderer3D, soup } from './engine';

const SIDES = 16;
const LAYERS = 4;
let disc: Mesh | undefined;
const flat = (): Mesh => {
  const [points, normals, indices]: number[][] = [[0, 0, 0], [0, 1, 0], []];
  for (let i = 0; i < SIDES; i++) {
    const angle = (i / SIDES) * Math.PI * 2;
    points.push(Math.sin(angle) / 2, 0, Math.cos(angle) / 2);
    normals.push(0, 1, 0);
    indices.push(0, i + 1, ((i + 1) % SIDES) + 1);
  }
  return soup(points, normals, indices);
};

/**
 * A soft oval, `wide` by `deep` metres, in the present place and turn of `r3`. `light`: it shines, or else it only darkens.
 * Always after `drawCity` in a frame: the engine keeps the order in which translucent things were first drawn.
 */
export function markRoad(r3: Renderer3D, wide: number, deep: number, [red, green, blue]: readonly number[], strength: number, light = false): void {
  disc ??= flat();
  // Each layer hides its part of what is under it; together, at the middle, they hide `strength`.
  const alpha = 1 - (1 - Math.min(0.98, strength)) ** (1 / LAYERS);
  r3.push();
  r3.material(light ? 'enamel' : 'matte');
  r3.glow(light ? 1 : 0);
  for (let i = 0; i < LAYERS; i++) {
    const size = 1 - i / (LAYERS + 0.5);
    r3.push();
    r3.translate(0, 0.03 + i * 0.004, 0);
    r3.scale(wide * size, 1, deep * size);
    r3.mesh(disc, 0, 0, 0, [red, green, blue, alpha]);
    r3.pop();
  }
  r3.pop();
}
