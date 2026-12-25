/** The beam of the last screen: from the lamp of the start, from mirror to mirror, to the great lamp. In metres of the table. */
import type { Renderer } from '../../gl/types';
import type { CameraRig } from '../../gl3d/camera';
import type { Renderer3D } from '../../gl3d/types';
import type { Frame } from './frame';
import type { World } from './world';

/** Calls `leg` for each part of it that shines now. */
export function beamOf({ place, lit }: World, leg: (ax: number, ay: number, bx: number, by: number) => void): void {
  if (place.screen.id !== 'lantern') return;
  let { column, row } = place.first;
  for (let i = 0; i < place.lamps.length && lit[i]; i++) {
    const next = place.lamps[i];
    leg(column + 0.5, row, next.column + 0.5, next.row);
    ({ column, row } = next);
    if (i === place.lamps.length - 1) leg(column + 0.5, row, 8, 0.5);
  }
}
/** Seconds after the last lamp, when the whole lighthouse is seen from the sea. */
export const AFAR = 1.4;
export const isAfar = ({ place, done }: World): boolean => place.screen.id === 'lantern' && done > AFAR;

/** What a screen in its new form has. The sea that rises (tide.ts): its row, the row that it goes down to or 0, and whether it was said that it is near. */
export interface Tide { level: number; down: number; told: boolean; /** Seconds before something else than its rule is said. */ quiet: number }
/**
 * What later.ts brings. Without `afar`, the last screen stays in view, with all its lamps; without `flat`, a round in 2D is held by the shell; without `tide`,
 * which has the sea of the second night and the bridge of arms of the third one, these screens are those of the first night. `start` and `step` return what is to be said.
 */
export const LATER: { tide?: { start(world: World): string; step(world: World): string; draw(r3: Renderer3D, world: World): void }; afar?: (r3: Renderer3D, camera: CameraRig, seconds: number) => void; flat?: (r: Renderer, world: World, frame: Frame) => void } = {};
