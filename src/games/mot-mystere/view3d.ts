/**
 * The same flower with real volumes, for the 3D view. The scene fills the top SCENE_H of the
 * view; clue, slots and keyboard are drawn over it by `drawUI` from view.ts, unchanged.
 * One unit is one metre: the pot stands at the origin, the flower head is about 2.8 m up.
 */
import { mix } from '../../gl/color';
import type { Color, Renderer, Theme } from '../../gl/types';
import { createPerspectiveCamera } from '../../gl3d/camera';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import { MAX_MISTAKES, type RoundState } from './rules';
import { createPalette, drawUI, SCENE_H, VIEW, type Palette, type ViewInfo } from './view';

const DROOP = 0.5;
const STEM_BASE_Y = 1.05;
const HEAD_LOCAL_Y = 1.78;
/** Where each fallen petal comes to rest on the ground, by petal index: [x, z, yaw]. */
const RESTING_3D: readonly (readonly [number, number, number])[] = [
  [-1.3, 0.8, 0.4], [-0.7, 1.05, -0.3], [1.2, 0.95, 2.8], [1.7, 0.6, 3.4],
  [-1.9, 0.5, 0.9], [0.9, 1.2, -2.6], [-0.2, 1.3, 0.2], [2.0, 1.05, 3.0],
];

interface Colors extends Palette {
  look: SceneLook;
  hill: Color;
  sunBall: Color;
}

function createColors(theme: Theme): Colors {
  const p = createPalette(theme);
  return {
    ...p,
    look: { background: theme.background, fog: { near: 14, far: 30 } },
    hill: mix(theme.pieces[4], theme.background, 0.45),
    sunBall: mix(theme.pieces[5], theme.background, 0.35),
  };
}

export interface View3D {
  draw(r3: Renderer3D): void;
  /** Texts and buttons over the scene, without a clear. */
  drawOver(r: Renderer, info: ViewInfo): void;
}

const isDrooped = (state: RoundState) => state.mode === 'deviner' && state.over && !state.won;

function headWorld(droop: number): { x: number; y: number } {
  return {
    x: -Math.sin(droop) * HEAD_LOCAL_Y,
    y: STEM_BASE_Y + Math.cos(droop) * HEAD_LOCAL_Y,
  };
}

function petal(r3: Renderer3D, color: Color, scale: number): void {
  r3.scale(0.55 * scale, 1.05 * scale, 0.22 * scale);
  r3.sphere(0, 0, 0, 0.3, color);
}

function drawSideFlower(r3: Renderer3D, c: Colors, x: number, z: number, s: number): void {
  r3.cylinder(x, 0.55 * s, z, 0.045 * s, 1.1 * s, c.leafShade);
  r3.push();
  r3.translate(x, 1.18 * s, z);
  for (let i = 0; i < 5; i++) {
    r3.push();
    r3.rotateZ((i * Math.PI * 2) / 5 - Math.PI / 2);
    r3.translate(0, 0.3 * s, -0.02);
    petal(r3, c.petal, 0.62 * s);
    r3.pop();
  }
  r3.sphere(0, 0, 0.03, 0.17 * s, c.center);
  r3.pop();
}

