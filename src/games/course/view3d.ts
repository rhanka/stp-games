/** The race with real volumes, seen from behind the player. Metres and headings are those of the rules. */
import type { Renderer, Theme } from '../../gl/types';
import { type CameraRig, createPerspectiveCamera } from '../../gl3d/camera';
import { project } from '../../gl3d/picking';
import type { MutableVec3, Renderer3D, SceneLook } from '../../gl3d/types';
import type { Eye } from './eye';
import { FIELD_HEIGHT, type Layout, VIEW } from './layout';
import { type Palette, paletteOf, petals } from './palette';
import { EFFECT, type Kart, type Race } from './rules';
import type { Texts } from './texts';
import { clamp, type Decor, POSTS } from './track';
import { type Paint, was } from './paint';
import { drawCar } from './vehicles';
import { liftOf, PODIUM_X } from './view';

const DEGREES = Math.PI / 180;

/**
 * The camera of the race, then a calmer one, higher and further, for reduced motion: the ground passes more slowly. The first
 * one is as low as the scenery, and swings over it in a hairpin: what comes nearer than `clear` metres makes way. The other
 * one looks from above everything.
 */
const RIGS = {
  lively: { distance: 8.6, pitch: 23 * DEGREES, fov: 58 * DEGREES, lead: 2.6, height: 1, clear: 2.6 },
  calm: { distance: 14, pitch: 42 * DEGREES, fov: 50 * DEGREES, lead: 4, height: 0, clear: 0 },
} as const;
type Rig = (typeof RIGS)[keyof typeof RIGS];

/** Metres from the kart at which the scene ends, hidden by the fog. */
const FAR = 88;
const FOG = { near: 48, far: 84 };
/** Metres over which the scenery shrinks before the camera reaches it. */
const MAKE_WAY = 3;
const TILE = 10;
/** Share of the roadside scenery kept on wide stages. */
const DENSITY = { high: 0.5, medium: 0.35, low: 0.25, plain: 0.15 };
/** Heights of the podium. */
const STEPS = [3.1, 2.55, 2.1];

export interface View3D {
  fit(layout: Layout): void;
  /** `cheer` goes from 1 to 0 after a tap on the podium. */
  draw(r3: Renderer3D, lively: Eye, calm: Eye, cheer: number): void;
  /** Texts of the podium, over the scene. */
  drawOver(r: Renderer): void;
}

export function createView3D(race: Race, texts: Texts, paint: Paint = 'rouge'): View3D {
  const area = { x: 0, y: 0, width: VIEW.width, height: FIELD_HEIGHT };
  const rig = ({ distance, pitch, fov }: Rig) => createPerspectiveCamera(VIEW, { area, distance, pitch, fov, near: 1, far: 130 });
  const lively = rig(RIGS.lively);
  const calm = rig(RIGS.calm);
  const podiumCamera = (distance: number) => createPerspectiveCamera(VIEW, {
    area, distance, pitch: 13 * DEGREES, fov: 42 * DEGREES, target: [0, 2.5, 0], near: 1, far: 60,
  });
  let stand = podiumCamera(14);
  const paletteFor = paletteOf(race.track.scenery, race.karts[0].pilot, paint);
  let theme: Theme | null = null;
  let look: SceneLook;
  const point: MutableVec3 = [0, 0, 0];

  return {
    fit({ width, height, wide }) {
      area.width = width;
      area.height = wide ? height : FIELD_HEIGHT;
      // The chase rigs refresh their projection in aimCamera on every frame.
      stand = podiumCamera(wide ? 18 : 14);
    },
    draw(r3, livelyEye, calmEye, cheer) {
      const p = paletteFor(r3.theme);
      if (r3.theme !== theme) {
        theme = r3.theme;
        look = { background: p.sky, fog: FOG };
      }
      if (race.phase === 'podium' || race.phase === 'over') {
        r3.begin(stand, look);
        drawPodium(r3, p, race, cheer);
        return;
      }
      const eye = r3.reducedMotion ? calmEye : livelyEye;
      const camera = r3.reducedMotion ? calm : lively;
      const rules = r3.reducedMotion ? RIGS.calm : RIGS.lively;
      aimCamera(camera, eye, rules);
      r3.begin(camera, look);
      setSight(eye, rules, area);
      drawRace(r3, p, race, eye, rules);
    },
    drawOver(r) {
      if (race.phase !== 'podium' && race.phase !== 'over') return;
      const { theme } = r;
      if (area.width === VIEW.width) r.text(texts.podium, area.width / 2, 34, 19, theme.text, { weight: 'bold' });
      for (let place = 0; place < 3; place++) {
        project(stand, PODIUM_X[place] * 2.6, STEPS[place] - 0.55, 1.35, point);
        r.text(String(place + 1), point[0], point[1], 30, place === 0 ? theme.accentText : theme.text, { weight: 'bold' });
      }
    },
  };
}

