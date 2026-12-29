// The engine comes from @sentropic/scene; a solid keeps the empty theme it had here.
import { createSolid as createEngineSolid, type Solid } from '@sentropic/scene/solid';
import type { Renderer3D as EngineRenderer3D, SceneTheme } from '@sentropic/scene/types';
import type { Renderer3D } from './types';

export * from '@sentropic/scene/solid';

/** Runs `draw` once, with no theme, and keeps the triangles as planes. */
export function createSolid(draw: (renderer: Renderer3D) => void): Solid {
  return createEngineSolid(draw as (renderer: EngineRenderer3D) => void, {} as SceneTheme);
}
