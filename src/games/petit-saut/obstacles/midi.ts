import { sinceStart } from '../../../core/rhythm';
import type { Color } from '../../../gl/types';
import type { Trap, TrapCell } from '../traps';
import type { Flat, Obstacle, Obstacles, Solid, SolidItem } from './obstacle';

/** The middle of the spot in the scene, whiter than on the flat view: as it always was. */
const PURE: Color = [1, 1, 1, 1];

const BALL = { column: 0, lift: 0 };
/**
 * Where the ball of `tumbles` is, and its height from 0 to 1; null while it is away. It comes down in the middle of the time when it strikes.
 * The same object at each call: nothing is made for a picture.
 */
export function tumbleAt(trap: Trap, time: number): { column: number; lift: number } | null {
  const { cells, way, hot, period } = trap;
  const [{ column, at }, next] = cells;
  const step = next.at - at;
  let along = (sinceStart(trap, at, time) - hot / 2) / step;
  // It comes from beyond the side of the row.
  if (along > cells.length) along -= period / step;
  if (along < -1) return null;
  BALL.column = column + way * 2 * along;
  BALL.lift = Math.abs(Math.sin(Math.PI * along));
  return BALL;
}

/** How near the landing in this cell is: from 0, when the ball leaves the ground for it, to 1 as long as it strikes. -1 before that and after. */
export function landingAt(trap: Trap, { at }: TrapCell, time: number): number {
  const step = trap.cells[1].at - trap.cells[0].at;
  const since = sinceStart(trap, at, time);
  if (since < trap.hot) return 1;
  const left = trap.period - since;
  return left < step ? 1 - left / step : -1;
}

const SPOT = { column: 0, size: 0 };
/** Where the spot of `mirrors` is, and its size: it grows in the first column before it sets off. Null while there is none. The same object at each call. */
export function spotAt(trap: Trap, time: number): { column: number; size: number } | null {
  const { cells, way, warn, hot, period } = trap;
  const [{ column, at }] = cells;
  const last = cells[cells.length - 1].at - at;
  const since = sinceStart(trap, at, time);
  const grows = period - since < warn;
  if (!grows && since > last + hot) return null;
  SPOT.column = grows ? column : column + way * (cells.length - 1) * Math.min(1, Math.max(0, (since - hot / 2) / last));
  SPOT.size = grows ? 0.3 + 0.5 * (1 - (period - since) / warn) : 1;
  return SPOT;
}

