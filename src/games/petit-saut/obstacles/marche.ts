import { omenOf } from '../../../core/rhythm';
import type { Item, Lane, World } from '../rules';
import type { Flat, FlatItem, Obstacle, Obstacles, Solid, SolidItem } from './obstacle';
import { slope } from './slope';

/** Two leaves that swing up around their outer ends, and shiver before they do. */
const leaves: SolidItem = ({ r3, world: { time }, tones: { bank }, z, still, cast, bubbles, lamp, tools: { drawModel, depthOf, untilDive, DIVE } }, { model, shade }, item, x, _, way) => {
  const left = untilDive(item, time);
  const depth = depthOf(item, time);
  const angle = 1.3 * depth + (left > 0 && left < DIVE.warn ? 0.05 + (still ? 0 : 0.04 * Math.sin(time * 26)) : 0);
  if (depth < 0.5) cast(r3, x, 0, z, item.size, shade[1], shade[2]);
  for (let side = -1; side <= 1; side += 2) {
    r3.box(x + side * (item.size / 2 + 0.06), 0.3, z, 0.16, 0.6, 0.94, bank);
    r3.push();
    r3.translate(x + (side * item.size) / 2, 0.02, z);
    r3.rotateZ(-side * angle);
    r3.translate((-side * item.size) / 4, 0, 0);
    drawModel(r3, model);
    r3.pop();
  }
  bubbles(r3, item, x, z);
  lamp(r3, item, x, 0, z, way, 1 - depth);
};
const flatLeaves: FlatItem = ({ r, world: { time }, feet, still, picture, tools: { drawSprite, untilDive, DIVE, CELL, CUBE } }, item, x, depth) => {
  // Both leaves go back to their ends.
  const left = untilDive(item, time);
  const shiver = left > 0 && left < DIVE.warn && !still ? 2 * Math.sin(time * 26) : 0;
  for (let side = -1; side <= 1; side += 2) drawSprite(r, picture, x + side * item.size * CELL * (0.25 + 0.2 * depth), feet + shiver, CUBE * (1 - 0.8 * depth));
};
const bridges: Obstacle = {
  solid: ({ items }) => items(leaves),
  flat: ({ items }) => items(flatLeaves),
};

