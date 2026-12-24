/** The place around a board: its light, and the things that stand there, which keep their size on the screen whatever the board. */
import { GOLDEN, type Mood } from '../gl3d/moods';
import type { Color } from '../gl/types';
import { lathe, type Mesh } from '../gl3d/shapes';
import type { Renderer3D, Vec3 } from '../gl3d/types';

const calm = { ...GOLDEN, haze: undefined, backdrop: undefined };
const NIGHT: Mood = {
  ...calm, key: { direction: [0.5, 0.8, 0.32], color: [0.95, 1.1, 1.75], soft: 0.12 }, sky: [0.3, 0.33, 0.56], bounce: [0.14, 0.13, 0.2],
  window: { direction: [-0.5, 0.78, -0.3], outer: 0.94, inner: 0.99, color: [0.8, 0.95, 1.5] },
};
/** By day, a warm light from the left, whose colour is that of the place; the moon in the evening. */
export const lightOf = (dark: boolean, color: Vec3, sky: Vec3 = [0.42, 0.48, 0.66]): Mood =>
  (dark ? NIGHT : { ...calm, key: { direction: [-0.6, 0.72, 0.36], color, soft: 0.1 }, sky, saturation: 1 });

let small: Mesh | undefined;
/** A ball of few triangles, for what is small and in number. */
export function drawDot(r3: Renderer3D, x: number, y: number, z: number, radius: number, color: Color): void {
  small ??= lathe([[0, -1], [0.72, -0.7], [1, 0], [0.72, 0.7], [0, 1]], 8);
  r3.push();
  r3.translate(x, y, z);
  r3.scale(radius);
  r3.mesh(small, 0, 0, 0, color);
  r3.pop();
}

/** On a slow device, or for who wants no motion, what only decorates stands still: a picture equal to the last one is not drawn again. */
export const isAtRest = (r3: Renderer3D): boolean => r3.reducedMotion || r3.level === 'low' || r3.level === 'plain';

/** Where it stands and how it is turned, as beside a board of five by five, whose tray ends at 2.8; then what it is. */
export type Thing = readonly [x: number, z: number, turn: number, draw: (r3: Renderer3D, time: number) => void];

const away = (at: number, half: number, size: number) => (Math.abs(at) <= 2.5 ? (at * half) / 2.5 : Math.sign(at) * (half + (Math.abs(at) - 2.5) * size));

/**
 * What an upright phone shows behind the board goes from -3 to -9, and in front of it from 3 to 6.5, on 7 metres; the buttons lie from 4 to 4.8.
 * A flat screen shows the sides, up to 5 or 6. `ground`: the height that it stands on. The first `least` things are enough for a slow device.
 */
export function putAround(r3: Renderer3D, { width, height }: { width: number; height: number }, ground: number, things: readonly Thing[], time: number, least = things.length): void {
  const size = (width + height) / 10;
  // Each one moves a little apart from the others, or stands still.
  const count = r3.level === 'low' || r3.level === 'plain' ? least : things.length;
  for (let i = 0; i < count; i++) {
    const [x, z, turn, draw] = things[i];
    r3.push();
    r3.translate(away(x, width / 2, size), ground, away(z, height / 2, size));
    r3.rotateY(turn);
    r3.scale(size);
    draw(r3, isAtRest(r3) ? 0 : time + Math.abs(x));
    r3.pop();
  }
}
