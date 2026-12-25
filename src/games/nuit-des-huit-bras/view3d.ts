/** The scene: played from the side, with the depth, the light and the rain. x to the right, y up, z to the player; row 20 of the table is at y = 0. */
import { withAlpha } from '../../gl/color';
import type { Color } from '../../gl/types';
import { bake } from '../../gl3d/bake';
import { createRig, type CameraRig } from '../../gl3d/camera';
import { perspective } from '../../gl3d/matrix';
import type { Mood } from '../../gl3d/moods';
import { lathe, type Mesh } from '../../gl3d/shapes';
import { lump, sheet, tube } from '../../gl3d/surfaces';
import type { Lamp, Renderer3D, SceneLook, Vec3 } from '../../gl3d/types';
import type { ArmState } from './arms';
import { AFAR, beamOf, isAfar } from './beam';
import { blinks, INK, LARGE, shade } from './flat';
import type { Frame } from './frame';
import type { Ledge, Place } from './place';
import { createReach, floorUnder, girth as tableGirth, JOINTS, reachOf } from './reach';
import { gustOf, leanOf } from './rules';
import { COLUMNS, ROWS } from './screens';
import { placeMover, wayOf } from '../../platform';
import { FLOAT_RADIUS, SEA, type World } from './world';

const X = (x: number) => x - COLUMNS / 2;
const Y = (y: number) => ROWS - y;
const FOV = (34 * Math.PI) / 180;
const PITCH = 0.07;
const [BAND, WINDOW, DARK, WET]: Color[] = [[0.33, 0.165, 0.14, 1], [0.05, 0.08, 0.13, 1], [0.03, 0.05, 0.08, 1], [0.1, 0.15, 0.2, 1]];
const PLANKS: Color[] = [0.94, 1, 1.06].map((k) => [INK.ledge[0] * k, INK.ledge[1] * k, INK.ledge[2] * k, 1]);
/** White plaster, worn, by night; the salt that runs from it, and the damp. */
const [WALL, SALT, DAMP]: Color[] = [[0.45, 0.43, 0.395, 1], [0.54, 0.52, 0.48, 1], [0.35, 0.335, 0.305, 1]];

/** Night of storm: a cold moon through the clouds, and the lamps do the rest. */
const NIGHT: Mood = {
  key: { direction: [-0.45, 0.62, 0.62], color: [0.92, 1, 1.1], soft: 0.12 },
  shadow: 0.8,
  sky: [0.32, 0.37, 0.43],
  bounce: [0.12, 0.16, 0.18],
  rim: { direction: [0.6, 0.45, -0.66], color: [1.1, 1.3, 1.5] },
  window: { direction: [-0.3, 0.6, 0.72], outer: 0.93, inner: 0.985, color: [0.8, 1.1, 1.6] },
  // It reads the heights from above: with ledges one over the other, it only draws their outline on the sea.
  occlusion: { radius: 0.6, strength: 0 },
  haze: { color: [0.055, 0.08, 0.1], density: 0.02, start: 44, most: 0.85, sun: [0, 0, 0] },
  exposure: 1.06, saturation: 1.08, vignette: 0.32, shine: 0,
  backdrop: { top: [0.01, 0.015, 0.024], middle: [0.05, 0.07, 0.085], bottom: [0.02, 0.04, 0.046], horizon: 0.5, glow: { x: 0.2, y: 0.16, radius: 0.13, color: [0.13, 0.165, 0.19] } },
};

/** The lighthouse from the sea: a scene of its own, for the last picture. */
const AWAY: SceneLook = { mood: NIGHT, whole: true, set: 'afar', stage: { min: [-8, -1, -8], max: [8, 20, 8] }, lamps: [{ at: [0, 13.4, 1.5], color: [3, 1.9, 0.9], reach: 6 }, { at: [0, 5, 4], color: [1.6, 0.95, 0.4], reach: 5 }] };

export interface Scene {
  fit(frame: Frame): void;
  draw(r3: Renderer3D, world: World, frame: Frame): void;
}

let meshes: { rock: Mesh; coat: Mesh; hat: Mesh; drop: Mesh; glass: Mesh; bead: Mesh; knuckle: Mesh; skin: Mesh; round: Mesh; ring: Mesh; cup: Mesh; pennant: Mesh } | null = null;
const meshOf = () => (meshes ??= {
  rock: lump(7, 12, 0.22),
  coat: lathe([[0, 0], [0.34, 0], [0.35, 0.05], [0.27, 0.42], [0.17, 0.62], [0, 0.66]], 14),
  hat: lathe([[0, 0], [0.46, -0.05], [0.47, 0], [0.29, 0.07], [0.27, 0.2], [0.17, 0.32], [0, 0.35]], 16),
  drop: lathe([[0, 0], [0.09, 0.09], [0.07, 0.19], [0, 0.36]], 8),
  bead: lump(1, 9, 0),
  knuckle: lump(1, 12, 0),
  // Open at both ends: short parts one in the other, so that the light runs along the whole arm.
  skin: lathe([[1, -0.5], [1, 0.5]], 12),
  round: lump(1, 30, 0),
  ring: tube(Array.from({ length: 40 }, (_, i): Vec3 => [Math.cos(i * Math.PI / 20) * 2.1, Math.sin(i * Math.PI / 20) * 2.1, 0]), 0.2, 8, true),
  pennant: sheet((u, v) => [u * 1.75, (v - 0.5) * 0.68 * (1 - u) - u * 0.05, Math.sin(u * 7) * 0.12 * u], 10, 2),
  cup: lathe([[0, 0], [0.8, 0], [1, 0.18], [0.82, 0.34], [0.4, 0.12], [0, 0.08]], 7),
  glass: lathe([[0, -0.2], [0.16, -0.18], [0.19, 0], [0.16, 0.18], [0, 0.2]], 10),
});

const SKIN: Color = [INK.arm[0] * 0.62, INK.arm[1] * 0.55, INK.arm[2] * 0.68, 1];
const RUST: Color = [0.26, 0.13, 0.11, 1];
/** The arms that sleep on the wall are of its colours, and dull: nothing there can strike. */
const [ASLEEP, SHUT]: Color[] = [[0.27, 0.17, 0.25, 1], [0.36, 0.26, 0.32, 1]];

/** A ball of few triangles, for what is small or many. */
function ball(r3: Renderer3D, x: number, y: number, z: number, radius: number, color: Color) {
  r3.push();
  r3.translate(x, y, z);
  r3.scale(radius);
  r3.mesh(meshOf().bead, 0, 0, 0, color);
  r3.pop();
}