const carpet: SolidItem = ({ r3, stage, tones: { shade }, y, z, still, tools: { drawModel } }, { model }, item, x, i) => {
  // The shadow is what is played, and the darkest thing of the row: exactly as long as the rules say. The carpet is high above it.
  r3.box(x, y + 0.02, z, item.size, 0.012, 0.94, shade);
  r3.push();
  r3.translate(x, y + 1.15 + (still ? 0 : 0.06 * Math.sin(stage.clock * 2 + i)), z);
  drawModel(r3, model);
  r3.pop();
};
/** All of them on the flat view, also those that come back on the other side. */
const eachCarpet = (row: Flat, draw: (row: Flat, x: number, wide: number) => void) => {
  const { world, lane, tools: { screenX, itemX, CELL, WIDTH } } = row;
  for (const item of lane.items) {
    const wide = item.size * CELL;
    for (let turn = -1; turn <= 1; turn++) {
      const x = screenX(itemX(lane, item, world.time) + turn * lane.loop);
      if (x > -wide && x < WIDTH + wide) draw(row, x, wide);
    }
  }
};
const flatShade = ({ r, y, tones, tools: { ROW_DEPTH } }: Flat, x: number, wide: number) => r.rect(x - wide / 2, y - ROW_DEPTH + 1, wide, ROW_DEPTH - 2, tones.shade);
const flatCarpet = ({ r, feet, picture, tools: { drawSprite } }: Flat, x: number) => drawSprite(r, picture, x, feet - 28);
const shades: Obstacle = {
  solid({ r3, world, stage, tones: { specks, ground, shade }, trap, index, y, z, still, wall, filled, beyond, put, items, tools: { isWall, COLUMNS, MIDDLE, HEAT } }) {
    const { hog } = world;
    // The ground burns: it is pale, with waves of heat.
    r3.box(MIDDLE, y + 0.004, z, COLUMNS + 2 * (filled ? beyond : 0.5), 0.008, 0.98, specks.dust);
    for (let i = 0; i < COLUMNS; i++) r3.box(i + 0.25 * (still ? 0 : Math.sin(stage.clock * 3 + i)), y + 0.01, z + ((i % 3) - 1) * 0.28, 0.5, 0.01, 0.07, ground.path.mark);
    if (trap.cells.length > 0) for (let column = -beyond; column < COLUMNS + beyond; column++) if (isWall(trap, column)) put(r3, wall, column, y, z);
    if (hog.row === index && hog.sun > 0 && !world.end) {
      // Under the feet, a burning plate grows as long as one stays in the sun; in front of them, a bar fills up.
      const heat = Math.min(1, hog.sun / trap.hot);
      r3.box(hog.x, y + 0.034, z, 0.9 + 0.5 * heat, 0.012, 0.6 + 0.3 * heat, HEAT);
      r3.box(hog.x, y + 0.05, z + 0.34, 1, 0.03, 0.18, shade);
      r3.box(hog.x - 0.46 * (1 - heat), y + 0.07, z + 0.34, 0.92 * heat, 0.03, 0.1, HEAT);
    }
    items(carpet);
  },
  /** A row that burns, the shadows to walk in, and the carpets over them. */
  flat(row) {
    const { r, world, stage, tones: { specks, ground, shade }, trap, index, y, feet, still, wall, tools: { drawSprite, screenX, isWall, COLUMNS, ROW_DEPTH, WIDTH, HEAT } } = row;
    const { hog } = world;
    r.rect(0, y - ROW_DEPTH, WIDTH, ROW_DEPTH + 0.5, specks.dust);
    for (let i = 0; i < COLUMNS; i++) r.rect(screenX(i) - 10 + (still ? 0 : 8 * Math.sin(stage.clock * 3 + i)), feet + ((i % 3) - 1) * 13, 20, 3, ground.path.mark);
    eachCarpet(row, flatShade);
    for (let column = 0; column < COLUMNS; column++) if (isWall(trap, column)) drawSprite(r, wall, screenX(column), feet + 6);
    eachCarpet(row, flatCarpet);
    if (hog.row !== index || hog.sun === 0 || world.end) return;
    const heat = Math.min(1, hog.sun / trap.hot);
    const x = screenX(hog.x);
    r.circle(x, feet + 2, 12 + 9 * heat, HEAT);
    r.rect(x - 20, feet + 12, 40, 8, shade);
    r.rect(x - 18, feet + 14, 36 * heat, 4, HEAT);
  },
};

/** Where it can land, then one bounce before, where it will: a target whose middle fills up until it is there. */
const tumbles: Obstacle = {
  solid({ r3, world: { time }, tones: { specks, ground }, trap, y, z, still, built, tools: { drawModel, HEAT } }) {
    for (const cell of trap.cells) {
      const near = landingAt(trap, cell, time);
      const size = near < 0 ? 0.36 : 0.92;
      r3.box(cell.column, y + 0.014, z, size, 0.012, size, near < 0 ? ground.path.mark : HEAT);
      if (near < 0) continue;
      r3.box(cell.column, y + 0.024, z, 0.7, 0.012, 0.7, specks.dust);
      r3.box(cell.column, y + 0.034, z, 0.7 * near, 0.012, 0.7 * near, HEAT);
    }
    const ball = tumbleAt(trap, time);
    if (!ball) return;
    const { column: x, lift } = ball;
    r3.push();
    r3.translate(x, y + 0.45 + lift, z);
    if (!still) r3.rotateZ(-x * 1.2);
    r3.translate(0, -0.44, 0);
    drawModel(r3, built.model);
    r3.pop();
  },
  flat({ r, world: { time }, tones: { specks, ground }, trap, feet, picture, tools: { drawSprite, screenX, RISE, HEAT } }) {
    for (const cell of trap.cells) {
      const near = landingAt(trap, cell, time);
      const x = screenX(cell.column);
      const half = near < 0 ? 7 : 18;
      r.rect(x - half, feet - half, 2 * half, 2 * half, near < 0 ? ground.path.mark : HEAT);
      if (near < 0) continue;
      r.rect(x - 14, feet - 14, 28, 28, specks.dust);
      r.rect(x - 14 * near, feet - 14 * near, 28 * near, 28 * near, HEAT);
    }
    const ball = tumbleAt(trap, time);
    if (ball) drawSprite(r, picture, screenX(ball.column), feet + 8 - ball.lift * RISE);
  },
};

