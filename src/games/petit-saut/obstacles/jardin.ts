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

/**
 * A thick post on each side of the way, taller than the hedge, with two arms of half a cell that turn on it. Across the way, those of the two posts meet in the
 * middle and nothing is left open; along it, they stay in their own row, where no cart of the next one goes through them.
 */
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
      const angle = (1 - barOf(cell, time, still)) * (Math.PI / 2) + shiverOf(cell, row);
      for (let side = -1; side <= 1; side += 2) {
        r3.box(column + side * 0.5, y + 0.55, z, 0.24, 1.1, 0.24, colorOf('a'));
        r3.push();
        r3.translate(column + side * 0.5, y + 0.64, z);
        r3.rotateY(side * angle);
        for (let arm = -0.25; arm < 0.5; arm += 0.5) r3.box(arm, 0, 0, 0.5, 0.24, 0.18, colorOf('i'));
        r3.pop();
      }
    }
  },
  flat(row) {
    const { r, world: { time }, tones: { colorOf }, trap, feet, still, wall, shadow, tools: { drawSprite, screenX, COLUMNS, CELL, ROW_DEPTH } } = row;
    // The whole hedge first: a post stands on the edge of its cell, in front of the next one.
    for (let column = 0; column < COLUMNS && trap.cells.length > 0; column++) if (!gateAt(trap, column)) drawSprite(r, wall, screenX(column), feet);
    for (const cell of trap.cells) {
      const { column } = cell;
      const angle = (1 - barOf(cell, time, still)) * (Math.PI / 2) + shiverOf(cell, row);
      const [dx, dy] = [Math.cos(angle) * 0.5 * CELL, Math.sin(angle) * 0.4 * ROW_DEPTH];
      const middle = feet - 18;
      shadow(screenX(column), feet + 4, 34, 12);
      for (let side = -1; side <= 1; side += 2) {
        const x = screenX(column + side * 0.5);
        r.line(x - dx, middle + side * dy, x + dx, middle - side * dy, 9, colorOf('i'));
      }
      // The posts in front of the arms, then the near half of an arm that lies along the way.
      for (let side = -1; side <= 1; side += 2) {
        const x = screenX(column + side * 0.5);
        r.rect(x - 6, feet - 36, 12, 40, colorOf('a'));
        if (dy > dx) r.rect(x - 4.5 - side * dx, middle + 6, 9, dy, colorOf('i'));
      }
    }
  },
};

export const obstacles: Obstacles = { gates, stiles };