/** A limb between two points. */
function bone(r3: Renderer3D, ax: number, ay: number, az: number, bx: number, by: number, bz: number, radius: number, color: Color) {
  const [dx, dy, dz] = [bx - ax, by - ay, bz - az];
  const long = Math.hypot(dx, dy, dz);
  if (long < 1e-3) return;
  r3.push();
  r3.translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  r3.rotateY(Math.atan2(dx, dz));
  r3.rotateX(Math.acos(Math.max(-1, Math.min(1, dy / long))));
  r3.cylinder(0, 0, 0, radius, long, color);
  r3.pop();
}

function plankway(r3: Renderer3D, { left, right, from, to }: Ledge, lean = 0) {
  const [y0, y1] = [Y(from - lean), Y(to + lean)];
  const wide = right - left;
  r3.push();
  r3.translate(X((left + right) / 2), (y0 + y1) / 2, 0);
  r3.rotateZ(Math.atan2(y1 - y0, wide));
  const long = Math.hypot(wide, y1 - y0);
  r3.material('wood', left * 7 + from);
  // Boards side by side, then a beam in front with a pale edge: the line where one stands.
  for (let i = 0; i < 3; i++) r3.box(0, -0.07 - (i % 2) * 0.012, -0.85 + i * 0.56, long - (i % 2) * 0.1, 0.12, 0.53, PLANKS[(i + left) % 3]);
  r3.box(0, -0.17, 0.58, long, 0.24, 0.14, PLANKS[0]);
  r3.glow(0.1);
  r3.box(0, -0.018, 0.6, long, 0.05, 0.16, INK.ledgeEdge, 0);
  r3.glow(0);
  r3.material('rubber');
  for (let x = -long / 2 + 0.35; x < long / 2; x += 1.9) r3.box(x, -0.16, 0.66, 0.1, 0.3, 0.06, INK.rope);
  r3.pop();
}

function ladderway(r3: Renderer3D, x: number, top: number, bottom: number) {
  r3.material('wood', x);
  for (const side of [-0.32, 0.32]) r3.box(X(x) + side, (Y(top) + Y(bottom)) / 2 + 0.2, 0.82, 0.09, bottom - top + 0.4, 0.1, INK.ladder);
  for (let y = top + 0.25; y < bottom; y += 0.45) r3.box(X(x), Y(y), 0.82, 0.62, 0.075, 0.075, INK.ladder);
}

/** Middle and radius of the tower, then where its axis is behind the ledges. */
const girth = (place: Place) => { const [middle, radius, back] = tableGirth(place); return [X(middle), radius, back] as const; };
/** Middles of its windows: heights, and turns round it. */
const WINDOWS = [2.4, 6.4, 10.4, 14.4, 18.4].flatMap((y) => [-0.5, 0, 0.5].map((turn) => [y + (turn === 0 ? 0.3 : 0), turn] as const));

function tower(r3: Renderer3D, place: Place) {
  const { id } = place.screen;
  const [centre, radius, back] = girth(place);
  const wall = lathe([[radius + 0.5, -6], [radius + 0.12, 0], [radius - 0.18, ROWS + 7]], 40);
  r3.material('matte');
  r3.mesh(wall, centre, 0, back, WALL);
  // One broad band of faded red, then what years of sea have drawn on the plaster.
  r3.mesh(lathe([[radius + 0.08, 0], [radius + 0.005, 6.6]], 40), centre, 8, back, BAND);
  for (let i = 0; i < 90; i++) {
    const [turn, y, high] = [((i * 0.618) % 1) * 2.4 - 1.2, ((i * 7.3) % 23) + 0.5, 0.7 + ((i * 1.7) % 2.6)];
    r3.push();
    r3.translate(centre, y, back);
    r3.rotateY(turn);
    r3.box(0, 0, radius + 0.1 - y * 0.0111, 0.04 + (i % 5) * 0.035, high, 0.02, y > 7 && y < 15.5 ? (i % 3 ? RUST : BAND) : i % 3 ? DAMP : SALT, 0);
    r3.pop();
  }
  // The gallery at the top, seen from below.
  if (id !== 'stair' && id !== 'lantern') {
    r3.material('stone', 6);
    r3.mesh(lathe([[radius - 0.2, 0], [radius + 1.1, 0.9], [radius + 1.1, 1.2], [0, 1.2]], 40), centre, 22.6, back, SALT);
    r3.material('steel');
    for (let i = -6; i <= 6; i++) {
      const [sin, cos] = [Math.sin(i * 0.22), Math.cos(i * 0.22)];
      r3.box(centre + sin * (radius + 0.95), 24.4, back + cos * (radius + 0.95), 0.07, 1.3, 0.07, INK.iron, 0);
      r3.push();
      r3.translate(centre, 23, back);
      r3.rotateY(i * 0.22);
      r3.box(0, 0, radius + 0.55, 0.16, 0.5, 0.9, WET, 0.05);
      r3.pop();
    }
    for (const high of [24.5, 25.05]) r3.mesh(lathe([[radius + 0.92, 0], [radius + 0.98, 0], [radius + 0.98, 0.06], [radius + 0.92, 0.06]], 40), centre, high, back, INK.iron);
  }
  // Windows, deep in the wall: the arms come through some of them.
  for (const [y, turn] of WINDOWS) {
    r3.push();
    r3.translate(centre, y, back);
    r3.rotateY(turn);
    r3.material('stone', y);
    r3.box(0, 0.1, radius + 0.06, 1.3, 2, 0.3, WET, 0.08);
    r3.material('ceramic');
    r3.box(0, 0.1, radius + 0.16, 0.9, 1.6, 0.2, WINDOW, 0.05);
    r3.box(0, 0.1, radius + 0.27, 0.07, 1.6, 0.04, WET);
    r3.box(0, 0.1, radius + 0.27, 0.9, 0.07, 0.04, WET);
    r3.pop();
  }
  // The rocks at its foot.
  const { rock } = meshOf();
  r3.material('stone', 9);
  for (const [x, z, size] of [[-8, -6, 3], [8.5, -7, 3.6], [-11, -9, 2.4], [12, -4, 2], [-5, -3, 1.4], [6, -2.4, 1.2]]) {
    r3.push();
    r3.translate(x, -1.6, z);
    r3.scale(size, size * 0.7, size);
    r3.mesh(rock, 0, 0, 0, WET);
    r3.pop();
  }
}

