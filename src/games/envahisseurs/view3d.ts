/**
 * The bay at night, seen from just behind the cart. Ships fly on a slope that rises from the quay to the far sky, so that rows
 * stay apart on the screen; the light of each ship lies on the water under it, on its lane. The scene reads the rules and
 * draws no text.
 */
import type { Color, Theme } from '../../gl/types';
import { createPerspectiveCamera } from '../../gl3d/camera';
import { project } from '../../gl3d/picking';
import type { MutableVec3, Renderer3D, SceneLook } from '../../gl3d/types';
import { VIEW } from './layout';
import { drawBody, drawGiant } from './giants';
import { drawCart, drawCartLantern, drawShip, drawVisitor, egg, glow, type Pose, slat } from './models';
import { createPalette, type Palette } from './palette';
import {
  BLOCK, BOUQUET_REACH, BOUQUET_TIME, type Game, HALF, LANE, LANES, laneX, type Ship, SHELTER_COLUMNS, SHELTER_D, SHELTERS,
} from './rules';
import { GIANT_LEAVE_TIME, isGiant, LEAVE_TIME, RECOIL_TIME, type Show, SQUASH_TIME } from './show';

const RADIANS = Math.PI / 180;
/** The eye is 10 m high and 25 m behind the cart: low enough to look into the sky, high enough to see the lanes. */
const EYE = { height: 10, back: 25.5 };
const PITCH = 4.6 * RADIANS;
const FOV = 47.5 * RADIANS;
const DISTANCE = 40;

/** Top of the quay. */
export const QUAY_TOP = 0.6;
/** Height of the flight at a distance `d`: almost flat near the harbour, steep in the far sky. */
export const heightAt = (d: number): number => 1.7 + 0.082 * d + 0.028 * d * d;
/** A puff comes down to the cart, just above the screens. */
const puffHeight = (d: number): number => (d >= 7 ? heightAt(d) : 1.55 + (heightAt(7) - 1.55) * Math.max(0, d / 7) ** 1.2);
/** Further than this, a ship is above the picture. */
const HORIZON = 29;
const BACKDROP = 128;

export interface View3D {
  draw(r3: Renderer3D): void;
  /** Place on the quay, in metres, under a finger at `x`. The height of the finger does not matter. */
  cartAt(x: number): number;
}

/** Fixed places of the sky, spread by a rule and not by chance: whole steps over a prime, so that no place comes twice before all have come. */
const STARS = Array.from({ length: 46 }, (_, i) => ({ x: ((i * 37) % 97) - 48, y: 24 + ((i * 53) % 41), size: 0.24 + ((i * 7) % 5) * 0.07 }));
const HILLS = [[-34, 20, 7], [-13, 15, 4.6], [9, 17, 5.2], [33, 22, 8], [0, 30, 3.4]] as const;
const HOUSES = [[-10.9, 9, 2.2], [-12.6, 14.5, 2.8], [10.9, 10.5, 2.4], [13.2, 16.5, 3]] as const;
const BOATS = [[-10, 19.5, 1], [11.5, 23, -1], [-14, 29, 1]] as const;

/** It never moves: a finger that stays still means the same place all along. */
export const createBayCamera = () => createPerspectiveCamera(VIEW, {
  target: [0, EYE.height - DISTANCE * Math.sin(PITCH), EYE.back - DISTANCE * Math.cos(PITCH)],
  distance: DISTANCE,
  pitch: PITCH,
  fov: FOV,
  near: 6,
  far: 190,
});

