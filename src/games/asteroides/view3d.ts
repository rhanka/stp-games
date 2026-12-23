/**
 * The round with real volumes: the field floats over the rings of a planet, lit by a near star. The tug, the comets and their rings lie
 * on the plane of height 0, and throw their shadows on the rings below. It draws no text: `hud.ts` writes over it.
 */
import { createRandom } from '../../core/random';
import type { Color, Theme } from '../../gl/types';
import { approach, type CameraRig } from '../../gl3d/camera';
import { project } from '../../gl3d/picking';
import type { MutableVec3, Renderer3D, SceneLook, Vec3 } from '../../gl3d/types';
import { type Effects, waveRadius } from './effects';
import { createEye, POSE, sceneX, sceneZ } from './eye';
import { VIEW } from './layout';
import { type CometColors, createPaletteCache, own, type Palette } from './palette';
import { copyX, copyY, createPassages, findCopies, findPassages, type Passage, type Passages, threatens } from './passage';
import {
  type Comet, DEPTH, type Game, gateX, gateY, type Helm, isCrystal, LIGHTHOUSE_REACH, type Point, RADII, radiusOf, type Side, WIDTH,
} from './rules';
import type { CometKind, Size } from './sectors';

/** Height of the rings of the planet, under the plane of play. */
const FLOOR = -1.9;
/** From the scene to the star: far on the left. A shadow falls on the other side. */
const LIGHT: Vec3 = [-0.5, 0.75, -0.42];
const SHADOW_X = (-LIGHT[0] / LIGHT[1]) * -FLOOR;
const SHADOW_Z = (-LIGHT[2] / LIGHT[1]) * -FLOOR;

/** Middle of the rings, behind the field, and of the planet. */
const RINGS = { x: 3, z: -36, inner: 25.2 };
const PLANET = { x: 3.6, y: -7.4, z: -37, radius: 11 };
/** Clouds of the planet: latitude in radians, width in metres, tone. */
const CLOUDS = [[-0.95, 0.9, 2], [-0.62, 1.7, 1], [-0.33, 0.5, 2], [-0.08, 1.2, 1], [0.2, 0.7, 2], [0.5, 1.5, 1], [0.85, 0.8, 2]] as const;
const STAR = { x: -11.6, y: -10.5, z: -29 };
/** Width of each ring and gap before it, in metres, then its tone. */
const BANDS: readonly (readonly [width: number, gap: number, tone: number])[] = [
  [0.5, 0, 0], [1.5, 0.25, 1], [0.7, 0, 2], [2.1, 0, 3], [0.35, 0.55, 5], [1.7, 0.12, 4], [2.4, 0, 1], [0.6, 0, 0], [1.9, 0.5, 3], [0.8, 0, 2],
  [2.3, 0, 1], [0.5, 0.3, 5], [2.2, 0.1, 4], [1.4, 0, 3], [2.6, 0.35, 1],
];
/** Beyond the view, in its units: the scene goes on there before it melts into the background. */
const AROUND = 160;
/** Light of the stars, the flames and the shots: even their sides turned away from the star stay bright. */
const GLOW = 0.6;
const MOTES = 26;
const PEBBLES = 90;
/** Largest shift of the camera when the tug goes to a side: near and far things then slide apart. */
const SWAY = 0.35;

const SIDES: readonly Side[] = ['top', 'right', 'bottom', 'left'];
const lengthOf = (side: Side) => (side === 'top' || side === 'bottom' ? WIDTH : DEPTH);

interface Slab { x: number; z: number; turn: number; width: number; length: number; tone: number }
interface Pebble { angle: number; radius: number; size: number; tone: 0 | 1 }
interface Spot { x: number; y: number; z: number; size: number }

export interface View3D {
  readonly camera: CameraRig;
  update(dt: number): void;
  draw(r3: Renderer3D, helm: Helm): void;
}