/** The arms at rest, round the tower: from the first picture, it is held. */
function sleepers(r3: Renderer3D, place: Place) {
  const [centre, radius, back] = girth(place);
  r3.material('rubber');
  for (const [low, high, side, thick] of [[-1, 7, 1, 0.62], [5, 14, -1, 0.55], [11, 21, 1, 0.48]]) {
    const line: Vec3[] = [];
    const sizes: number[] = [];
    for (let i = 0; i <= 44; i++) {
      const t = i / 44;
      const turn = side * (-1.7 + 3.1 * t);
      line.push([centre + Math.sin(turn) * (radius + 0.35), low + (high - low) * t, back + Math.cos(turn) * (radius + 0.35) - 0.1]);
      sizes.push(thick * (1 - 0.82 * t) * (1 + 0.06 * Math.sin(t * 31)));
      // Its suckers, on the side of the wall and under it.
      if (i % 2) ball(r3, centre + Math.sin(turn) * (radius + 0.5 + sizes[i] * 0.5), low + (high - low) * t - sizes[i] * 0.72, back + Math.cos(turn) * (radius + 0.5 + sizes[i] * 0.5), sizes[i] * 0.22, SHUT);
    }
    r3.mesh(tube(line, sizes, 10), 0, 0, 0, ASLEEP);
  }
}

/** The windows of a storey, once its lamp burns: it is lived in again. */
function litWindows(r3: Renderer3D, place: Place, row: number) {
  const [centre, radius, back] = girth(place);
  for (const [y, turn] of WINDOWS) {
    if (Math.abs(y - Y(row + 1) - 1.4) > 2) continue;
    r3.push();
    r3.translate(centre, y, back);
    r3.rotateY(turn);
    r3.glow(1);
    for (const side of [-0.225, 0.225]) for (const high of [-0.31, 0.51]) r3.box(side, high, radius + 0.27, 0.37, 0.72, 0.03, INK.flame, 0);
    r3.glow(0);
    r3.pop();
    r3.halo(centre + Math.sin(turn) * radius, y, back + Math.cos(turn) * radius + 0.5, 4.4, WARM);
  }
}

function crane(r3: Renderer3D) {
  r3.material('wood', 5);
  for (const x of [5.3, 7.2]) r3.box(x, 9, -1.7, 0.28, 24, 0.28, INK.iron);
  for (let y = -1; y < 20; y += 2) for (const side of [-1, 1]) bone(r3, 6.25 - side * 0.95, y, -1.7, 6.25 + side * 0.95, y + 2, -1.7, 0.06, INK.iron);
  r3.box(1.2, 20.6, -0.9, 13.4, 0.34, 0.34, INK.iron);
  r3.box(1.2, 21.6, -0.9, 13.4, 0.2, 0.2, INK.iron);
}

/** The colours of its back, from place to place. */
const BACK: Color[] = Array.from({ length: 16 }, (_, i) => 0.72 + 0.1 * Math.cos((i * Math.PI) / 8)).map((k) => [INK.arm[0] * k, INK.arm[1] * k * 0.72, INK.arm[2] * k * 0.95, 1]);
/**
 * One of the eight, awake: short tubes one in the other that make one wet skin, a paler belly on the inside of its bends, and two rows of suckers there.
 */
function drawArm(r3: Renderer3D, reach: Float32Array) {
  const { bead, knuckle, skin, cup } = meshOf();
  const fine = r3.level === 'plain' || r3.level === 'low' ? 1 : 2;
  const at = (k: number, i: number) => {
    const [low, share] = [Math.min(JOINTS - 2, Math.floor(i)), i - Math.min(JOINTS - 2, Math.floor(i))];
    return reach[low * 4 + k] * (1 - share) + reach[low * 4 + 4 + k] * share;
  };
  r3.push();
  r3.material('enamel');
  // Awake, it shines by itself, most at its tip: what can strike is never dark.
  r3.glow(0.16);
  let [wasX, wasY, wasZ] = [0, 0, 0];
  for (let n = 0; n <= (JOINTS - 1) * fine; n++) {
    const i = n / fine;
    const [x, y, z, radius] = [X(at(0, i)), Y(at(1, i)), at(2, i), at(3, i)];
    const [a, b] = [Math.max(0, i - 1), Math.min(JOINTS - 1, i + 1)];
    let [tx, ty, tz] = [at(0, b) - at(0, a), at(1, a) - at(1, b), at(2, b) - at(2, a)];
    const long = Math.hypot(tx, ty, tz) || 1;
    [tx, ty, tz] = [tx / long, ty / long, tz / long];
    // The inside of the bend; where it is straight, below and to the eye.
    let [nx, ny, nz] = [(X(at(0, a)) + X(at(0, b)) - 2 * x) * 5, (Y(at(1, a)) + Y(at(1, b)) - 2 * y) * 5 - 0.6, 0.75];
    // Little by little along the arm: the belly does not jump from side to side.
    const bend = Math.hypot(nx, ny, nz) || 1;
    if (n) [nx, ny, nz] = [wasX + (nx / bend - wasX) * 0.2, wasY + (ny / bend - wasY) * 0.2, wasZ + (nz / bend - wasZ) * 0.2];
    const along = nx * tx + ny * ty + nz * tz;
    [nx, ny, nz] = [nx - along * tx, ny - along * ty, nz - along * tz];
    const size = Math.hypot(nx, ny, nz) || 1;
    [nx, ny, nz] = [nx / size, ny / size, nz / size];
    [wasX, wasY, wasZ] = [nx, ny, nz];
    r3.push();
    r3.translate(x, y, z);
    const last = n === (JOINTS - 1) * fine;
    if (last || n === 0) {
      r3.scale(radius);
      r3.mesh(bead, 0, 0, 0, BACK[0]);
    } else {
      const part = (long / (b - a) / fine) * (fine > 1 ? 1.1 : 1.5);
      const [yaw, tilt] = [Math.atan2(tx, tz), Math.acos(Math.max(-1, Math.min(1, ty)))];
      for (const belly of [false, true]) {
        r3.push();
        if (belly) r3.translate(nx * radius * 0.2, ny * radius * 0.2, nz * radius * 0.2);
        r3.rotateY(yaw);
        r3.rotateX(tilt);
        r3.scale(belly ? radius * 0.88 : radius, part, belly ? radius * 0.88 : radius);
        const tone = belly ? BELLY : BACK[Math.round(i * 2) % 16];
        r3.mesh(skin, 0, 0, 0, tone);
        // A ball in each joint: the skin does not open where the arm bends.
        if (fine > 1) {
          r3.scale(0.995, (belly ? radius * 0.88 : radius) / part, 0.995);
          r3.mesh(knuckle, 0, 0, 0, tone);
        }
        r3.pop();
      }
    }
    r3.pop();
    if (n % fine || i < 4) continue;
    // Across the arm: two rows, one step apart.
    const side = i % 2 ? 0.42 : -0.42;
    const [cx, cy, cz] = [ty * nz - tz * ny, tz * nx - tx * nz, tx * ny - ty * nx];
    const [ox, oy, oz] = [nx * 0.92 + cx * side, ny * 0.92 + cy * side, nz * 0.92 + cz * side];
    r3.push();
    r3.translate(x + ox * radius, y + oy * radius, z + oz * radius);
    r3.rotateY(Math.atan2(ox, oz));
    r3.rotateX(Math.acos(Math.max(-1, Math.min(1, oy / Math.hypot(ox, oy, oz)))));
    r3.scale(radius * 0.44);
    r3.mesh(cup, 0, 0, 0, INK.armPale);
    r3.pop();
  }
  r3.pop();
}
const BELLY: Color = [INK.arm[0] * 0.98, INK.arm[1] * 1.25, INK.arm[2] * 1.12, 1];