export function createView3D(game: Game, show: Show): View3D {
  const camera = createBayCamera();
  // With no yaw, the depth is the same all along the quay: one straight line links the screen to the rules.
  const point: MutableVec3 = [0, 0, 0];
  project(camera, 5, 1.4, 0, point);
  const metres = 5 / (point[0] - VIEW.width / 2);

  let theme: Theme | null = null;
  let c: Palette;
  let look: SceneLook;
  const pose: Pose = { time: 0, swell: 0, squash: 0, warn: 0, hits: 1, diving: false };

  const poseOf = (ship: Ship, still: boolean): Pose => {
    const { rules } = game;
    const age = show.squash.get(ship.id);
    // Each ship floats in its own time.
    pose.time = still ? 0 : game.time + ship.id * 0.7;
    pose.swell = ship.blow > 0 ? Math.min(1, 1.15 * (1 - ship.blow / rules.inhale)) : 0;
    pose.squash = still || age === undefined ? 0 : 1 - Math.min(1, age / SQUASH_TIME);
    pose.warn = ship.mode === 'warn' ? 1 : 0;
    pose.hits = ship.hits;
    pose.diving = ship.mode === 'dive';
    return pose;
  };

  /** The light of a ship on the water, broken by the waves. It lies on its lane, under it. */
  const drawReflection = (r3: Renderer3D, x: number, d: number, half: number, color: Color, time: number) => {
    r3.shadow(x, 0.03, -d + 1, half * 2.3, 5);
    for (let i = 0; i < 3; i++) {
      const sway = Math.sin(time * 2.2 + i * 1.9 + x) * 0.16;
      r3.box(x + sway, 0.05, -d + i * 0.95, half * (1.7 - i * 0.42), 0.02, 0.4, color);
    }
  };

  const drawShips = (r3: Renderer3D, still: boolean) => {
    /** The first ship over the cart: the one that the next rocket meets. */
    let target: Ship | null = null;
    for (const ship of game.ships) {
      if (ship.d > HORIZON || ship.hits <= 0) continue;
      const y = heightAt(ship.d);
      const float = still ? 0 : Math.sin(game.time * 1.7 + ship.id) * 0.1;
      drawReflection(r3, ship.x, ship.d, HALF[ship.kind], c.papers[ship.kind].body, still ? 0 : game.time);
      r3.push();
      r3.translate(ship.x, y + float, -ship.d);
      drawShip(r3, c, ship.kind, poseOf(ship, still));
      r3.pop();
      if (ship.mode === 'warn' && ship.kind === 'diver') drawLaneMark(r3, ship.x, ship.d);
      if (ship.mode === 'dive') drawLanding(r3, ship.x, ship.d / 16);
      if (ship.blow > 0) drawLanding(r3, ship.x, 1);
      if (Math.abs(ship.x - game.cart) < HALF[ship.kind] && ship.d > 1 && (!target || ship.d < target.d)) target = ship;
    }
    drawAim(r3, target, still);
  };

  /** Dots along the way of the next rocket, and four corners around the ship that it will meet. */
  const drawAim = (r3: Renderer3D, target: Ship | null, still: boolean) => {
    const { cart: x, phase, giant } = game;
    if (phase !== 'announce' && phase !== 'wave') return;
    const end = target ? target.d - 1 : giant ? giant.d - 1.4 : 22;
    const drift = still ? 0 : (game.time * 4) % 1.6;
    for (let d = 2.2 + drift; d < end; d += 1.6) {
      const size = 0.17 - d * 0.002;
      r3.box(x, heightAt(d), -d, size, size, size, c.dot, 0);
    }
    if (!target) return;
    const reach = HALF[target.kind] + 0.42;
    const y = heightAt(target.d) + 0.15;
    const z = -target.d + 0.9;
    for (let side = -1; side <= 1; side += 2) {
      for (let up = -1; up <= 1; up += 2) {
        r3.box(target.x + side * reach, y + up * (reach + 0.2), z, 0.44, 0.1, 0.1, c.lampPale, 0);
        r3.box(target.x + side * (reach + 0.18), y + up * (reach + 0.02), z, 0.1, 0.44, 0.1, c.lampPale, 0);
      }
    }
  };

  /** Where something will land on the quay: a disc between four corners, closer and closer. */
  const drawLanding = (r3: Renderer3D, x: number, far: number) => {
    const t = Math.max(0, Math.min(1, far));
    const reach = 1.05 + 0.7 * t;
    r3.cylinder(x, QUAY_TOP + 0.03, 0.1, 1.02, 0.02, c.dangerSoft);
    for (let i = 0; i < 4; i++) {
      const angle = Math.PI / 4 + (i * Math.PI) / 2;
      r3.push();
      r3.translate(x + Math.cos(angle) * reach, QUAY_TOP + 0.08, 0.1 + Math.sin(angle) * reach);
      r3.rotateY(-angle);
      r3.box(0, 0, 0, 0.16, 0.08, 0.6, c.danger);
      r3.pop();
    }
  };

  /** Arrows on the water, from a ship to the quay: this lane is about to be used. */
  const drawLaneMark = (r3: Renderer3D, x: number, d: number) => {
    r3.box(x, 0.04, -(d + 1.5) / 2, LANE * 0.8, 0.02, d - 1.5, c.dangerSoft);
    for (let at = 3.5; at < d; at += 3) {
      for (let side = -1; side <= 1; side += 2) {
        r3.push();
        r3.translate(x + side * 0.28, 0.1, -at);
        r3.rotateY(side * 0.8);
        r3.box(0, 0, 0, 0.16, 0.04, 0.9, c.danger);
        r3.pop();
      }
    }
    drawLanding(r3, x, 1);
  };

  const drawRockets = (r3: Renderer3D, still: boolean) => {
    for (const { x, d, vx, vd, power } of game.rockets) {
      const y = heightAt(d);
      const falling = vd < 0;
      r3.push();
      r3.translate(x, y, -d);
      r3.rotateY(-Math.atan2(vx, Math.abs(vd) + 0.01));
      r3.rotateX((falling ? -1 : 1) * Math.atan(0.082 + 0.056 * d));
      if (falling) r3.rotateY(Math.PI);
      if (falling) r3.box(0, 0, 0, 0.2, 0.2, 0.5, c.lampPale);
      else {
        r3.box(0, 0, 0, 0.22, 0.22, 0.62, c.danger);
        r3.box(0, 0, -0.42, 0.16, 0.16, 0.24, c.rocket);
        if (power === 'bounce') r3.box(0, 0, 0.05, 0.34, 0.34, 0.12, c.brass);
        if (power === 'rain') r3.box(0, 0, -0.2, 0.36, 0.12, 0.2, c.papers.shield.light);
      }
      if (!still) for (let i = 0; i < c.trail.length; i++) r3.box(0, 0, 0.55 + i * 0.42, 0.24 - i * 0.045, 0.24 - i * 0.045, 0.36, c.trail[i], 0);
      r3.pop();
      glow(r3, x, y, -d + 0.2, 1.5);
      if (!falling) r3.shadow(x, 0.03, -d, 0.9, 2.4);
    }
  };

  const drawPuffs = (r3: Renderer3D, still: boolean) => {
    for (const { x, d } of game.puffs) {
      const y = puffHeight(d);
      const turn = still ? 0 : game.time * 7 + x;
      r3.push();
      r3.translate(x, y, -d);
      egg(r3, 0, 0, 0, 1.15, 0.92, 1, c.windPale);
      // Curls of wind behind it, and a mouth: it is a breath, not a ball.
      r3.box(0, -0.05, 0.5, 0.3, 0.26, 0.08, c.papers.diver.body);
      for (let i = 0; i < 3; i++) {
        const angle = turn + i * 2.1;
        slat(r3, Math.cos(angle) * 0.72, 0.2 + Math.sin(angle) * 0.5, -0.4 - i * 0.3, 0.5, 0.12, 0.12, angle + Math.PI / 2, c.wind);
      }
      r3.pop();
      r3.box(x, 0.05, -d, 1.2, 0.02, 0.9, c.under);
      drawLanding(r3, x, d / 16);
    }
  };

  const drawDrops = (r3: Renderer3D, still: boolean) => {
    for (const { x, d, power } of game.drops) {
      const y = d > 0 ? puffHeight(d) : QUAY_TOP + 0.55;
      r3.push();
      r3.translate(x, y, -d);
      if (!still) r3.rotateY(Math.sin(game.time * 2.4) * 0.5);
      // A parcel under a parasol: never mistaken for a puff.
      r3.box(0, 0, 0, 0.72, 0.72, 0.5, c.danger, 0.1);
      const mark = 0.27;
      if (power === 'fan') for (let i = -1; i <= 1; i++) slat(r3, i * 0.14, 0, mark, 0.09, 0.48, 0.06, -i * 0.5, c.lampPale);
      else if (power === 'bounce') {
        slat(r3, 0, 0.14, mark, 0.46, 0.09, 0.06, 0.5, c.lampPale);
        slat(r3, 0, -0.04, mark, 0.46, 0.09, 0.06, -0.5, c.lampPale);
        slat(r3, 0, -0.2, mark, 0.4, 0.09, 0.06, 0.5, c.lampPale);
      } else for (let i = 0; i < 3; i++) r3.box((i - 1) * 0.2, i === 1 ? -0.08 : 0.08, mark, 0.09, 0.26, 0.06, c.lampPale);
      r3.box(0, 0.62, 0, 0.05, 0.6, 0.05, c.woodLight);
      r3.cone(0, 1.02, 0, 0.85, 0.42, c.lampPale);
      r3.pop();
      glow(r3, x, y, -d - 0.4, 2.6);
      r3.box(x, d > 1 ? 0.05 : QUAY_TOP + 0.03, -d, 1.1, 0.02, 1.1, c.aim);
    }
  };

  const drawShelters = (r3: Renderer3D) => {
    for (let s = 0; s < SHELTERS.length; s++) {
      const x = SHELTERS[s];
      const width = SHELTER_COLUMNS * BLOCK;
      r3.box(x, 0.14, -SHELTER_D, width + 0.7, 0.16, 0.9, c.woodDark);
      r3.box(x, 0.23, -SHELTER_D, width + 0.5, 0.06, 0.7, c.woodLight);
      for (let side = -1; side <= 1; side += 2) r3.box(x + side * (width / 2 + 0.1), 0.8, -SHELTER_D, 0.12, 1.5, 0.12, c.screenEdge, 0);
      for (let i = 0; i < SHELTER_COLUMNS; i++) {
        const left = x + (i + 0.5 - SHELTER_COLUMNS / 2) * BLOCK;
        const blocks = game.shelters[s][i];
        for (let row = 0; row < blocks; row++) {
          const color = c.screen[(s + i + row) % c.screen.length];
          r3.box(left, 0.58 + row * 0.6, -SHELTER_D, BLOCK - 0.05, 0.55, 0.14, color, 0);
          r3.box(left, 0.58 + row * 0.6, -SHELTER_D + 0.08, 0.05, 0.55, 0.04, c.screenEdge);
        }
        // A torn edge tells a broken column from one that was never there.
        if (blocks < 2) slat(r3, left, 0.34 + blocks * 0.6, -SHELTER_D, 0.24, 0.24, 0.1, Math.PI / 4, c.screenEdge);
      }
    }
  };

  const drawShow = (r3: Renderer3D, still: boolean) => {
    for (const { kind, x, d, age } of show.leavers) {
      if (isGiant(kind)) {
        const t = still ? 0 : age / GIANT_LEAVE_TIME;
        const away = Math.max(0, t - 0.35) / 0.65;
        r3.push();
        r3.translate(x, heightAt(d) + away * away * 16, -d - away * 14);
        r3.rotateX(0.5 * Math.sin(Math.PI * Math.min(1, t / 0.35)));
        r3.scale(Math.max(0.05, 1 - away * 0.8));
        drawBody(r3, c, kind, game.time, false);
        r3.pop();
        continue;
      }
      const t = age / LEAVE_TIME;
      const away = Math.max(0, t - 0.45) / 0.55;
      r3.push();
      r3.translate(x, heightAt(d) + away * away * 7, -d - away * away * 6);
      r3.scale(Math.max(0.05, 1 - away * 0.75));
      drawVisitor(r3, c, c.papers[kind], still ? 0.2 : t);
      r3.pop();
    }
    if (still) return;
    for (const bit of show.bits) {
      if (bit.life <= 0) continue;
      const size = bit.size * Math.min(1, (bit.life / bit.span) * 2.5);
      r3.push();
      r3.translate(bit.x, Math.max(0.1, heightAt(bit.d) + bit.y), -bit.d);
      r3.rotateX(bit.turn);
      r3.rotateZ(bit.turn * 0.7);
      r3.box(0, 0, 0, size * 1.5, size, 0.04, c.confetti[bit.tone % c.confetti.length]);
      r3.pop();
    }
  };

  const drawBouquet = (r3: Renderer3D, still: boolean) => {
    const { bouquet } = game;
    if (!bouquet) return;
    const t = still ? 1 : Math.min(1, bouquet.timer / (BOUQUET_TIME * 0.7));
    const reach = BOUQUET_REACH * t;
    const y = heightAt(bouquet.d);
    egg(r3, bouquet.x, y, -bouquet.d, reach * 2, reach * 2, 1.4, c.bouquet);
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * 2 * Math.PI;
      const color = c.confetti[i % c.confetti.length];
      for (let k = 1; k <= 3; k++) {
        const far = reach * (0.4 + k * 0.2);
        slat(r3, bouquet.x + Math.cos(angle) * far, y + Math.sin(angle) * far, -bouquet.d + 1, 0.7, 0.16, 0.16, angle, color);
      }
    }
    glow(r3, bouquet.x, y, -bouquet.d + 0.4, reach * 2.6);
  };

  const drawPlayer = (r3: Renderer3D, still: boolean) => {
    const over = game.phase === 'winning' || game.phase === 'won';
    const hop = still ? 0 : Math.max(0, 1 - show.lost / 0.5);
    r3.push();
    r3.translate(game.cart, QUAY_TOP + 0.35 * Math.sin(Math.PI * hop), 0);
    r3.scale(1.18);
    drawCart(r3, c, {
      time: still ? 0 : game.time, lanterns: game.lanterns, most: game.rules.lanterns, lean: still ? 0 : show.lean, roll: still ? 0 : show.roll,
      recoil: still ? 0 : Math.max(0, 1 - show.launched / RECOIL_TIME), power: game.power, startled: hop, joy: over && !still ? 1 : 0,
    });
    r3.pop();
    // The lantern that was lost floats up to the sky, and the cart is safe under a ring for a while.
    if (!still && show.lost < 1.6) drawCartLantern(r3, c, game.cart + Math.sin(show.lost * 5) * 0.3, 2.6 + show.lost * 3.4, 0.4, true, 1.2 - show.lost * 0.4);
    if (game.safe > 0) {
      for (let i = 0; i < 10; i++) {
        const angle = (i / 10) * 2 * Math.PI + (still ? 0 : game.time * 1.5);
        r3.box(game.cart + Math.sin(angle) * 1.7, QUAY_TOP + 0.35, 0.4 + Math.cos(angle) * 1.2, 0.16, 0.16, 0.16, c.lampPale, 0);
      }
    }
  };

  return {
    draw(r3) {
      if (r3.theme !== theme) {
        theme = r3.theme;
        c = createPalette(theme);
        look = { background: c.sky[c.sky.length - 1], light: [-0.35, 0.75, 0.6], ambient: 0.6, shadow: c.glow };
      }
      const still = r3.reducedMotion;
      r3.begin(camera, look);
      drawBay(r3, c, still ? 0 : game.time);
      r3.box(game.cart, 0.035, -12.5, 0.9, 0.02, 21, c.aim);
      const { giant } = game;
      if (giant) {
        r3.shadow(giant.x, 0.03, -giant.d, 12, 7);
        for (let i = 0; i < 3; i++) r3.box(giant.x, 0.05, -giant.d + i * 1.4, 8 - i * 2, 0.02, 0.6, c.papers.golden.body);
        r3.push();
        // They arrive with the announcement, from the top of the sky.
        const coming = game.phase === 'announce' && !still ? Math.max(0, game.timer / 2.4) ** 2 : 0;
        r3.translate(giant.x, heightAt(giant.d) + 0.6 + coming * 20 + (still ? 0 : Math.sin(game.time * 1.3) * 0.2), -giant.d - coming * 12);
        const swell = giant.blow > 0 ? 1 - giant.blow / (game.rules.inhale + 0.2) : 0;
        drawGiant(r3, c, giant, { time: still ? 0 : game.time, struck: still ? 0 : Math.max(0, 1 - show.struck / 0.2), swell });
        r3.pop();
        for (const lane of giant.lanes) drawLaneMark(r3, laneX(lane), giant.d);
      }
      drawShips(r3, still);
      drawRockets(r3, still);
      drawPuffs(r3, still);
      drawDrops(r3, still);
      drawShelters(r3);
      drawBouquet(r3, still);
      drawShow(r3, still);
      drawPlayer(r3, still);
    },
    cartAt: (x) => (x - VIEW.width / 2) * metres,
  };
}