export function createView3D(game: Game, fx: Effects): View3D {
  const camera = createEye();
  const paletteFor = createPaletteCache(1);
  let theme: Theme | null = null;
  let look: SceneLook;
  let sway = 0;

  const scenery = createScenery(camera);
  /** Light of each buoy, side by side, from 0 to 1. Written again on each frame. */
  const lights = SIDES.map((side) => new Float32Array(lengthOf(side) + 1));

  const passages = createPassages();

  const place = () => camera.moveTo(sway + fx.nudge.x, 0, POSE.z + fx.nudge.y);
  return {
    camera,
    update(dt) {
      const goal = game.phase === 'play' ? ((game.ship.x - WIDTH / 2) / (WIDTH / 2)) * SWAY : 0;
      sway = approach(sway, goal, 1.6, dt);
      place();
    },
    draw(r3, helm) {
      const p = paletteFor(r3.theme);
      if (r3.theme !== theme) {
        theme = r3.theme;
        look = { background: p.sky, light: LIGHT, ambient: 0.42, shadow: p.shade };
      }
      const still = r3.reducedMotion;
      if (still) camera.moveTo(0, 0, POSE.z);
      else place();
      const time = still ? 0 : fx.clock;
      r3.begin(camera, look);
      drawSky(r3, p, scenery, time);
      drawRings(r3, p, scenery, time);
      drawEdges(r3, p, game, fx, passages, lights, still);
      drawLighthouse(r3, p, game, time);
      for (let i = 0; i < game.comets.length; i++) drawComet(r3, p, game, game.comets[i], time);
      for (let i = 0; i < game.crystals.length; i++) {
        const { id, x, y, life, wait } = game.crystals[i];
        // The last seconds before it melts: it shrinks.
        const size = Math.min(1, 0.35 + life / 5) * (wait > 0.2 ? 0.7 : 1);
        for (let k = findCopies(x, y, 0.4) - 1; k >= 0; k--) drawCrystal(r3, p, copyX[k], copyY[k], id, size, time);
      }
      drawLine(r3, p, game, time);
      for (let i = 0; i < game.thrown.length; i++) {
        const { id, what, kind, x, y } = game.thrown[i];
        if (what === 'crystal') drawCrystal(r3, p, x, y, id, 1, time * 3);
        else drawRock(r3, p.comets[kind], p, kind, 1, 1, x, 0, y, id, time * 4);
      }
      for (let i = 0; i < game.shots.length; i++) drawShot(r3, p, game.shots[i].x, game.shots[i].y, game.shots[i].angle);
      if (game.smuggler) drawSmuggler(r3, p, game, time);
      if (game.phase === 'ready') drawAim(r3, p, game.ship, game.ship.angle, time);
      if (helm.goal && game.phase === 'play') drawGoal(r3, p, game.ship, helm.goal, time);
      for (let k = findCopies(game.ship.x, game.ship.y, 0.7) - 1; k >= 0; k--) drawTug(r3, p, game, fx, copyX[k], copyY[k], still);
      if (!still) drawEffects(r3, p, fx);
    },
  };
}

/** What never changes: its places are found once, and only what the camera can see is kept. */
function createScenery(camera: CameraRig) {
  const random = createRandom(11);
  const point: MutableVec3 = [0, 0, 0];
  const seen = (x: number, y: number, z: number, margin: number) => {
    project(camera, x, y, z, point);
    return point[2] < 1 && point[0] > -margin && point[0] < VIEW.width + margin && point[1] > -margin && point[1] < VIEW.height + margin;
  };

  const slabs: Slab[] = [];
  const pebbles: Pebble[] = [];
  let radius = RINGS.inner;
  const reach: [number, number][] = [];
  for (const [width, gap, tone] of BANDS) {
    radius += gap;
    const middle = radius + width / 2;
    reach.push([radius, radius + width]);
    const step = 2.4 / middle;
    for (let i = -14; i <= 14; i++) {
      const turn = i * step;
      const x = RINGS.x + Math.sin(turn) * middle;
      const z = RINGS.z + Math.cos(turn) * middle;
      if (seen(x, FLOOR, z, AROUND)) slabs.push({ x, z, turn, width, length: 2.4 * (1 + width / middle) + 0.06, tone });
    }
    radius += width;
  }
  for (let i = 0; i < PEBBLES; i++) {
    const [from, to] = reach[Math.floor(random() * reach.length)];
    pebbles.push({ angle: random() - 0.5, radius: from + random() * (to - from), size: 0.06 + random() ** 3 * 0.26, tone: random() < 0.5 ? 0 : 1 });
  }

  const stars: Spot[] = [];
  for (let i = 0; stars.length < 80 && i < 900; i++) {
    const star = { x: (random() - 0.5) * 80, y: -20 - random() * 14, z: -44 + random() * 60, size: 0.1 + random() ** 3 * 0.3 };
    if (seen(star.x, star.y, star.z, 0)) stars.push(star);
  }
  const motes = Array.from({ length: MOTES }, (): Spot => ({
    x: (random() - 0.5) * 13, y: -1.4 + random() * 2.6, z: (random() - 0.5) * 19, size: 0.03 + random() * 0.04,
  }));
  return { slabs, pebbles, stars, motes };
}
type Scenery = ReturnType<typeof createScenery>;

