/** The same round with volume: glass bubbles under a reef at sunset, seen from the boat of Lontra. It draws no text. */
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import type { MutableVec3 } from '../../gl3d/types';
import { withAlpha } from '../../gl/color';
import type { Aim } from './aim';
import { drawCreature3D, drawGlass3D } from './creatures3d';
import {
  arch, arrivalOf, BUMP_TIME, BURST_TIME, climbOf, easeOut, type Effects, type Flyer, JOY_TIME, progress, RECOIL_TIME, slideOf, SPLASH_TIME, swayOf,
  waterTime,
} from './effects';
import { CREATURES, type Palette, paletteOf } from './palette';
import { cellX, cellY, columnsOf, EMPTY, flightAt, type GameState, LAUNCH, LINE, ROWS, STRIDE, WIDTH } from './rules';
import { drawScenery, openPlane } from './scenery3d';
import { createBoatCamera, createLens, type Lens, tiltTo, toScene, turnTo } from './space';

/** Above this number of bubbles, those in the air included, the clear ball in front of each creature is left out: only its panes stay. */
const FINE = 40;
/** The next bubble, in the basket. */
const BASKET_AT = { x: -2.95, y: 1.22, z: 0.3 } as const;
const OTTER_AT = { x: 1.75, y: 0.5, z: 0.15 } as const;

export interface View3D extends Lens {
  draw(r3: Renderer3D): void;
}

interface Look { palette: Palette; look: SceneLook }

