/** The desk of the board games in their look for grown-ups, and its light. A file of `parts/` imports it: a player of the first look never loads it. */
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import { STUFFS, made } from '../../gl3d/stuffs';
import { LAMPLIGHT, WINDOW } from './values';

const { walnut } = STUFFS;

/** The top of the desk, a hair over the planks: green baize up to a line of brass and an edge of dark wood, on the far side. */
export const drawDesk = (r3: Renderer3D, back: number) => {
  const far = -back - 6.2;
  r3.box(0, -0.012, (far + 16) / 2, 32, 0.04, 16 - far, made(r3, STUFFS.baize));
  r3.box(0, -0.008, far - 1, 32, 0.04, 2, made(r3, walnut, 3));
  r3.box(0, 0, far, 32, 0.04, 0.09, made(r3, STUFFS.brass));
};

/** The room of the first look in this light. */
export function inSalon(look: SceneLook): SceneLook {
  const { mood, lamp, backdrop } = look;
  return mood ? {
    ...look,
    mood: { ...mood, ...(lamp ? LAMPLIGHT : WINDOW) },
    // The lamp stands beside the desk: its light comes from the left, and no halo is left on the wall where it was.
    lamp: lamp && { ...lamp, at: [-8, 2.4, -5] },
    backdrop: backdrop && { ...backdrop, lights: backdrop.lights?.slice(1) },
  } : look;
}
