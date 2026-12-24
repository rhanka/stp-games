import { omenOf, sinceStart } from '../../../core/rhythm';
import type { Trap } from '../traps';
import type { Obstacle, Obstacles, SolidItem } from './obstacle';

/** Columns that a wheel has gone since the last tick, from 0 to 1: the same way as the rules carry the hero. */
const stepOf = (trap: Trap, time: number) => {
  const t = Math.min(1, sinceStart(trap, trap.cells[0].at, time) / trap.hot);
  return t * t * (3 - 2 * t);
};

/** Plates on the rim of a wheel, one for each column. All of them go on by one column at the tick; just before it, their teeth come up. */
const cogs: Obstacle = {
  solid({ r3, world: { time }, tones: { bank, shade, colorOf, specks }, trap, y, z, filled, beyond, tools: { COLUMNS, MIDDLE } }) {
    const { way } = trap;
    const omen = omenOf(trap, trap.cells[0].at, time);
    const off = way * (stepOf(trap, time) - 1);
    const out = filled ? beyond : 1;
    r3.box(MIDDLE, y + 0.006, z, COLUMNS + 2 * out, 0.012, 0.98, shade);
    for (let column = -out; column < COLUMNS + out; column++) {
      const x = column + off;
      r3.box(x, y + 0.05, z, 0.86, 0.09, 0.7, colorOf('o'));
      // Which way it goes, at rest too: an arrow as large as the plate.
      r3.box(x - way * 0.16, y + 0.105, z, 0.36, 0.02, 0.16, specks.star);
      for (let step = 0; step < 4; step++) r3.box(x + way * (0.06 + step * 0.09), y + 0.105, z, 0.09, 0.02, 0.56 - step * 0.15, specks.star);
      // The tooth between two plates.
      r3.box(x + 0.5, y + 0.05 + 0.13 * omen, z + 0.36, 0.2, 0.12 + 0.26 * omen, 0.2, omen > 0 ? specks.star : colorOf('b'));
      r3.box(x + 0.5, y + 0.05 + 0.13 * omen, z - 0.36, 0.2, 0.12 + 0.26 * omen, 0.2, omen > 0 ? specks.star : colorOf('b'));
      r3.box(x + 0.5, y + 0.03, z, 0.06, 0.05, 0.8, bank);
    }
  },
  flat({ r, world: { time }, tones: { shade, colorOf, specks }, trap, y, feet, tools: { COLUMNS, CELL, ROW_DEPTH, WIDTH, screenX, drawArrow } }) {
    const { way } = trap;
    const omen = omenOf(trap, trap.cells[0].at, time);
    const off = way * (stepOf(trap, time) - 1);
    r.rect(0, y - ROW_DEPTH + 1, WIDTH, ROW_DEPTH - 2, shade);
    for (let column = -1; column <= COLUMNS; column++) {
      const x = screenX(column + off);
      r.rect(x - 17, feet - 14, 34, 28, colorOf('o'));
      drawArrow(r, x, feet, way < 0 ? 'left' : 'right', specks.star);
      for (let side = -1; side <= 1; side += 2) r.rect(x + CELL / 2 - 4, feet + side * 16 - 4 - 6 * omen, 8, 8 + 6 * omen, omen > 0 ? specks.star : colorOf('b'));
    }
  },
};

/** Metres from the weight to what it hangs from, and columns from the middle to an end of its swing: ../traps.ts. */
const ROD = 6.6;
/** What one sees of the rod, in metres: it hides no more than the row behind. */
const SHORT = 0.8;
const REACH = 4.6;
const LOW = 3.4;

/** The whole arc is on the ground, bright where the weight is low enough to strike; its shadow is under it. */
const pendulums: Obstacle = {
  solid({ r3, world: { time }, tones: { bank, shade, specks, colorOf }, trap, y, z, still, built, tools: { COLUMNS, MIDDLE, HEAT, drawModel } }) {
    const turn = (2 * Math.PI * sinceStart(trap, startOf(trap), time)) / trap.period;
    const x = REACH * Math.cos(turn) * trap.way;
    for (let i = 0; i < 2 * COLUMNS; i++) {
      const at = (i + 0.5) / 2 - 0.5;
      const low = Math.abs(at - MIDDLE) < LOW;
      r3.box(at, y + 0.014, z + 0.3 * (1 - ((at - MIDDLE) / REACH) ** 2) - 0.1, 0.36, 0.014, 0.12, low ? HEAT : specks.star);
    }
    const angle = Math.asin(x / ROD);
    const high = y + 0.1 + ROD * (1 - Math.cos(angle)) * 1.4;
    r3.box(MIDDLE + x, y + 0.026, z, 1.1, 0.012, 0.6, shade);
    r3.push();
    r3.translate(MIDDLE + x, high, z);
    r3.rotateZ(angle);
    r3.box(0, 0.7 + SHORT / 2, 0, 0.09, SHORT, 0.09, bank);
    r3.box(0, 0.7 + SHORT, 0, 0.26, 0.1, 0.2, colorOf('n'));
    drawModel(r3, built.model);
    r3.pop();
    if (still) return;
    // A trail behind it where it goes fast.
    const speed = -Math.sin(turn) * trap.way;
    for (let i = 1; i <= 3; i++) r3.box(MIDDLE + x - speed * i * 0.34, high + 0.45, z - 0.1, 0.05, 0.62 - i * 0.14, 0.05, specks.star);
  },
  flat({ r, world: { time }, tones: { bank, shade, specks }, trap, feet, picture, tools: { COLUMNS, CELL, ROW_DEPTH, MIDDLE, HEAT, screenX, drawSprite } }) {
    const x = REACH * Math.cos((2 * Math.PI * sinceStart(trap, startOf(trap), time)) / trap.period) * trap.way;
    for (let i = 0; i < 2 * COLUMNS; i++) {
      const at = (i + 0.5) / 2 - 0.5;
      r.rect(screenX(at) - 7, feet + 12 * (1 - ((at - MIDDLE) / REACH) ** 2) - 6, 14, 5, Math.abs(at - MIDDLE) < LOW ? HEAT : specks.star);
    }
    const lift = 0.07 * x * x * CELL;
    r.rect(screenX(MIDDLE + x) - 20, feet + 2, 40, 12, shade);
    r.line(screenX(MIDDLE + x), feet - 20 - lift, screenX(MIDDLE + x * 0.92), feet - 20 - lift - ROW_DEPTH, 4, bank);
    drawSprite(r, picture, screenX(MIDDLE + x), feet + 6 - lift);
  },
};
/** The moment when the weight is at the end where it starts. The first cell is the first place where it is low enough. */
const startOf = ({ cells: [{ column, at }], period }: Trap): number => at - (Math.acos(Math.min(1, Math.abs(column - 4) / REACH)) / (2 * Math.PI)) * period;

