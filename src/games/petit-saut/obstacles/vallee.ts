import { actionOf, burst, omenOf, sinceStart } from '../../../core/rhythm';
import { drawJet } from '../../../gl3d/hazards';
import type { Trap } from '../traps';
import type { Obstacle, Obstacles } from './obstacle';

const jets: Obstacle = {
  solid({ r3, world: { time }, stage, tones: { specks, ground }, trap, y, z, still, built, put }) {
    for (const { column, at } of trap.cells) {
      put(r3, built, column, y, z);
      drawJet(r3, column, y + 0.1, z, omenOf(trap, at, time), actionOf(trap, at, time), still ? 0 : stage.clock, ground.stream.base, specks.drop);
    }
  },
  flat({ r, world: { time }, tones: { specks, ground }, trap, feet, picture, tools: { drawSprite, screenX } }) {
    for (const { column, at } of trap.cells) {
      const x = screenX(column);
      const boil = omenOf(trap, at, time);
      const spout = actionOf(trap, at, time);
      drawSprite(r, picture, x, feet);
      for (let i = 0; i < 4 && boil > 0; i++) r.circle(x + ((i % 2) - 0.5) * 14, feet - 4 - ((time * 2.2 + i * 0.27) % 1) * 16 * (0.4 + boil), 2 + 4 * boil, specks.drop);
      if (spout < 0) continue;
      const high = 50 * burst(spout);
      r.rect(x - 8, feet - high, 16, high, ground.stream.base);
      r.rect(x - 22, feet - high - 5, 44, 11, specks.drop);
    }
  },
};

const FISH = { column: 0, done: 0 };
/**
 * Where the fish of `leaps` is: its column, and how far its leap is, from 0 to 1; null while it swims. It is over each column at the middle of the
 * time when it strikes there. The same object at each call: nothing is made for a picture.
 */
export function leapAt(trap: Trap, time: number): { column: number; done: number } | null {
  const { cells, way, hot } = trap;
  const [{ column, at }, next] = cells;
  const since = sinceStart(trap, at, time);
  const step = next.at - at;
  const done = since / (hot + step * (cells.length - 1));
  if (done >= 1) return null;
  FISH.column = column + way * ((since - hot / 2) / step);
  FISH.done = done;
  return FISH;
}

const RING = { stroke: 2.5 };
const leaps: Obstacle = {
  /** Rings where it will pass, the first one bubbling, then the fish over them. */
  solid({ r3, world: { time }, tones, trap, y, z, built, items, tools: { drawModel } }) {
    const { cells, way } = trap;
    const omen = omenOf(trap, cells[0].at, time);
    if (omen > 0) {
      for (let i = 0; i < cells.length; i++) {
        const size = (i === 0 ? 0.85 : 0.6) * omen;
        r3.box(cells[i].column, y + 0.3, z, size, 0.02, size * 0.7, tones.specks.drop);
      }
      // Its fin comes up first.
      r3.box(cells[0].column - way * 0.5, y + 0.1 + 0.3 * omen, z, 0.35, 0.3, 0.1, tones.colorOf('z'));
    }
    const leap = leapAt(trap, time);
    if (leap) {
      const { column: x, done: t } = leap;
      r3.push();
      r3.translate(x, y + 0.1 + 1.1 * Math.sin(Math.PI * t), z);
      if (way < 0) r3.rotateY(Math.PI);
      r3.rotateZ(Math.cos(Math.PI * t) * 0.9);
      drawModel(r3, built.model);
      r3.pop();
    }
    items();
  },
  /** Over what floats. */
  flat({ r, world: { time }, tones: { specks }, trap, feet, picture, items, tools: { drawSprite, screenX, CUBE } }) {
    items();
    const { cells, way } = trap;
    const omen = omenOf(trap, cells[0].at, time);
    for (let i = 0; i < cells.length && omen > 0; i++) r.circle(screenX(cells[i].column), feet - 4, (i === 0 ? 17 : 11) * omen, specks.drop, RING);
    const leap = leapAt(trap, time);
    if (leap) drawSprite(r, picture, screenX(leap.column), feet - 34 * Math.sin(Math.PI * leap.done), CUBE, -way * Math.cos(Math.PI * leap.done) * 0.8);
  },
};

export const obstacles: Obstacles = { jets, leaps };