function drawKeeper(r3: Renderer3D, { keeper }: World, time: number) {
  const { x, y, face, stance, way, safe, stun } = keeper;
  // After a blow it blinks, half bright at the lowest: never out of sight.
  const dim = !r3.reducedMotion && blinks(safe, time);
  const [oilskin, boots, skin] = dim ? DIMMED : BRIGHT;
  const { coat, hat } = meshOf();
  const climbs = stance === 'ladder' || stance === 'rope';
  const swing = stance === 'ground' ? Math.sin(way * 4.2) : stance === 'air' ? 0.9 : 0;
  const pull = climbs ? Math.sin(way * 5) * 0.16 : 0;
  r3.shadow(X(x), Y(y) + 0.02, 0.2, 0.8, 0.6);
  r3.push();
  r3.translate(X(x), Y(y), climbs ? 1.15 : 0.15);
  r3.rotateY(climbs ? Math.PI : face * 1.05);
  r3.scale(LARGE);
  if (stun > 0) r3.scale(1.1, 0.78, 1.1);
  r3.rotateX(stance === 'ground' ? Math.min(0.14, Math.abs(keeper.vx) * 0.03) : 0);
  r3.material('rubber');
  for (const side of [-1, 1]) {
    r3.push();
    r3.translate(side * 0.14, 0.5 + side * pull, 0);
    r3.rotateX(-side * swing * 0.75);
    r3.cylinder(0, -0.2, 0, 0.1, 0.36, boots);
    r3.box(0, -0.42, 0.06, 0.22, 0.17, 0.36, boots, 0.06);
    r3.pop();
  }
  r3.material('enamel');
  // Its own light: it is found at first glance, even in the dark.
  r3.glow(dim ? 0 : 0.3);
  r3.mesh(coat, 0, 0.36, 0, oilskin);
  for (const side of [-1, 1]) {
    const lift = climbs ? 2.5 + side * pull * 2 : side < 0 ? 1.15 : swing * side * 0.7;
    r3.push();
    r3.translate(side * 0.22, 0.9, 0);
    r3.rotateX(-lift);
    r3.rotateZ(side * 0.18);
    r3.cylinder(0, -0.18, 0, 0.085, 0.38, oilskin);
    r3.sphere(0, -0.4, 0, 0.09, skin);
    r3.pop();
  }
  r3.material('skin');
  r3.sphere(0, 1.16, 0.02, 0.235, skin);
  r3.sphere(0, 1.13, 0.25, 0.05, skin);
  for (const side of [-1, 1]) r3.sphere(side * 0.09, 1.2, 0.215, 0.035, DARK);
  r3.material('enamel');
  r3.push();
  r3.translate(0, 1.27, 0);
  r3.rotateX(-0.12);
  r3.mesh(hat, 0, 0, 0, oilskin);
  r3.pop();
  r3.glow(0);
  // The lantern, held out in front.
  r3.push();
  r3.translate(-0.2, 0.62, 0.52);
  r3.scale(1.4);
  r3.material('brass');
  r3.cylinder(0, 0.2, 0, 0.13, 0.05, INK.ledge);
  r3.cylinder(0, -0.17, 0, 0.14, 0.06, INK.ledge);
  r3.cone(0, 0.27, 0, 0.12, 0.12, INK.ledge);
  for (const side of [-1, 1]) r3.box(side * 0.11, 0, 0, 0.025, 0.34, 0.025, INK.ledge);
  if (keeper.flame) flame(r3, 0, -0.13, 0, 0.8, time);
  r3.pop();
  r3.pop();
}

const BRIGHT = [INK.oilskin, INK.boots, INK.skin] as const;
const DIMMED = [shade(INK.oilskin), shade(INK.boots), shade(INK.skin)] as const;

function flame(r3: Renderer3D, x: number, y: number, z: number, size: number, time: number) {
  const { drop } = meshOf();
  const beat = r3.reducedMotion ? 1 : 1 + 0.12 * Math.sin(time * 13) + 0.06 * Math.sin(time * 29);
  r3.push();
  r3.translate(x, y, z);
  r3.scale(size, size * beat, size);
  r3.glow(1.6);
  r3.mesh(drop, 0, 0, 0, INK.flame);
  r3.glow(0);
  r3.pop();
}
const SURF = withAlpha(INK.foam, 0.6);
const HALO = withAlpha(INK.flame, 0.42);
const WARM = withAlpha(INK.flame, 0.2);
const FLOAT_LIGHT = withAlpha(INK.float, 0.3);
const RAIN = withAlpha(INK.rain, 0.42);
const SIGN_LIGHT = withAlpha(INK.sign, 0.5);

/** The distance of the eye is in the projection: the still picture of fluid.ts is refused with an ordinary perspective, whose last number is 0. */
const cameraAt = (width: number, height: number, distance: number): CameraRig => createRig({}, { x: 0, y: 0, width, height }, 0, PITCH, (projection) => {
  perspective(projection, FOV, width / height, 4, 300);
  for (let row = 0; row < 4; row++) projection[12 + row] -= distance * projection[8 + row];
  return 0;
});