export function createView3D(getInfo: () => ViewInfo): View3D {
  const camera = createPerspectiveCamera(VIEW, {
    area: { x: 0, y: 0, width: VIEW.width, height: SCENE_H },
    target: [0, 1.5, 0],
    distance: 8.5,
    yaw: -0.16,
    pitch: 0.24,
    fov: (42 * Math.PI) / 180,
    near: 2,
    far: 40,
  });
  let theme: Theme | null = null;
  let colors: Colors;

  return {
    draw(r3) {
      if (r3.theme !== theme) {
        theme = r3.theme;
        colors = createColors(theme);
      }
      const c = colors;
      const info = getInfo();
      const { state } = info;
      const droop = isDrooped(state) ? DROOP : 0;
      const bloom = state.won ? 1 + 0.16 * (r3.reducedMotion ? 1 : info.bloomT) : 1;
      const fallen = state.mode === 'deviner' ? state.mistakes : 0;
      const fallT = r3.reducedMotion ? 1 : info.fallT;
      const falling = fallT < 1 && fallen > 0 ? fallen - 1 : -1;

      r3.begin(camera, c.look);
      // Ground, hills and a pale sun ball.
      r3.box(0, -0.1, 0, 20, 0.2, 12, c.ground);
      r3.push();
      r3.translate(-3.4, 0, -3.8);
      r3.scale(2.4, 0.75, 1.1);
      r3.sphere(0, 0, 0, 1, c.hill);
      r3.pop();
      r3.push();
      r3.translate(3.6, 0, -4.2);
      r3.scale(2.8, 0.9, 1.1);
      r3.sphere(0, 0, 0, 1, c.hill);
      r3.pop();
      r3.sphere(-3.6, 3.6, -5, 0.55, c.sunBall);
      drawSideFlower(r3, c, -2.1, 0.7, 0.85);
      drawSideFlower(r3, c, 2.15, 0.9, 0.7);

      // Pot with its rim and soil.
      r3.shadow(0, 0.01, 0, 2.1, 1.5);
      r3.cylinder(0, 0.48, 0, 0.78, 0.95, c.pot);
      r3.cylinder(0, 0.99, 0, 0.9, 0.18, c.potDark);
      r3.cylinder(0, 1.07, 0, 0.8, 0.08, c.soil);

      // Stem, leaves and flower head as one tilting group.
      r3.push();
      r3.translate(0, STEM_BASE_Y, 0);
      r3.rotateZ(droop);
      r3.cylinder(0, 0.85, 0, 0.06, 1.7, c.leafShade);
      for (const side of [-1, 1] as const) {
        r3.push();
        r3.translate(side * 0.3, 0.55 + (side > 0 ? 0.22 : 0), 0);
        r3.rotateZ(side * -0.75);
        r3.scale(1.5, 0.5, 0.75);
        r3.sphere(0, 0, 0, 0.24, c.leaf);
        r3.pop();
      }
      r3.push();
      r3.translate(0, HEAD_LOCAL_Y, 0);
      for (let i = 0; i < MAX_MISTAKES; i++) {
        if (i < fallen) continue;
        r3.push();
        r3.rotateZ((i * Math.PI) / 4);
        r3.translate(0, 0.52 * bloom, -0.04);
        petal(r3, i % 2 ? c.petal : c.petalShade, bloom);
        r3.pop();
      }
      r3.sphere(0, 0, 0, 0.4 * bloom, c.center);
      r3.sphere(-0.14 * bloom, 0.06, 0.36 * bloom, 0.05, c.ink);
      r3.sphere(0.14 * bloom, 0.06, 0.36 * bloom, 0.05, c.ink);
      r3.pop();
      r3.pop();

      // The falling petal, then the ones already on the ground.
      if (falling >= 0) {
        const head = headWorld(droop);
        const [rx, rz] = RESTING_3D[falling];
        const t = fallT;
        const x = head.x + (rx - head.x) * t + Math.sin(t * Math.PI * 2) * 0.25 * (1 - t);
        const y = head.y + (0.08 - head.y) * t * t;
        const z = rz * t;
        r3.push();
        r3.translate(x, y, z);
        r3.rotateZ(t * 4.2);
        r3.rotateX(0.6);
        petal(r3, c.petal, 1);
        r3.pop();
      }
      for (let i = 0; i < MAX_MISTAKES; i++) {
        if (i >= fallen || i === falling) continue;
        const [x, z, yaw] = RESTING_3D[i];
        r3.push();
        r3.translate(x, 0.07, z);
        r3.rotateY(yaw);
        r3.scale(0.55, 0.22, 1.05);
        r3.sphere(0, 0, 0, 0.3, c.petalShade);
        r3.pop();
      }
    },
    drawOver(r, info) {
      drawUI(r, info);
    },
  };
}
