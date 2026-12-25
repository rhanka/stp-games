/** The same garden in solid things, seen by somebody who sits in the shelter: the clouds float at the far end, each over its row. */
import type { InputEvent, Rect } from '../../core/contract';
import { mix } from '../../gl/color';
import type { Color, Theme } from '../../gl/types';
import { createSeatedCamera } from '../../gl3d/board/camera';
import { seenStep } from '../../gl3d/board/keys';
import { pickGround, project } from '../../gl3d/picking';
import type { MutableVec3, Renderer3D, SceneLook } from '../../gl3d/types';
import { drawDot, isAtRest, lightOf } from '../../tiles/around';
import {
  BLUE, BROWN, COATS, CREAM, DROP, EMPTY, GOLD, GRASS, HELPERS, INK, LEAF, NIGHT, PETALS, PINK, PLANK, RAINBOW, RED, SIGNAL, TRUNK, TUFT, type Tone, WHITE, WOOD, cloudOf, filledOf, rowColor, toneOf,
} from './paint';
import { NONE, ROWS } from './rules';
import { type Helper, LINE, type Place, BED, SIZE, type Shown, bedOf } from './scene';

const PITCH = (52 * Math.PI) / 180;
const CONVERGE = 0.8;
/** Of the middle of a cloud, and of the things that a finger aims at. */
const ALOFT = 0.75;
const THING = 0.2;

/** `spread`: from one row to the next, more than 1 on a screen held flat. */
const xOf = (column: number, spread: number) => (column - (SIZE.columns - 1) / 2) * spread;
const zOf = (line: number) => line - (SIZE.rows - 1) / 2;