export function createScene(): Scene {
  let camera!: CameraRig;
  /** Further away, for the last picture. */
  let out!: CameraRig;
  const reach = createReach();
  const [near, far]: [Lamp, Lamp] = [{ at: [0, 0, 3], color: [2.6, 1.5, 0.6], reach: 2.4 }, { at: [0, 0, 2], color: [2.4, 1.4, 0.6], reach: 3.6 }];
  const look: SceneLook = { mood: NIGHT, whole: true, lamps: [near, far], stage: { min: [-14, -2, -5], max: [14, 24, 8] }, shadows: 0 };
  const lightAt = (lamp: Lamp, x: number, y: number, z: number, strength: number) => {
    const [at, color] = [lamp.at as [number, number, number], lamp.color as [number, number, number]];
    at[0] = x; at[1] = y; at[2] = z;
    color[0] = 2.6 * strength; color[1] = 1.45 * strength; color[2] = 0.55 * strength;
  };

  return {
    fit({ width, height, unit }) {
      const distance = height / unit / 2 / Math.tan(FOV / 2);
      camera = cameraAt(width, height, distance);
      out = cameraAt(width, height, distance * (width > height ? 1.32 : 1));
    },
    draw(r3, world, { height, unit, from }) {
      if (isAfar(world)) return drawAfar(r3, out, world.done - AFAR);
      const { place, keeper, arms, lit, oil, clock } = world;
      const time = r3.reducedMotion ? 0 : clock;
      const { id } = place.screen;
      camera.moveTo(0, Y(from + height / unit / 2), 0);
      look.set = `${id}-${r3.level}`;
      // Where the scenery is a picture, a light that walks would have it painted again at each step: there the keeper has its glow and its halo.
      if (r3.keeps) lightAt(near, X(place.first.column + 0.5), Y(place.first.row), 0.5, 1);
      else lightAt(near, X(keeper.x) + keeper.face * 0.5, Y(keeper.y) + 0.9, 1.6, keeper.flame ? 1 : 0.3);
      // The other light is that of the lamp nearest to the keeper.
      let best = place.first;
      place.lamps.forEach((lamp, i) => { if (lit[i] && Math.abs(lamp.row + 1 - keeper.y) < Math.abs(best.row + 1 - keeper.y)) best = lamp; });
      lightAt(far, X(best.column + 0.5), Y(best.row), 0.5, 1.35);
      r3.begin(camera, look);

      r3.still('tower', bake, (r) => { tower(r, place); sleepers(r, place); if (id === 'crane') crane(r); });
      r3.still('ways', bake, (r) => {
        for (const ledge of place.ledges) if (!ledge.tilts) plankway(r, ledge);
        for (const { x, top, bottom } of place.ladders) ladderway(r, x, top, bottom);
        if (id === 'scaffold') for (const x of [0.35, 5.6, 10.4, 15.65]) {
          r.material('wood', x);
          r.cylinder(X(x), 9.5, -1.02, 0.11, 23, INK.ladder);
        }
      });
      for (const ledge of place.ledges) if (ledge.tilts) plankway(r3, ledge, leanOf(arms.states, ledge.row));

      const lantern = (r3: Renderer3D, column: number, row: number, burns: boolean) => {
        const [x, y] = [X(column + 0.5), Y(row + 1)];
        r3.push();
        r3.translate(x, y, -0.45);
        r3.material('steel');
        r3.cylinder(0, 0.32, 0, 0.06, 0.64, INK.iron);
        r3.cylinder(0, 0.68, 0, 0.32, 0.09, INK.iron);
        for (const turn of [0.6, 2.2, 3.8, 5.4]) r3.box(Math.cos(turn) * 0.27, 1.02, Math.sin(turn) * 0.27, 0.05, 0.64, 0.05, INK.iron);
        r3.cylinder(0, 1.36, 0, 0.36, 0.07, INK.iron);
        r3.cone(0, 1.53, 0, 0.33, 0.3, INK.iron);
        r3.pop();
        if (!burns) return;
        r3.halo(x, y + 1, 0, 3.4, HALO);
        r3.halo(x, y + 1.2, -1, 11, WARM);
      };
      // What stays as it is until another lamp burns, and the sea to the horizon: painted once where the device keeps a picture.
      r3.under(id + lit.join(), (r) => {
        lantern(r, place.first.column, place.first.row, true);
        place.lamps.forEach(({ column, row }, i) => {
          lantern(r, column, row, lit[i]);
          if (lit[i]) litWindows(r, place, row);
        });
        r.push();
        r.material('water', 1);
        r.box(0, Y(SEA) - 1.5, -58, 260, 3, 124, INK.sea, 0);
        r.pop();
      });
      [place.first, ...place.lamps].forEach(({ column, row }, i) => { if (!i || lit[i - 1]) flame(r3, X(column + 0.5), Y(row + 1) + 0.74, -0.45, 1.7, time + column); });

      const { glass } = meshOf();
      place.oil.forEach(({ column, row }, i) => {
        if (!oil[i]) return;
        const y = Y(row + 0.55) + 0.06 * Math.sin(time * 2 + i);
        r3.push();
        r3.translate(X(column + 0.5), y, 0.15);
        r3.rotateY(time);
        r3.material('ceramic');
        r3.glow(0.4);
        r3.mesh(glass, 0, 0, 0, INK.lampLight);
        r3.cylinder(0, 0.24, 0, 0.06, 0.14, INK.ledge);
        r3.pop();
      });

      for (const float of world.state.things) {
        const high = float.y + FLOAT_RADIUS;
        r3.halo(X(float.x), high, 0.2, 2, FLOAT_LIGHT);
        r3.push();
        r3.translate(X(float.x), high, 0.15);
        r3.rotateZ(-float.x / FLOAT_RADIUS);
        r3.material('ceramic');
        r3.glow(0.35);
        r3.sphere(0, 0, 0, FLOAT_RADIUS, INK.float);
        r3.glow(0);
        r3.material('cloth');
        for (const turn of [0, Math.PI / 2]) {
          r3.push();
          r3.rotateZ(turn);
          r3.box(0, 0, FLOAT_RADIUS * 0.7, FLOAT_RADIUS * 1.7, 0.05, FLOAT_RADIUS * 0.7, DARK, 0.02);
          r3.pop();
        }
        r3.pop();
      }

      drawMoving(r3, world, time);
      for (const state of arms.states) {
        if (reachOf(reach, place, state, time)) drawArm(r3, reach);
        if (state.phase === 'sign') omen(r3, place, state, clock);
      }
      if (id === 'lantern') {
        r3.still('lens', bake, great);
        beamOf(world, (ax, ay, bx, by) => {
          bone(r3, X(ax), Y(ay), -0.3, X(bx), Y(by), -0.3, 0.3, BEAM);
          bone(r3, X(ax), Y(ay), -0.3, X(bx), Y(by), -0.3, 0.1, BEAM);
        });
        for (const { column, row } of place.lamps) {
          r3.push();
          r3.translate(X(column + 0.5), Y(row), -0.2);
          r3.rotateZ(column < 8 ? -0.6 : 0.6);
          r3.material('steel');
          r3.box(0, 0, 0, 1.1, 0.1, 0.8, INK.foam);
          r3.pop();
        }
        if (world.done >= 0) r3.halo(0, 19.6, 0, 26 * Math.min(1, world.done * 1.5), HALO);
        eye(r3, X(keeper.x), Y(keeper.y), time, world.done);
      }
      drawKeeper(r3, world, time);
      if (keeper.flame) r3.halo(X(keeper.x) + keeper.face * 0.62, Y(keeper.y) + 0.75, 1, 3.2, HALO);

      // It breaks on the foot of the tower.
      const [centre, radius, back] = girth(place);
      r3.material('water', 2);
      for (let i = 0; i < 34; i++) {
        // Flat patches that swell and sink, and a few drops thrown up.
        const [turn, beat] = [-1.35 + i * 0.082, Math.sin(time * 1.5 + (i % 7) * 1.9)];
        const out = radius + 0.3 + (i % 3) * 0.35 + beat * 0.15;
        r3.push();
        r3.translate(centre + Math.sin(turn) * out, Y(SEA) + 0.02 + 0.05 * beat, back + Math.cos(turn) * out);
        r3.rotateY(turn);
        r3.scale((0.5 + 0.22 * beat) * (0.6 + ((i * 0.618) % 1) * 0.9), 0.05 + 0.03 * beat, 0.09 + 0.05 * (i % 3));
        r3.mesh(meshOf().bead, 0, 0, 0, SURF);
        r3.pop();
        if (beat > 0.6 && i % 2) ball(r3, centre + Math.sin(turn) * out, Y(SEA) + (beat - 0.6) * 3, back + Math.cos(turn) * out, 0.07, INK.foam);
      }
      r3.push();
      r3.material('water', 1);
      for (let i = 0; i < 26; i++) {
        const [x, z] = [((i * 37) % 46) - 23, 1.6 - (i % 5) * 2.1];
        r3.box(x + Math.sin(time * 0.9 + i) * 0.5, Y(SEA) + 0.02 + 0.09 * Math.sin(time * 2 + i * 1.7), z, 2.4 + (i % 3), 0.07, 0.16, i % 3 ? INK.sea : INK.foam, 0.03);
      }
      r3.pop();
      if (!r3.reducedMotion) {
        // In sheets, that the wind leans and pushes across.
        const lean = 0.09 + gustOf(world) * -0.22;
        r3.push();
        r3.rotateZ(lean);
        for (let i = 0, count = r3.level === 'plain' ? 24 : 110; i < count; i++) {
          const sheet = Math.floor(i / 11);
          const x = ((sheet * 6.7 + (i % 11) * 0.43 + clock * 1.6) % 38) - 19;
          r3.box(x, Y(-6) - ((i * 5.17 + clock * (17 + (sheet % 3) * 4)) % 31), (sheet % 4) * 1.5, 0.02, 0.6 + (i % 4) * 0.25, 0.02, RAIN, 0);
        }
        r3.pop();
        lightning(r3, clock);
        // Drops shaken off the plank by a step.
        if (keeper.stance === 'ground' && Math.abs(keeper.vx) > 1) for (let i = 0; i < 4; i++) { const fall = (clock * 1.9 + i * 0.27) % 1; ball(r3, X(keeper.x) - keeper.face * i * 0.35, Y(keeper.y) - 0.3 - fall * fall * 2.4, 0.6, 0.045, INK.foam); }
      }
    },
  };
}

