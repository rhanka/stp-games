/** Coastal stone terrace in 3D: tiled courtyard, slate cloth, four ascending limestone stair plinths, and projected badges. */
import { mix } from '../../gl/color';
import type { Theme } from '../../gl/types';
import type { BoardSize } from '../../gl3d/board/camera';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import { NIGHT } from '../../grids/outdoors';
import type { Setting } from '../../patience/view3d';
import { STAIRS } from './rules';
import { C, drawBadges, PLACES } from './view';

const DAY = { ...NIGHT, key: { ...NIGHT.key, color: [0.62, 0.6, 0.55] as const }, sky: [0.68, 0.7, 0.74] as const };
const EVENING = { ...NIGHT, key: { ...NIGHT.key, color: [0.5, 0.44, 0.38] as const }, sky: [0.6, 0.62, 0.74] as const };
const FLOOR = -0.07;

function look({ dark }: Theme, { columns, rows }: BoardSize): SceneLook {
  return {
    mood: dark ? EVENING : DAY,
    whole: true,
    stage: { min: [-columns / 2 - 7, FLOOR, -rows / 2 - 6], max: [columns / 2 + 7, 3.6, rows / 2 + 3] },
  };
}

function still(r3: Renderer3D, { columns, rows }: BoardSize, slots: readonly { readonly x: number; readonly z: number }[]): void {
  const [side, back] = [columns / 2, rows / 2];
  const tiles = r3.theme.dark ? C.tileDark : C.tile;
  r3.material('matte');
  r3.box(0, FLOOR - 0.14, 0, 44, 0.28, 36, tiles[1], 0);
  for (let gx = -9; gx <= 9; gx++) {
    for (let gz = -7; gz <= 7; gz++) {
      if ((gx + gz) % 2 === 0) r3.box(gx * 2.1, FLOOR - 0.005, gz * 2.1, 2.04, 0.02, 2.04, mix(tiles[0], C.grout, 0.08), 0.01);
    }
  }
  const [half, long] = [side + 0.12, back + 0.12];
  r3.material('cloth', 2);
  r3.box(0, -0.035, 0, 2 * half, 0.06, 2 * long, C.border, 0.02);
  r3.material('felt', 3);
  r3.box(0, -0.028, 0, 2 * half - 0.2, 0.056, 2 * long - 0.2, C.cloth, 0);
  for (const end of [-1, 1]) {
    for (let i = 0; i < 24; i++) {
      r3.box(-half + 0.3 + (i * (2 * half - 0.6)) / 23, 0, end * (long - 0.16), 0.13, 0.012, 0.035, C.gold, 0);
    }
  }
  // Four ascending limestone stair risers behind the four staircases.
  r3.material('matte');
  for (let s = 0; s < STAIRS; s++) {
    const { x, z } = slots[s];
    const h = 0.2 + s * 0.22;
    r3.box(x, h / 2 - 0.04, z - 1.15, 0.96, h, 0.56, C.stone, 0.03);
    r3.box(x, h - 0.02, z - 1.15, 1.0, 0.05, 0.6, C.terra, 0.015);
  }
  // Low stone terrace balustrade flanking the board.
  for (const end of [-1, 1]) {
    r3.box(end * (side + 2.2), 0.35, -back * 0.2, 0.7, 0.85, long * 1.4, C.stone, 0.04);
    r3.box(end * (side + 2.2), 0.8, -back * 0.2, 0.82, 0.09, long * 1.45, C.terra, 0.02);
  }
}

export const setting: Setting = {
  look,
  still,
  over(r, at, scene) {
    drawBadges(r, at, PLACES, scene);
  },
  stand(r3, x, z, rise) {
    r3.material('matte');
    r3.box(x, rise / 2 - 0.004, z, 1.08, rise - 0.004, 1.47, C.stone, 0.03);
    r3.box(x, rise - 0.01, z, 1.1, 0.016, 1.49, C.terra, 0.01);
  },
};
