/** The solid cube: lacquered tiles on a dark body, over a quiet table. The camera never moves: the whole cube turns under the finger. */
import type { Color, Theme } from '../../gl/types';
import { mix } from '../../gl/color';
import { eyeRay, project } from '../../gl3d/picking';
import { type Mesh, plate, type Point2 } from '../../gl3d/shapes';
import { createStageCamera, fitPose, lensFor, type Pose, type StageCamera } from '../../gl3d/stage';
import type { MutableVec3, Renderer3D, SceneLook } from '../../gl3d/types';
import { type Box, VIEW } from './layout';
import { FRAMES, inLayers, PLACES, type Vec } from './rules';
import { BODY, type Eye, LACQUERS, QUIET, type Shown, STRONG } from './view';

const YAW = 0.6;
const PITCH = 0.5;
const HALF = 1.5;
const RIM = 1.56;
const CORNERS: readonly Vec[] = [-RIM, RIM].flatMap((x) => [-RIM, RIM].flatMap((y) => [-RIM, RIM].map((z): Vec => [x, y, z])));
/** Where its layers go while they turn, around each of the three axes. */
const SWEPT: readonly Vec[] = [0, 1, 2].flatMap((axis) => [-RIM, RIM].flatMap((side) => Array.from({ length: 24 }, (_, i): Vec => {
  const turn = (i / 24) * 2 * Math.PI;
  const [u, v] = [Math.cos(turn) * RIM * Math.SQRT2, Math.sin(turn) * RIM * Math.SQRT2];
  return axis === 0 ? [side, u, v] : axis === 1 ? [u, side, v] : [u, v, side];
})));
const TILE = 0.41;
/** The top of a tile, from the middle of its cube. */
const TOP = 0.515;
const FLOOR = -2.75;

const curve = (sides: number, at: (angle: number) => Point2): Point2[] => Array.from({ length: sides }, (_, i) => at((i / sides) * 2 * Math.PI));
const power = (value: number, by: number) => Math.sign(value) * Math.abs(value) ** by;
/** A soft square, rounder than a square with cut corners. */
const tileShape = curve(28, (a) => [TILE * power(Math.cos(a), 0.36), TILE * power(Math.sin(a), 0.36)]);
const polygon = (points: readonly (readonly [number, number])[], s: number): Point2[] => points.map(([x, y]) => [x * s, y * s]);
/** The same signs as in the flat view, by colour. */
const SIGNS: readonly (() => Mesh)[] = [
  () => plate(curve(18, (a) => [Math.cos(a) * 0.15, Math.sin(a) * 0.15]), 0.03, 0.01),
  () => plate(polygon([[0, 1.1], [-1.1, -0.8], [1.1, -0.8]], 0.16), 0.03, 0.01),
  () => plate(polygon([[0, 1.2], [-1.2, 0], [0, -1.2], [1.2, 0]], 0.16), 0.03, 0.01),
  // A ring, in one outline that goes around and comes back inside.
  () => plate([...Array.from({ length: 19 }, (_, i): Point2 => ring(i, 0.17)), ...Array.from({ length: 19 }, (_, i): Point2 => ring(18 - i, 0.1))], 0.03, 0.008),
  () => plate(polygon([[-1.2, -0.36], [1.2, -0.36], [1.2, 0.36], [-1.2, 0.36]], 0.16), 0.03, 0.01),
  () => plate(polygon([[-1.1, -0.32], [-0.32, -0.32], [-0.32, -1.1], [0.32, -1.1], [0.32, -0.32], [1.1, -0.32], [1.1, 0.32], [0.32, 0.32], [0.32, 1.1], [-0.32, 1.1], [-0.32, 0.32], [-1.1, 0.32]], 0.16), 0.03, 0.01),
];
const ring = (i: number, radius: number): Point2 => [Math.cos((i / 18) * 6.2) * radius, Math.sin((i / 18) * 6.2) * radius];
let meshes: { tile: Mesh; signs: Mesh[] } | null = null;
const made = () => (meshes ??= { tile: plate(tileShape, 0.09, 0.028), signs: SIGNS.map((make) => make()) });

