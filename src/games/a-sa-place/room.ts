/**
 * The room, a toy box open on the table: its lid stands up as a wall, its front lies down as a tray. Everything is in metres, and one camera
 * shows it in both views, so that the same finger touches the same thing.
 */
import type { Rect } from '../../core/contract';
import { project } from '../../gl3d/picking';
import { createTableCamera } from '../../gl3d/toys/table';
import type { MutableVec3, Vec3 } from '../../gl3d/types';
import type { Spot } from './words';
import { SPOTS } from './words';

export const VIEW = { width: 336, height: 494 };
export const PITCH = 32;
/** Origin: the floor of the front row, in the middle. */
export const camera = createTableCamera(VIEW, { pitch: PITCH, fov: 20, x: VIEW.width / 2, y: 358, unit: 46 });

export const ROOM = { half: 3.62, back: -5.9, front: 0.95, wall: 3.1 };
/** The tray, a step lower than the floor. */
export const TRAY = { top: -0.14, back: 1.02, front: 2.85 };
export const TABLE = -0.42;

/** Where the foot of a thing stands. */
export const SPOT_AT: Readonly<Record<Spot, Vec3>> = {
  'etagere:sur': [0.2, 2.02, -5.45],
  'lit:sur': [-1.75, 1.2, -4.95],
  'lit:sous': [-1.75, 0, -4.5],
  'table:sur': [2.25, 1.2, -4.95],
  'table:sous': [2.25, 0, -4.5],
  'boite:dans': [-2.62, 0.36, 0],
  'boite:cote': [-1.1, 0, 0.1],
  'chaise:sur': [1.95, 1.04, 0.04],
  'chaise:sous': [1.95, 0, 0.36],
};
/** Place of a thing on the tray. */
export const trayAt = (index: number, count: number): Vec3 => [(index - (count - 1) / 2) * 1.95, TRAY.top, 2.16];

const at: MutableVec3 = [0, 0, 0];
/** A point of the room on the screen. */
export function screenOf(x: number, y: number, z: number, out: MutableVec3 = [0, 0, 0]): MutableVec3 {
  project(camera, x, y, z, out);
  return out;
}
/** A thing is about one metre wide and tall. Around it, on the screen. */
export const TALL = 0.92;
function around([x, y, z]: Vec3, width: number, height: number): Rect {
  screenOf(x, y + TALL / 2, z, at);
  return { x: at[0] - width / 2, y: at[1] - height / 2, width, height };
}
export const SPOT_RECTS: Readonly<Record<Spot, Rect>> = Object.fromEntries(SPOTS.map((spot) => [spot, around(SPOT_AT[spot], 54, 44)])) as Record<Spot, Rect>;
export const trayRect = (index: number, count: number): Rect => around(trayAt(index, count), 76, 50);

/** The button, and the area where a thing goes back to the tray. */
export const CHECK: Rect = { x: 66, y: 443, width: 204, height: 49 };
export const TRAY_TOP = 372;

export type Target = { readonly kind: 'text' } | { readonly kind: 'spot'; readonly spot: Spot } | { readonly kind: 'thing'; readonly index: number } | { readonly kind: 'check' };
export const same = (a: Target | null, b: Target | null): boolean =>
  a?.kind === b?.kind && (a?.kind !== 'spot' || a.spot === (b as typeof a).spot) && (a?.kind !== 'thing' || a.index === (b as typeof a).index);

/** The spot at this place of the screen, or the nearest one within `slack` units of its edge. */
export function spotAt(x: number, y: number, slack: number): Spot | null {
  let [found, near]: [Spot | null, number] = [null, slack];
  for (const spot of SPOTS) {
    const { x: left, y: top, width, height } = SPOT_RECTS[spot];
    const away = Math.hypot(Math.max(left - x, 0, x - left - width), Math.max(top - y, 0, y - top - height));
    if (away <= near && (found === null || away < near)) [found, near] = [spot, away];
  }
  return found;
}