function drawSky(r3: Renderer3D, p: Palette, { stars, motes }: Scenery, time: number): void {
  r3.push();
  r3.glow(GLOW);
  for (let i = 0; i < stars.length; i++) {
    const { x, y, z, size } = stars[i];
    const now = size * (i % 5 === 0 ? 1 + 0.35 * Math.sin(time * 1.6 + i) : 1);
    r3.box(x, y, z, now, now, now, p.star);
  }
  r3.sphere(STAR.x, STAR.y, STAR.z, 1.5, p.sun);
  for (let i = 0; i < 6; i++) r3.sphere(STAR.x, STAR.y, STAR.z, 1.9 + i * 0.62 + i * i * 0.06, p.halo);
  for (let i = 0; i < motes.length; i++) {
    const { x, y, z, size } = motes[i];
    const drift = ((x + time * (0.12 + size * 3) + 6.5) % 13) - 6.5;
    r3.box(drift, y + Math.sin(time * 0.7 + i) * 0.12, z, size, size, size, p.star);
  }
  r3.pop();

  r3.push();
  r3.translate(PLANET.x, PLANET.y, PLANET.z);
  r3.rotateZ(-0.35);
  r3.rotateX(0.5);
  // The same ball at several angles: together, their outline is round.
  for (let i = 0; i < 5; i++) {
    r3.push();
    r3.rotateY(i * 0.09);
    r3.rotateX(i * 0.078);
    r3.sphere(0, 0, 0, PLANET.radius, p.planet[0]);
    r3.pop();
  }
  // Clouds around it, with sharp edges: they are far, and a cut would draw a line between two pieces of one cloud.
  for (let i = 0; i < CLOUDS.length; i++) {
    const [latitude, width, tone] = CLOUDS[i];
    const length = ((2 * Math.PI * PLANET.radius * Math.cos(latitude)) / 44) * 1.06;
    for (let k = -13; k <= 13; k++) {
      r3.push();
      r3.rotateY((k * 2 * Math.PI) / 44);
      r3.rotateX(-latitude);
      r3.box(0, 0, PLANET.radius, length, width, 0.1, p.planet[tone], 0);
      r3.pop();
    }
  }
  r3.pop();
  r3.sphere(PLANET.x, PLANET.y, PLANET.z, PLANET.radius + 0.7, p.air);
}

function drawRings(r3: Renderer3D, p: Palette, { slabs, pebbles }: Scenery, time: number): void {
  for (let i = 0; i < slabs.length; i++) {
    const { x, z, turn, width, length, tone } = slabs[i];
    r3.push();
    r3.translate(x, FLOOR - 0.15 - tone * 0.02, z);
    r3.rotateY(turn);
    // Sharp edges: a cut would draw a line between two pieces of one ring.
    r3.box(0, 0, 0, length, 0.3, width + 0.02, p.bands[tone], 0);
    r3.pop();
  }
  for (let i = 0; i < pebbles.length; i++) {
    const { angle, radius, size, tone } = pebbles[i];
    // The nearer to the planet, the faster, as for real ones.
    const turn = ((angle + 0.5 + (time * 0.25) / radius) % 1) - 0.5;
    r3.push();
    r3.translate(RINGS.x + Math.sin(turn) * radius, FLOOR + size * 0.4, RINGS.z + Math.cos(turn) * radius);
    r3.rotateY(i * 1.7 + time * 0.2);
    r3.rotateX(i);
    r3.box(0, 0, 0, size * 1.3, size, size, p.rubble[tone]);
    r3.pop();
  }
}

/** `share` is the part of the circle covered by the `count` dashes. */
function drawCircle(r3: Renderer3D, radius: number, count: number, share: number, thick: number, color: Color, turn = 0): void {
  const length = ((2 * Math.PI * radius) / count) * share;
  for (let i = 0; i < count; i++) {
    r3.push();
    r3.rotateY(turn + (i * 2 * Math.PI) / count);
    r3.box(0, 0, radius, length, 0.05, thick, color);
    r3.pop();
  }
}

const INWARD: Record<Side, number> = { top: Math.PI, right: Math.PI / 2, bottom: 0, left: -Math.PI / 2 };

function shine(light: Float32Array, at: number, strength: number, width: number) {
  for (let i = 0; i < light.length; i++) light[i] = Math.max(light[i], strength * Math.max(0, 1 - Math.abs(i - at) / width));
}

function drawEdges(r3: Renderer3D, p: Palette, game: Game, fx: Effects, passages: Passages, lights: readonly Float32Array[], still: boolean): void {
  for (let i = 0; i < lights.length; i++) lights[i].fill(0);
  findPassages(game, passages);
  for (let i = 0; i < passages.count; i++) {
    const passage = passages.items[i];
    shine(lights[SIDES.indexOf(passage.side)], passage.at, passage.strength, passage.what === 'ship' ? 2.4 : 1.8);
    if (passage.what !== 'comet') drawGate(r3, p, passage, still ? 0 : fx.clock);
  }
  if (fx.edge && !still) shine(lights[SIDES.indexOf(fx.edge.side)], fx.edge.at, fx.edge.left, 3.5);

  for (let s = 0; s < SIDES.length; s++) {
    const side = SIDES[s];
    const light = lights[s];
    const across = side === 'top' || side === 'bottom';
    for (let i = 0; i < light.length; i++) {
      if (!across && (i === 0 || i === light.length - 1)) continue; // the corners belong to the other sides
      const lit = light[i];
      const size = 0.11 + lit * 0.12;
      r3.push();
      r3.translate(sceneX(gateX(side, i)), 0, sceneZ(gateY(side, i)));
      r3.rotateY(Math.PI / 4);
      r3.box(0, lit * 0.15, 0, size, size + lit * 0.5, size, lit > 0.15 ? p.lit : p.buoy);
      r3.pop();
    }
    const middle = lengthOf(side) / 2;
    r3.box(sceneX(gateX(side, middle)), 0, sceneZ(gateY(side, middle)), across ? WIDTH : 0.035, 0.02, across ? 0.035 : DEPTH, p.buoy);
  }
}