const [BOLT, SHEET]: Color[] = [INK.flash, withAlpha(INK.flash, 0.3)];
/** Far away, and one flash only in thirteen seconds: it lights the clouds, never the whole picture. */
function lightning(r3: Renderer3D, clock: number) {
  const [turn, t] = [Math.floor(clock / 13), clock % 13];
  if (t > 0.5) return;
  const x = [-9, 10, -11, 8][turn % 4];
  r3.halo(x, 17, -16, 26 * (1 - t), SHEET);
  if (t > 0.22) return;
  r3.push();
  r3.glow(1.6);
  for (let i = 0; i < 7; i++) {
    const at = (k: number) => x + Math.sin(k * 2.4 + turn) * 0.9;
    bone(r3, at(i), 23 - i * 2.7, -18, at(i + 1), 20.3 - i * 2.7, -18, 0.07 - i * 0.006, BOLT);
  }
  r3.pop();
}

const BEAM = withAlpha(INK.lampLight, 0.26);
/** The great lamp, at the very top of the last screen. */
function great(r3: Renderer3D) {
  r3.material('brass');
  r3.cylinder(0, 18.9, -0.6, 1.5, 0.24, INK.ledge);
  r3.cylinder(0, 20.6, -0.6, 1.5, 0.2, INK.ledge);
  for (let i = 0; i < 7; i++) r3.box(Math.cos(i * 0.9) * 1.35, 19.75, -0.6 + Math.sin(i * 0.9) * 1.35, 0.09, 1.6, 0.09, INK.ledge);
  r3.material('ceramic');
  for (let i = 0; i < 5; i++) r3.cylinder(0, 19.15 + i * 0.3, -0.6, 0.95 - Math.abs(i - 2) * 0.12, 0.2, INK.foam);
}

/** The octopus looks in through the great round window, and its eye follows the keeper; it closes when the lamp burns. */
function eye(r3: Renderer3D, x: number, y: number, time: number, done: number) {
  const [cx, cy, cz] = [0, 14.6, -1];
  const blink = time % 5.3 < 0.16 ? 0.12 : 1;
  const open = Math.max(0.06, done >= 0 ? blink * (1 - done * 1.4) : blink);
  const long = Math.hypot(x - cx, y - cy) || 1;
  const [lx, ly] = [((x - cx) / long) * 0.42, ((y - cy) / long) * 0.3];
  r3.push();
  r3.translate(cx, cy, cz);
  const { round, ring } = meshOf();
  const disc = (dx: number, dy: number, z: number, wide: number, high: number, deep: number, color: Color) => {
    r3.push();
    r3.translate(dx, dy, z);
    r3.scale(wide, high, deep);
    r3.mesh(round, 0, 0, 0, color);
    r3.pop();
  };
  r3.material('brass');
  r3.mesh(ring, 0, 0, 0.12, INK.ledge);
  r3.material('matte');
  disc(0, 0, 0, 2.05, 2.05, 0.1, DARK);
  r3.material('enamel');
  disc(0, 0, 0.1, 1.95, 1.95, 0.22, SKIN);
  r3.material('ceramic');
  r3.glow(0.3);
  disc(0, 0, 0.26, 1.42, 1.42 * open, 0.16, INK.sign);
  disc(lx, ly * open, 0.4, 0.95, 0.95 * open, 0.07, INK.lampLight);
  r3.glow(0);
  // A flat pupil, as they have, and the light of the lamps in it.
  if (open > 0.3) {
    r3.box(lx * 1.25, ly * 1.25, 0.5, 1.1, 0.36, 0.1, DARK, 0.05);
    r3.glow(0.8);
    disc(lx * 1.25 - 0.32, ly * 1.25 + 0.34, 0.5, 0.13, 0.13, 0.05, INK.foam);
    r3.glow(0);
  }
  r3.pop();
}

