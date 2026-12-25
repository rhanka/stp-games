import { actionOf, omenOf } from '../../../core/rhythm';
import { drawGust } from '../../../gl3d/hazards';
import type { Flat, Obstacle, Obstacles, Solid } from './obstacle';
import { slope } from './slope';

const gusts: Obstacle = {
  solid({ r3, world: { time }, stage, tones: { specks, ground }, trap, y, z, still, items, tools: { COLUMNS, MIDDLE } }) {
    const [{ at }] = trap.cells;
    drawGust(r3, MIDDLE, COLUMNS, y, z, trap.way === -1 ? -1 : 1, omenOf(trap, at, time), actionOf(trap, at, time), still ? 0 : stage.clock, ground.path.mark, specks.dust);
    items();
  },
  flat({ r, world: { time }, tones: { specks, ground }, trap, feet, items, tools: { drawArrow, CELL, WIDTH } }) {
    const { way, cells: [{ at }] } = trap;
    const omen = omenOf(trap, at, time);
    const act = actionOf(trap, at, time);
    for (let i = 0; i < 3; i++) drawArrow(r, (i + 0.5) * 3 * CELL, feet, way < 0 ? 'left' : 'right', ground.path.mark);
    const long = act >= 0 ? 56 : 8 + 12 * omen;
    for (let i = 0; i < 8 && (omen > 0 || act >= 0); i++) {
      const along = (time * (act >= 0 ? 360 : 80) + i * 116) % WIDTH;
      r.rect((way < 0 ? WIDTH - along : along) - long / 2, feet - 24 + (i % 4) * 10, long, 2.5, specks.dust);
    }
    items();
  },
};

/** The cracks of a thin block, one after the other: from its middle to the right and to the near side, how long and how deep. The first ones run along its edges, where the hero does not hide them. */
const LINES = [[0, 0.4, 0.92, 0.09], [-0.42, 0, 0.08, 0.88], [0.42, 0.04, 0.08, 0.8], [0, 0, 0.5, 0.07], [0.22, 0.17, 0.07, 0.36], [-0.2, -0.18, 0.07, 0.38], [-0.3, 0.2, 0.3, 0.07], [0.28, -0.24, 0.32, 0.07], [-0.02, 0.32, 0.07, 0.24]] as const;
/** What is left of it on the water. */
const BITS = [[-0.34, -0.28, 0.16, 0.12], [0.36, 0.3, 0.14, 0.16], [0.3, -0.34, 0.1, 0.1]] as const;
const clamp = (broken: number) => Math.min(1, Math.max(0.001, broken));
/** Each block: thick, or how far it is broken, from 0 to 1. The first crack comes with the step, on the same picture as its sound. */
const eachBlock = <T extends Solid | Flat>(row: T, draw: (row: T, x: number, thick: boolean, broken: number) => void) => {
  const { lane, trap, world: { time }, tools: { OFF, isThick } } = row;
  for (const item of lane.items) draw(row, item.at - OFF, isThick(trap, item), item.dive ? clamp((time - item.dive.at) / trap.hot) : 0);
};
const cracks: Obstacle = {
  solid: (row) => eachBlock(row, ({ r3, world: { time }, z, still, tones: { colorOf } }, x, thick, broken) => {
    if (thick) {
      // High and under snow, with a heap at two corners.
      r3.box(x, 0.02, z, 1, 0.16, 0.96, colorOf('u'));
      r3.box(x, 0.17, z, 0.96, 0.16, 0.92, colorOf('w'));
      for (let side = -1; side <= 1; side += 2) r3.box(x + side * 0.34, 0.3, z - 0.3, 0.26, 0.14, 0.24, colorOf('w'));
      return;
    }
    if (broken >= 1) {
      for (const [right, near, long, deep] of BITS) r3.box(x + right, 0.04, z + near, long, 0.06, deep, colorOf('i'));
      return;
    }
    const at = x + (still || broken === 0 ? 0 : 0.02 * Math.sin(time * 45));
    r3.box(at, 0.2, z, 0.92, 0.08, 0.88, colorOf('i'));
    if (broken === 0) r3.box(at - 0.2, 0.243, z - 0.2, 0.3, 0.01, 0.06, colorOf('w'));
    else for (const [right, near, long, deep] of BITS) r3.box(x + right * 1.45, 0.28 + (still ? 0 : 0.1 * Math.abs(Math.sin(time * 9 + right * 7))), z + near * 1.45, long * 1.4, 0.06, deep * 1.4, colorOf('w'));
    if (broken > 0) LINES.forEach(([right, near, long, deep], i) => {
      if (broken * LINES.length > i) r3.box(at + right, 0.246, z + near, long, 0.012, deep, colorOf('n'));
    });
  }),
  flat: (row) => eachBlock(row, ({ r, world: { time }, feet, still, tones: { colorOf, shadow }, tools: { screenX, CELL, ROW_DEPTH } }, x, thick, broken) => {
    const box = (right: number, near: number, long: number, deep: number, letter: string, up = 0) =>
      r.rect(screenX(at + right - long / 2), feet + (near - deep / 2) * ROW_DEPTH - up, long * CELL, deep * ROW_DEPTH, letter ? colorOf(letter) : shadow);
    let at = x;
    if (thick) {
      box(0, 0.06, 1, 0.92, 'u');
      box(0, -0.06, 0.96, 0.84, 'w', 3);
      for (let side = -1; side <= 1; side += 2) box(side * 0.32, -0.34, 0.26, 0.2, 'W', 6);
      return;
    }
    if (broken >= 1) {
      for (const [right, near, long, deep] of BITS) box(right, near, long, deep, 'i');
      return;
    }
    if (broken > 0 && !still) at += 0.02 * Math.sin(time * 45);
    box(0, 0.05, 0.92, 0.84, '');
    box(0, 0, 0.92, 0.84, 'i');
    if (broken === 0) box(-0.2, -0.2, 0.3, 0.06, 'w');
    // Splinters all around, which the hero does not hide.
    else for (const [right, near, long, deep] of BITS) box(right * 1.45, near * 1.45, long * 1.4, deep * 1.4, 'w', still ? 0 : 4 * Math.abs(Math.sin(time * 9 + right * 7)));
    if (broken > 0) LINES.forEach(([right, near, long, deep], i) => {
      if (broken * LINES.length > i) box(right, near, long, deep, 'n');
    });
  }),
};

export const obstacles: Obstacles = { rollers: slope, gusts, cracks };