function aimCamera(camera: CameraRig, eye: Eye, { pitch, lead, height }: Rig): void {
  camera.turnTo(eye.yaw, pitch);
  camera.moveTo(eye.x - Math.sin(eye.yaw) * lead, height, eye.z - Math.cos(eye.yaw) * lead);
}

/** What the camera of the frame sees of the ground. Written again on each frame. */
const sight = { x: 0, z: 0, sin: 0, cos: 1, /** Metres from the camera to the kart. */ back: 0, far: FAR, spread: 1, slope: 0 };

function setSight(eye: Eye, { distance, pitch, fov, lead }: Rig, area: typeof VIEW): void {
  sight.x = eye.x;
  sight.z = eye.z;
  sight.sin = Math.sin(eye.yaw);
  sight.cos = Math.cos(eye.yaw);
  sight.back = distance * Math.cos(pitch) - lead;
  // Even the high camera must see past the fog plane before geometry is culled.
  sight.far = area.width > VIEW.width ? Math.max(FAR, FOG.far / Math.cos(pitch)) : FAR;
  sight.spread = ((Math.tan(fov / 2) * area.width) / area.height) * 1.12;
  // The slope of the view brings a little more of the ground on the sides.
  sight.slope = distance * Math.sin(pitch) * 0.6;
}

/** Leaves out what lies behind the camera, outside its sides or in the fog. */
function seen(x: number, z: number, margin: number): boolean {
  const dx = x - sight.x;
  const dz = z - sight.z;
  const front = -dx * sight.sin - dz * sight.cos + sight.back;
  if (front < -margin || front > sight.far + sight.back + margin) return false;
  return Math.abs(dx * sight.cos - dz * sight.sin) < (front + sight.slope) * sight.spread + margin;
}