/** A box of the paper animal: along its way, up and deep from its middle, its three sides, and its colour. */
type Paper = readonly [along: number, up: number, deep: number, long: number, high: number, wide: number, letter: string];
const pair = ([along, up, deep, ...rest]: Paper): Paper[] => [[along, up, -deep, ...rest], [along, up, deep, ...rest]];
/** What is on its head and at the end of its tail, once for all of its rows. */
const HEAD: Paper[] = [
  ...pair([-0.8, 1.4, 0.5, 0.22, 0.9, 0.22, 'y']),
  ...pair([0, 1.42, 0.45, 0.56, 0.5, 0.56, 'w']), ...pair([0.14, 1.5, 0.45, 0.34, 0.5, 0.34, 'k']),
  [1.02, 1, 0, 0.16, 0.12, 0.8, 'k'],
];
const TAIL: Paper[] = [[-0.62, 1.45, 0, 0.24, 0.8, 1.3, 't'], [-0.4, 1.2, 0, 0.24, 0.5, 0.8, 'y'], [-0.18, 1.1, 0, 0.24, 0.4, 0.4, 't']];
/** How many rows of the same paper animal are on that side of this one: `step` -1 towards the eye. A row that a giant has cleared is not one of them. */
const more = ({ rows }: World, index: number, step: 1 | -1) => {
  const { items } = rows[index] as Lane;
  let count = 0;
  while ((rows[index + step * (count + 1)] as Lane | undefined)?.items === items) count++;
  return count;
};
/** One body, closed from the ground to its back: each row draws its own. The nearest one draws the rest for all of them. */
const eachPaper = (world: World, index: number, { items }: Lane, item: Item, draw: (paper: Paper, deep: number) => void) => {
  const { size } = item;
  const head = item === items[0];
  draw([0, 0.5, -0.006, size, 1, 1, 'r'], 0);
  if (more(world, index, -1)) return;
  const behind = more(world, index, 1);
  const middle = -behind / 2;
  // The two hoops that hold the paper, its lining, and a crest; on its head, white teeth on the side that one sees.
  for (let end = head ? 1 : -1; end <= 1; end += 2) draw([-end * (size / 2 - 0.08), 0.66, 0, 0.18, 1.32, behind + 1.01, 'y'], middle);
  if (head) draw([0.75, 0.4, 0.5, 0.7, 0.16, 0.06, 'w'], 0);
  else {
    draw([0, 0.98, 0, 0.7, 0.1, behind + 0.7, 'o'], middle);
    draw([0, 1.14, 0, size - 0.7, 0.3, 0.2, 't'], middle);
  }
  if (head || item === items[items.length - 1]) for (const paper of head ? HEAD : TAIL) draw(paper, middle);
};
/** What is open between two of its bodies, from `left` to `right` in columns, cut at the edges of what one sees. */
const eachArch = <T extends Solid | Flat>(row: T, beyond: number, draw: (row: T, left: number, right: number) => void) => {
  const { world, lane, trap: { way }, tools: { itemX, COLUMNS } } = row;
  const { items, loop } = lane;
  for (let i = 1; i < items.length; i++) {
    const [before, after] = [items[i - 1], items[i]];
    const wide = ((((before.at - after.at) * way) % loop) + loop) % loop - (before.size + after.size) / 2;
    // A giant has sent away what was between them.
    if (wide > 4) continue;
    const start = itemX(lane, after, world.time) + (way * after.size) / 2;
    for (let turn = -1; turn <= 1; turn++) {
      const x = start + turn * loop;
      const left = way > 0 ? x : x - wide;
      if (left > COLUMNS - 0.5 + beyond || left + wide < -0.5 - beyond) continue;
      draw(row, left, left + wide);
    }
  }
};
/** The ribbon from one body to the next: `draw` one piece of it, higher in the middle. */
const eachRibbon = (left: number, right: number, draw: (x: number, up: number, wide: number) => void) => {
  const wide = right - left;
  for (let piece = -1; piece <= 1; piece++) draw(left + (0.5 + piece * 0.39) * wide, piece ? 1.36 : 1.6, (piece ? 0.22 : 0.58) * wide);
};
/** A carpet where one can stand; the ribbon is high, and only behind the last row: nothing hides who walks there. */
const arch = ({ r3, world, index, y, z, trap, tones: { colorOf } }: Solid, left: number, right: number) => {
  const behind = more(world, index, 1);
  if (!more(world, index, -1)) r3.box((left + right) / 2, y + 0.006, z - behind / 2, right - left, 0.012, behind + 1, colorOf('h'));
  if (trap.top) eachRibbon(left, right, (x, up, wide) => {
    r3.box(x, y + up, z - 0.4, wide, 0.24, 0.2, colorOf('y'));
  });
};
const body: SolidItem = ({ r3, world, lane, stage, tones: { colorOf }, trap: { way }, index, y, z, still, cast, lamp }, _, item, x, i) => {
  const lift = still ? 0 : 0.03 + 0.03 * Math.sin(stage.clock * 5 + i * 1.7);
  const behind = more(world, index, 1);
  if (!more(world, index, -1)) cast(r3, x, y, z - behind / 2, item.size, behind + 1, 1);
  lamp(r3, item, x, y, z, way < 0 ? -1 : 1, 1);
  eachPaper(world, index, lane, item, ([along, up, deep, long, high, wide, letter], middle) => r3.box(x + way * along, y + up + lift, z + deep + middle, long, high, wide, colorOf(letter)));
};
/** The same boxes, seen from above and a little from the front. */
const UP = 26;
const flatArch = ({ r, y, trap, tones: { colorOf }, tools: { ROW_DEPTH, CELL, screenX } }: Flat, left: number, right: number) => {
  r.rect(screenX(left), y - ROW_DEPTH, (right - left) * CELL, ROW_DEPTH, colorOf('h'));
  if (trap.top) eachRibbon(left, right, (x, up, wide) => {
    r.rect(screenX(x - wide / 2), y - ROW_DEPTH - (up - 0.8) * UP, wide * CELL, 8, colorOf('y'));
    r.rect(screenX(x - wide / 2), y - ROW_DEPTH - (up - 0.8) * UP - 4, wide * CELL, 4, colorOf('r'));
  });
};
const flatBody: FlatItem = ({ r, world, lane, trap: { way }, index, y, tones: { colorOf, shadow }, tools: { ROW_DEPTH, CELL } }, item, x) =>
  eachPaper(world, index, lane, item, ([along, up, deep, long, high, wide, letter], middle) => {
    const left = x + (way * along - long / 2) * CELL;
    const top = y + (deep + middle - 0.5 - wide / 2) * ROW_DEPTH - (up + high / 2) * UP;
    r.rect(left, top, long * CELL, wide * ROW_DEPTH + high * UP, colorOf(letter));
    // Its front is darker than its top.
    if (high > 0.2) r.rect(left, top + wide * ROW_DEPTH, long * CELL, high * UP, shadow);
  });
/** Arrows on the ground say which way it goes, and light up before its head comes in. */
const parades: Obstacle = {
  solid(row) {
    const { r3, world: { time }, tones: { specks, ground }, trap, y, z, filled, beyond, items, tools: { COLUMNS } } = row;
    const omen = omenOf(trap, trap.cells[0].at, time);
    const color = omen > 0 ? specks.star : ground.path.mark;
    eachArch(row, filled ? beyond : 0, arch);
    if (trap.top) for (let x = 2; x < COLUMNS; x += 4) for (let step = 0; step < 3; step++) r3.box(x + trap.way * step * 0.18, y + 0.015, z, 0.18, 0.01, 0.75 - step * 0.28, color);
    items(body);
  },
  flat(row) {
    const { r, world: { time }, tones: { specks, ground }, trap, feet, items, tools: { COLUMNS, screenX, drawArrow } } = row;
    const omen = omenOf(trap, trap.cells[0].at, time);
    eachArch(row, 0, flatArch);
    for (let x = 1; x < COLUMNS; x += 3) drawArrow(r, screenX(x), feet, trap.way < 0 ? 'left' : 'right', omen > 0 ? specks.star : ground.path.mark);
    items(flatBody);
  },
};

export const obstacles: Obstacles = { bridges, slants: slope, parades };