export function createView3D(state: GameState, effects: Effects, aim: Aim): View3D {
  const camera = createBoatCamera();
  const lens = createLens(camera);
  const point: MutableVec3 = [0, 0, 0];
  const sway = { x: 0, y: 0 };
  const glow: [number, number] = [0, 0];
  const scenery = { now: 0, down: 0, glow };
  let current: Look | null = null;

  const lookOf = (palette: Palette): SceneLook => {
    if (current?.palette !== palette) {
      // The light comes from the player's left: the creatures show their face in the light, and shadows fall to the right.
      current = { palette, look: { background: palette.sky[palette.sky.length - 1], light: [-0.5, 0.8, 0.3], ambient: 0.62, shadow: palette.shadow } };
    }
    return current.look;
  };

  /** A bubble or a creature alone at a place of the scene, turned to the eye. */
  const drawAt = (r3: Renderer3D, p: Palette, kind: number, x: number, y: number, z: number, size: number, pose: number, blink: boolean, glass: boolean, fine = true, spin = 0) => {
    if (size <= 0.02) return;
    r3.push();
    r3.translate(x, y, z);
    r3.rotateY(turnTo(x, z));
    r3.rotateX(tiltTo(y, z));
    if (spin !== 0) r3.rotateZ(spin);
    r3.scale(size);
    drawCreature3D(r3, p, kind, pose, blink);
    if (glass) drawGlass3D(r3, p, kind, fine);
    r3.pop();
  };

  const drawBubbles = (r3: Renderer3D, p: Palette, still: boolean) => {
    const { cells, parity } = state.board;
    let count = effects.flyers.length;
    for (let i = 0; i < cells.length; i++) if (cells[i] !== EMPTY) count++;
    const fine = count <= FINE;
    const slide = still ? 0 : slideOf(effects, state);
    for (let row = 0; row < ROWS; row++) {
      for (let column = 0; column < columnsOf(parity, row); column++) {
        const kind = cells[row * WIDTH + column];
        if (kind === EMPTY) continue;
        const x = cellX(parity, row, column);
        const y = cellY(row) + state.reef;
        if (still) sway.x = sway.y = 0;
        else swayOf(effects, row, column, x, y, sway);
        toScene(x + sway.x, y + slide + sway.y, point);
        const phase = effects.now * 2.2 + row * 1.7 + column * 2.3;
        const size = still ? 1 : arrivalOf(effects, row);
        r3.shadow(point[0] + 0.5, 0.02, point[2] + 0.35, 1.05, 0.75);
        drawAt(r3, p, kind, point[0], point[1], point[2], size, still ? 0 : Math.sin(phase), !still && Math.sin(phase * 0.31) > 0.985, true, fine);
      }
    }
  };

  const drawSplash = (r3: Renderer3D, p: Palette, x: number, z: number, age: number) => {
    if (age > SPLASH_TIME) return;
    const t = progress(age, SPLASH_TIME);
    const wide = 0.35 + 1.15 * easeOut(t);
    r3.cylinder(x, 0.04, z, wide, 0.03, withAlpha(p.foam, 0.55 * (1 - t)));
    r3.cylinder(x, 0.06, z, wide * 0.55, 0.03, withAlpha(p.foam, 0.6 * (1 - t)));
    for (let i = 0; i < 7; i++) {
      const angle = (i * 2 * Math.PI) / 7 + x;
      const side = 0.2 * (1 - t) + 0.03;
      r3.box(x + Math.sin(angle) * wide * 0.75, 0.1 + (1.5 + (i % 3) * 0.35) * Math.sin(Math.PI * t), z + Math.cos(angle) * wide * 0.75, side, side * 1.5, side, p.foam, 0);
    }
  };

  const drawFlyer = (r3: Renderer3D, p: Palette, flyer: Flyer) => {
    const age = effects.now - flyer.at;
    const { x, y, kind } = flyer.place;
    toScene(x, y, point);
    const [sx, sy, sz] = point;
    if (age < 0) {
      drawAt(r3, p, kind, sx, sy, sz, 1, 0, false, true, false);
      return;
    }
    if (flyer.freed && age < BURST_TIME) {
      const t = progress(age, BURST_TIME);
      const way = 0.4 + 0.75 * easeOut(t);
      const side = 0.15 * (1 - t) + 0.02;
      for (let i = 0; i < 8; i++) {
        const angle = (i * Math.PI) / 4 + x;
        r3.box(sx + Math.sin(angle) * way, sy + Math.cos(angle) * way, sz + 0.3 + (i % 3) * 0.2 * t, side, side, side, i % 2 ? p.white : CREATURES[kind].rim, 0);
      }
      r3.sphere(sx, sy, sz, 0.47 + 0.25 * t, withAlpha(CREATURES[kind].rim, 0.35 * (1 - t)));
    }
    const end = waterTime(flyer, sy);
    const px = sx + flyer.vx * Math.min(age, end);
    // A leap comes towards the boat: it is seen to leave the plane of the reef.
    const pz = sz + (flyer.freed ? 1.1 : 0.15) * Math.min(age, end);
    if (age < end) {
      const height = sy + climbOf(flyer, age);
      r3.shadow(px + 0.3, 0.025, pz + 0.2, 0.9, 0.7);
      if (flyer.freed) drawAt(r3, p, kind, px, height, pz, 1.1, Math.sin(age * 20), false, false, true, flyer.spin * age * 0.5);
      else drawAt(r3, p, kind, px, height, pz, 1, Math.sin(age * 14), false, true, false, flyer.spin * age * 0.25);
      return;
    }
    drawSplash(r3, p, px, pz, age - end);
  };

  const drawCurrents = (r3: Renderer3D, p: Palette, still: boolean) => {
    if (state.currents.length === 0) return;
    openPlane(r3);
    for (const { top, bottom, push } of state.currents) {
      const middle = LAUNCH.y - (top + bottom) / 2;
      const height = bottom - top;
      const side = Math.sign(push);
      r3.box(0, middle, -0.12, WIDTH, height, 0.03, p.current);
      for (let row = 0; row < 2; row++) {
        for (let i = 0; i < 5; i++) {
          const place = (((i + row * 0.5 + (still ? 0 : effects.now * 0.9) * side) % 5) + 5) % 5;
          const x = (place / 5 - 0.5) * (WIDTH - 0.9) + 0.35;
          const y = middle + (row - 0.5) * height * 0.5;
          for (let arm = -1; arm <= 1; arm += 2) {
            r3.push();
            r3.translate(x - side * 0.1, y + arm * 0.1, 0);
            r3.rotateZ(-side * arm * 0.85);
            r3.box(0, 0, 0, 0.3, 0.075, 0.06, p.currentMark);
            r3.pop();
          }
        }
      }
    }
    r3.pop();
  };

  const drawLine = (r3: Renderer3D, p: Palette, still: boolean) => {
    openPlane(r3);
    for (let i = 0; i < 14; i++) {
      const wave = still ? 0 : Math.sin(effects.now * 2 + i) * 0.04;
      r3.box(((i + 0.5) / 14 - 0.5) * WIDTH, LAUNCH.y - LINE + wave, 0, 0.27, 0.08, 0.08, p.foam);
    }
    r3.pop();
  };

  /** A bar between two points of the scene. */
  const link = (r3: Renderer3D, ax: number, ay: number, az: number, bx: number, by: number, bz: number, width: number, color: Palette['wood'], round = 0) => {
    const [dx, dy, dz] = [bx - ax, by - ay, bz - az];
    const flat = Math.hypot(dx, dz);
    r3.push();
    r3.translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    r3.rotateY(Math.atan2(dx, dz));
    r3.rotateX(Math.atan2(flat, dy));
    r3.box(0, 0, 0, width, Math.hypot(flat, dy) + width * 0.6, width, color, round);
    r3.pop();
  };

  const drawOtter = (r3: Renderer3D, p: Palette, still: boolean, hand: MutableVec3) => {
    const { now, joyAt, sadAt } = effects;
    const happy = still ? 0 : arch(now - joyAt, JOY_TIME);
    const hop = happy * Math.abs(Math.sin((now - joyAt) * 9));
    const breath = still ? 0 : Math.sin(now * 2.4) * 0.02;
    const sad = !still && now - sadAt < 1.6;
    const { x, z } = OTTER_AT;
    const y = OTTER_AT.y + hop * 0.42;
    r3.shadow(x + 0.2, OTTER_AT.y + 0.005, z + 0.1, 1.5 - hop * 0.4, 1.1 - hop * 0.3);
    r3.push();
    r3.translate(x, y, z);
    // Seen from three quarters, she looks at the slingshot and, when she is glad, at the player.
    r3.rotateY(-0.5 + happy * 0.4);
    r3.push();
    r3.translate(0.25, 0.18, -0.45);
    r3.rotateY(-0.7);
    r3.rotateZ(still ? 0.25 : 0.25 + Math.sin(now * (happy > 0 ? 14 : 2)) * 0.12);
    r3.box(0.45, 0, 0, 1.05, 0.2, 0.3, p.furDark, 0.1);
    r3.pop();
    r3.box(-0.2, 0.08, 0.2, 0.3, 0.18, 0.46, p.furDark, 0.09);
    r3.box(0.2, 0.08, 0.2, 0.3, 0.18, 0.46, p.furDark, 0.09);
    r3.box(0, 0.62, 0, 0.78, 1.15 + breath, 0.66, p.fur, 0.32);
    r3.box(0, 0.58, 0.13, 0.52, 0.9, 0.5, p.furLight, 0.24);
    r3.box(0, 1.12, 0.02, 0.76, 0.2, 0.68, p.scarf, 0.1);
    r3.push();
    r3.translate(0.16, 0.98, 0.36);
    r3.rotateZ(0.3);
    r3.box(0, -0.1, 0, 0.18, 0.34, 0.07, p.scarf, 0.03);
    r3.pop();
    // Head: it follows the aim.
    r3.push();
    r3.translate(0, 1.5 + breath, 0.05);
    r3.rotateY(happy > 0 ? 0 : -state.angle * 0.35);
    r3.rotateX(sad ? 0.22 : -0.12 + happy * 0.1);
    r3.box(0, 0, 0, 0.86, 0.74, 0.74, p.fur, 0.34);
    for (let side = -1; side <= 1; side += 2) {
      r3.box(side * 0.37, 0.2, -0.05, 0.2, 0.2, 0.12, p.furDark, 0.06);
      if (happy > 0.15 || (!still && Math.sin(now * 1.3) > 0.985)) r3.box(side * 0.18, 0.09, 0.37, 0.16, 0.045, 0.03, p.ink);
      else {
        r3.box(side * 0.18, 0.09, 0.355, 0.13, 0.16, 0.06, p.ink, 0.03);
        r3.box(side * 0.18 - 0.03, 0.13, 0.39, 0.045, 0.045, 0.02, p.white);
      }
      r3.box(side * 0.3, -0.14, 0.36, 0.3, 0.02, 0.02, p.furDark);
      r3.box(side * 0.3, -0.2, 0.36, 0.28, 0.02, 0.02, p.furDark);
    }
    r3.box(0, -0.14, 0.28, 0.44, 0.3, 0.28, p.furLight, 0.13);
    r3.box(0, -0.03, 0.42, 0.17, 0.11, 0.08, p.ink, 0.04);
    r3.box(0, -0.2, 0.42, happy > 0 ? 0.18 : 0.12, happy > 0 ? 0.09 : 0.03, 0.02, happy > 0 ? p.scarf : p.ink);
    r3.cylinder(0, 0.33, -0.02, 0.62, 0.06, p.straw);
    r3.box(0, 0.5, -0.02, 0.6, 0.32, 0.6, p.straw, 0.14);
    r3.cylinder(0, 0.4, -0.02, 0.325, 0.09, p.scarf);
    r3.pop();
    r3.pop();
    // One paw on the band, the other one up when the shot was good.
    link(r3, x - 0.42, y + 0.92, z + 0.12, hand[0] + 0.3, hand[1], hand[2] + 0.1, 0.2, p.fur, 0.09);
    r3.box(hand[0] + 0.3, hand[1], hand[2] + 0.1, 0.25, 0.25, 0.25, p.furDark, 0.12);
    const up = y + 0.72 + happy * 0.9;
    link(r3, x + 0.36, y + 0.92, z + 0.2, x + 0.72, up, z + 0.4, 0.2, p.fur, 0.09);
    r3.box(x + 0.72, up, z + 0.4, 0.25, 0.25, 0.25, p.furDark, 0.12);
  };

  const drawSling = (r3: Renderer3D, p: Palette, still: boolean) => {
    const { now } = effects;
    // Pulled back while a finger aims, and thrown forward just after the shot.
    const back = state.phase === 'aim' && aim.held ? 0.32 : 0;
    const kick = still ? 0 : arch(now - effects.shotAt, RECOIL_TIME) * 0.45;
    const pull = back - kick;
    toScene(LAUNCH.x - Math.sin(state.angle) * pull, LAUNCH.y + Math.cos(state.angle) * pull, point);
    const hand: MutableVec3 = [point[0], point[1], point[2] + back];
    const [hx, hy, hz] = hand;
    link(r3, 0, 0.45, -0.15, 0, 0.95, -0.15, 0.2, p.woodDark, 0.06);
    for (let side = -1; side <= 1; side += 2) {
      link(r3, 0, 0.92, -0.15, side * 0.66, 1.62, -0.15, 0.17, p.woodDark, 0.06);
      link(r3, side * 0.66, 1.66, -0.15, hx + side * 0.36, hy - 0.05, hz + 0.05, 0.085, p.scarf);
      r3.box(side * 0.66, 1.62, -0.15, 0.24, 0.13, 0.24, p.rope, 0.05);
    }
    r3.box(hx, hy - 0.42, hz + 0.05, 0.6, 0.1, 0.42, p.scarf, 0.05);
    r3.shadow(0.25, 0.51, 0.05, 1.5, 0.9);

    const swap = still ? 1 : easeOut(progress(now - effects.swappedAt, 0.2));
    const over = Math.sin(Math.PI * swap) * 0.7;
    const { x: bx, y: by, z: bz } = BASKET_AT;
    const mix = (from: number, to: number) => from + (to - from) * swap;
    const puff = still ? 1 : easeOut(progress(now - Math.max(effects.shotAt, effects.changedAt), 0.18));
    if (state.loaded !== EMPTY && state.phase !== 'over') {
      drawAt(r3, p, state.loaded, mix(bx, hx), mix(by, hy) + over, mix(bz, hz), puff, still ? 0 : Math.sin(now * 3), false, true);
    }
    if (state.next !== EMPTY) drawAt(r3, p, state.next, mix(hx, bx), mix(hy, by) + over * 0.4, mix(hz, bz), 1, still ? 0 : Math.sin(now * 2.4 + 1), false, true);
    r3.shadow(bx + 0.25, 0.51, bz + 0.1, 1.9, 1.5);
    r3.cylinder(bx, 0.68, bz, 0.72, 0.4, p.basket);
    r3.cylinder(bx, 0.72, bz, 0.745, 0.07, p.basketDark);
    r3.cylinder(bx, 0.88, bz, 0.78, 0.1, p.basketDark);
    drawOtter(r3, p, still, hand);
  };

  const drawFlight = (r3: Renderer3D, p: Palette, still: boolean) => {
    if (state.phase !== 'flight') return;
    const { x, y } = flightAt(state);
    if (!still) {
      for (let i = 1; i <= 4; i++) {
        const j = Math.max(0, Math.round(state.flown / STRIDE) - i * 7);
        toScene(state.path.x[j], state.path.y[j], point);
        r3.sphere(point[0], point[1], point[2] - 0.1, 0.42 - i * 0.07, withAlpha(CREATURES[state.flying].rim, 0.34 - i * 0.06));
      }
    }
    toScene(x, y, point);
    r3.shadow(point[0] + 0.5, 0.02, point[2] + 0.35, 1.05, 0.75);
    drawAt(r3, p, state.flying, point[0], point[1], point[2], 1, still ? 0 : 1, false, true, true, 0);
  };

  return {
    ...lens,
    draw(r3) {
      const p = paletteOf(r3.theme);
      const still = r3.reducedMotion;
      r3.begin(camera, lookOf(p));
      scenery.now = effects.now;
      scenery.down = state.mode === 'sansfin' ? 0 : state.reef + (still ? 0 : slideOf(effects, state));
      glow[0] = glow[1] = 0;
      if (!still) {
        for (const { x, at } of effects.bumps) {
          const side = x < WIDTH / 2 ? 0 : 1;
          glow[side] = Math.max(glow[side], 1 - progress(effects.now - at, BUMP_TIME));
        }
      }
      drawScenery(r3, p, scenery);
      drawCurrents(r3, p, still);
      drawLine(r3, p, still);
      drawBubbles(r3, p, still);
      drawFlight(r3, p, still);
      if (!still) for (const flyer of effects.flyers) drawFlyer(r3, p, flyer);
      drawSling(r3, p, still);
    },
  };
}