/** Two chevrons that point into the field: for the tug, or for a comet that comes for the first time. */
function drawGate(r3: Renderer3D, p: Palette, { side, at, strength, what }: Passage, time: number): void {
  const color = what === 'ship' ? p.aim : p.warn;
  const beat = what === 'arrival' ? 0.12 * Math.sin(time * 7) : 0;
  r3.push();
  r3.translate(sceneX(gateX(side, at)), 0.05, sceneZ(gateY(side, at)));
  r3.rotateY(INWARD[side]);
  for (let i = 0; i < 2; i++) {
    for (let hand = -1; hand <= 1; hand += 2) {
      r3.push();
      r3.translate(0, 0, -0.12 - i * 0.34 - beat);
      r3.rotateY(-hand * 0.75);
      r3.box(hand * 0.24, 0, 0, 0.52 * (0.5 + strength / 2), 0.1, 0.13, color);
      r3.pop();
    }
  }
  r3.pop();
}

function drawLighthouse(r3: Renderer3D, p: Palette, game: Game, time: number): void {
  const { lighthouse, phase, line } = game;
  const x = sceneX(lighthouse.x);
  const z = sceneZ(lighthouse.y);
  const waited = line.some(isCrystal);
  const party = phase === 'clear' || phase === 'winning';
  r3.push();
  r3.translate(x, 0, z);
  drawCircle(r3, LIGHTHOUSE_REACH, 18, waited ? 0.75 : 0.45, waited ? 0.1 : 0.06, p.gold, time * 0.25);
  r3.cylinder(0, -0.02, 0, LIGHTHOUSE_REACH, 0.015, p.goldGlow);
  r3.pop();
  r3.shadow(x + 0.35, FLOOR + 0.02, z + 0.3, 2.9, 2.9);
  // It stands lower than the comets, which pass over its deck.
  r3.push();
  r3.translate(x, -1.55, z);
  r3.cylinder(0, 0, 0, 1.1, 0.3, p.metal);
  r3.cylinder(0, 0.18, 0, 0.98, 0.1, p.trim);
  for (let i = 0; i < 6; i++) {
    r3.push();
    r3.rotateY((i * Math.PI) / 3 + 0.3);
    r3.box(0, 0.28, 0.9, 0.12, 0.2, 0.12, p.goldLight);
    r3.pop();
  }
  for (let i = 0; i < 4; i++) r3.cylinder(0, 0.4 + i * 0.32, 0, 0.42 - i * 0.045, 0.33, i % 2 ? p.white : p.hull);
  r3.cylinder(0, 1.6, 0, 0.42, 0.08, p.metal);
  r3.sphere(0, 1.8, 0, 0.23, p.goldLight);
  for (let i = 0; i < 4; i++) {
    r3.push();
    r3.rotateY((i * Math.PI) / 2 + 0.6);
    r3.box(0, 1.8, 0.27, 0.05, 0.4, 0.05, p.metal);
    r3.pop();
  }
  r3.cone(0, 2.13, 0, 0.4, 0.3, p.hull);
  r3.sphere(0, 1.8, 0, party ? 0.75 : 0.45, p.goldGlow);
  // Two beams that turn
  r3.translate(0, 1.8, 0);
  r3.rotateY(-time * (party ? 3.2 : 0.8));
  for (let hand = -1; hand <= 1; hand += 2) {
    r3.push();
    r3.rotateX((hand * Math.PI) / 2);
    r3.translate(0, 1.45, 0);
    r3.rotateX(Math.PI);
    r3.cone(0, 0, 0, 0.42, 2.8, p.goldGlow);
    r3.pop();
  }
  r3.pop();
}

