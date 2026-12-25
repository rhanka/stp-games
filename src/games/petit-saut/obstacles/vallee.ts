import { actionOf, burst, isActing, omenOf, sinceStart } from '../../../core/rhythm';
import { drawJet } from '../../../gl3d/hazards';
import type { Trap } from '../traps';
import type { Flat, Obstacle, Obstacles, Solid } from './obstacle';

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

/** Seconds that the sleeper takes to run out of sight, away from a giant. */
const RUN = 1.1;
/** Moss on its flanks: how far to the right, to the near side, then its size. */
const MOSS = [['g', -0.66, 0.2, 0.36], ['j', 0.64, -0.12, 0.32], ['g', 0.6, 0.3, 0.24], ['j', -0.62, -0.26, 0.22]] as const;
/** Its body in space is six slices, wide and high in the middle, less and less towards the neck and the tail. For its back, then for its rump: near side, width, height. */
const SLICES = [[[0.36, 1.3, 0.68], [0, 1.86, 0.98], [-0.36, 1.76, 0.92]], [[0.34, 1.48, 0.76], [0.04, 1.08, 0.56], [-0.22, 0.66, 0.38]]] as const;
/** Moss on the top of them: to the right, to the near side, size. */
const PATCHES = [[['g', -0.5, 0.02, 0.36], ['j', 0.5, -0.3, 0.32], ['j', -0.44, -0.36, 0.22], ['g', 0.42, 0.08, 0.24]], [['g', -0.36, 0.34, 0.28], ['j', 0.3, 0.32, 0.2]]] as const;

const NAP = { part: 0, x: 0, lift: 0, lid: 0, breath: 0, look: 0 };
/**
 * What one sees of the sleeper on that row, or null once it has run away. `part`: 0 its head, on the nearest row, 1 its back, 2 its tail. `x`: its middle. `lift`:
 * how high it hops as it runs. `lid`: from 1, shut, to 0, wide open. `breath`: from -1 to 1, as it sleeps. `look`: from -1 to 1, towards the hero.
 * The same object at each call: nothing is made for a picture.
 */
const napOf = ({ trap, index, still, stage: { clock }, world: { rows, time, hog } }: Solid | Flat) => {
  const { cells: [{ column, at, turned }], way, top } = trap;
  const gone = turned === undefined ? 0 : still ? 1 : (time - turned) / RUN;
  if (gone >= 1) return null;
  const below = rows[index - 1];
  const omen = omenOf(trap, at, time);
  const awake = gone > 0 || isActing(trap, at, time);
  NAP.part = top ? 2 : below.kind === 'path' && below.trap?.kind === 'naps' ? 1 : 0;
  NAP.x = column + 0.5 - (way || 1) * 12 * gone ** 2;
  NAP.lift = gone > 0 ? 0.3 * Math.abs(Math.sin(time * 14)) : 0;
  NAP.lid = awake ? 0 : omen > 0 ? 0.62 + (still ? 0 : 0.08 * Math.sin(time * 34)) : 1;
  NAP.breath = still || awake || omen > 0 ? 0 : Math.sin(clock * 1.7);
  NAP.look = Math.max(-1, Math.min(1, (hog.x - NAP.x) / 4));
  return NAP;
};

