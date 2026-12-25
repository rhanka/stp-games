/**
 * The sea that rises, on the stair of the second night: it takes the place of the waves there. Each lamp that is lit lets it go down by one storey. In later.ts:
 * without it the stair is the one of the first night. Pure, but for its picture.
 */
import type { Renderer3D } from '../../gl3d/types';
import type { Pace } from './arms';
import type { Tide } from './beam';
import { girth } from './reach';
import { blow, DT } from './rules';
import { COLUMNS, ROWS } from './screens';
import { INK } from './tones';
import { DEEP, meshOf } from './view3d';
import { words } from './words';
import { SEA, type World } from './world';

/** Rows in a second, while it is near. */
export const RISE: Record<Pace, number> = { brise: 0.25, 'grand-vent': 0.4, tempete: 0.5 };
/** Farther than so many rows under the feet it comes faster, by so much for each row: a quick hand sees it too, and one that rests is not chased. */
export const CHASE = { from: 3, more: 0.25 };
/** Rows in a second while it goes down: it is seen to go. */
const FALL = 3;
/** What a lamp lets it go down, and how far under the feet it is after a fall, in rows. */
export const STOREY = 3;
/** Where it starts from, and the lowest that it goes: in the high wind so far under its bed that it comes 3 s later, for a hand that rests at the foot of the stair. */
export const bedOf = ({ pace }: Pick<World, 'pace'>): number => SEA + (pace === 'grand-vent' ? 3 * RISE[pace] : 0);
/** The water may reach the ankles. */
export const ANKLES = 0.35;
/** It stops so far under the next lamp to be lit, and never comes higher than this row, near the height of the eye. */
const UNDER = 1.2;
export const HIGHEST = 10;
/** Rows between the water and the feet when it is said, and when it may be said again. */
const [NEAR, AWAY] = [1.4, 2.6];
/** Seconds, at the least, that its rule stays to be read. */
export const QUIET = 3;

/**
 * The highest that the water comes now: under the lowest lamp that is still dark, so that this one can always be lit, and as far under the edge of the lamp where one comes back,
 * the last one that burns: once a lamp is lit, nobody is put back into the water, and the foot of the ladder that goes on from there stays dry.
 */
export const lidOf = ({ place: { lamps }, lit, pace }: World): number => {
  const [next, last] = [lit.indexOf(false), lit.lastIndexOf(true)];
  return next < 0 ? bedOf({ pace }) : Math.max(HIGHEST, lamps[next].row + 1 + UNDER, last < 0 ? 0 : lamps[last].row + 1 + UNDER);
};

export function startTide(world: World): string {
  const feet = ROWS - world.state.hero.y;
  world.tide = { level: Math.min(bedOf(world), feet + STOREY), down: 0, told: false, quiet: QUIET };
  // No arm gives its sign meanwhile: that would be said in its place.
  world.arms.left = Math.max(world.arms.left, QUIET * world.arms.speed);
  return words.begin;
}

/** One step, after that of the rules: moves the water, and takes what a fall takes from who stands in it. Returns what is to be said, or nothing. */
export function stepTide(world: World): string {
  const { tide, state: { hero }, news } = world;
  if (!tide || world.lives <= 0) return '';
  const feet = () => ROWS - hero.y;
  tide.quiet -= DT;
  // While it goes down it takes nothing, nor in the step where a life has gone already: one mistake never costs twice.
  const back = news.includes('life') || news.includes('splash');
  if (!tide.down && world.done < 0 && feet() > tide.level + ANKLES && !back) {
    news.push('splash');
    blow(world, 0, true);
    [world.keeper.x, world.keeper.y] = [hero.x, feet()];
  }
  let said = '';
  if (news.includes('lit')) {
    const left = world.lit.filter((is) => !is).length;
    tide.down = left > 0 ? tide.level + STOREY : bedOf(world);
    if (left > 0) said = words.down(left);
  } else if (news.includes('life') || news.includes('splash')) tide.down = Math.max(tide.level, feet() + STOREY);
  tide.down = Math.min(bedOf(world), tide.down);
  if (tide.down > tide.level) tide.level = Math.min(tide.down, tide.level + FALL * DT);
  else tide.down = 0;
  if (!tide.down && world.done < 0) tide.level = Math.max(Math.min(tide.level, lidOf(world)), tide.level - (RISE[world.pace] + CHASE.more * Math.max(0, tide.level - feet() - CHASE.from)) * DT);
  const gap = tide.level - feet();
  if (gap > AWAY) tide.told = false;
  // Nothing of the sea is said in place of the lives that are left: it waits for the next step.
  if (news.includes('life')) return '';
  if (!said && !tide.told && !tide.down && gap < NEAR && tide.quiet <= 0 && world.keeper.stance !== 'air') [tide.told, said] = [true, words.near];
  return said;
}