function drawComet(r3: Renderer3D, p: Palette, game: Game, comet: Comet, time: number): void {
  const { id, kind, size, x, y, vx, vy, hits, calm, entering } = comet;
  const radius = radiusOf(comet);
  const colors = p.comets[kind];
  const warned = game.phase === 'play' && threatens(game, comet);
  const speed = Math.hypot(vx, vy);
  for (let k = findCopies(x, y, radius + 0.35, entering) - 1; k >= 0; k--) {
    const cx = copyX[k];
    const cy = copyY[k];
    const sx = sceneX(cx);
    const sz = sceneZ(cy);
    r3.shadow(sx + SHADOW_X, FLOOR + 0.02, sz + SHADOW_Z, radius * 2.3, radius * 2.3);
    r3.push();
    r3.translate(sx, 0, sz);
    // The ring on the plane: this is where it hurts.
    r3.cylinder(0, -0.03, 0, radius + 0.14, 0.02, colors.disc);
    drawCircle(r3, radius + 0.14, 8 + size * 4, warned ? 0.92 : 0.5, warned ? 0.12 : 0.055, warned ? p.warn : colors.ring, time * 0.3 + id);
    if (speed > 0.4) {
      // Its tail says where it comes from.
      r3.rotateY(Math.atan2(-vx, -vy));
      r3.rotateX(Math.PI / 2);
      const length = radius * 0.8 + Math.min(2.4, speed * 0.55);
      r3.cone(0, length / 2 + radius * 0.35, 0, radius * 0.82, length, colors.tail);
      r3.cone(0, length * 0.36 + radius * 0.35, 0, radius * 0.5, length * 0.72, colors.tail);
    }
    r3.pop();
    drawRock(r3, colors, p, kind, size, hits, cx, 0, cy, id, time, calm > 0 ? 0.9 : 1);
  }
}

/** One comet by itself: ice has facets, clay is made of lumps, a hollow one shows its opening and the light inside. */
function drawRock(
  r3: Renderer3D, { faces, deep }: CometColors, p: Palette, kind: CometKind, size: Size, hits: number, x: number, height: number, y: number, id: number,
  time: number, scale = 1,
): void {
  const spin = time * (1.5 - size * 0.32) * (own(id, 1) < 0.5 ? -1 : 1);
  r3.push();
  r3.translate(sceneX(x), height, sceneZ(y));
  r3.scale(RADII[size] * scale);
  if (kind === 'hollow') {
    // Its opening stays on our side, whatever its turn.
    r3.rotateX(0.55);
    r3.rotateZ(0.2);
    r3.rotateY(spin * 0.8 + own(id, 2) * 6);
    for (let i = 0; i < 3; i++) {
      r3.push();
      r3.rotateY(i * 0.55);
      r3.rotateX(i * 0.5 - 0.5);
      r3.box(0, 0, 0, 1.28, 1.02, 1.12, faces[i]);
      r3.pop();
    }
    r3.cylinder(0, 0.4, 0, 0.52, 0.72, deep);
    r3.push();
    r3.glow(GLOW);
    r3.cylinder(0, 0.5, 0, 0.36, 0.6, p.lantern);
    r3.pop();
    for (let i = 0; i < 5; i++) {
      r3.push();
      r3.rotateY((i * 2 * Math.PI) / 5);
      r3.box(0, 0.8, 0.52, 0.2, 0.2, 0.18, faces[1]);
      // After the first blow, light comes through the cracks.
      if (hits < 2) {
        r3.glow(GLOW);
        r3.box(0.2, 0.1, 0.62, 0.09, 1.1, 0.42, p.lantern);
      }
      r3.pop();
    }
  } else {
    r3.rotateY(own(id, 2) * 6 + spin);
    r3.rotateX(own(id, 3) * 6 + spin * 0.6);
    if (kind === 'ice') {
      for (let i = 0; i < 4; i++) {
        r3.push();
        r3.rotateY(i * 1.25 + own(id, 4));
        r3.rotateX(i * 0.95 + own(id, 5));
        r3.box(0, 0, 0, 1.18 + own(id, i + 6) * 0.18, 1.02, 1.08, faces[i % 3]);
        r3.pop();
      }
      // Blue veins under the surface
      r3.box(0.1, 0, 0.1, 0.26, 1.72, 0.26, deep);
      r3.box(0, -0.12, 0, 1.7, 0.2, 0.2, deep);
    } else {
      for (let i = 0; i < 3; i++) {
        r3.push();
        r3.rotateY(i * 1.9 + own(id, 4) * 2);
        r3.rotateX(i * 1.1);
        r3.box(0.12, 0, 0.1, 1.3, 1.16, 1.3, faces[i], 0.42);
        r3.pop();
      }
      for (let i = 0; i < 6; i++) {
        r3.push();
        r3.rotateX(i * 1.05);
        r3.rotateZ(i * 2.1);
        r3.box(0, 0.74, 0, 0.3, 0.16, 0.3, deep, 0.07);
        r3.pop();
      }
    }
  }
  r3.pop();
}

function drawCrystal(r3: Renderer3D, p: Palette, x: number, y: number, id: number, size: number, time: number): void {
  const sx = sceneX(x);
  const sz = sceneZ(y);
  const lift = Math.sin(time * 2.6 + id) * 0.06;
  r3.shadow(sx + SHADOW_X, FLOOR + 0.02, sz + SHADOW_Z, 0.65 * size, 0.65 * size);
  r3.push();
  r3.translate(sx, lift, sz);
  r3.rotateY(time * 1.7 + id);
  r3.scale(size);
  r3.cone(0, 0.2, 0, 0.23, 0.42, p.gold);
  r3.push();
  r3.rotateX(Math.PI);
  r3.cone(0, 0.13, 0, 0.23, 0.28, p.goldDeep);
  r3.pop();
  r3.box(0.05, 0.16, 0.12, 0.05, 0.2, 0.05, p.goldLight);
  r3.sphere(0, 0.04, 0, 0.36, p.goldGlow);
  r3.pop();
}