function drawRace(r3: Renderer3D, p: Palette, race: Race, eye: Eye, rig: Rig): void {
  const { track, karts, clock } = race;
  const still = r3.reducedMotion;
  const time = still ? 0 : clock;

  // Small tiles, because the fog is measured at the corners of each shape.
  // Cover the far corners even on a diagonal. Only tiles in the cone are submitted.
  const reach = Math.ceil(sight.far * (r3.width > VIEW.width ? Math.hypot(1, sight.spread) : 1) / TILE);
  const column = Math.floor(eye.x / TILE);
  const row = Math.floor(eye.z / TILE);
  for (let i = column - reach; i <= column + reach; i++) {
    for (let j = row - reach; j <= row + reach; j++) {
      const x = (i + 0.5) * TILE;
      const z = (j + 0.5) * TILE;
      if (seen(x, z, TILE * 0.75)) r3.box(x, -0.25, z, TILE, 0.5, TILE, p.ground[(((i + j) % 2) + 2) % 2]);
    }
  }

  const { half, count, spacing } = track;
  const length = spacing * 2;
  for (let i = 0; i < count; i += 2) {
    if (!seen(track.x[i], track.z[i], half + POSTS + 2)) continue;
    const bend = track.bend[i];
    r3.push();
    r3.translate(track.x[i], 0, track.z[i]);
    r3.rotateY(track.heading[i]);
    // Long enough to close the outside of the tightest bend. Every plank has the same height and colour, so they join.
    r3.box(0, 0.02, 0, half * 2, 0.06, length * 1.4, p.road);
    r3.box(0, 0.045, 0, half * 2 - 1, 0.02, 0.4, p.seam);
    const kerb = (i >> 1) % 2;
    for (let hand = -1; hand <= 1; hand += 2) {
      r3.box(hand * half, 0.06 + kerb * 0.01, 0, 0.6, 0.14, length * (1 + bend * hand * half) + 0.08, p.kerb[kerb]);
      if (i % 4 === 0) r3.box(hand * (half + POSTS), 0.4, 0, 0.26, 0.8, 0.26, p.post);
    }
    r3.pop();
  }
  if (seen(track.x[0], track.z[0], half + POSTS + 3)) drawStart(r3, p, race);

  const cameraX = eye.x + sight.sin * sight.back;
  const cameraZ = eye.z + sight.cos * sight.back;
  // A fixed subset along the track, independent of the moving camera. The shader fades by eye depth.
  const wide = r3.width > VIEW.width;
  const density = wide ? DENSITY[r3.level] : 1;
  for (let i = 0; i < track.decor.length; i++) {
    // Golden ratio spacing avoids picking every other object on the same side of the road.
    if (wide && (i * 0.618034) % 1 >= density) continue;
    const thing = track.decor[i];
    if (!seen(thing.x, thing.z, wide ? 5 : 2.5)) continue;
    const gap = Math.hypot(thing.x - cameraX, thing.z - cameraZ);
    const size = rig.clear === 0 ? thing.size : thing.size * clamp((gap - rig.clear) / MAKE_WAY, 0, 1);
    if (size === 0) continue;
    r3.shadow(thing.x, 0.01, thing.z, 3.2 * size, 3.2 * size);
    r3.push();
    r3.translate(thing.x, 0, thing.z);
    r3.rotateY(thing.turn);
    r3.scale(size);
    drawDecor(r3, p, race, thing.kind);
    r3.pop();
  }

  for (let i = 0; i < race.lanterns.length; i++) {
    const lantern = race.lanterns[i];
    if (lantern.dark > 0 || !seen(lantern.x, lantern.z, 1)) continue;
    const y = 1.15 + Math.sin(time * 2.4 + i) * 0.1;
    r3.shadow(lantern.x, 0.06, lantern.z, 0.9, 0.9);
    r3.cylinder(lantern.x, y, lantern.z, 0.46, 0.62, p.sun);
    r3.cylinder(lantern.x, y, lantern.z, 0.49, 0.08, p.hot);
    r3.cylinder(lantern.x, y + 0.36, lantern.z, 0.3, 0.12, p.woodDark);
    r3.cylinder(lantern.x, y - 0.36, lantern.z, 0.3, 0.12, p.woodDark);
    r3.box(lantern.x, y + 0.52, lantern.z, 0.07, 0.24, 0.07, p.woodDark);
    r3.sphere(lantern.x, y, lantern.z, 0.74, p.glow);
  }
  for (const spring of race.springs) {
    if (!seen(spring.x, spring.z, 1.5)) continue;
    r3.cylinder(spring.x, 0.2, spring.z, 1.15, 0.24, p.sea);
    r3.cylinder(spring.x, 0.23, spring.z, 0.9, 0.24, p.bright);
    r3.cylinder(spring.x, 0.25, spring.z, 0.4, 0.24, p.sea);
  }
  for (let i = 0; i < karts.length; i++) if (seen(karts[i].x, karts[i].z, 2.5)) drawRacer(r3, p, race, i);
}

/** Height of the middle of the banner: the camera passes under it, and the poles stand where nobody drives. */
const ARCH = 5.6;

function drawStart(r3: Renderer3D, p: Palette, race: Race): void {
  const { track } = race;
  const { half } = track;
  r3.push();
  r3.translate(track.x[0], 0, track.z[0]);
  r3.rotateY(track.heading[0]);
  const side = half / 4;
  const pole = half + POSTS + 1;
  for (let i = 0; i < 16; i++) {
    r3.box(-half + ((i % 8) + 0.5) * side, 0.06, i < 8 ? 0.4 : -0.4, side, 0.02, 0.8, (i + (i >> 3)) % 2 === 0 ? p.bright : p.ink);
  }
  for (let hand = -1; hand <= 1; hand += 2) {
    r3.cylinder(hand * pole, ARCH / 2 + 0.25, 0, 0.24, ARCH + 0.5, p.wood);
    r3.sphere(hand * pole, ARCH + 0.6, 0, 0.42, p.sun);
  }
  r3.box(0, ARCH, 0, pole * 2, 0.9, 0.2, p.bright);
  for (let i = 0; i < 24; i++) if ((i + (i >> 1)) % 2 === 0) r3.box((Math.floor(i / 2) - 5.5) * (pole / 6), ARCH + (i % 2 ? 0.2 : -0.2), 0, pole / 6, 0.4, 0.24, p.ink);
  r3.pop();
}

