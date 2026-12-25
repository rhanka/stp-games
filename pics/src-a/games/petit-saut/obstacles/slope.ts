import { omenOf, sinceStart } from '../../../core/rhythm';
import { BRIM } from '../traps';
import type { Obstacle } from './obstacle';

/** Balls that roll down three rows in their groove: straight, or across the columns. */
export const slope: Obstacle = {
  solid({ r3, world: { time }, tones: { ground }, trap, y, z, still, built, cast, tools: { drawModel } }) {
    const { cells, way } = trap;
    for (const { column, at } of cells) {
      // The groove, which says where one will roll.
      for (let step = -1; step <= 1; step++) r3.box(column - way * step * 0.33, y + 0.012, z - step * 0.33, 0.5, 0.02, 0.2, ground.path.mark);
      const since = sinceStart(trap, at, time) - BRIM;
      const past = since / (trap.hot - 2 * BRIM);
      const omen = trap.top ? omenOf(trap, at, time) : 0;
      // It waits at the edge of the slope, and shivers.
      const rolling = past >= 0 && past < 1;
      if (!rolling && omen === 0) continue;
      const t = rolling ? past : 0;
      const x = column + way * (t - 0.5) + (rolling || still ? 0 : 0.04 * Math.sin(time * 24));
      cast(r3, x, y, z + t - 0.5, 0.8, 0.8, 0.5);
      r3.push();
      r3.translate(x, y + 0.44, z + t - 0.5);
      if (rolling) r3.rotateX(t * 2.4);
      r3.scale(rolling ? 1 : 0.4 + 0.6 * Math.min(1, omen * 3));
      r3.translate(0, -0.44, 0);
      drawModel(r3, built.model);
      r3.pop();
    }
  },
  flat({ r, world: { time }, tones: { ground }, trap, feet, still, picture, shadow, tools: { drawSprite, screenX, ROW_DEPTH, CUBE } }) {
    const { cells, way } = trap;
    for (const { column, at } of cells) {
      for (let step = -1; step <= 1; step++) r.rect(screenX(column - way * step * 0.33) - 10, feet - step * 14 - 4, 20, 8, ground.path.mark);
      const past = (sinceStart(trap, at, time) - BRIM) / (trap.hot - 2 * BRIM);
      const rolling = past >= 0 && past < 1;
      const waits = trap.top ? omenOf(trap, at, time) : 0;
      if (!rolling && waits === 0) continue;
      const t = rolling ? past : 0;
      const x = screenX(column + way * (t - 0.5)) + (rolling || still ? 0 : 1.5 * Math.sin(time * 24));
      const foot = feet + (t - 0.5) * ROW_DEPTH;
      shadow(x, foot + 4, 30, 16);
      drawSprite(r, picture, x, foot, CUBE * (rolling ? 1 : 0.4 + 0.6 * Math.min(1, waits * 3)));
    }
  },
};
