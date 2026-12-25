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
/** Its head, above all of its rows: a mane behind it, two horns, round eyes that look ahead, a nose. */
const HEAD: Paper[] = [
  [-0.3, 1.2, 0, 1.3, 0.5, 1.1, 'r'], [0.98, 1.1, 0, 0.5, 0.3, 0.9, 'r'],
  ...pair([-0.62, 1.8, 0.36, 0.22, 0.8, 0.2, 'w']),
  ...pair([0.1, 1.5, 0.42, 0.62, 0.42, 0.42, 'w']), ...pair([0.1, 1.5, 0.42, 0.42, 0.42, 0.62, 'w']), ...pair([0.2, 1.6, 0.42, 0.28, 0.42, 0.3, 'k']),
];
/** It goes up behind the last body, in a flame. */
const TAIL: Paper[] = [[-0.5, 1.4, 0, 0.5, 0.5, 0.4, 'r'], [-0.72, 1.85, 0, 0.4, 0.6, 0.7, 'o'], [-0.8, 2.25, 0, 0.24, 0.4, 0.36, 'y']];
/** The crest on its back: its height, and how far it goes on over the arch beside. */
const CREST = 1.36;
const OVER = 0.62;
/** Its height in the middle of an arch. */
const ARCH = 1.56;
/** How many rows of the same paper animal are on that side of this one: `step` -1 towards the eye. A row that a giant has cleared is not one of them. */
const more = ({ rows }: World, index: number, step: 1 | -1) => {
  const { items } = rows[index] as Lane;
  let count = 0;
  while ((rows[index + step * (count + 1)] as Lane | undefined)?.items === items) count++;
  return count;
};
/** One body, closed from the ground to its back: its nearest row draws it for all of them. */
const eachPaper = (world: World, index: number, { items }: Lane, item: Item, draw: (paper: Paper, deep: number) => void) => {
  const { size } = item;
  const head = item === items[0];
  const last = item === items[items.length - 1];
  if (more(world, index, -1)) return;
  const behind = more(world, index, 1);
  const middle = -behind / 2;
  draw([0, 0.5, -0.006, size, 1, behind + 1, 'r'], middle);
  // The hoops that hold the paper: that of the neck is a mane, higher than all the rest.
  for (let end = head ? 1 : -1; end <= (last ? -1 : 1); end += 2) draw([-end * (size / 2 - 0.08), head ? 0.9 : 0.66, 0, head ? 0.3 : 0.18, head ? 1.8 : 1.32, behind + (head ? 1.1 : 1.01), head ? 'o' : 'y'], middle);
  if (head) {
    // An open muzzle on the side that one sees, with its teeth.
    draw([0.55, 0.42, 0.5, 1.4, 0.44, 0.04, 'k'], 0);
    for (let tooth = 0; tooth < 3; tooth++) draw([0.1 + tooth * 0.45, 0.54, 0.53, 0.18, 0.2, 0.04, 'w'], 0);
  } else {
    // Two scales on its back, and a point of the crest.
    for (let side = -0.21; side < 0.3; side += 0.42) draw([side * size, 1.08, 0, size * 0.32, 0.2, behind + 0.6, 'o'], middle);
    draw([0, CREST + 0.26, -0.4, 0.5, 0.28, 0.2, 'o'], -behind);
  }
  // The crest goes on from arch to arch, from the mane to the tail.
  const from = -size / 2 - (last ? 0 : OVER);
  const to = head ? 0.3 - size / 2 : size / 2 + OVER;
  draw([(from + to) / 2, CREST, -0.4, to - from, 0.24, 0.2, 'y'], -behind);
  if (head || last) for (const paper of head ? HEAD : TAIL) draw(paper, middle);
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
/** A carpet where one can stand; the crest goes over it, and only behind the last row: nothing hides who walks there. */
const arch = ({ r3, world, index, y, z, trap, tones: { colorOf } }: Solid, left: number, right: number) => {
  const behind = more(world, index, 1);
  if (!more(world, index, -1)) r3.box((left + right) / 2, y + 0.006, z - behind / 2, right - left, 0.012, behind + 1, colorOf('h'));
  if (trap.top) r3.box((left + right) / 2, y + ARCH, z - 0.4, right - left - 2 * OVER + 0.1, 0.24, 0.2, colorOf('y'));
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
const flatArch = ({ r, y, trap, tones: { colorOf, shadow }, tools: { ROW_DEPTH, CELL, screenX } }: Flat, left: number, right: number) => {
  r.rect(screenX(left), y - ROW_DEPTH, (right - left) * CELL, ROW_DEPTH, colorOf('h'));
  if (!trap.top) return;
  const from = screenX(left + OVER - 0.05);
  const long = (right - left - 2 * OVER + 0.1) * CELL;
  const top = y - ROW_DEPTH - (ARCH + 0.12) * UP;
  r.rect(from, top, long, 0.2 * ROW_DEPTH + 0.24 * UP, colorOf('y'));
  r.rect(from, top + 0.2 * ROW_DEPTH, long, 0.24 * UP, shadow);
};
const flatBody: FlatItem = ({ r, world, lane, trap: { way }, index, y, tones: { colorOf, shadow }, tools: { ROW_DEPTH, CELL } }, item, x) =>
  eachPaper(world, index, lane, item, ([along, up, deep, long, high, wide, letter], middle) => {
    const left = x + (way * along - long / 2) * CELL;
    const top = y + (deep + middle - 0.5 - wide / 2) * ROW_DEPTH - (up + high / 2) * UP;
    r.rect(left, top, long * CELL, wide * ROW_DEPTH + high * UP, colorOf(letter));
    // Its front is darker than its top.
    if (high > 0.2) r.rect(left, top + wide * ROW_DEPTH, long * CELL, high * UP, shadow);
  });
/** One arrow on each row, the next one further along. */
const arrowAt = (index: number) => (index % 3) * 2.5 + 1.5;
/** Arrows on the ground say which way it goes, and light up before its head comes in. */
const parades: Obstacle = {
  solid(row) {
    const { r3, world: { time }, tones: { specks, ground }, trap, index, y, z, filled, beyond, items } = row;
    const omen = omenOf(trap, trap.cells[0].at, time);
    const color = omen > 0 ? specks.star : ground.path.mark;
    eachArch(row, filled ? beyond : 0, arch);
    for (let step = 0; step < 2; step++) r3.box(arrowAt(index) + trap.way * step * 0.26, y + 0.015, z, 0.26, 0.01, 0.75 - step * 0.42, color);
    items(body);
  },
  flat(row) {
    const { r, world: { time }, tones: { specks, ground }, trap, index, feet, items, tools: { screenX, drawArrow } } = row;
    const omen = omenOf(trap, trap.cells[0].at, time);
    eachArch(row, 0, flatArch);
    drawArrow(r, screenX(arrowAt(index)), feet, trap.way < 0 ? 'left' : 'right', omen > 0 ? specks.star : ground.path.mark);
    items(flatBody);
  },
};

export const obstacles: Obstacles = { bridges, slants: slope, parades };