/** The line goes over an edge with the tug: each piece starts from the one before it, the shorter way. */
function drawLine(r3: Renderer3D, p: Palette, game: Game, time: number): void {
  const { ship, line } = game;
  let x = ship.x - Math.sin(ship.angle) * 0.5;
  let y = ship.y + Math.cos(ship.angle) * 0.5;
  for (let i = 0; i < line.length; i++) {
    const link = line[i];
    const dx = link.x - x - WIDTH * Math.round((link.x - x) / WIDTH);
    const dy = link.y - y - DEPTH * Math.round((link.y - y) / DEPTH);
    const far = Math.hypot(dx, dy);
    if (far > 0.05) {
      r3.push();
      r3.translate(sceneX(x + dx / 2), 0.02, sceneZ(y + dy / 2));
      r3.rotateY(Math.atan2(dx, dy));
      r3.box(0, 0, 0, 0.07, 0.07, far, p.rope);
      r3.box(0, 0, -far * 0.25, 0.12, 0.12, 0.1, p.metal);
      r3.box(0, 0, far * 0.25, 0.12, 0.12, 0.1, p.metal);
      r3.pop();
    }
    if (link.what === 'crystal') {
      for (let k = findCopies(link.x, link.y, 0.4) - 1; k >= 0; k--) drawCrystal(r3, p, copyX[k], copyY[k], link.id, 0.95, time);
    } else {
      for (let copy = findCopies(link.x, link.y, 0.6) - 1; copy >= 0; copy--) {
        const cx = copyX[copy];
        const cy = copyY[copy];
        r3.shadow(sceneX(cx) + SHADOW_X, FLOOR + 0.02, sceneZ(cy) + SHADOW_Z, 1.1, 1.1);
        drawRock(r3, p.comets[link.kind], p, link.kind, 1, 1, cx, 0, cy, link.id, time * 1.5);
        r3.push();
        r3.translate(sceneX(cx), 0, sceneZ(cy));
        // Held by a net: one band for each blow that it can still give.
        for (let k = 0; k < link.hits; k++) r3.cylinder(0, (k - (link.hits - 1) / 2) * 0.2, 0, 0.45, 0.06, p.rope);
        r3.pop();
      }
    }
    x = link.x;
    y = link.y;
  }
}

function drawShot(r3: Renderer3D, p: Palette, x: number, y: number, angle: number): void {
  r3.push();
  r3.translate(sceneX(x), 0, sceneZ(y));
  r3.rotateY(-angle);
  r3.glow(GLOW);
  r3.box(0, 0, 0.1, 0.15, 0.15, 0.62, p.shot);
  r3.box(0, 0, -0.28, 0.42, 0.24, 0.16, p.shot);
  r3.box(0, 0, 0.28, 0.32, 0.26, 1.1, p.shotGlow);
  r3.pop();
}

function drawAim(r3: Renderer3D, p: Palette, { x, y }: Point, angle: number, time: number): void {
  r3.push();
  r3.translate(sceneX(x), 0.02, sceneZ(y));
  r3.rotateY(-angle);
  for (let i = 0; i < 4; i++) r3.box(0, 0, -1.25 - i * 0.42 - ((time * 0.6) % 0.42), 0.16, 0.06, 0.24, p.aim);
  r3.translate(0, 0, -3.15);
  for (let hand = -1; hand <= 1; hand += 2) {
    r3.push();
    r3.rotateY(hand * 0.7);
    r3.box(0, 0, 0.3, 0.17, 0.07, 0.72, p.aim);
    r3.pop();
  }
  r3.pop();
}

function drawGoal(r3: Renderer3D, p: Palette, ship: Point, goal: Point, time: number): void {
  const dx = goal.x - ship.x;
  const dy = goal.y - ship.y;
  const far = Math.hypot(dx, dy);
  for (let along = 1.1; along < far - 0.5; along += 0.55) {
    r3.box(sceneX(ship.x + (dx / far) * along), 0, sceneZ(ship.y + (dy / far) * along), 0.09, 0.05, 0.09, p.aim);
  }
  r3.push();
  r3.translate(sceneX(goal.x), 0.02, sceneZ(goal.y));
  drawCircle(r3, 0.42, 6, 0.62, 0.08, p.aim, time * 1.5);
  r3.pop();
}

/** The tug, its nose along -z. It is drawn a little larger than what can be hit. */
const TUG = 1.32;