/** As it is drawn. With reduced motion it goes by steps of half a row, never lower than it is. */
export const seenLevel = ({ level }: Tide, still: boolean, time: number): number => Math.min(SEA, still ? Math.floor(level * 2) / 2 : level + 0.05 * Math.sin(time * 1.6));

const X = (x: number) => x - COLUMNS / 2;

/** The sea itself, from the horizon to under the eye: what it covers is behind it. Its foam runs round the tower, and the steps that it is about to reach are wet. */
export function drawTide(r3: Renderer3D, world: World): void {
  const { place, tide, clock } = world;
  if (!tide || tide.level > SEA - 0.05) return;
  const still = r3.reducedMotion;
  const time = still ? 0 : clock;
  const y = ROWS - seenLevel(tide, still, time);
  const { bead } = meshOf();
  const drop = (x: number, at: number, z: number, wide: number, high = wide) => {
    r3.push();
    r3.translate(x, at, z);
    r3.scale(wide, high, wide);
    r3.mesh(bead, 0, 0, 0, INK.foam);
    r3.pop();
  };
  r3.push();
  r3.material('water', 1);
  r3.box(0, y - 1.5, -40, 260, 3, 160, DEEP, 0);
  // Crests, larger towards the eye.
  for (let i = 0; i < 44; i++) {
    const z = 13 - (i % 11) * 2;
    r3.box(((i * 37) % 46) - 23 + Math.sin(time * 0.9 + i) * 0.5, y + 0.02 + 0.06 * Math.sin(time * 2 + i * 1.7), z, 1.6 + (i % 4) * 0.7, 0.07, 0.14, i % 3 ? INK.sea : INK.foam, 0.03);
  }
  const [centre, radius, back] = girth(place);
  for (let i = 0; i < 28; i++) {
    const [turn, beat] = [-1.35 + i * 0.1, Math.sin(time * 1.7 + (i % 7) * 1.9)];
    const out = radius + 0.2 + (i % 3) * 0.3 + beat * 0.12;
    drop(centre + Math.sin(turn) * out, y + 0.03 + 0.05 * beat, back + Math.cos(turn) * out, 0.32 + 0.12 * beat + (i % 4) * 0.07, 0.09);
    if (beat > 0.55 && i % 2) drop(centre + Math.sin(turn) * out, y + (beat - 0.55) * 2.6, back + Math.cos(turn) * out, 0.07);
  }
  for (const { left, right, from, to } of place.ledges) for (let x = left + 0.25, i = 0; x < right; x += 0.5, i++) {
    const over = y - (ROWS - (from + ((to - from) * (x - left)) / (right - left)));
    // It laps over the front of the step that it reaches.
    if (over > -0.55 && over < 0.25) r3.box(X(x), y + 0.05 + 0.06 * Math.sin(time * 3 + x), 0.78, 0.46 + 0.1 * Math.sin(time * 2.3 + i), 0.14, 0.3, INK.foam, 0.06);
    // Spray on the next one; and the water runs off those that it has just left.
    else if (over < 0 && over > -1.5) {
      r3.box(X(x), y - over + 0.012, 0.1, 0.42, 0.02, 1, INK.sea, 0);
      const run = (time * (tide.down ? 2.4 : 0.8) + i * 0.37) % 1;
      if (tide.down || i % 3 === 0) r3.box(X(x), y - over - 0.3 + run * over, 0.7, 0.07, tide.down ? 0.34 : 0.14, 0.07, INK.foam, 0);
    }
  }
  r3.pop();
}