const at = (r3: Renderer3D, x: number, y: number, z: number, draw: () => void, turn = 0, size = 1) => {
  r3.push();
  r3.translate(x, y, z);
  if (turn) r3.rotateY(turn);
  if (size !== 1) r3.scale(size);
  draw();
  r3.pop();
};
const egg = (r3: Renderer3D, x: number, y: number, z: number, wide: number, high: number, deep: number, color: Color) => {
  r3.push();
  r3.translate(x, y, z);
  r3.scale(wide, high, deep);
  r3.sphere(0, 0, 0, 1, color);
  r3.pop();
};
/** On the ground, within a circle of 0.36. */
export function drawThing(r3: Renderer3D, thing: string): void {
  if (thing === 'a') {
    r3.material('satin');
    r3.sphere(0, 0.29, 0, 0.29, RED);
    r3.push();
    r3.translate(0, 0.29, 0);
    r3.rotateX(0.5);
    r3.cylinder(0, 0, 0, 0.296, 0.09, WHITE);
    drawDot(r3, 0, 0.27, 0, 0.09, GOLD);
    r3.pop();
  } else if (thing === 'b') {
    r3.material('matte');
    egg(r3, 0, 0.2, 0, 0.2, 0.2, 0.17, BROWN);
    egg(r3, 0, 0.19, 0.09, 0.12, 0.13, 0.1, CREAM);
    r3.sphere(0, 0.47, 0.02, 0.18, BROWN);
    egg(r3, 0, 0.43, 0.16, 0.08, 0.065, 0.06, CREAM);
    drawDot(r3, 0, 0.46, 0.215, 0.025, INK);
    for (const side of [-1, 1]) {
      drawDot(r3, side * 0.14, 0.62, 0, 0.07, BROWN);
      drawDot(r3, side * 0.07, 0.52, 0.17, 0.024, INK);
      egg(r3, side * 0.2, 0.26, 0.06, 0.06, 0.12, 0.07, BROWN);
      egg(r3, side * 0.13, 0.07, 0.17, 0.08, 0.07, 0.11, BROWN);
    }
  } else if (thing === 'c') {
    r3.push();
    r3.translate(0, 0.17, 0);
    r3.rotateX(0.5);
    r3.rotateY(0.25);
    r3.material('matte');
    r3.box(0.015, 0, 0, 0.44, 0.1, 0.54, WHITE, 0.01);
    for (const side of [-1, 1]) r3.box(0, side * 0.06, 0, 0.48, 0.03, 0.58, BLUE, 0.012);
    r3.box(-0.235, 0, 0, 0.035, 0.15, 0.58, BLUE, 0.012);
    r3.cylinder(0.02, 0.08, 0, 0.12, 0.02, GOLD);
    r3.pop();
  } else if (thing === 'd') {
    r3.material('satin');
    r3.cylinder(0, 0.03, 0, 0.36, 0.04, GOLD);
    egg(r3, 0, 0.06, 0, 0.23, 0.27, 0.23, GOLD);
    r3.cylinder(0, 0.09, 0, 0.236, 0.07, RED);
  } else if (thing === 'e') {
    r3.material('satin');
    r3.cylinder(0, 0.19, 0, 0.26, 0.3, RED);
    for (const y of [0.04, 0.34]) r3.cylinder(0, y, 0, 0.28, 0.06, GOLD);
    r3.cylinder(0, 0.375, 0, 0.25, 0.02, CREAM);
    for (const side of [-1, 1]) {
      r3.push();
      r3.translate(side * 0.1, 0.42, 0.02);
      r3.rotateY(side * 0.5);
      r3.box(0, 0, 0, 0.035, 0.035, 0.4, BROWN, 0.015);
      drawDot(r3, 0, 0, -0.2, 0.045, BROWN);
      r3.pop();
    }
  } else if (thing === 'f') {
    r3.material('satin');
    egg(r3, 0, 0.13, 0, 0.34, 0.13, 0.17, BLUE);
    r3.box(0, 0.18, 0, 0.56, 0.05, 0.25, CREAM, 0.03);
    r3.cylinder(0, 0.42, 0, 0.018, 0.5, BROWN);
    r3.material('matte');
    // The sail, three boards one over the other.
    for (let i = 0; i < 4; i++) {
      r3.box(0.13 - i * 0.025, 0.29 + i * 0.1, 0, 0.24 - i * 0.05, 0.095, 0.02, WHITE, 0);
      if (i < 3) r3.box(-0.1 + i * 0.02, 0.29 + i * 0.1, 0, 0.17 - i * 0.045, 0.095, 0.02, GOLD, 0);
    }
  } else {
    const whole = thing === 'g';
    const [wide, high] = whole ? [0.82, 0.03] : [0.42, 0.12];
    r3.material('felt');
    r3.box(0, high / 2, 0, wide, high, 0.72, CREAM, 0.012);
    const stripes = whole ? 4 : 2;
    for (let i = 0; i < stripes; i++) r3.box(((i + 0.5) / stripes - 0.5) * wide, high / 2 + 0.004, 0, wide / stripes / 2, high, 0.726, RED, 0.012);
    for (let i = 0; i < 3; i++) r3.box(0, high + 0.006, ((i + 0.5) / 3 - 0.5) * 0.72, wide + 0.004, 0.004, 0.09, mix(RED, CREAM, 0.35), 0);
  }
}

/** Seen from behind while it leaves, from the front when it comes back. */
function drawHelper(r3: Renderer3D, { kind }: Helper): void {
  const [fur, light] = HELPERS[kind];
  r3.material('satin');
  // A raincoat with its buttons, then boots.
  r3.cone(0, 0.27, 0, 0.24, 0.5, COATS[kind]);
  egg(r3, 0, 0.17, 0, 0.21, 0.15, 0.18, COATS[kind]);
  for (const y of [0.16, 0.27]) drawDot(r3, 0, y, 0.18 - (y - 0.16) * 0.35, 0.025, GOLD);
  for (const side of [-1, 1]) {
    egg(r3, side * 0.09, 0.04, 0.04, 0.07, 0.05, 0.11, INK);
    egg(r3, side * 0.21, 0.28, 0.04, 0.055, 0.11, 0.06, COATS[kind]);
  }
  r3.material('matte');
  r3.sphere(0, 0.54, 0, 0.2, fur);
  for (const side of [-1, 1]) {
    drawDot(r3, side * 0.075, 0.58, 0.178, 0.03, INK);
    if (kind === 0) {
      egg(r3, side * 0.09, 0.85, -0.02, 0.055, 0.2, 0.04, fur);
      egg(r3, side * 0.09, 0.85, 0.015, 0.028, 0.15, 0.02, light);
    } else if (kind === 1) {
      r3.sphere(side * 0.15, 0.71, 0, 0.075, fur);
      drawDot(r3, side * 0.15, 0.71, 0.05, 0.045, light);
    } else if (kind === 2) {
      r3.push();
      r3.translate(side * 0.12, 0.73, 0);
      r3.rotateZ(-side * 0.3);
      r3.cone(0, 0, 0, 0.085, 0.2, fur);
      r3.pop();
      for (const up of [-0.02, 0.02]) r3.box(side * 0.18, 0.51 + up, 0.15, 0.16, 0.01, 0.01, INK, 0);
    }
  }
  if (kind === 3) {
    egg(r3, 0, 0.5, 0.21, 0.11, 0.035, 0.1, light);
    egg(r3, 0, 0.75, -0.02, 0.03, 0.07, 0.05, fur);
  } else {
    egg(r3, 0, 0.49, 0.16, 0.085, 0.06, 0.06, light);
    drawDot(r3, 0, 0.52, 0.215, 0.026, kind === 0 ? PINK : INK);
  }
}