function drawTug(r3: Renderer3D, p: Palette, game: Game, fx: Effects, x: number, y: number, still: boolean): void {
  const { ship, phase, line } = game;
  const time = still ? 0 : fx.clock;
  const party = phase === 'clear' || phase === 'winning';
  const lost = phase === 'losing' || phase === 'lost';
  const sx = sceneX(x);
  const sz = sceneZ(y);
  r3.shadow(sx + SHADOW_X, FLOOR + 0.02, sz + SHADOW_Z, 1.55, 1.55);

  // The hammer turns by itself, on a rail around the hull.
  const kick = still ? 0 : fx.kick;
  r3.push();
  r3.translate(sx, 0.02, sz);
  if (!lost) {
    r3.rotateY(-ship.turret);
    r3.box(0, 0.06, -0.72 + kick * 0.14, 0.13, 0.13, 0.5, p.metal);
    r3.box(0, 0.06, -0.98 + kick * 0.24, 0.42, 0.27, 0.24, p.gold, 0.07);
    r3.box(0, 0.06, -1.12 + kick * 0.24, 0.3, 0.18, 0.08, p.goldLight);
  }
  r3.pop();

  const joy = party && !still ? Math.abs(Math.sin(time * 6)) * 0.35 : 0;
  r3.push();
  r3.translate(sx, joy + (still ? 0 : Math.sin(time * 2.2) * 0.03), sz);
  r3.rotateY(-ship.angle + (party && !still ? Math.sin(time * 5) * 0.4 : 0));
  if (!still) {
    r3.rotateZ(-fx.roll);
    r3.rotateX(-fx.pitch);
    // It squashes under a shock, then springs back.
    const bump = Math.sin(fx.squash * Math.PI) * 0.22;
    r3.scale(TUG * (1 + bump), TUG * (1 - bump), TUG * (1 + bump));
  } else r3.scale(TUG);
  drawBoat(r3, p, ship.push, time, line.length > 0, lost);
  r3.pop();

  r3.push();
  r3.translate(sx, 0, sz);
  if (ship.shield && !lost) {
    r3.sphere(0, 0.12, 0, 0.98, p.shield);
    drawCircle(r3, 0.98, 10, 0.55, 0.06, p.shieldRim, time * 0.9);
  } else if (ship.calm > 0 && !lost) {
    drawCircle(r3, 0.9 + (still ? 0 : 0.08 * Math.sin(time * 9)), 6, 0.4, 0.07, p.shieldRim, -time * 2);
  }
  r3.pop();
}

/** Taisson, a badger with a green scarf, in the round cabin of the tug. */
function drawBoat(r3: Renderer3D, p: Palette, push: number, time: number, towing: boolean, lost: boolean): void {
  r3.push();
  r3.scale(1, 0.62, 1.14);
  r3.sphere(0, 0, 0, 0.5, p.hull);
  r3.sphere(0, -0.16, 0, 0.46, p.hullDark);
  r3.pop();
  r3.cylinder(0, -0.01, 0, 0.53, 0.1, p.trim);
  r3.box(0, 0.02, -0.56, 0.34, 0.17, 0.12, p.metal, 0.05);
  // A stripe on the deck, from the nose to the winch: it tells the way
  r3.box(0, 0.25, -0.33, 0.16, 0.08, 0.26, p.trim, 0.03);
  for (let hand = -1; hand <= 1; hand += 2) {
    r3.push();
    r3.translate(hand * 0.27, 0.02, 0.5);
    r3.rotateX(Math.PI / 2);
    r3.cylinder(0, 0, 0, 0.14, 0.26, p.metal);
    r3.cylinder(0, 0.1, 0, 0.16, 0.06, p.trim);
    if (push > 0.05 && !lost) {
      const length = (0.25 + push * 0.75) * (1 + 0.16 * Math.sin(time * 31 + hand));
      r3.glow(GLOW);
      r3.cone(0, 0.12 + length / 2, 0, 0.13, length, p.flame);
      r3.cone(0, 0.12 + length * 0.3, 0, 0.075, length * 0.6, p.flameCore);
    }
    r3.pop();
  }
  // The winch
  r3.push();
  r3.translate(0, 0.17, 0.4);
  r3.rotateZ(Math.PI / 2);
  r3.cylinder(0, 0, 0, towing ? 0.08 : 0.11, 0.24, p.rope);
  r3.cylinder(0, 0.13, 0, 0.13, 0.04, p.metal);
  r3.cylinder(0, -0.13, 0, 0.13, 0.04, p.metal);
  r3.pop();

  r3.cylinder(0, 0.3, 0, 0.3, 0.12, p.trim);
  r3.push();
  r3.translate(0, 0.36, 0);
  if (lost) r3.rotateX(0.35);
  r3.box(0, 0.02, 0, 0.34, 0.1, 0.32, p.scarf, 0.05);
  r3.box(0.12, 0, 0.18, 0.1, 0.07, 0.2, p.scarf, 0.03);
  r3.sphere(0, 0.2, -0.01, 0.21, p.white);
  for (let hand = -1; hand <= 1; hand += 2) {
    r3.box(hand * 0.1, 0.27, -0.03, 0.075, 0.24, 0.35, p.black, 0.035);
    r3.sphere(hand * 0.17, 0.34, 0.07, 0.06, p.black);
    r3.sphere(hand * 0.17, 0.37, 0.07, 0.035, p.white);
  }
  r3.sphere(0, 0.15, -0.2, 0.1, p.white);
  r3.sphere(0, 0.17, -0.29, 0.045, p.black);
  r3.pop();
  r3.sphere(0, 0.5, 0, 0.35, p.glass);
}

