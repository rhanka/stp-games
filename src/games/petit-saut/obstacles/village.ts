import { actionOf, omenOf } from '../../../core/rhythm';
import { drawGust } from '../../../gl3d/hazards';
import type { Obstacle, Obstacles } from './obstacle';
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

export const obstacles: Obstacles = { rollers: slope, gusts };
