import type { Level } from './level';
import { clamp, DT } from './maths';
import type { State } from './state';

/** The middle of what is seen, in tiles. */
export interface Camera { x: number; y: number; ahead: number; floor: number }
export interface Sight {
  readonly w: number; readonly h: number;
  /** Tiles that it looks ahead at full speed. */
  readonly ahead?: number;
}
export const createCamera = ({ hero }: State): Camera => ({ x: hero.x, y: hero.y + 1.5, ahead: 0, floor: hero.y });

const inside = (middle: number, seen: number, size: number) => (seen >= size ? size / 2 : clamp(middle, seen / 2, size - seen / 2));

/** One step. It looks where the hero runs, and goes up only for a new floor: a jump on the spot does not move it. */
export function stepCamera(camera: Camera, level: Level, { hero }: State, { w, h, ahead = w * 0.16 }: Sight, fastest = 8): void {
  camera.ahead += (clamp(hero.vx / fastest, -1.2, 1.2) * ahead - camera.ahead) * Math.min(1, (Math.abs(hero.vx) > 1 ? 2.2 : 0.6) * DT);
  if (hero.ground || hero.mode !== 'free' || hero.y < camera.floor) camera.floor = hero.y;
  // Unless it would leave the picture.
  const floor = Math.max(camera.floor, hero.y - h * 0.28);
  camera.x += (inside(hero.x + camera.ahead, w, level.width) - camera.x) * Math.min(1, 9 * DT);
  camera.y += (inside(floor + h * 0.12, h, level.height) - camera.y) * Math.min(1, (hero.vy < -12 ? 10 : 5) * DT);
}
