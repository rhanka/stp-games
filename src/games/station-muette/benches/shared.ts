/** What the objects of the bench share: their colours, the lamp, the bench itself, and a few shapes. */
import type { Color } from '../../../gl/types';
import type { Mood } from '../../../gl3d/moods';
import type { Mesh, Point2 } from '../../../gl3d/shapes';
import type { Renderer3D } from '../../../gl3d/types';

const rgb = (hex: string, alpha = 1): Color => [...[1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255), alpha] as unknown as Color;
export const PAINT = {
  walnut: rgb('#5a3420'), dark: rgb('#4a2916'), brass: rgb('#c89c52'), cut: rgb('#7d5a22'), black: rgb('#1d1c1f'), ivory: rgb('#efe3c4'), ink: rgb('#2a2320'), red: rgb('#a3271f'),
  felt: rgb('#2b3b36'), wine: rgb('#4c2529'), oak: rgb('#3a281c'), steel: rgb('#b8bcc2'), washer: rgb('#7d7f84'), glass: rgb('#cfe6ea', 0.28), jewel: rgb('#7d1a0e'), lit: rgb('#ff8a1f'), chest: rgb('#6b4626'), night: rgb('#17171b'), magnet: rgb('#5e1f1a'), copper: rgb('#b8683a'), leather: rgb('#3a2018'), bakelite: rgb('#3b1712'),
};
/** One lamp over the shoulder, the rest of the room in the dark. For a look that `follows`: it stays with the eye, and it is the thing that turns under it. */
export const LAMPLIGHT: Mood = {
  key: { direction: [-0.5, 0.74, 0.46], color: [2.7, 2.05, 1.35], soft: 0.06 },
  shadow: 1,
  pool: { full: 2.4, end: 7.5, rest: 0.03 },
  sky: [0.17, 0.17, 0.178],
  bounce: [0.2, 0.15, 0.11],
  rim: { direction: [0.7, 0.35, -0.62], color: [0.8, 0.95, 1.2] },
  window: { direction: [-0.42, -0.12, 0.9], outer: 0.7, inner: 0.99, color: [1.3, 1.16, 0.95] },
  occlusion: { radius: 0.45, strength: 0.9 },
  exposure: 1,
  saturation: 0.98,
  vignette: 0.5,
  shine: 0,
  backdrop: { top: [0.014, 0.012, 0.012], middle: [0.035, 0.027, 0.022], bottom: [0.022, 0.017, 0.014], horizon: 0.3 },
};
/** The outline of a plate with round corners, `w` and `h` half its sides. */
export const rounded = (w: number, h: number, r: number): Point2[] => [[w - r, -h, -90], [w, h - r, 0], [-w + r, h, 90], [-w, -h + r, 180]].flatMap(([, , from], corner) => {
  const [cx, cy] = [[w - r, -h + r], [w - r, h - r], [-w + r, h - r], [-w + r, -h + r]][corner];
  return [0, 1, 2, 3, 4].map((i): Point2 => { const a = ((from + i * 22.5) * Math.PI) / 180; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
});

/** The angles of a handle, from one end to the other. */
export const ARCH = Array.from({ length: 23 }, (_, i) => Math.min(Math.PI - 1e-9, (i / 22) * Math.PI));

/** What faces z is turned towards y: the turned things stand on a wall. */
export const onWall = (r3: Renderer3D, x: number, y: number, z: number, draw: () => void, spin = 0) => {
  r3.push();
  r3.translate(x, y, z);
  r3.rotateX(Math.PI / 2);
  if (spin) r3.rotateY(spin);
  draw();
  r3.pop();
};
export const cut = (r3: Renderer3D, mesh: Mesh, x: number, y: number, z: number, color = PAINT.cut) => {
  r3.material('brass');
  r3.mesh(mesh, x, y, z + 0.004, color);
};

/** The wood of the bench, with the mat where the things stand, its top at `y` 0. */
export function drawBench(r3: Renderer3D): void {
  for (let i = -5; i <= 5; i++) {
    r3.material('varnish', i + 7);
    r3.box(0, -0.3, i * 1.55, 24, 0.5, 1.53, PAINT.oak, 0.02);
  }
  r3.material('felt', 3);
  r3.box(0, -0.03, 0, 5.4, 0.06, 4, PAINT.felt, 0.03);
}