/** Which way it goes, at rest too; then the spot: white in the middle, burning on its edge. */
const mirrors: Obstacle = {
  solid({ r3, world: { time }, tones: { specks, ground }, trap, y, z, built, put, tools: { COLUMNS, HEAT } }) {
    const { way } = trap;
    put(r3, built, way > 0 ? -1 : COLUMNS, y, z);
    for (let x = 0; x < COLUMNS; x++) for (let step = 0; step < 2; step++) r3.box(x + way * step * 0.12, y + 0.012, z, 0.12, 0.012, 0.44 - step * 0.24, ground.path.mark);
    const spot = spotAt(trap, time);
    if (!spot) return;
    const { column: x, size } = spot;
    r3.box(x, y + 0.024, z, 1.16 * size, 0.012, 0.98 * size, HEAT);
    r3.box(x, y + 0.034, z, 0.94 * size, 0.012, 0.76 * size, specks.star);
    r3.box(x, y + 0.044, z, 0.5 * size, 0.012, 0.4 * size, PURE);
  },
  flat({ r, world: { time }, tones: { specks, ground }, trap, feet, picture, tools: { drawSprite, drawArrow, screenX, COLUMNS, CUBE, WIDTH, HEAT, CLOUD } }) {
    const { way } = trap;
    for (let column = 0; column < COLUMNS; column++) drawArrow(r, screenX(column), feet, way < 0 ? 'left' : 'right', ground.path.mark);
    const spot = spotAt(trap, time);
    if (spot) {
      const x = screenX(spot.column);
      r.circle(x, feet, 22 * spot.size, HEAT);
      r.circle(x, feet, 17 * spot.size, specks.star);
      r.circle(x, feet, 9 * spot.size, CLOUD);
    }
    drawSprite(r, picture, way > 0 ? 10 : WIDTH - 10, feet + 8, CUBE * 0.8);
  },
};

/** Height of the wall, and seconds of a step: the same as those of the hero. */
const [TOP, STEP] = [0.54, 0.15];
const MIME = { x: 0, lift: 0, look: 0, awake: false, left: -1, yawn: 0, sunk: 0 };
/** Where the beetle is, null when there is none; how high; where it looks, from -1 to 1; the column that it has just left, or -1; and a shiver when something is refused. The same object at each call. */
function mimeAt({ world: { time, hog, giant }, trap, index, still, tools: { isWall, LEAVE } }: Solid | Flat) {
  const { mime } = trap;
  if (!mime) return null;
  const { column, from, turned } = mime;
  // Tired, it yawns, then goes away for good while the wall sinks: in three steps, and without its run, where nothing moves by itself.
  const bored = trap.cells.length > 0 ? 0 : (time - turned) / LEAVE;
  if (bored >= 1) return null;
  if (bored > 0) {
    MIME.x = column + 0.5 + (still ? 0 : (column > 3 ? 1 : -1) * 27 * Math.max(0, bored - 0.4) ** 2);
    MIME.lift = MIME.look = 0;
    MIME.awake = false;
    MIME.left = -1;
    MIME.yawn = Math.min(1, bored * 4);
    MIME.sunk = giant ? 1 : still ? Math.ceil(bored * 3) / 3 : Math.min(1, bored * 1.4);
    return MIME;
  }
  const t = Math.min(1, (time - turned) / STEP);
  const high = (at: number) => (isWall(trap, at) || isWall(trap, at + 1) ? TOP : 0);
  const near = hog.row === index - 1;
  const refused = near && ((hog.bump !== null && hog.facing === 'up') || (t < 1 && from === column));
  const x = from + (column - from) * t + 0.5;
  MIME.x = x + (refused && !still ? 0.09 * Math.sin(time * 60) : 0);
  MIME.lift = high(from) + (high(column) - high(from)) * t + 0.16 * Math.sin(Math.PI * t);
  // It looks at whoever comes into its yard, before the first step.
  MIME.look = hog.row < index && hog.row > index - 3 ? Math.max(-1, Math.min(1, (hog.x - x) / 2)) : 0;
  MIME.awake = near;
  MIME.left = column === from ? -1 : column > from ? from : from + 1;
  MIME.yawn = MIME.sunk = 0;
  return MIME;
}
const SPOTS = [[-0.42, -0.2, 0.24], [0.4, -0.26, 0.2], [-0.5, 0.12, 0.17], [0.48, 0.1, 0.24]] as const;