const naps: Obstacle = {
  solid(row) {
    const nap = napOf(row);
    if (!nap) return;
    const { r3, z, cast, tones: { colorOf, specks } } = row;
    const { part, x, lift, lid, breath, look } = nap;
    const y = row.y + lift;
    const box = (color: string, right: number, up: number, near: number, wide: number, high: number, deep: number, round = 0) => r3.box(x + right, y + up, z + near, wide, high, deep, colorOf(color), round);
    cast(r3, x, row.y, z, part === 1 ? 1.9 : 1.6, 1, part === 1 ? 0.9 : 0.5);
    if (part > 0) {
      const slices = SLICES[part - 1];
      const up = part === 1 ? 0.04 * breath : 0;
      for (const [near, wide, high] of slices) {
        box('U', 0, high * 0.3, near, wide, high * 0.6, 0.4, 0.14);
        box('u', 0, high * 0.75 + up, near, wide * 0.76, high * 0.5, 0.4, 0.12);
        // The coral plates of its spine, in a line.
        if (high < 0.5) continue;
        box('z', 0, high + 0.1 + up, near, high * 0.38, 0.2, 0.13);
        box('y', 0, high + 0.25 + up, near, high * 0.2, 0.14, 0.11);
      }
      for (const [color, right, near, size] of PATCHES[part - 1]) box(color, right, slices[near > 0.2 ? 0 : near < -0.2 ? 2 : 1][2] + 0.01 + up, near, size, 0.05, size);
      if (part === 1) return;
      // Its tail comes round towards the way, along its flank and away from it.
      const side = row.trap.way || 1;
      box('u', side * 0.42, 0.14, -0.38, 1.04, 0.28, 0.22, 0.1);
      box('u', side * 0.83, 0.13, -0.06, 0.22, 0.26, 0.62, 0.1);
      box('c', side * 0.83, 0.1, 0.38, 0.15, 0.18, 0.32, 0.07);
      return;
    }
    // Its head rests at the end of a neck, between its two front feet.
    box('U', 0, 0.24, -0.36, 0.56, 0.44, 0.42, 0.12);
    box('u', 0, 0.32, 0, 0.84, 0.52, 0.52, 0.16);
    box('c', 0, 0.19, 0.35, 0.66, 0.34, 0.3, 0.12);
    box('k', 0, 0.13, 0.505, 0.42, 0.035, 0.02);
    for (let side = -1; side <= 1; side += 2) {
      box('U', side * 0.64, 0.17, -0.26, 0.3, 0.32, 0.48, 0.1);
      box('u', side * 0.76, 0.13, 0.16, 0.34, 0.26, 0.5, 0.1);
      box('e', side * 0.76, 0.07, 0.44, 0.34, 0.12, 0.1);
      box('k', side * 0.15, 0.365, 0.4, 0.09, 0.03, 0.08);
      // An eye on each side of its forehead, seen from above and from the front. The lid comes from behind.
      const eye = side * 0.29;
      box('w', eye, 0.62, 0.06, 0.33, 0.3, 0.32, 0.08);
      box('k', eye + 0.05 * look, 0.68, 0.13, 0.16, 0.22, 0.22);
      const deep = 0.08 + 0.29 * lid;
      box('c', eye, 0.635, -0.12 + deep / 2, 0.38, 0.33, deep, 0.07);
      if (lid === 1) box('k', eye, 0.64, 0.26, 0.28, 0.06, 0.03);
    }
    // A bubble at its nose, as long as it sleeps.
    if (lid === 1) {
      const size = 0.26 + 0.08 * breath;
      r3.box(x + 0.22, y + 0.38 + size / 2, z + 0.44, size, size, size, specks.drop, size / 2);
    }
  },
  flat(row) {
    const nap = napOf(row);
    if (!nap) return;
    const { r, tones: { colorOf, specks }, shadow, tools: { screenX } } = row;
    const { part, lift, lid, breath, look } = nap;
    const x = screenX(nap.x);
    const y = row.feet - lift * 34;
    const rect = (color: string, left: number, top: number, wide: number, high: number, round = 0) => r.rect(x + left, y + top, wide, high, colorOf(color), round ? { radius: round } : undefined);
    shadow(x, row.feet + 14, 70, 30);
    const plate = (at: number, size: number) => {
      rect('z', -size / 2, at, size, size * 1.3, 2);
      rect('y', -size / 4, at + size * 0.2, size / 2, size * 0.7, 2);
    };
    if (part === 2) {
      const side = row.trap.way || 1;
      rect('u', side > 0 ? -10 : -38, -22, 48, 12, 6);
      rect('u', side > 0 ? 26 : -38, -22, 12, 36, 6);
      rect('c', side > 0 ? 28 : -36, 10, 8, 14, 4);
      rect('U', side > 0 ? -36 : -18, -12, 54, 44, 14);
      rect('u', side > 0 ? -28 : -14, -8, 42, 40, 10);
      plate(-6, 8);
      plate(8, 10);
      return;
    }
    if (part === 1) {
      const up = -2 * breath;
      rect('U', -38, -36, 76, 62, 16);
      rect('u', -31, -38 + up, 62, 58, 14);
      for (const [color, right, near, size] of MOSS) rect(color, right * 40 - size * 20, -10 + near * 40 - size * 20 + up, size * 40, size * 40, 3);
      for (const at of [-34, -18, -2]) plate(at + up, 12);
      return;
    }
    rect('u', -24, -26, 48, 38, 10);
    rect('c', -20, 4, 40, 16, 7);
    rect('k', -11, 14, 22, 2);
    for (let side = -1; side <= 1; side += 2) {
      rect('U', side * 31 - 7, -6, 14, 24, 5);
      rect('e', side * 31 - 6, 15, 12, 4, 2);
      rect('U', side * 7 - 2, 7, 4, 3);
      const eye = side * 13;
      rect('w', eye - 11, -32, 22, 24, 6);
      rect('k', eye - 4 + 4 * look, -24, 9, 13, 3);
      rect('c', eye - 12, -34, 24, 5 + 22 * lid, 6);
      if (lid === 1) rect('k', eye - 8, -12, 16, 3);
    }
    if (lid === 1) r.circle(x + 16, y + 2 - 2 * breath, 6 + 2 * breath, specks.drop);
  },
};

export const obstacles: Obstacles = { jets, leaps, naps };