const DOOR = { open: 0, out: 0, soon: 0, last: 0 };
/** The same object at each call. `out`: from 0, in the wall, to 1, all of it out; the shutter opens during the warning. */
const outOf = (trap: Trap, { dive }: { dive: { at: number; under?: number } | null }, time: number) => {
  const since = sinceStart(trap, dive!.at, time);
  const left = trap.period - dive!.under! - since;
  const soon = Math.max(0, 1 - (trap.period - since) / trap.warn);
  DOOR.open = left > 0 ? 1 : Math.min(1, soon * 3);
  DOOR.out = left > 0 ? Math.min(1, left / 0.3) : Math.max(0, soon * 4 - 3);
  DOOR.soon = left > 0 ? 0 : soon;
  DOOR.last = left > 0 && left < trap.warn ? 1 - left / trap.warn : 0;
  return DOOR;
};

/** Two doors that open one second before; the bird looks out while two bright rails grow over the void, then the plank comes out between them. */
const perch: SolidItem = ({ r3, world: { time }, tones: { shade, colorOf, specks }, trap, z, still, tools: { drawModel } }, { model }, item, x) => {
  const { open, out, last, soon } = outOf(trap, item, time);
  const shiver = last > 0 && !still ? 0.03 * Math.sin(time * 26) : 0;
  r3.box(x, 0.3, z - 0.44, item.size, 0.56, 0.1, open > 0 ? shade : colorOf('d'));
  for (let side = -1; side <= 1; side += 2) {
    r3.push();
    r3.translate(x + (side * item.size) / 2, 0.3, z - 0.38);
    r3.rotateY(-side * 1.9 * open);
    r3.box((-side * item.size) / 4, 0, 0, item.size / 2, 0.56, 0.06, colorOf('d'));
    r3.box((-side * item.size) / 4, 0, 0.035, item.size / 4, 0.3, 0.03, colorOf('w'));
    r3.pop();
  }
  if (open === 0) return;
  const long = 0.84 * out;
  r3.push();
  r3.translate(x, 0.24, z - 0.36 + 0.12 * open);
  if (!still && out > 0) r3.rotateZ(0.12 * Math.sin(time * 9));
  drawModel(r3, model);
  r3.pop();
  if (out < 1 && soon > 0) for (let side = -1; side <= 1; side += 2) r3.box(x + side * (item.size / 2 - 0.05), 0.14, z - 0.42 + 0.42 * soon, 0.07, 0.05, 0.84 * soon, specks.star);
  if (out === 0) return;
  r3.box(x + shiver, 0.12, z - 0.42 + long / 2, item.size - 0.1, 0.12, long, colorOf('c'));
  r3.box(x + shiver, 0.19, z - 0.42 + long - 0.05, item.size - 0.1, 0.03, 0.1, last > 0 ? colorOf('r') : specks.star);
};
const cuckoos: Obstacle = {
  solid({ r3, tones: { bank }, z, filled, beyond, items, tools: { COLUMNS, MIDDLE } }) {
    // The wall that they come out of, on the far side of the void.
    r3.box(MIDDLE, 0.16, z - 0.46, COLUMNS + 2 * (filled ? beyond : 1), 0.3, 0.08, bank);
    items(perch);
  },
  flat({ r, world: { time }, tones: { bank, colorOf, specks, shade }, lane, trap, y, picture, tools: { CELL, ROW_DEPTH, WIDTH, screenX, drawSprite } }) {
    r.rect(0, y - ROW_DEPTH, WIDTH, 9, bank);
    for (const item of lane.items) {
      const x = screenX(item.at - 3);
      const wide = item.size * CELL;
      const { open, out, last, soon } = outOf(trap, item, time);
      r.rect(x - wide / 2, y - ROW_DEPTH - 10, wide, 20, open > 0 ? shade : colorOf('d'));
      if (out < 1 && soon > 0) for (let side = -1; side <= 1; side += 2) r.rect(x + side * (wide / 2 - 4) - 2, y - ROW_DEPTH + 6, 4, 38 * soon, specks.star);
      if (out === 0) {
        if (open > 0) drawSprite(r, picture, x, y - ROW_DEPTH + 14);
        continue;
      }
      r.rect(x - wide / 2 + 2, y - ROW_DEPTH + 6, wide - 4, 34 * out, colorOf('c'));
      r.rect(x - wide / 2 + 2, y - ROW_DEPTH + 2 + 34 * out, wide - 4, 4, last > 0 ? colorOf('r') : specks.star);
      drawSprite(r, picture, x, y - ROW_DEPTH + 14);
    }
  },
};

export const obstacles: Obstacles = { cogs, pendulums, cuckoos };
