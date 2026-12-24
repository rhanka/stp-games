/** The basin of the pond in 3D: a low edge of stone, and the water that the pads float on. */
import { TABLE_TOP } from '../../gl3d/board/board';
import { type Mesh, lathe } from '../../gl3d/shapes';
import type { Renderer3D } from '../../gl3d/types';
import { WATER } from './pads';
import { EDGE, POND, STONE, toneOf } from './place';

let meshes: { edge: Mesh; water: Mesh } | null = null;
const make = () => ({
  edge: lathe([[0, TABLE_TOP], [EDGE + 0.12, TABLE_TOP], [EDGE, 0], [EDGE - 0.1, 0.05], [POND, 0.05], [POND, -0.06]], 48),
  water: lathe([[0, -0.09], [POND + 0.05, -0.09], [POND + 0.05, -0.06], [0, -0.06]], 48),
});

export function drawSolid(r3: Renderer3D): void {
  const { edge, water } = (meshes ??= make());
  r3.push();
  r3.material('stone', 3);
  r3.mesh(edge, 0, 0, 0, toneOf(r3.theme.dark)(STONE[0]));
  r3.material('water');
  r3.mesh(water, 0, 0, 0, WATER);
  r3.pop();
}