const PUFFS = [[-0.3, -0.02, 0, 0.18], [0.3, -0.02, 0, 0.18], [-0.12, 0.09, -0.02, 0.24], [0.13, 0.07, 0, 0.21], [0, -0.03, 0.09, 0.2]] as const;

function drawCloud(r3: Renderer3D, drops: number, full: number, windy: boolean): void {
  const size = (0.84 + 0.2 * Math.min(1, drops / full)) * (windy ? 1.08 : 1);
  const color = cloudOf(drops, full);
  r3.push();
  r3.scale(size);
  r3.material('matte');
  for (const [x, y, z, radius] of PUFFS) egg(r3, x, y, z, radius, radius * 0.88, radius, color);
  r3.pop();
  // One bead for each drop that it holds, in front of it and turned to who plays. The drop that comes is already there, smaller.
  const step = Math.min(0.2, 0.88 / full);
  r3.push();
  r3.translate(0, -0.26, 0.27);
  r3.rotateX(-PITCH);
  r3.material('satin');
  for (let i = 0; i < full; i++) {
    const [x, filled] = [(i - (full - 1) / 2) * step, filledOf(drops, i, windy)];
    egg(r3, x, 0, -0.03, step * 0.48, step * 0.48, step * 0.2, INK);
    egg(r3, x, 0, 0, step * 0.39, step * 0.39, step * 0.2, EMPTY);
    if (filled > 0) egg(r3, x, 0, 0.03, step * 0.4 * filled, step * 0.4 * filled, step * 0.22, DROP);
  }
  r3.pop();
  if (!windy) return;
  r3.push();
  r3.glow(0.3);
  // Three strokes on each side: the wind is on this one.
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) r3.box(side * (i === 1 ? 0.465 : 0.45), -0.08 + i * 0.13, 0.12, i === 1 ? 0.1 : 0.07, 0.04, 0.04, INK, 0.01);
  r3.pop();
}

function frame(r3: Renderer3D, wide: number, deep: number, thick: number, high: number, color: Color): void {
  for (const side of [-1, 1]) {
    r3.box((side * (wide - thick)) / 2, high / 2 + 0.02, 0, thick, high, deep, color, 0.01);
    r3.box(0, high / 2 + 0.02, (side * (deep - thick)) / 2, wide - 2 * thick, high, thick, color, 0.01);
  }
}

function drawTree(r3: Renderer3D, tone: Tone, high: number): void {
  r3.material('matte');
  r3.cylinder(0, high * 0.22, 0, 0.12, high * 0.45, tone(TRUNK));
  r3.material('leaf');
  for (const [x, y, z, radius] of [[0, 0.72, 0, 0.36], [-0.22, 0.56, 0.08, 0.26], [0.24, 0.58, 0.02, 0.27]]) r3.sphere(x * high, y * high, z * high, radius * high, tone(LEAF));
}

/** What stands around, the far things first: across, away, and how high. */
const TREES = [[-3.4, -4.6, 1.7], [3.2, -4.9, 2], [-4.6, -2.2, 1.6], [4.7, -1.8, 1.8], [-5.6, 0.8, 1.9], [5.8, 1.2, 1.7]];