let shore: { tower: Mesh; hull: Mesh; sail: Mesh; head: Mesh; arm: Mesh } | null = null;
function drawAfar(r3: Renderer3D, camera: CameraRig, t: number) {
  const time = r3.reducedMotion ? 3 : t;
  shore ??= { tower: lathe([[0, 0], [2, 0], [1.75, 0.5], [1.15, 12], [1.7, 12.3], [1.7, 12.6], [0, 12.6]], 32), hull: lathe([[0, 0], [0.5, 0.1], [0.9, 0.7], [0, 0.7]], 12),
    sail: sheet((u, v) => [u * 1.05 * (1 - v), v * 2.2, Math.sin(u * 3) * (1 - v) * 0.3], 8, 8),
    head: lathe([[0, -0.5], [0.62, -0.4], [0.86, 0], [0.95, 0.5], [0.8, 1], [0.45, 1.35], [0, 1.45]], 24),
    arm: tube(Array.from({ length: 24 }, (_, i): Vec3 => [-i * 0.16, 0.16 * Math.sin(i * 0.45), 0.12 * Math.sin(i * 0.3)]), Array.from({ length: 24 }, (_, i) => 0.24 * (1 - i / 25)), 10) };
  const { tower, hull, sail, head, arm } = shore;
  camera.moveTo(0, 7.4, 0);
  r3.begin(camera, AWAY);
  r3.still('lighthouse', bake, (r) => {
    r.material('matte');
    r.mesh(tower, 0, 0, 0, [0.52, 0.5, 0.46, 1]);
    r.mesh(lathe([[1.505, 0], [1.36, 2.9]], 32), 0, 5.2, 0, BAND);
    r.material('stone', 5);
    for (const [x, z, size] of [[-2, 1, 2.2], [2.4, 0.4, 2.6], [0, 2.4, 1.7], [-3.6, -1, 1.6], [4.4, 1, 1.3]]) {
      r.push();
      r.translate(x, -0.4, z);
      r.scale(size, size * 0.6, size);
      r.mesh(meshOf().rock, 0, 0, 0, WET);
      r.pop();
    }
    r.material('brass');
    r.cone(0, 15.2, 0, 1.7, 1.5, INK.boots);
    for (let i = 0; i < 8; i++) r.box(Math.cos(i * 0.785) * 1.2, 13.5, Math.sin(i * 0.785) * 1.2, 0.1, 1.9, 0.1, INK.iron);
  });
  r3.glow(1.5);
  r3.cylinder(0, 13.5, 0, 0.75, 1.5, INK.lampLight);
  for (let i = 0; i < 4; i++) r3.box(0, 2.2 + i * 2.6, 1.84 - i * 0.13, 0.7, 1.1, 0.2, INK.flame);
  r3.glow(0);
  r3.halo(0, 13.5, 1, 16, HALO);
  for (let i = 0; i < 4; i++) r3.halo(0, 2.2 + i * 2.6, 2.2, 4.5, HALO);
  r3.push();
  r3.translate(0, 13.5, 0);
  r3.rotateY(0.35 + time * 0.35);
  for (const side of [-1, 1]) for (const wide of [0.5, 1.1]) bone(r3, 0, 0, 0, side * 34, -0.6, 0, wide, BEAM);
  r3.pop();
  r3.under('sea', (r) => {
    r.push();
    r.material('water', 1);
    r.box(0, -1.5, -58, 260, 3, 136, INK.sea, 0);
    r.pop();
  });
  // The boats come home by its light.
  for (const [x, z, side] of [[-6.4, -3, 1], [6.8, -8, -1], [-9, -17, 1]]) {
    r3.push();
    r3.translate(x + side * time * 0.35, 0.1 + 0.08 * Math.sin(time * 2 + x), z);
    r3.rotateZ(0.05 * Math.sin(time * 1.7 + x));
    r3.material('varnish');
    r3.scale(1.3, 0.8, 0.7);
    r3.mesh(hull, 0, 0, 0, INK.boots);
    r3.box(0, 1.7, 0, 0.09, 2.4, 0.09, INK.ledge);
    r3.material('sail');
    r3.push();
    r3.translate(-side * 0.06, 0.85, 0);
    r3.scale(-side, 0.9, 1);
    r3.mesh(sail, 0, 0, 0, INK.foam);
    r3.pop();
    r3.push();
    r3.translate(side * 0.1, 0.85, 0);
    r3.scale(side * 0.7, 0.75, 1);
    r3.mesh(sail, 0, 0, 0, INK.foam);
    r3.pop();
    r3.glow(1.2);
    r3.sphere(0, 2.95, 0, 0.13, INK.flame);
    r3.pop();
  }
  // It swims away, its arms behind it.
  const x = 1.5 + time * 0.45;
  r3.push();
  r3.translate(x, 0, 6);
  r3.material('enamel');
  r3.push();
  r3.rotateZ(-0.5);
  r3.mesh(head, 0, 0, 0, SKIN);
  r3.pop();
  for (const side of [0.05, 0.75]) {
    r3.sphere(side, 0.5, 0.72, 0.17, INK.sign);
    r3.box(side, 0.5, 0.88, 0.2, 0.06, 0.05, DARK, 0.02);
  }
  for (let i = 0; i < 6; i++) {
    r3.push();
    r3.translate(-0.4, -0.12, i * 0.3 - 0.7);
    r3.rotateY((i - 2.5) * 0.2);
    r3.rotateZ(0.1 * Math.sin(time * 2.4 + i * 1.7));
    r3.scale(0.8 + (i % 3) * 0.16, 1, 1);
    r3.mesh(arm, 0, 0, 0, SKIN);
    r3.pop();
  }
  r3.pop();
}