function drawRacer(r3: Renderer3D, p: Palette, race: Race, index: number): void {
  const kart = race.karts[index];
  const still = r3.reducedMotion;
  const lift = liftOf(kart, EFFECT.hop, EFFECT.kite, still);
  const sway = kart.dance > 0 && !still ? Math.sin(race.clock * 14) : 0;
  const spread = 2.1 - lift * 0.35;
  r3.shadow(kart.x, 0.07, kart.z, spread, spread);

  r3.push();
  r3.translate(kart.x, 0.05 + lift, kart.z);
  r3.rotateY(kart.heading - (kart.drift ? kart.drift.hand * 0.3 : 0) + sway * 0.28);
  drawKart(r3, p, kart, still ? 0 : kart.progress, kart.steer, kart.square > 0, kart.drift ? kart.drift.hand : kart.steer);

  const time = still ? 0 : race.clock;
  if (kart.drift) {
    const number = petals(kart.drift.charge);
    for (let i = 0; i < number; i++) {
      r3.push();
      r3.translate((i - (number - 1) / 2) * 0.7, 0.45 + (still ? 0 : Math.abs(Math.sin(time * 9 + i)) * 0.25), 1.7);
      r3.rotateX(-0.9);
      r3.box(0, 0, 0, 0.5, 0.07, 0.2, p.soft);
      r3.box(0, 0, 0, 0.2, 0.08, 0.5, p.soft);
      r3.box(0, 0.03, 0, 0.17, 0.09, 0.17, p.sun);
      r3.pop();
    }
  }
  if (kart.dash > 0 || kart.wind > 0) {
    for (let i = 0; i < 3; i++) {
      const t = still ? 0.4 : (time * 2.6 + i / 3) % 1;
      r3.box((i - 1) * 0.6, 0.4, 1.5 + t * 1.6, 0.34 * (1 - t) + 0.05, 0.34 * (1 - t) + 0.05, 0.5, p.bright);
    }
  }
  if (kart.wind > 0) {
    r3.box(0, 1.6, 0.85, 0.1, 2, 0.1, p.woodDark);
    r3.box(0, 1.95, 0.72, 1.7, 1, 0.08, p.bright, 0.04);
    r3.box(0, 1.95, 0.64, 0.4, 0.4, 0.06, p.pilots[kart.pilot].body);
  }
  if (kart.kite > 0) {
    r3.push();
    r3.translate(0, 2.9, -0.6);
    r3.box(0, -0.9, 0.3, 0.04, 1.6, 0.04, p.ink);
    r3.rotateX(-0.5);
    r3.rotateZ(Math.PI / 4);
    r3.box(0, 0, 0, 1.3, 1.3, 0.06, p.pilots[kart.pilot].body);
    r3.box(0, 0, 0, 0.6, 0.6, 0.09, p.bright);
    r3.pop();
  }
  if (kart.dance > 0) {
    for (let hand = -1; hand <= 1; hand += 2) {
      const y = 2.2 + (still ? 0 : Math.sin(time * 7 + hand) * 0.15);
      r3.sphere(hand * 0.75, y, 0, 0.15, p.ink);
      r3.box(hand * 0.75 + 0.12, y + 0.28, 0, 0.06, 0.56, 0.06, p.ink);
      r3.box(hand * 0.75 + 0.24, y + 0.52, 0, 0.28, 0.1, 0.06, p.ink);
    }
  }
  r3.pop();
}

/** Stands on the origin of the group and drives along -z. */
function drawKart(r3: Renderer3D, p: Palette, kart: Kart, travel: number, steer: number, square: boolean, look = steer): void {
  r3.push();
  r3.rotateY(Math.PI);
  if (square) r3.translate(0, Math.abs(Math.sin(travel * 6)) * 0.09, 0);
  drawCar(r3, was[kart.pilot], p.pilots[kart.pilot], travel, steer, square, true, look);
  r3.pop();
}