function drawGarden(r3: Renderer3D, tone: Tone, spread: number, { clouds, full, rain, things, home, won, helped, flowers }: Shown): void {
  r3.material('grass');
  r3.box(0, -0.29, 0, 90, 0.5, 90, tone(GRASS), 0);
  for (let row = 0; row < ROWS; row++) {
    r3.material('grass');
    r3.box(xOf(row, spread), -0.03, zOf(2), spread - 0.06, 0.06, 3, tone(rowColor(row, clouds[row], full)), 0.02);
    if (helped === row) at(r3, xOf(row, spread), 0, zOf(2), () => {
      r3.glow(0.4);
      frame(r3, spread - 0.02, 3.04, 0.09, 0.03, INK);
      frame(r3, spread - 0.04, 3.02, 0.055, 0.05, GOLD);
    });
    // It has rained on an empty row: flowers.
    if (rain[row] > 0 && clouds[row] >= full) for (let i = 0; i < 6; i++) {
      if (things[row + ROWS * (i % 3)] !== NONE) continue;
      at(r3, xOf(row, spread) + (i < 3 ? -0.22 : 0.2), 0, zOf(1 + (i % 3)) + (i < 3 ? 0.12 : -0.14), () => {
        r3.material('leaf');
        r3.cylinder(0, 0.1, 0, 0.015, 0.2, tone(LEAF));
        r3.material('matte');
        // 1.257: a fifth of a turn.
        for (let k = 0; k < 5; k++) drawDot(r3, Math.cos(k * 1.257) * 0.07, 0.21, Math.sin(k * 1.257) * 0.07, 0.05, PETALS[i % 3]);
        drawDot(r3, 0, 0.23, 0, 0.04, i % 3 === 1 ? RED : GOLD);
      });
    }
  }
  // Those of the day, along the shelter.
  for (const [i, column] of bedOf(flowers).entries()) at(r3, xOf(column, spread), 0, zOf(BED), () => {
    r3.material('leaf');
    drawDot(r3, 0, 0.05, 0, 0.08, tone(LEAF));
    r3.material('matte');
    for (let k = 0; k < 5; k++) drawDot(r3, Math.cos(k * 1.257) * 0.07, 0.15, Math.sin(k * 1.257) * 0.07, 0.05, PETALS[i % 3]);
    drawDot(r3, 0, 0.17, 0, 0.04, i % 3 === 1 ? RED : GOLD);
  });
  // The shelter: a floor of boards, and what is already safe along its near side.
  r3.material('wood', 5);
  for (let i = 0; i < 4; i++) r3.box(0, -0.01, zOf(3.65 + i * 0.25), 4 * spread + 0.1, 0.07, 0.235, tone(i % 2 ? PLANK : WOOD), 0.012);
  for (const [i, thing] of home.slice(-12).entries()) at(r3, xOf(((i + 0.5) * ROWS) / 12 - 0.5, spread), 0.03, zOf(4.4), () => drawThing(r3, thing), 0, 0.36);
  r3.material('wood', 9);
  for (let i = -8; i <= 8; i++) r3.box(i * 0.5, 0.2, -3.45, 0.2, 0.5, 0.06, tone(CREAM), 0.03);
  for (const y of [0.1, 0.32]) r3.box(0, y, -3.5, 8.4, 0.08, 0.05, tone(CREAM), 0.01);
  for (const [x, z, high] of TREES) at(r3, x * (z > -4 ? spread : 1), 0, z, () => drawTree(r3, tone, high), x);
  r3.material('matte');
  for (let i = 0; i < 34; i++) {
    const [angle, far] = [i * 2.4, 3.4 + ((i * 7) % 11) * 0.3];
    const [x, z] = [Math.cos(angle) * far, Math.sin(angle) * far];
    if (Math.abs(x) < 2 * spread + 0.3 && Math.abs(z) < 2.8) continue;
    if (i % 3) r3.cone(x, 0.06, z, 0.1, 0.2, tone(TUFT));
    else drawDot(r3, x, 0.04, z, 0.07, tone(PETALS[(i / 3) % 3]));
  }
  if (!won) return;
  r3.push();
  r3.glow(0.25);
  // The rainbow, behind the fence: short boards along an arch.
  for (const [i, color] of RAINBOW.entries()) for (let k = 0; k < 18; k++) {
    const [angle, radius] = [((k + 0.5) / 18) * Math.PI, 3.1 - i * 0.16];
    r3.push();
    r3.translate(Math.cos(angle) * radius, Math.sin(angle) * radius * 0.8 - 0.3, -3.9);
    r3.rotateZ(Math.atan2(Math.cos(angle) * 0.8, -Math.sin(angle)));
    r3.box(0, 0, 0, (Math.PI * radius) / 17, 0.17, 0.05, color, 0);
    r3.pop();
  }
  r3.pop();
}

