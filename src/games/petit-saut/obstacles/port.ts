import { actionOf, burst, omenOf } from '../../../core/rhythm';
import { drawFlood } from '../../../gl3d/hazards';
import type { FlatItem, Obstacle, Obstacles, SolidItem } from './obstacle';

const SOFT = { radius: 3 };

const waves: Obstacle = {
  solid({ r3, world: { time }, tones: { specks, ground, bank }, trap, y, z, tools: { COLUMNS, MIDDLE } }) {
    const [{ at }] = trap.cells;
    drawFlood(r3, MIDDLE, COLUMNS, y, z, omenOf(trap, at, time), actionOf(trap, at, time), ground.stream.base, specks.drop, bank);
  },
  flat({ r, world: { time }, tones: { specks, ground, bank }, trap, y, tools: { CELL, ROW_DEPTH, WIDTH } }) {
    const [{ at }] = trap.cells;
    const omen = omenOf(trap, at, time);
    const act = actionOf(trap, at, time);
    const high = act < 0 ? 0 : 12 * burst(act);
    for (let i = 0; i < 5 && omen > 0; i++) r.rect(((i + 0.5 - omen / 2) * WIDTH) / 5, y - 12 - 24 * omen, (WIDTH / 5) * omen, 24 * omen, ground.stream.base, SOFT);
    if (high > 0) {
      r.rect(0, y - ROW_DEPTH - high, WIDTH, ROW_DEPTH + high, ground.stream.base);
      for (let i = 0; i < 9; i++) r.rect(i * CELL + (i % 2) * 12, y - 12 - (i % 3) * 12 - high, 24, 5, specks.drop);
    }
    for (let side = 0; side < 2; side++) {
      const x = side ? WIDTH - 8 : 4;
      r.rect(x, y - 62, 4, 40, bank);
      r.rect(x - 3, y - 30 - 26 * Math.max(omen, act < 0 ? 0 : 1), 10, 7, specks.drop);
    }
  },
};

/** They hang from a crane, far above the picture. */
const ropes: SolidItem = ({ r3, z, tones: { bank } }, _, __, x) => {
  for (let side = -1; side <= 1; side += 2) r3.box(x + side * 1.1, 1.9, z - 0.38, 0.05, 3.4, 0.05, bank);
  r3.box(x, 0.32, z - 0.38, 2.25, 0.08, 0.08, bank);
};
const flatRopes: FlatItem = ({ r, feet, tones: { bank }, tools: { CELL } }, _, x) => {
  for (let side = -1; side <= 1; side += 2) r.rect(x + side * 1.1 * CELL - 1.5, feet - 70, 3, 58, bank);
};
const cranes: Obstacle = {
  solid: ({ items }) => items(undefined, ropes),
  flat: ({ items }) => items(undefined, flatRopes),
};

export const obstacles: Obstacles = { waves, cranes };
