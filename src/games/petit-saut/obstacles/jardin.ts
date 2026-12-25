import { actionOf, omenOf } from '../../../core/rhythm';
import type { Trap, TrapCell } from '../traps';
import type { Flat, Obstacle, Obstacles, Solid } from './obstacle';

const gateAt = ({ cells }: Trap, column: number): TrapCell | null => {
  for (let i = 0; i < cells.length; i++) if (cells[i].column === column) return cells[i];
  return null;
};

const gates: Obstacle = {
  solid({ r3, world: { time, hog }, tones, trap, index, y, z, still, built, wall, beyond, put, tools: { drawModel, COLUMNS } }) {
    for (let column = -beyond; column < COLUMNS + beyond; column++) {
      const cell = gateAt(trap, column);
      if (!cell) {
        put(r3, wall, column, y, z);
        continue;
      }
      const act = actionOf(trap, cell.at, time);
      // It waits for whoever stands in it.
      const held = hog.row === index && Math.round(hog.x) === column;
      const shut = held || act < 0 ? 0 : Math.min(1, act * 20, (1 - act) * 20);
      const shiver = !held && (act < 0 ? omenOf(trap, cell.at, time) > 0 : act > 0.7) && !still ? 0.1 * Math.sin(time * 22) : 0;
      for (let side = -1; side <= 1; side += 2) r3.box(column + side * 0.47, y + 0.45, z, 0.1, 0.9, 0.16, tones.bank);
      r3.push();
      r3.translate(column - 0.42, y, z);
      r3.rotateY(-1.45 * (1 - shut) + shiver);
      r3.translate(0.42, 0, 0);
      r3.scale(0.86, 1, 1);
      drawModel(r3, built.model);
      r3.pop();
    }
  },
  flat({ r, world: { time, hog }, tones, trap, index, feet, still, picture, wall, tools: { drawSprite, screenX, COLUMNS, CUBE } }) {
    for (let column = 0; column < COLUMNS; column++) {
      const cell = gateAt(trap, column);
      const x = screenX(column);
      if (!cell) {
        drawSprite(r, wall, x, feet);
        continue;
      }
      const shut = actionOf(trap, cell.at, time);
      const open = shut < 0 || (hog.row === index && Math.round(hog.x) === column);
      const shiver = (open ? omenOf(trap, cell.at, time) > 0 : shut > 0.7) && !still ? 1.5 * Math.sin(time * 22) : 0;
      for (let side = -1; side <= 1; side += 2) r.rect(x + side * 18 - 2, feet - 34, 4, 36, tones.bank);
      if (open) r.rect(x - 16 + shiver, feet - 28, 5, 34, tones.bankSide);
      else drawSprite(r, picture, x + shiver, feet, CUBE * 0.86);
    }
  },
};

/** Seconds of a quarter of a turn, and seconds in front of a closed one before it shivers. */
const [QUARTER, PATIENCE] = [0.16, 3];
/** From 0, along the way, to 1, across it. */
const barOf = ({ across, turned = -1 }: TrapCell, time: number, still: boolean) => {
  const t = still ? 1 : Math.min(1, (time - turned) / QUARTER);
  return across ? t : 1 - t;
};
/** The hero has waited in front of it: it shows that it gives way. */
const shiverOf = ({ column, across }: TrapCell, { world: { hog }, stage, index, still }: Solid | Flat) =>
  across && !still && !hog.hop && Math.abs(hog.row - index) === 1 && Math.round(hog.x) === column && stage.moment.waited > PATIENCE && stage.moment.waited % 1.5 < 0.5
    ? 0.12 * Math.sin(stage.moment.waited * 26) : 0;

/** A post beside the way, taller than the hedge, with a bar that turns on it: over the hedge and across the way, or along it. */
const stiles: Obstacle = {
  solid(row) {
    const { r3, world: { time }, tones: { colorOf }, trap, y, z, still, wall, beyond, put, cast, tools: { COLUMNS } } = row;
    for (let column = -beyond; column < COLUMNS + beyond; column++) {
      const cell = gateAt(trap, column);
      if (!cell) {
        // Where a giant has cleared the hedge, nothing is left of it.
        if (trap.cells.length > 0) put(r3, wall, column, y, z);
        continue;
      }
      cast(r3, column, y, z, 0.8, 0.5, 0.5);
      r3.box(column + 0.46, y + 0.5, z, 0.14, 1, 0.14, colorOf('d'));
      r3.box(column + 0.46, y + 1.04, z, 0.24, 0.14, 0.24, colorOf('a'));
      r3.push();
      r3.translate(column + 0.46, y + 0.62, z);
      r3.rotateY((1 - barOf(cell, time, still)) * (Math.PI / 2) + shiverOf(cell, row));
      r3.box(0, 0, 0, 1.76, 0.16, 0.12, colorOf('i'));
      for (let side = -1; side <= 1; side += 2) r3.box(side * 0.84, 0, 0, 0.18, 0.26, 0.22, colorOf('a'));
      r3.pop();
    }
  },
  flat(row) {
    const { r, world: { time }, tones: { colorOf }, trap, feet, still, wall, shadow, tools: { drawSprite, screenX, COLUMNS, CELL, ROW_DEPTH } } = row;
    for (let column = 0; column < COLUMNS; column++) {
      const cell = gateAt(trap, column);
      if (!cell) {
        if (trap.cells.length > 0) drawSprite(r, wall, screenX(column), feet);
        continue;
      }
      const x = screenX(column + 0.46);
      const angle = (1 - barOf(cell, time, still)) * (Math.PI / 2) + shiverOf(cell, row);
      const [dx, dy] = [Math.cos(angle) * 0.84 * CELL, Math.sin(angle) * 0.6 * ROW_DEPTH];
      const middle = feet - 18;
      shadow(screenX(column), feet + 4, 34, 12);
      r.rect(x - 3, feet - 30, 6, 34, colorOf('d'));
      r.line(x - dx, middle + dy, x + dx, middle - dy, 6, colorOf('i'));
      for (let side = -1; side <= 1; side += 2) r.rect(x + side * dx - 4, middle - side * dy - 5, 8, 10, colorOf('a'));
      r.rect(x - 5, middle - 5, 10, 10, colorOf('a'));
    }
  },
};

export const obstacles: Obstacles = { gates, stiles };
