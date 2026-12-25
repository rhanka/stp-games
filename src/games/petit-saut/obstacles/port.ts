import { actionOf, burst, omenOf } from '../../../core/rhythm';
import { drawFlood } from '../../../gl3d/hazards';
import type { TrapCell } from '../traps';
import type { Flat, FlatItem, Obstacle, Obstacles, Solid, SolidItem } from './obstacle';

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

/** An arrow painted on the top of a crate, up the way: from its middle to the right and to the near side, how long and how deep. */
const ARROW = [[0, 0.12, 0.16, 0.36], [0, -0.08, 0.5, 0.1], [0, -0.17, 0.32, 0.1], [0, -0.26, 0.16, 0.1]] as const;
/** Drops around a crate that falls: which way, and how high. */
const DROPS = [[-0.62, 0.2, 0.5], [-0.4, -0.5, 0.7], [0.02, 0.58, 0.45], [0.42, -0.48, 0.65], [0.64, 0.14, 0.55]] as const;
/** Height of a crate in metres, and of its top above the water, as that of a barge. */
const [TALL, AFLOAT] = [0.62, 0.25];

/**
 * Each crate that this row shows: the quay has those that stand on it or slide off it, the water has the others. `gone`: how far it has slid, from 0 to 1, after a
 * short run-up. `sunk`: from 0 in the air to 1 on the water, a little more while it dips. `splash`: from 0 to 1 while the drops fly, or -1.
 */
const eachCrate = <T extends Solid | Flat>(row: T, draw: (row: T, x: number, gone: number, sunk: number, splash: number) => void) => {
  const { trap, index, still, stage: { moment }, world: { time, hog }, tools: { isSliding, SHOVE } } = row;
  const place = ({ column, across, turned = -9 }: TrapCell) => {
    const sliding = isSliding({ column, at: 0, turned }, time);
    if (!trap.top) {
      if (!across && !sliding) return;
      const t = across || still ? 0 : (time - turned) / SHOVE.slide;
      // Whoever waits behind it sees that it gives way.
      const waits = across && !still && !hog.hop && hog.row === index - 1 && Math.round(hog.x) === column && moment.waited > 3 && moment.waited % 1.5 < 0.5;
      draw(row, column + (waits ? 0.02 * Math.sin(moment.waited * 26) : 0), t < 0.3 ? -0.07 * Math.sin((Math.PI * t) / 0.3) : ((t - 0.3) / 0.7) ** 1.6, 0, -1);
      return;
    }
    if (sliding) return;
    const since = still ? 9 : time - turned - SHOVE.slide;
    const wet = since - SHOVE.fall;
    draw(row, column, 0, wet < 0 ? (since / SHOVE.fall) ** 2 : 1 + 0.35 * Math.exp(-4 * wet) * Math.sin(11 * wet), wet < 0 || wet > 0.5 ? -1 : wet / 0.5);
  };
  for (let i = 0; i < trap.cells.length; i++) place(trap.cells[i]);
};

const crates: Obstacle = {
  solid(row) {
    const { r3, trap, y, z, tones: { colorOf }, tools: { HEIGHTS } } = row;
    if (!trap.top) {
      // Two rails from each crate to the edge of the quay: it goes this way.
      for (const { column } of trap.cells) for (let side = -1; side <= 1; side += 2) r3.box(column + side * 0.28, y + 0.015, z, 0.1, 0.03, 1, colorOf('c'));
    }
    eachCrate(row, ({ r3, cast }, x, gone, sunk, splash) => {
      const quay = HEIGHTS.path;
      const foot = quay + (AFLOAT - TALL - quay) * sunk;
      const at = z - gone;
      if (trap.top) r3.box(x, 0.012, at, 1.02, 0.02, 0.96, row.tones.specks.drop);
      else cast(r3, x, y, at, 0.86, 0.8, TALL);
      r3.box(x, foot + TALL / 2, at, 0.78, TALL - 0.04, 0.74, colorOf('y'));
      // Its frame: two hoops all around, and a cross plank in front.
      for (const up of [0.06, TALL - 0.06]) r3.box(x, foot + up, at, 0.86, 0.12, 0.82, colorOf('O'));
      r3.box(x, foot + TALL / 2, at + 0.38, 0.14, TALL - 0.2, 0.03, colorOf('O'));
      r3.box(x, foot + TALL + 0.005, at, 0.7, 0.012, 0.66, colorOf('y'));
      for (const [right, near, long, deep] of ARROW) r3.box(x + right, foot + TALL + 0.018, at + near, long, 0.014, deep, colorOf('n'));
      if (splash >= 0) for (const [right, near, high] of DROPS) {
        const size = 0.13 * (1 - splash * 0.7);
        r3.box(x + right * (0.9 + splash * 0.7), 0.05 + 4 * high * splash * (1 - splash), at + near * (0.9 + splash * 0.7), size, size, size, row.tones.specks.drop);
      }
    });
  },
  flat(row) {
    const { trap, tones: { colorOf, specks }, tools: { screenX, CELL, ROW_DEPTH } } = row;
    if (!trap.top) for (const { column } of trap.cells) for (let side = -1; side <= 1; side += 2) row.r.rect(screenX(column + side * 0.28) - 2, row.y - ROW_DEPTH, 4, ROW_DEPTH, colorOf('c'));
    eachCrate(row, ({ r, feet, shadow }, column, gone, sunk, splash) => {
      const x = screenX(column);
      /** Its near edge at the foot, and how much of its front is out of the water. */
      const near = feet + 16 - gone * ROW_DEPTH;
      const front = 20 - 13 * sunk;
      if (trap.top) r.rect(x - 0.5 * CELL, near - 36, CELL, 40, specks.drop);
      else shadow(x, near - 14, 36, 34);
      r.rect(x - 17, near - front, 34, front, colorOf('O'));
      if (front > 10) r.rect(x - 13, near - front + 4, 26, front - 8, colorOf('y'));
      r.rect(x - 17, near - front - 32, 34, 32, colorOf('O'));
      r.rect(x - 13, near - front - 28, 26, 24, colorOf('y'));
      for (const [right, down, long, deep] of ARROW) r.rect(x + (right - long / 2) * 36, near - front - 15 + (down - deep / 2) * 36, long * 36, deep * 36, colorOf('n'));
      if (splash >= 0) for (const [right, down, high] of DROPS) r.circle(x + right * CELL * (0.9 + splash * 0.5), near - 16 + down * 36 - 160 * high * splash * (1 - splash), 4 - 3 * splash, specks.drop);
    });
  },
};

export const obstacles: Obstacles = { waves, cranes, crates };
