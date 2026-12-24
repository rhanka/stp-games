import type { FlatItem, Obstacle, Obstacles, SolidItem } from './obstacle';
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

export const obstacles: Obstacles = { bridges, slants: slope };