function drawRain(r3: Renderer3D, spread: number, row: number, strength: number, time: number): void {
  r3.material('satin');
  const count = r3.level === 'plain' || r3.level === 'low' ? 14 : 26;
  for (let i = 0; i < count * strength; i++) {
    const fall = (i * 0.377 + time * 1.5) % 1;
    egg(r3, xOf(row, spread) + (((i * 7) % count) / count - 0.47) * 0.85 * spread, (1 - fall) * 1.05, zOf(0.6 + ((i * 11) % count) / count * 2.8), 0.014, 0.075, 0.014, DROP);
  }
}

/** The light of the morning, of the afternoon, and of the evening. */
const SUNS = [[1.5, 1.4, 1.18], [1.56, 1.5, 1.34], [1.72, 1.24, 0.86]] as const;

const lookOf = ({ dark }: Theme, part: number): SceneLook => ({
  mood: lightOf(dark, SUNS[part], [0.44, 0.52, 0.64]),
  stage: { min: [-6, -0.1, -5.5], max: [6, 2.4, 4] },
  whole: true,
  background: dark ? NIGHT : mix(EMPTY, SIGNAL, 0.35),
  ambient: dark ? 0.42 : 0.55,
});

export function createView3D(first: Place, shownNow: () => Shown) {
  let place = first;
  const flatOf = ({ layout: { x, y, cell, across } }: Place) => ({ scale: cell, x: x + 1.5 * across, y: y + 2 * cell });
  const flat = flatOf(place);
  /** The camera reads it again at each fit. */
  const size = { columns: SIZE.columns, rows: SIZE.rows };
  let spread = 1;
  const widen = () => {
    spread = place.layout.across / place.layout.cell;
    size.columns = SIZE.columns * spread;
  };
  widen();
  const camera = createSeatedCamera(place, size, { fit: place.seated, pitch: PITCH, converge: CONVERGE, tallest: 1.05, arrives: true, flat });
  const point: MutableVec3 = [0, 0, 0];
  let theme: Theme | null = null;
  let look: SceneLook;
  let part = 0;

  return {
    camera,
    /** The outline of the garden, clouds included, as it is seen in the base view. */
    outline(): number[] {
      return [[-2, 0.92, -2.5], [2, 0.92, -2.5], [2, 0, 2.5], [-2, 0, 2.5]].map(([x, y, z]) => [x * spread, y, z]).flatMap(([x, y, z]) => {
        project(camera.base, x, y, z, point);
        return [point[0], point[1]];
      });
    },
    fit(next: Place): void {
      place = next;
      Object.assign(flat, flatOf(place));
      widen();
      camera.fitTo(place.seated, place);
      theme = null;
    },
    /** Where a touch would be in the 2D view. False above the horizon. */
    flatten(x: number, y: number, out: { x: number; y: number }): boolean {
      if (!pickGround(camera, x, y, point, THING)) return false;
      const { layout } = place;
      out.x = layout.x + (point[0] / spread + (SIZE.columns - 1) / 2) * layout.across;
      out.y = layout.y + (point[2] + (SIZE.rows - 1) / 2) * layout.cell;
      return true;
    },
    /** The cloud under a touch, or -1. */
    cloudAt(x: number, y: number): number {
      for (let row = 0; row < ROWS; row++) {
        project(camera, xOf(row, spread), ALOFT, zOf(0), point);
        const [cx, cy] = point;
        project(camera, xOf(row, spread) + 0.45, ALOFT, zOf(0), point);
        if (Math.hypot(x - cx, y - cy) < Math.hypot(point[0] - cx, point[1] - cy)) return row;
      }
      return -1;
    },
    step: (across: number, down: number) => seenStep(SIZE, camera.camera.pose.yaw, across, down),
    centre(at: number): { x: number; y: number } {
      project(camera, xOf(at % ROWS, spread), THING, zOf(LINE(at)), point);
      return { x: point[0], y: point[1] };
    },
    seen({ x, y, width, height }: Rect): Rect {
      const { layout } = place;
      const corners = [[x, y], [x + width, y], [x, y + height], [x + width, y + height]].map(([left, top]) => {
        project(camera, xOf((left - layout.x) / layout.across, spread), 0.1, zOf((top - layout.y) / layout.cell), point);
        return [point[0], point[1]];
      });
      const [left, top] = [0, 1].map((axis) => Math.min(...corners.map((corner) => corner[axis])));
      const [right, bottom] = [0, 1].map((axis) => Math.max(...corners.map((corner) => corner[axis])));
      return { x: left, y: top, width: right - left, height: bottom - top };
    },
    input: (event: InputEvent, isFree: (x: number, y: number) => boolean): boolean => camera.input(event, isFree),
    update: (dt: number, reducedMotion: boolean): void => camera.update(dt, reducedMotion),
    draw(r3: Renderer3D): void {
      if (r3.reducedMotion) camera.update(0, true);
      const shown = shownNow();
      if (r3.theme !== theme || shown.part !== part) {
        ({ theme } = r3);
        ({ part } = shown);
        look = lookOf(theme, part);
      }
      const tone = toneOf(r3.theme.dark);
      const still = isAtRest(r3);
      r3.begin(camera, look);
      drawGarden(r3, tone, spread, shown);
      for (const [index, thing] of shown.things.entries()) {
        const [x, z] = [xOf(index % ROWS, spread), zOf(LINE(index))];
        if (thing !== NONE) at(r3, x, 0.005, z, () => drawThing(r3, thing), thing < 'g' ? ((index * 5) % 7) * 0.09 - 0.27 : 0, thing < 'g' ? 1.12 : 1);
        // It got wet: a puddle, and it will dry.
        if (thing !== NONE && shown.rain[index % ROWS] > 0) at(r3, x, 0, z, () => {
          r3.material('water');
          r3.cylinder(0, 0.006, 0, 0.45 * shown.rain[index % ROWS], 0.012, DROP);
        });
        if (shown.aimed === index) at(r3, x, 0, z, () => {
          r3.glow(0.4);
          frame(r3, 0.96, 0.96, 0.1, 0.03, INK);
          frame(r3, 0.93, 0.93, 0.055, 0.055, SIGNAL);
        });
      }
      for (const helper of shown.helpers) at(r3, xOf(helper.column, spread), 0.03, zOf(helper.line - 0.08), () => {
        if (helper.plays) {
          r3.push();
          r3.glow(0.4);
          r3.cylinder(0, 0.008, 0, 0.42, 0.016, INK);
          r3.cylinder(0, 0.014, 0, 0.38, 0.02, SIGNAL);
          r3.pop();
        }
        r3.translate(0, helper.up, 0);
        r3.push();
        if (helper.leaves) r3.rotateY(Math.PI);
        drawHelper(r3, helper);
        r3.pop();
        if (helper.carries) at(r3, 0, 0.78, 0.05, () => drawThing(r3, helper.carries), 0, 0.7);
      });
      for (let row = 0; row < ROWS; row++) {
        const bob = still ? 0 : 0.03 * Math.sin(shown.time * 1.1 + row * 1.7);
        at(r3, xOf(row + shown.slide[row], spread) + shown.sway[row], ALOFT + bob, zOf(0), () => drawCloud(r3, shown.clouds[row], shown.full, shown.wind.includes(row)));
        // These two will change places: an arrow with two heads, in front of them.
        if (shown.swap === row) at(r3, xOf(row + 0.5, spread), 0.24, zOf(0.5), () => {
          r3.rotateX(-PITCH);
          r3.glow(0.3);
          for (const [size, color, near] of [[1, INK, 0], [0.62, GOLD, 0.03]] as const) {
            r3.box(0, 0, near, 0.36, 0.09 * size, 0.04, color, 0.01);
            for (const side of [-1, 1]) at(r3, side * 0.24, 0, near, () => {
              r3.rotateZ(-side * Math.PI / 2);
              r3.cone(0, 0, 0, 0.12 * size, 0.2 * size, color);
            });
          }
        });
        if (shown.rain[row] > 0) drawRain(r3, spread, row, shown.rain[row], still ? 0 : shown.time);
      }
    },
  };
}