/** What never plays: sky, moon, hills, village, water, lanes and quay. */
function drawBay(r3: Renderer3D, c: Palette, time: number): void {
  // The sky is a wall of bands, from the horizon up. A cut edge would draw a line between two of them, as between those of the sea.
  // The last one goes on above the view, where the scene melts into the rest of the screen.
  const band = 66 / c.sky.length;
  for (let i = 0; i < c.sky.length; i++) {
    const more = i === c.sky.length - 1 ? 30 : 0;
    r3.box(0, (i + 0.5) * band - 1 + more / 2, -BACKDROP, 130, band + 0.05 + more, 1, c.sky[i], 0);
  }
  for (const { x, y, size } of STARS) r3.box(x, y, -BACKDROP + 1.5, size, size, 0.2, c.star, 0);
  egg(r3, -24, 39, -BACKDROP + 6, 9, 9, 3, c.moon);
  egg(r3, -26, 40.6, -BACKDROP + 7.4, 1.9, 1.7, 1, c.crater);
  egg(r3, -22.4, 37.2, -BACKDROP + 7.4, 2.6, 2.2, 1, c.crater);
  glow(r3, -24, 39, -BACKDROP + 5, 27);
  HILLS.forEach(([x, half, height], i) => {
    egg(r3, x, 0, -BACKDROP + 12 + i, half * 2, height * 2, 8, c.hills[i % 2]);
    // Windows of the village, far away.
    for (let k = -2; k <= 2; k++) r3.box(x + k * half * 0.24, height * (0.34 - Math.abs(k) * 0.06), -BACKDROP + 17 + i, 0.5, 0.5, 0.3, c.lamp, 0);
  });

  // The water, darker near the quay, takes the colour of the sky at the horizon.
  let from = 0;
  c.sea.forEach((color, i) => {
    const length = i === c.sea.length - 1 ? BACKDROP - from : 4 + i * 3.4;
    r3.box(0, -0.5, 6 - from - length / 2, 130, 1, length + 0.02, color, 0);
    from += length;
  });
  // The moon on the water: a path that runs from it to the eye.
  r3.push();
  r3.translate(0, 0, EYE.back);
  r3.rotateY(Math.atan(24 / (BACKDROP - 6 + EYE.back)));
  r3.shadow(0, 0.02, -88, 7, 110);
  for (let i = 0; i < 9; i++) r3.box(Math.sin(i * 2.4 + time * 0.9) * 0.8, 0.05, -44 - i * i * 1.1, 2.4 + (i % 3), 0.02, 0.3 + i * 0.1, c.dot);
  r3.pop();
  for (let lane = 0; lane < LANES; lane++) {
    if (lane % 2 === 0) r3.box(laneX(lane), 0.02, -14, LANE, 0.02, 25, c.lane);
    // A buoy marks the far end of each lane.
    r3.cone(laneX(lane), 0.4, -26.8, 0.36, 0.8, lane % 2 === 0 ? c.lamp : c.danger);
  }
  for (let i = 0; i < 26; i++) {
    const z = -3 - ((i * 17) % 44);
    const x = ((i * 29) % 37) - 18 + Math.sin(time * 0.8 + i) * 0.7;
    r3.box(x, 0.04, z, 1.1 + (i % 3) * 0.5, 0.02, 0.09, c.ripple);
  }

  for (const [x, d, size] of HOUSES) drawHouse(r3, c, x, d, size);
  for (const [x, d, way] of BOATS) {
    const y = 0.25 + Math.sin(time * 1.1 + x) * 0.08;
    egg(r3, x, y, -d, 3.2, 0.9, 1.2, c.woodDark);
    r3.box(x + way * 0.2, y + 0.75, -d, 1.3, 0.7, 0.8, c.roof, 0.15);
    r3.box(x - way * 1.2, y + 0.9, -d, 0.07, 1.3, 0.07, c.wood);
    r3.box(x - way * 1.2, y + 1.4, -d + 0.1, 0.4, 0.46, 0.4, c.lamp);
    glow(r3, x - way * 1.2, y + 1.4, -d, 2.2);
    r3.shadow(x - way * 1.2, 0.03, -d + 2, 1, 4);
  }

  // The quay: boards across, down to where the scene has melted away, bollards, and the garland of the festival.
  for (let i = 0; i < 10; i++) r3.box(0, QUAY_TOP / 2 - 0.2, -1.05 + i * 1.42, 40, QUAY_TOP + 0.4, 1.36, c.plank[i % c.plank.length]);
  r3.box(0, QUAY_TOP - 0.05, -1.85, 40, 0.24, 0.22, c.woodLight);
  for (let side = -1; side <= 1; side += 2) {
    r3.cylinder(side * 8, QUAY_TOP + 0.3, -1.3, 0.26, 0.6, c.woodDark);
    r3.cylinder(side * 8, QUAY_TOP + 0.62, -1.3, 0.34, 0.12, c.brass);
  }
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 2.1;
    const sag = 0.18 * Math.cos(i * Math.PI) + Math.sin(time * 1.6 + i) * 0.04;
    egg(r3, x, QUAY_TOP + 0.75 + sag, 4.6, 0.52, 0.56, 0.52, c.confetti[i % c.confetti.length]);
    r3.box(x, QUAY_TOP + 1.08 + sag, 4.6, 0.2, 0.1, 0.2, c.woodDark, 0);
    if (i < 6) slat(r3, x + 1.05, QUAY_TOP + 1.14, 4.6, 2.15, 0.05, 0.05, Math.sin(time * 1.6 + i) * 0.02, c.woodDark);
    glow(r3, x, QUAY_TOP + 0.75 + sag, 4.4, 1.5);
    r3.shadow(x, QUAY_TOP + 0.01, 4.8, 1.5, 1.2);
  }
  // Boxes of rockets, ready for the night.
  r3.box(-6.1, QUAY_TOP + 0.45, 3, 1.5, 0.9, 1, c.wood, 0.06);
  r3.box(-6.1, QUAY_TOP + 0.5, 3.52, 1.3, 0.14, 0.06, c.woodLight);
  for (let i = 0; i < 4; i++) {
    r3.cylinder(-6.6 + i * 0.33, QUAY_TOP + 1.05, 3, 0.13, 0.5, c.confetti[i]);
    r3.cone(-6.6 + i * 0.33, QUAY_TOP + 1.42, 3, 0.18, 0.26, c.danger);
  }
}

