/** All that a city takes from the 3D engine: another engine, or another home for this folder, changes this file and no other. */
export { half } from '../gl3d/bake';
export { type Material, materialIndex } from '../gl3d/materials';
export type { Mood } from '../gl3d/moods';
// Through the renderer, as bake.ts does: asking for scene.ts would cut the 3D part in two files.
export { type Model, MODEL_FLOATS } from '../gl3d/renderer';
export { type Mesh } from '../gl3d/shapes';
export { soup } from '../gl3d/surfaces';
export type { Renderer3D } from '../gl3d/types';