/** Mirette, a magpie in a nest that flies. She never hurts anybody. */
function drawSmuggler(r3: Renderer3D, p: Palette, game: Game, time: number): void {
  const { x, y, vx, vy, mode, loot } = game.smuggler!;
  const sx = sceneX(x);
  const sz = sceneZ(y);
  r3.shadow(sx + SHADOW_X, FLOOR + 0.02, sz + SHADOW_Z, 1.6, 1.6);
  if (mode === 'work') {
    const last = game.line.at(-1);
    const prey = last?.what === 'crystal' ? last : null;
    if (prey) {
      const dx = prey.x - x;
      const dy = prey.y - y;
      const far = Math.hypot(dx, dy);
      r3.push();
      r3.translate(sx + dx / 2, 0.15, sz + dy / 2);
      r3.rotateY(Math.atan2(dx, dy));
      r3.box(0, 0, 0, 0.06, 0.06, far, p.white);
      r3.pop();
    }
  }
  r3.push();
  r3.translate(sx, 0.1 + Math.sin(time * 3.4) * 0.06, sz);
  // Busy with her hook, she can be caught: her ring closes.
  drawCircle(r3, 0.86, 10, mode === 'work' ? 0.95 : 0.4, mode === 'work' ? 0.13 : 0.06, mode === 'work' ? p.gold : p.craft, time);
  r3.rotateY(Math.atan2(-vx, -vy) * (Math.hypot(vx, vy) > 0.3 ? 1 : 0));
  r3.rotateX(-0.1);
  r3.scale(1.15);
  r3.cylinder(0, -0.05, 0, 0.62, 0.2, p.craft);
  r3.cylinder(0, 0.07, 0, 0.7, 0.08, p.craftDark);
  for (let i = 0; i < 7; i++) {
    r3.push();
    r3.rotateY(i * 0.9);
    r3.box(0, 0.12, 0.62, 0.5, 0.09, 0.09, i % 2 ? p.rope : p.craftDark);
    r3.pop();
  }
  r3.push();
  r3.translate(0, 0.36, 0);
  r3.scale(1, 0.95, 1.25);
  r3.sphere(0, 0, 0, 0.3, p.black);
  r3.pop();
  r3.sphere(0, 0.36, -0.17, 0.25, p.white);
  // White shoulders, as magpies have
  r3.box(0, 0.58, 0.02, 0.44, 0.12, 0.2, p.white, 0.05);
  r3.sphere(0, 0.66, -0.24, 0.2, p.black);
  for (let hand = -1; hand <= 1; hand += 2) {
    r3.sphere(hand * 0.12, 0.71, -0.36, 0.06, p.white);
    r3.push();
    r3.translate(hand * 0.3, 0.42, 0.06);
    r3.rotateZ(hand * (-0.5 - (mode === 'flee' ? 0.5 * Math.sin(time * 16) : 0)));
    r3.box(0, 0, 0, 0.09, 0.36, 0.5, p.feather, 0.04);
    r3.pop();
  }
  r3.push();
  r3.translate(0, 0.64, -0.5);
  r3.rotateX(-Math.PI / 2);
  r3.cone(0, 0, 0, 0.07, 0.24, p.metal);
  r3.pop();
  r3.box(0, 0.4, 0.62, 0.15, 0.06, 0.72, p.feather, 0.03);
  r3.pop();
  if (loot > 0) drawCrystal(r3, p, x, y + 0.75, 1, 0.9, time);
}

function drawEffects(r3: Renderer3D, p: Palette, fx: Effects): void {
  for (let i = 0; i < fx.sparks.length; i++) {
    const { x, y, h, size, life, span, tone } = fx.sparks[i];
    const side = size * (0.3 + (0.7 * life) / span) * 1.3;
    r3.push();
    r3.translate(sceneX(x), 0.1 + h, sceneZ(y));
    r3.rotateY(h * 3 + size * 40);
    r3.rotateX(h * 4);
    r3.box(0, 0, 0, side, side, side, p.sparks[tone]);
    r3.pop();
  }
  for (let i = 0; i < fx.waves.length; i++) {
    const wave = fx.waves[i];
    r3.push();
    r3.translate(sceneX(wave.x), 0.03, sceneZ(wave.y));
    drawCircle(r3, waveRadius(wave), 18, 0.9, 0.03 + 0.12 * (wave.life / wave.span), p.sparks[wave.tone]);
    r3.pop();
  }
}

