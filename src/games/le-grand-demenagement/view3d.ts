/** Warm moving room: oak floorboards, a dark moving blanket with straps, kraft cardboard pads, and stacked moving boxes. */
import { mix } from '../../gl/color';
import type { Theme } from '../../gl/types';
import type { BoardSize } from '../../gl3d/board/camera';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import { NIGHT } from '../../grids/outdoors';
import { BOTTOM, CARD, LEFT, PITCH } from '../../patience/table';
import type { Setting } from '../../patience/view3d';
import { C } from './view';

const WARM_DAY = { ...NIGHT, key: { ...NIGHT.key, color: [0.64, 0.59, 0.52] as const }, sky: [0.72, 0.64, 0.52] as const };
const WARM_EVENING = { ...NIGHT, key: { ...NIGHT.key, color: [0.52, 0.43, 0.34] as const }, sky: [0.76, 0.62, 0.51] as const };
const FLOOR = -0.07;

function look({ dark }: Theme, { columns, rows }: BoardSize): SceneLook {
  return {
    mood: dark ? WARM_EVENING : WARM_DAY,
    whole: true,
    stage: { min: [-columns / 2 - 7, FLOOR, -rows / 2 - 6], max: [columns / 2 + 7, 3.8, rows / 2 + 3] },
  };
}

function drawBox(r3: Renderer3D, x: number, z: number, w: number, h: number, d: number, turn: number, strapped: boolean): void {
  r3.push();
  r3.translate(x, FLOOR, z);
  r3.rotateY(turn);
  r3.material('matte');
  r3.box(0, h / 2, 0, w, h, d, C.cardboard, 0.04);
  r3.box(0, h + 0.015, 0, w + 0.02, 0.03, d * 0.22, C.tape, 0.01);
  if (strapped) {
    for (const sx of [-w * 0.28, w * 0.28]) {
      r3.material('cloth', 1);
      r3.box(sx, h / 2 + 0.005, 0, 0.12, h + 0.05, d + 0.04, C.strap, 0.01);
      r3.material('brass');
      r3.box(sx, h + 0.04, d * 0.15, 0.16, 0.05, 0.12, C.buckle, 0.01);
    }
  }
  r3.pop();
}

function still(r3: Renderer3D, { columns, rows }: BoardSize): void {
  const [side, back] = [columns / 2, rows / 2];
  const planks = r3.theme.dark ? C.plankDark : C.plank;
  // Warm oak floor planks across the whole stage.
  for (let i = -9; i <= 13; i++) {
    r3.material('wood', i * 3);
    r3.box(0, FLOOR - 0.12, i * 1.15, 42, 0.24, 1.12, mix(planks[Math.abs(i) % 2], C.seam, 0.08), 0.02);
  }
  // Moving blanket and straps.
  const [half, long] = [side + 0.12, back + 0.12];
  r3.material('cloth', 2);
  r3.box(0, -0.035, 0, 2 * half, 0.06, 2 * long, C.border, 0.02);
  r3.material('felt', 3);
  r3.box(0, -0.028, 0, 2 * half - 0.2, 0.056, 2 * long - 0.2, C.blanket, 0);
  for (const z of [1.02, 0.62]) {
    r3.material('cloth', 4);
    r3.box(0, -0.024, long - z, 2 * half - 0.2, 0.058, 0.18, C.strap, 0);
  }
  for (const end of [-1, 1]) {
    for (let i = 0; i < 24; i++) {
      r3.box(-half + 0.3 + (i * (2 * half - 0.6)) / 23, 0, end * (long - 0.16), 0.13, 0.012, 0.035, C.stitch, 0);
    }
  }
  // Surrounding packed cardboard boxes.
  drawBox(r3, -side - 2.3, -back - 0.6, 2.2, 1.7, 1.8, 0.18, true);
  drawBox(r3, -side - 2.4, -back - 0.6 + 0.1, 1.5, 1.1, 1.4, -0.1, false);
  drawBox(r3, side + 2.4, -back - 0.4, 2.1, 1.5, 1.7, -0.22, true);
  drawBox(r3, -1.8, -back - 2.4, 2.6, 1.35, 1.6, 0.04, true);
  drawBox(r3, 2.1, -back - 2.5, 2.0, 1.15, 1.5, -0.08, false);
}

export const setting: Setting = {
  look,
  still,
  moving(r3, place, { won }) {
    const [right] = place(LEFT + 6 * PITCH, 0);
    const [, front] = place(0, BOTTOM - CARD.height);
    const wide = r3.width > r3.height;
    const [x, z] = wide ? [right + 1.9, 1.5] : [0, front + 1.7];
    const shut = won !== null ? Math.min(1, won * 2.5) : 0;
    const flapAngle = (1 - shut) * 0.9;
    r3.shadow(x, FLOOR + 0.006, z, 1.3, 1.1);
    r3.push();
    r3.translate(x, FLOOR, z);
    r3.rotateY(wide ? -0.3 : -0.12);
    r3.material('matte');
    r3.box(0, 0.34, 0, 1.0, 0.68, 0.82, C.cardboard, 0.03);
    r3.box(0, 0.62, 0, 0.88, 0.16, 0.7, C.cardboardShade, 0.01);
    // Two lid flaps that fold shut when the round is won.
    for (const s of [-1, 1]) {
      r3.push();
      r3.translate(0, 0.68, s * 0.41);
      r3.rotateY(s < 0 ? 0 : Math.PI);
      r3.box(0, Math.sin(flapAngle) * 0.2, -Math.cos(flapAngle) * 0.2, 0.98, 0.035, 0.4, C.cardboard, 0.01);
      r3.pop();
    }
    if (shut > 0.8) {
      r3.material('cloth', 1);
      r3.box(0, 0.36, 0, 0.12, 0.72, 0.86, C.strap, 0.01);
    }
    r3.pop();
  },
  stand(r3, x, z, rise) {
    r3.material('matte');
    r3.box(x, rise / 2 - 0.004, z, 1.08, rise - 0.004, 1.47, C.cardboard, 0.03);
  },
};
