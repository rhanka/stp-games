import { actionOf, omenOf } from '../../../core/rhythm';
import type { Trap, TrapCell } from '../traps';
import type { Obstacle, Obstacles } from './obstacle';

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

export const obstacles: Obstacles = { gates };
