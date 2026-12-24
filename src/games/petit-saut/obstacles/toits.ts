import { actionOf, omenOf, sinceStart } from '../../../core/rhythm';
import type { Trap } from '../traps';
import type { Obstacle, Obstacles, SolidItem } from './obstacle';

const SOFT = { radius: 3 };

const LIGHT = { lit: 0, soon: 0 };
/** What one sees of a slab: `lit` from 0 to 1, less and less while it pales; `soon` from 0 to 1 before it lights. The same object at each call. */
export function slabAt(trap: Trap, { dive }: { dive: { period: number; at: number; under?: number } | null }, time: number): { lit: number; soon: number } {
  const since = sinceStart(trap, dive!.at, time);
  const left = trap.period - dive!.under! - since;
  LIGHT.lit = Math.min(1, Math.max(0, left / trap.warn));
  LIGHT.soon = Math.max(0, 1 - (trap.period - since) / trap.warn);
  return LIGHT;
}

/** How far the rain has run in a gutter, from 0 to 1 column. */
const runOf = (flow: number, time: number) => (((time * flow) % 1) + 1) % 1;

/** A wall with its passage, or half a pipe full of rain that runs to its open end: a bright rim, and the rain that falls from it. */
const gutters: Obstacle = {
  solid({ r3, world: { time }, tones: { specks, ground }, lane, trap, y, z, wall, beyond, put, tools: { isWall, flowOf, COLUMNS, OFF, HEAT } }) {
    if (trap.cells.length > 0) {
      for (let column = -beyond; column < COLUMNS + beyond; column++) {
        if (isWall(trap, column)) put(r3, wall, column, y, z);
        else r3.box(column, y + 0.012, z, 0.8, 0.014, 0.8, specks.star);
      }
    }
    for (const { at, size } of lane.items) {
      const x = at - OFF;
      r3.box(x, 0.05, z, size, 0.1, 0.86, ground.path.base);
      for (let side = -1; side <= 1; side += 2) r3.box(x, 0.1, z + side * 0.44, size, 0.24, 0.09, ground.path.mark);
      const run = runOf(flowOf(trap), time);
      for (let i = 0; i < size; i++) {
        const drop = x - size / 2 + ((i + run) % size);
        for (let step = 0; step < 2; step++) r3.box(drop + trap.way * step * 0.12, 0.11, z, 0.12, 0.03, 0.5 - step * 0.28, specks.drop);
      }
      const end = x + (trap.way * size) / 2;
      r3.box(end, 0.11, z, 0.14, 0.28, 0.98, HEAT);
      r3.box(end + trap.way * 0.16, -0.12, z, 0.14, 0.4, 0.6, specks.drop);
    }
  },
  flat({ r, world: { time }, tones: { specks, ground }, lane, trap, feet, wall, tools: { drawSprite, drawArrow, screenX, isWall, flowOf, COLUMNS, CELL, OFF, HEAT } }) {
    for (let column = 0; column < COLUMNS && trap.cells.length > 0; column++) {
      if (isWall(trap, column)) drawSprite(r, wall, screenX(column), feet + 6);
      else r.rect(screenX(column) - 17, feet - 17, 34, 34, specks.star, SOFT);
    }
    for (const { at, size } of lane.items) {
      const x = screenX(at - OFF);
      const wide = size * CELL;
      r.rect(x - wide / 2, feet - 20, wide, 40, ground.path.mark);
      r.rect(x - wide / 2, feet - 15, wide, 30, ground.path.base);
      const run = runOf(flowOf(trap), time);
      for (let i = 0; i < size; i++) drawArrow(r, x - wide / 2 + ((i + run) % size) * CELL, feet, trap.way > 0 ? 'right' : 'left', specks.drop);
      r.rect(x + (trap.way * wide) / 2 - 3, feet - 22, 6, 44, HEAT);
    }
  },
};