function drawDecor(r3: Renderer3D, p: Palette, race: Race, kind: Decor['kind']): void {
  const { scenery } = race.track;
  if (scenery === 'garden') {
    if (kind === 0) {
      // A carrot that comes out of the ground
      r3.cylinder(0, 0.5, 0, 0.72, 1, p.hot);
      r3.sphere(0, 1, 0, 0.72, p.hot);
      for (let i = 0; i < 5; i++) {
        r3.push();
        r3.translate(0, 1.6, 0);
        r3.rotateY(i * 1.257);
        r3.rotateZ(0.35);
        r3.cone(0, 0.9, 0, 0.24, 1.9, i % 2 ? p.leaf : p.leafLight);
        r3.pop();
      }
    } else if (kind === 1) {
      // A cabbage
      r3.sphere(0, 0.8, 0, 1, p.leafLight);
      for (let i = 0; i < 5; i++) {
        r3.push();
        r3.rotateY(i * 1.257);
        r3.translate(0, 0.55, 0.85);
        r3.rotateX(-0.35);
        r3.box(0, 0, 0, 1.3, 1.2, 0.2, i % 2 ? p.leaf : p.leafDark, 0.1);
        r3.pop();
      }
    } else if (kind === 2) {
      // A sunflower
      r3.cylinder(0, 1.6, 0, 0.13, 3.2, p.leaf);
      r3.box(0.45, 1.2, 0, 0.9, 0.08, 0.4, p.leaf, 0.04);
      r3.box(-0.45, 1.7, 0, 0.9, 0.08, 0.4, p.leaf, 0.04);
      r3.push();
      r3.translate(0, 3.3, 0);
      for (let i = 0; i < 4; i++) {
        r3.box(0, 0, 0, 0.42, 2.1, 0.12, p.sun, 0.05);
        r3.rotateZ(Math.PI / 4);
      }
      r3.sphere(0, 0, 0, 0.52, p.woodDark);
      r3.pop();
    } else {
      // A radish
      r3.sphere(0, 0.75, 0, 0.95, p.red);
      r3.cylinder(0, 0.1, 0, 0.6, 0.2, p.bright);
      for (let i = 0; i < 3; i++) {
        r3.push();
        r3.translate(0, 1.6, 0);
        r3.rotateY(i * 2.094);
        r3.rotateZ(0.5);
        r3.box(0, 0.7, 0, 0.5, 1.4, 0.12, p.leaf, 0.06);
        r3.pop();
      }
    }
  } else if (scenery === 'beach') {
    if (kind === 0) {
      // A parasol
      r3.cylinder(0, 1.3, 0, 0.09, 2.6, p.bright);
      r3.cone(0, 2.8, 0, 1.9, 0.9, p.hot);
      r3.cone(0, 3.06, 0, 1.2, 0.62, p.bright);
      r3.cone(0, 3.24, 0, 0.62, 0.36, p.hot);
      r3.box(0.7, 0.08, 0.5, 1, 0.08, 1.9, p.sea);
    } else if (kind === 1) {
      // A sand castle
      r3.box(0, 0.45, 0, 1.9, 0.9, 1.9, p.post);
      for (let i = 0; i < 4; i++) {
        const x = i % 2 ? 0.95 : -0.95;
        const z = i < 2 ? 0.95 : -0.95;
        r3.cylinder(x, 0.75, z, 0.42, 1.5, p.post);
        r3.cone(x, 1.8, z, 0.5, 0.6, p.wood);
      }
      r3.box(0, 1.6, 0, 0.06, 1.4, 0.06, p.woodDark);
      r3.box(0.3, 2.1, 0, 0.6, 0.36, 0.05, p.sea);
    } else if (kind === 2) {
      // A palm
      for (let i = 0; i < 4; i++) r3.cylinder(i * 0.12, 0.45 + i * 0.85, 0, 0.24 - i * 0.02, 0.95, i % 2 ? p.wood : p.woodDark);
      for (let i = 0; i < 6; i++) {
        r3.push();
        r3.translate(0.4, 3.6, 0);
        r3.rotateY(i * 1.047);
        r3.rotateX(0.35);
        r3.box(0, 0, 0.95, 0.5, 0.08, 1.9, i % 2 ? p.leaf : p.leafLight, 0.04);
        r3.pop();
      }
      r3.sphere(0.4, 3.35, 0.25, 0.22, p.woodDark);
    } else {
      // A boat that waits for the tide
      r3.box(0, 0.4, 0.2, 1.4, 0.7, 2.6, p.sea, 0.25);
      r3.box(0, 0.78, 0.2, 1.1, 0.08, 2.2, p.wood);
      r3.box(0, 1.8, 0, 0.1, 2.2, 0.1, p.woodDark);
      r3.box(0, 1.9, 0.55, 0.06, 1.4, 1, p.bright);
    }
  } else if (kind === 0 || kind === 1) {
    // Firs, with or without snow
    r3.cylinder(0, 0.4, 0, 0.24, 0.8, p.woodDark);
    r3.cone(0, 1.5, 0, 1.45, 1.8, p.leafDark);
    r3.cone(0, 2.5, 0, 1.1, 1.6, p.leaf);
    r3.cone(0, 3.4, 0, 0.72, 1.4, kind === 0 ? p.leaf : p.snow);
  } else if (kind === 2) {
    // Boulders under the snow
    r3.box(0, 0.5, 0, 1.9, 1.1, 1.5, p.stone, 0.3);
    r3.box(0.1, 1, 0.05, 1.5, 0.3, 1.2, p.snow, 0.14);
    r3.box(1, 0.3, 0.6, 0.9, 0.7, 0.8, p.stone, 0.22);
  } else {
    // A snow figure
    r3.sphere(0, 0.7, 0, 0.85, p.snow);
    r3.sphere(0, 1.75, 0, 0.58, p.snow);
    r3.cylinder(0, 2.2, 0, 0.6, 0.08, p.ink);
    r3.cylinder(0, 2.45, 0, 0.36, 0.5, p.ink);
    r3.push();
    r3.translate(0, 1.75, -0.7);
    r3.rotateX(-Math.PI / 2);
    r3.cone(0, 0, 0, 0.1, 0.45, p.hot);
    r3.pop();
    r3.box(0, 1.32, 0, 0.95, 0.18, 0.95, p.red, 0.08);
  }
}