/** House on stilts with a bent roof and a lit window. */
function drawHouse(r3: Renderer3D, c: Palette, x: number, d: number, size: number): void {
  const z = -d;
  for (let side = -1; side <= 1; side += 2) r3.box(x + side * size * 0.4, 0.4, z + size * 0.35, 0.16, 1, 0.16, c.woodDark, 0);
  r3.box(x, 0.9, z, size * 1.25, 0.18, size, c.wood);
  r3.box(x, 0.98 + size * 0.36, z, size, size * 0.72, size * 0.8, c.wall);
  for (let side = -1; side <= 1; side += 2) slat(r3, x + side * size * 0.34, 1.16 + size * 0.86, z, size * 0.95, 0.16, size * 1.1, -side * 0.52, c.roof);
  r3.box(x, 1.05 + size * 0.34, z + size * 0.41, size * 0.34, size * 0.36, 0.06, c.lampPale);
  r3.box(x, 1.05 + size * 0.34, z + size * 0.43, size * 0.36, 0.06, 0.06, c.woodDark);
  r3.box(x, 1.05 + size * 0.34, z + size * 0.43, 0.06, size * 0.36, 0.06, c.woodDark);
  glow(r3, x, 1.05 + size * 0.34, z + size * 0.5, size * 1.2);
  r3.shadow(x, 0.03, z + size, size * 0.7, 3.4);
  const lamp = x > 0 ? x - size * 0.7 : x + size * 0.7;
  r3.cylinder(lamp, 1.7, z + size * 0.5, 0.22, 0.46, c.danger);
}