/** Signs that lie over the street: high and bright while they are lit, low and dark the rest of the time. Their light gets shorter while it pales. */
const slab: SolidItem = ({ r3, world: { time }, tones: { specks, bank, shade }, trap, z, still, beat, tools: { drawModel, CLOUD } }, { model }, item, x) => {
  const { lit, soon } = slabAt(trap, item, time);
  const y = lit > 0 ? 0.12 : -0.06;
  r3.push();
  r3.translate(x, y, z);
  drawModel(r3, model);
  r3.pop();
  const wide = item.size - 0.3;
  if (lit === 0) {
    r3.box(x, y + 0.13, z, wide, 0.02, 0.62, shade);
    // It wakes from its middle.
    if (soon > 0) r3.box(x, y + 0.15, z, wide * soon, 0.02, 0.12, specks.star);
    return;
  }
  const swell = still ? 0 : 0.06 * beat();
  r3.box(x, y + 0.13, z, wide, 0.02, 0.62, bank);
  r3.box(x, y + 0.15, z, (wide + swell) * lit, 0.03, 0.62 + swell, specks.star);
  // A sun for each slab, no letter: the light itself is what one reads.
  r3.cylinder(x, y + 0.17, z, 0.2 * lit, 0.02, CLOUD);
};
const signs: Obstacle = {
  solid: ({ items }) => items(slab),
  flat({ r, world: { time }, tones: { specks, bank, shade }, lane, trap, feet, tools: { screenX, CELL, OFF, CLOUD } }) {
    for (const item of lane.items) {
      const { lit, soon } = slabAt(trap, item, time);
      const x = screenX(item.at - OFF);
      const wide = item.size * CELL - 12;
      r.rect(x - wide / 2 - 3, feet - 18, wide + 6, 36, shade, SOFT);
      if (lit === 0) {
        r.rect(x - (wide * soon) / 2, feet - 2, wide * soon, 4, specks.star);
        continue;
      }
      r.rect(x - wide / 2, feet - 15, wide, 30, bank);
      r.rect(x - (wide * lit) / 2, feet - 15, wide * lit, 30, specks.star);
      r.circle(x, feet, 9 * lit, CLOUD);
    }
  },
};

const sheets: Obstacle = {
  solid({ r3, world: { time }, tones: { bank, shade }, trap, y, z, built, tools: { drawModel, COLUMNS, MIDDLE } }) {
    const { cells } = trap;
    r3.box(MIDDLE, y + 1.3, z - 0.3, COLUMNS + 1, 0.03, 0.03, bank);
    for (let i = 1; i < cells.length; i += 3) {
      const { column, at } = cells[i];
      const omen = omenOf(trap, at, time);
      const act = actionOf(trap, at, time);
      if (omen > 0) r3.box(column, y + 0.014, z, 2.9 * omen, 0.012, 0.92, shade);
      const high = act < 0 ? 0.62 : Math.max(0, 0.62 - act * 8, (act - 0.85) * 4);
      r3.push();
      r3.translate(column, y + high, z - 0.3 * (act < 0 ? 1 : 0));
      r3.scale(1, act < 0 ? 0.72 : 0.8, 1 + (act < 0 ? 2.2 * omen : 2.6));
      drawModel(r3, built.model);
      r3.pop();
    }
  },
  flat({ r, world: { time }, tones: { bank, shade }, trap, feet, picture, tools: { drawSprite, screenX, CELL, CUBE, WIDTH } }) {
    const { cells } = trap;
    r.rect(0, feet - 44, WIDTH, 2, bank);
    for (let i = 1; i < cells.length; i += 3) {
      const x = screenX(cells[i].column);
      const swell = omenOf(trap, cells[i].at, time);
      const fall = actionOf(trap, cells[i].at, time);
      if (swell > 0) r.rect(x - 1.46 * CELL * swell, feet - 17, 2.92 * CELL * swell, 34, shade);
      drawSprite(r, picture, x, feet + (fall < 0 ? -22 + 8 * swell : 12), CUBE * (fall < 0 ? 0.94 : 1));
    }
  },
};

export const obstacles: Obstacles = { gutters, signs, sheets };