const DIM = LACQUERS.map((color) => mix(color, BODY, 0.72));

export interface View3D extends Eye {
  /** Gives the cube its place. Allocates nothing when it has not changed. `size`: of a wide box, where the cube has all of `box` for its turns. */
  fit(box: Box, size?: { readonly width: number; readonly height: number }): void;
  draw(r3: Renderer3D, s: Shown): void;
}

export function createView3D(): View3D {
  const pose: Pose = { yaw: YAW, pitch: PITCH, lens: lensFor(0.72, 3, PITCH), scale: 1, x: 0, y: 0 };
  let camera: StageCamera | null = null;
  let whole: { readonly width: number; readonly height: number } = VIEW;
  const fitted: Box = { x: NaN, y: NaN, width: NaN, height: NaN };
  let theme: Theme | null = null;
  let look: SceneLook = {};
  let floor: Color = BODY;
  const start: MutableVec3 = [0, 0, 0];
  const along: MutableVec3 = [0, 0, 0];
  const spot: MutableVec3 = [0, 0, 0];

  const dress = (next: Theme) => {
    theme = next;
    const { dark } = next;
    look = {
      background: dark ? mix(next.background, [0.09, 0.1, 0.16, 1], 0.55) : mix(next.background, [0.93, 0.93, 0.95, 1], 0.5),
      light: [-0.35, 0.8, 0.62],
      // Narrow and high: it holds the whole shadow, and leaves the foot of a thing that floats out of the dark corners.
      stage: { min: [-1, -4.2, -1], max: [1, 4.2, 1] },
      // The face on the right looks away from the light: a little of it comes back from the side.
      lamp: { at: [5, 0.6, 1.6], color: dark ? [0.34, 0.36, 0.42] : [0.42, 0.4, 0.38], reach: 12 },
      // The table has no edge.
      fog: { near: 3, far: 15 },
      whole: true,
    };
    floor = mix(look.background!, dark ? [0.02, 0.02, 0.05, 1] : [0.72, 0.66, 0.58, 1], dark ? 0.3 : 0.35);
  };

  const drawCubies = (r3: Renderer3D, s: Shown, moving: boolean) => {
    const { tile, signs } = made();
    const { spin } = s;
    const within = (at: Vec) => spin !== null && inLayers(at, spin.move.axis, spin.move.layers);
    r3.push();
    r3.material('satin');
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
      if (within([x, y, z]) === moving) r3.box(x, y, z, 0.985, 0.985, 0.985, BODY, 0.09);
    }
    r3.pop();
    for (let face = 0; face < 6; face++) {
      const { normal } = FRAMES[face];
      for (let i = 0; i < 9; i++) {
        const place = face * 9 + i;
        const { at } = PLACES[place];
        if (within(at) !== moving) continue;
        const color = s.cube[place];
        const dim = s.lit !== null && !s.lit(at);
        const chosen = s.chosen !== null && inLayers(at, s.chosen.axis, s.chosen.layers);
        r3.push();
        r3.translate(at[0] + normal[0] * (TOP - 0.04), at[1] + normal[1] * (TOP - 0.04), at[2] + normal[2] * (TOP - 0.04));
        if (normal[1] !== 0) r3.rotateX((-Math.PI / 2) * normal[1]);
        else r3.rotateY(normal[0] !== 0 ? (Math.PI / 2) * normal[0] : normal[2] < 0 ? Math.PI : 0);
        r3.material('ceramic');
        if (chosen) r3.glow(0.16);
        r3.mesh(tile, 0, 0, 0, dim ? DIM[color] : LACQUERS[color]);
        if (!dim) {
          r3.material('matte');
          r3.mesh(signs[color], 0, 0, 0.04, (s.strong ? STRONG : QUIET)[color]);
        }
        r3.pop();
      }
    }
  };

  const view: View3D = {
    get side() { return pose.scale * 3; },
    middle: pose,
    outline() {
      const seen = SWEPT.map((point) => {
        project(camera!, point[0], point[1], point[2], spot);
        return [spot[0], spot[1]] as const;
      });
      // The point that is the furthest in each direction, all around.
      return Array.from({ length: 48 }, (_, i) => {
        const [ux, uy] = [Math.cos((i / 24) * Math.PI), Math.sin((i / 24) * Math.PI)];
        return seen.reduce((far, one) => (one[0] * ux + one[1] * uy > far[0] * ux + far[1] * uy ? one : far));
      }).flat();
    },
    fit(box, size) {
      const { width, height } = size ?? VIEW;
      const same = whole.width === width && whole.height === height;
      if (camera && same && box.x === fitted.x && box.y === fitted.y && box.width === fitted.width && box.height === fitted.height) return;
      if (!same) camera = null;
      whole = { width, height };
      Object.assign(fitted, box);
      // Some room around it for a layer that turns.
      const room = size ? 0 : Math.min(box.width, box.height) * 0.035;
      fitPose(pose, size ? SWEPT : CORNERS, { x: box.x + room, y: box.y + room, width: box.width - 2 * room, height: box.height - 2 * room });
      camera ??= createStageCamera(whole, pose);
      camera.set(pose);
    },
    pick(x, y) {
      if (!camera || !eyeRay(camera.views[0], x, y, start, along)) return null;
      // Into the cube through one of the three faces that look at the eye: the last one that the ray crosses.
      let enter = -Infinity;
      let axis = -1;
      let leave = Infinity;
      for (let i = 0; i < 3; i++) {
        const [near, far] = [HALF, -HALF].map((side) => (side - start[i]) / along[i]);
        if (Math.min(near, far) > enter) [enter, axis] = [Math.min(near, far), i];
        leave = Math.min(leave, Math.max(near, far));
      }
      if (axis < 0 || enter > leave || enter < 0) return null;
      const point = [0, 1, 2].map((i) => start[i] + along[i] * enter) as unknown as Vec;
      const cell = point.map((v, i) => (i === axis ? Math.sign(v) : Math.max(-1, Math.min(1, Math.round(v))))) as unknown as Vec;
      const place = PLACES.findIndex(({ at, normal }) => normal[axis] === Math.sign(point[axis]) && at.every((v, i) => v === cell[i]));
      return place < 0 ? null : { place, point };
    },
    spot(_, point, out) {
      if (camera) project(camera, point[0], point[1], point[2], spot);
      out.x = spot[0];
      out.y = spot[1];
    },
    draw(r3, s) {
      if (r3.theme !== theme) dress(r3.theme);
      r3.begin(camera!, look);
      // Without the lights, the edge of the table would be seen: the shadow alone says that there is one.
      if (r3.level !== 'plain') {
        r3.push();
        r3.material('matte');
        r3.box(0, FLOOR - 0.1, 0, 60, 0.2, 60, floor, 0);
        r3.pop();
      }
      r3.shadow(0, FLOOR + 0.01, 0, 4.6, 4.6);
      r3.push();
      if (s.joy >= 0 && !r3.reducedMotion) r3.translate(0, 0.35 * Math.sin(Math.PI * s.joy), 0);
      if (s.joy >= 0 && !r3.reducedMotion) r3.rotateY(2 * Math.PI * (1 - (1 - s.joy) ** 3));
      drawCubies(r3, s, false);
      if (s.spin) {
        const { move: { axis }, angle, held } = s.spin;
        const shown = r3.reducedMotion && !held ? 0 : angle;
        r3.push();
        if (axis === 0) r3.rotateX(shown);
        else if (axis === 1) r3.rotateY(shown);
        else r3.rotateZ(shown);
        drawCubies(r3, s, true);
        r3.pop();
      }
      r3.pop();
    },
  };
  return view;
}