function drawPodium(r3: Renderer3D, p: Palette, race: Race, cheer: number): void {
  const still = r3.reducedMotion;
  const time = still ? 0 : race.elapsed;
  const span = r3.width > VIEW.width ? Math.ceil(2.6 * r3.width / r3.height) : 3;
  for (let i = -span; i <= span; i++) for (let j = -4; j <= 1; j++) r3.box(i * 5, -0.25, j * 5 + 2, 5, 0.5, 5, p.ground[(((i + j) % 2) + 2) % 2]);
  for (let i = 0; i < 6; i++) {
    r3.push();
    r3.translate((i - 2.5) * 3.4, 0, -6 - (i % 2) * 2);
    r3.rotateY(i * 1.3);
    drawDecor(r3, p, race, i % 4);
    r3.pop();
  }
  for (let place = 0; place < race.order.length; place++) {
    const kart = race.karts[race.order[place]];
    const beside = place >= 3;
    const x = PODIUM_X[place] * (beside ? 1.75 : 2.6);
    const z = beside ? 3.9 : 0;
    const ground = beside ? 0 : STEPS[place];
    if (!beside) r3.box(x, ground / 2, z, 2.5, ground, 2.6, place === 0 ? r3.theme.accent : r3.theme.raised, 0.08);
    const jump = still ? 0 : (beside ? 0 : Math.abs(Math.sin(time * 5 + place)) * 0.3) + Math.sin(Math.PI * cheer) * 0.7;
    r3.shadow(x, ground + 0.01, z, 2, 2);
    r3.push();
    r3.translate(x, ground + jump, z);
    r3.rotateY(Math.PI - PODIUM_X[place] * 0.35);
    drawKart(r3, p, kart, 0, 0, false); // every wheel is round again
    r3.pop();
    if (race.order[place] === 0) {
      r3.push();
      r3.translate(x, ground + jump + 2.6, z);
      r3.rotateX(Math.PI);
      r3.cone(0, 0, 0, 0.28, 0.5, r3.theme.accent);
      r3.pop();
    }
  }
  for (let i = 0; i < 40; i++) {
    const y = 7 - ((((i * 37) % 70) / 10 + time * (0.8 + (i % 5) * 0.15)) % 7);
    r3.push();
    r3.translate(((i * 53) % 90) / 10 - 4.5, y, ((i * 29) % 50) / 10 - 2.5);
    r3.rotateX(i + time * 2);
    r3.box(0, 0, 0, 0.16, 0.03, 0.16, p.confetti[i % 4]);
    r3.pop();
  }
}