const box = new Float64Array(5);
const SWELL: Color = [0.2, 0.42, 0.5, 1];
const SPRAY = withAlpha(INK.foam, 0.34);
/** The lifts, the rope, the waves and the pennant of the wind. */
function drawMoving(r3: Renderer3D, { place: { level, waves, screen }, state: { steps }, crest, swell, wind, blowing }: World, time: number) {
  for (const mover of level.movers ?? []) {
    placeMover(mover, steps, box);
    const [x, y, w] = [X(box[0] + box[2] / 2), box[1] + box[3], box[2]];
    r3.push();
    r3.material('wood', w);
    for (const z of [-0.6, 0, 0.6]) r3.box(x, y - 0.08, z - 0.1, w, 0.14, 0.52, INK.ledge);
    r3.material('steel');
    r3.box(x, y - 0.2, 0.5, w, 0.12, 0.1, INK.iron);
    r3.glow(0.1);
    r3.box(x, y - 0.03, 0.52, w, 0.06, 0.1, INK.ledgeEdge, 0);
    r3.glow(0);
    r3.material('rubber');
    const top = mover.path![0][0] ? 20.4 : 24;
    for (const side of [-1, 1]) for (const z of [-0.7, 0.4]) bone(r3, x + side * (w / 2 - 0.12), y, z, x, y + 2, -0.2, 0.03, INK.rope);
    bone(r3, x, y + 2, -0.2, x, top, -0.2, 0.045, INK.rope);
    r3.pop();
  }
  for (const rope of level.ropes ?? []) {
    const [sin, cos] = wayOf(rope, steps);
    const at = (long: number) => [X(rope.x + sin * long), rope.y - cos * long] as const;
    const [a, b] = [at(0), at(rope.length)];
    r3.push();
    r3.material('rubber');
    bone(r3, a[0], a[1], 0.2, b[0], b[1], 0.2, 0.07, INK.rope);
    for (let long = 1; long <= rope.length; long += 1) { const [x, y] = at(long); ball(r3, x, y, 0.2, 0.13, INK.ledgeEdge); }
    r3.pop();
  }
  for (const [first, last] of waves) {
    const [x, w] = [X((first + last + 1) / 2), last - first + 0.8];
    r3.push();
    r3.material('water', first);
    if (swell > 0 && crest > SEA - 0.1) {
      // Its sign: the sea swells and boils there, and spray rises.
      const high = Math.min(1, swell) * 1.2;
      r3.push();
      r3.translate(x, Y(SEA), 0);
      r3.scale(w * 0.62, high, 0.9);
      r3.mesh(meshOf().round, 0, 0, 0, SWELL);
      r3.pop();
      for (let i = 0; i < 16; i++) {
        const [turn, out] = [i * 2.4, 0.25 + 0.7 * ((i * 0.618) % 1)];
        ball(r3, x + Math.cos(turn) * out * w * 0.6, Y(SEA) + high * Math.sqrt(1 - out * out * 0.9) + 0.06 * Math.sin(time * 12 + i), Math.sin(turn) * out * 0.8 + 0.2, 0.13 + (i % 3) * 0.05, INK.foam);
      }
      for (let i = 0; i < 9; i++) { const rise = (time * 0.9 + i * 0.29) % 1; ball(r3, x + (((i * 0.618) % 1) - 0.5) * w, Y(SEA) + high + rise * 3, 0.5, 0.1 * (1 - rise) + 0.03, INK.foam); }
    } else if (crest < SEA - 0.1) {
      const high = SEA - crest;
      r3.box(x, Y(SEA) + high / 2, 0, w, high, 1.2, SPRAY, 0.3);
      for (let i = 0; i < 9; i++) ball(r3, x + (i / 8 - 0.5) * w, Y(crest) + 0.12 * Math.sin(time * 9 + i * 2), 0.5 - (i % 3) * 0.5, 0.3 + (i % 2) * 0.1, INK.foam);
      for (let i = 0; i < 6; i++) r3.box(x + ((i * 0.37) % 1 - 0.5) * w * 0.9, Y(SEA) + ((time * 5 + i * 0.7) % 1) * high, 0.66, 0.09, 0.9, 0.05, INK.foam, 0.02);
    }
    r3.pop();
  }
  if (screen.gust > 0) {
    const out = blowing < 0 ? 0.15 : 1;
    const side = wind || 1;
    r3.push();
    r3.material('steel');
    r3.cylinder(0, 20.6, 0.2, 0.05, 2, INK.iron);
    r3.translate(0, 21.4, 0.2);
    r3.rotateZ(-side * (1 - out) * 1.4);
    r3.material('cloth');
    r3.rotateY(side > 0 ? 0 : Math.PI);
    if (wind) r3.rotateX(0.35 * Math.sin(time * 13));
    r3.mesh(meshOf().pennant, 0, 0, 0, INK.boots);
    r3.pop();
  }
}

/** The sign of an arm in the scene: what it is about to take is lined with light, and drops fall from it. */
function omen(r3: Renderer3D, place: Place, { arm: { kind, row, columns: [first, last] } }: ArmState, clock: number) {
  const beat = r3.reducedMotion ? 0.8 : 0.6 + 0.4 * Math.sin(clock * 14);
  const ladder = kind === 'wind' ? place.ladders.find((one) => one.column === first && one.row === row) : undefined;
  r3.push();
  r3.glow(0.8 + beat);
  if (ladder) for (const side of [-0.5, 0.5]) r3.box(X(ladder.x) + side, (Y(ladder.top) + Y(ladder.bottom)) / 2, 0.9, 0.08, ladder.bottom - ladder.top - 0.3, 0.08, INK.sign, 0);
  else for (let column = first; column <= last; column++) r3.box(X(column + 0.5), Y(floorUnder(place, row, column + 0.5)) + 0.06, 0.66, 0.6, 0.1, 0.12, INK.sign, 0);
  r3.glow(0);
  r3.pop();
  const [x, y] = ladder ? [ladder.x, (ladder.top + ladder.bottom) / 2] : [(first + last + 1) / 2, floorUnder(place, row, (first + last + 1) / 2) - 1.6];
  r3.halo(X(x), Y(y), 1, 4.2, SIGN_LIGHT);
  // The same mark as in the flat view.
  r3.push();
  r3.translate(X(x), Y(y), 1.3);
  r3.scale(1, 1, 0.2);
  r3.glow(0.7 + beat * 0.5);
  r3.cone(0, 0, 0, 0.62, 1.05, INK.sign);
  r3.glow(0);
  r3.box(0, -0.06, 0.62, 0.11, 0.36, 0.9, DARK, 0);
  r3.box(0, -0.36, 0.62, 0.12, 0.12, 0.9, DARK, 0);
  r3.pop();
  if (!r3.reducedMotion) for (let i = 0; i < 6; i++) {
    const fall = (clock * 1.7 + i * 0.37) % 1;
    ball(r3, X(first + ((i * 0.618) % 1) * (last - first + 1)), Y(row - 3 + fall * 2.8), 0.7, 0.06, INK.foam);
  }
}