/** A big round beetle that sits in the only passage of a wall, on the ground, and climbs on the wall to go aside. */
const mimes: Obstacle = {
  solid(row) {
    const { r3, trap, y, z, wall, beyond, put, cast, tones: { colorOf, specks }, tools: { isWall, COLUMNS } } = row;
    if (!trap.top) return;
    if (trap.cells.length > 0) for (let column = -beyond; column < COLUMNS + beyond; column++) if (isWall(trap, column)) put(r3, wall, column, y, z);
    const at = mimeAt(row);
    if (!at) return;
    // The ground of the passage is pale where nothing of the beetle is any more: one sees where to go.
    for (const { column } of trap.cells) if (Math.abs(column - at.x) > 1.4) r3.box(column, y + 0.01, z, 1, 0.012, 0.96, specks.dust);
    if (at.sunk > 0) for (let column = -beyond; column < COLUMNS + beyond && at.sunk < 1; column++) if (Math.abs(column - trap.mime!.column - 0.5) > 1) put(r3, wall, column, y - TOP * at.sunk, z);
    const { stone } = trap.mime!;
    if (stone >= 0 && at.sunk === 0) {
      // A crystal, pointed and purple: nothing else of the desert is.
      for (let i = 0; i < 4; i++) r3.box(stone, y + TOP + 0.15 + i * 0.28, z, 0.84 - i * 0.2, 0.3, 0.52 - i * 0.11, colorOf(i % 2 ? 'p' : 'v'), 0.04);
    }
    const { x, lift, look, awake, left } = at;
    if (left >= 0) for (let i = 0; i < 3; i++) r3.box(left + (i - 1) * 0.3, y + 0.03 + (isWall(trap, left) ? TOP : 0), z + (i % 2 ? 0.2 : -0.16), 0.2, 0.03, 0.2, colorOf('d'), 0.03);
    const box = (color: string, right: number, up: number, near: number, wide: number, high: number, deep: number, round = 0) => r3.box(x + right, y + lift + up, z + near, wide, high, deep, colorOf(color), round);
    cast(r3, x, y, z, 1.8, 0.9, 0.8);
    box('G', 0, 0.36, -0.08, 1.74, 0.44, 0.78, 0.2);
    box('g', 0, 0.62, -0.08, 1.44, 0.3, 0.66, 0.14);
    box('j', 0, 0.8, -0.08, 0.96, 0.14, 0.46, 0.07);
    box('d', 0, 0.86, -0.08, 0.06, 0.05, 0.48);
    for (const [right, near, size] of SPOTS) box('t', right, Math.abs(right) > 0.45 ? 0.77 : 0.86, near, size, 0.04, size * 0.8);
    box('d', 0, 0.3, 0.38, 0.8, 0.4, 0.26, 0.1);
    if (at.yawn > 0) box('p', 0, 0.3, 0.5, 0.36, 0.3 * at.yawn, 0.06);
    for (let side = -1; side <= 1; side += 2) {
      for (let leg = 0; leg < 2; leg++) box('o', side * (0.5 + leg * 0.26), 0.09, 0.34 - leg * 0.18, 0.2, 0.18, 0.24, 0.05);
      // Its eyes are on the top of its head: the hero, right in front of it, hides nothing of them.
      box('w', side * 0.23, 0.96, 0.22, 0.42, 0.44, 0.38, 0.12);
      box('k', side * 0.23 + 0.1 * look, awake ? 1.04 : 0.98, 0.32, 0.17, awake ? 0.32 : 0.12, 0.22);
      box('o', side * 0.6, awake ? 0.96 : 0.8, 0.26, 0.07, awake ? 0.5 : 0.24, 0.07);
      box('y', side * 0.6, awake ? 1.22 : 0.94, 0.26, 0.16, 0.14, 0.14, 0.04);
    }
  },
  flat(row) {
    const { r, trap, feet, wall, shadow, tones: { colorOf }, tools: { drawSprite, screenX, isWall, COLUMNS, CELL, RISE } } = row;
    if (!trap.top) return;
    for (let column = 0; column < COLUMNS; column++) if (isWall(trap, column)) drawSprite(r, wall, screenX(column), feet + 6);
    const at = mimeAt(row);
    if (!at) return;
    if (at.sunk > 0) for (let column = 0; column < COLUMNS; column++) if (Math.abs(column - trap.mime!.column - 0.5) > 1) {
      const high = 20 * (1 - at.sunk);
      r.rect(screenX(column) - CELL / 2, feet + 6 - high, CELL, high, colorOf('w'));
      r.rect(screenX(column) - CELL / 2, feet + 6 - high, CELL, high / 2, colorOf('u'));
    }
    const { stone } = trap.mime!;
    if (stone >= 0 && at.sunk === 0) {
      for (let i = 0; i < 4; i++) r.rect(screenX(stone) - 17 + i * 4, feet - 22 - i * 9, 34 - i * 8, 10, colorOf(i % 2 ? 'p' : 'v'));
    }
    const { lift, look, awake, left } = at;
    if (left >= 0) for (let i = 0; i < 3; i++) r.rect(screenX(left) + (i - 1) * 11 - 3, feet - (isWall(trap, left) ? 18 : 0) + (i % 2 ? 3 : -3), 6, 4, colorOf('d'));
    const x = screenX(at.x);
    const y = feet - lift * RISE;
    const rect = (color: string, from: number, top: number, wide: number, high: number, round = 0) => r.rect(x + from, y + top, wide, high, colorOf(color), round ? { radius: round } : undefined);
    shadow(x, feet + 10, 74, 20);
    for (let side = -1; side <= 1; side += 2) for (let leg = 0; leg < 2; leg++) rect('o', side * (20 + leg * 11) - 5, 3 - leg * 5, 10, 11, 3);
    rect('G', -37, -36, 74, 42, 18);
    rect('g', -32, -36, 64, 32, 15);
    rect('j', -20, -34, 40, 13, 6);
    rect('d', -1.5, -36, 3, 30);
    for (const [right, near, size] of SPOTS) rect('t', right * 50 - size * 20, -20 + near * 40 - size * 16, size * 40, size * 36, 4);
    rect('d', -19, -12, 38, 22, 8);
    if (at.yawn > 0) rect('p', -8, 3, 16, 7 * at.yawn, 3);
    for (let side = -1; side <= 1; side += 2) {
      const high = awake ? 20 : 9;
      rect('o', side * 17 - 1.5, -12 - high, 3, high);
      rect('y', side * 17 - 3.5, -16 - high, 7, 6, 2);
      rect('w', side * 9 - 7.5, -14, 15, 16, 6);
      rect('k', side * 9 - 3 + 3 * look, awake ? -11 : -6, 6, awake ? 10 : 4, 2);
    }
  },
};

export const obstacles: Obstacles = { shades, tumbles, mirrors, mimes };
