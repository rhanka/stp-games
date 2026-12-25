/** The rules of the game over those of the engine: the flame, the lamps, the arms, the storm. */
import { type Input, placeHero, step, type Thing } from '../../platform';
import { thingAt } from '../../platform/state';
import { holds, loosen, shareOf, stepArms, type ArmState, type Pace } from './arms';
import { heightOn } from './place';
import { floorUnder, sweepAt } from './reach';
import { COLUMNS, ROWS, type Spot } from './screens';
import { KEEPER, SEA, type World } from './world';

export const DT = 1 / 60;
export const POINTS = { lamp: 500, screen: 1000, oil: 300, over: 100, hop: 50, loose: 200 };
export const LIVES = 3;
/** Seconds of the flame beside an arm, before it lets go; and how near. */
export const WARM = 0.7;
const TOUCH = 1.5;
/** Seconds without a blow after one. */
const SAFE = 1.7;
/** Floats at once, seconds between two waves, and those before the boats: what is left of them gives points. */
const STORM: Readonly<Record<Pace, { floats: number; wave: number }>> = { brise: { floats: 1, wave: 11 }, 'grand-vent': { floats: 2, wave: 9 }, tempete: { floats: 3, wave: 7.5 } };
/** Seconds before the flame comes back by itself from its embers, without a lamp. */
export const EMBERS: Readonly<Record<Pace, number>> = { brise: 5, 'grand-vent': 9, tempete: 14 };
export const BOATS = 100;
/** Of a wave: its sign, its rise, its rest, its fall. */
export const WAVE = [1.3, 1.1, 0.7, 0.9] as const;
export const GUST = { sign: 1.3, blow: 3, every: 10 };
const LEAN = 0.9;
const SLIDE = 3.4;

/** How much a held gangway leans, in metres at its ends: its left end up, its right end down. */
export const leanOf = (states: readonly ArmState[], row: number): number => {
  for (const state of states) if (state.arm.kind === 'tilt' && state.arm.row === row) {
    if (holds(state)) return LEAN * Math.min(1, state.time / 0.4);
    if (state.phase === 'back' || state.phase === 'gone') return holds(state) ? LEAN : state.phase === 'back' ? LEAN * (1 - shareOf(state)) : 0;
  }
  return 0;
};

/** From -1 to 1, with its sign: 0 before it blows. */
export const gustOf = ({ wind, blowing }: World): number => (blowing > GUST.sign ? wind : 0);

const near = ({ keeper }: World, { column, row }: Spot, wide = 0.85) => Math.abs(keeper.x - column - 0.5) < wide && keeper.y > row - 0.6 && keeper.y < row + 1.6;

/** Back to the last lamp: its storey, and all that is lit, stay so. */
export function comeBack(world: World): void {
  const { place, lit, keeper, state } = world;
  let spot: Spot = world.taught ? place.first : place.start;
  place.lamps.forEach((lamp, i) => { if (lit[i]) spot = lamp; });
  placeHero(state, spot.column + 0.5, ROWS - spot.row - 1);
  keeper.flame = world.taught;
  keeper.safe = SAFE;
  keeper.hurled = false;
}

/**
 * The flame takes the blow; without it, a life goes. The sea takes a life: the lamp where one comes back gives the flame again.
 * One mistake never costs both: who is thrown into the sea by a blow comes back for nothing.
 */
export function blow(world: World, from = 0, sea = false): void {
  const { keeper, state: { hero } } = world;
  // The last life goes once, whatever else comes in the same step.
  if (world.done >= 0 || world.lives <= 0 || ((keeper.safe > 0 || keeper.hurled) && !sea)) return;
  if (sea && keeper.hurled) return comeBack(world);
  if (!world.taught || (keeper.flame && !sea)) {
    if (keeper.flame) world.news.push('out');
    keeper.flame = false;
    keeper.safe = SAFE;
    keeper.stun = 0.25;
    if (sea) comeBack(world);
    else {
      Object.assign(hero, { mode: 'free', rest: 20, ground: false, jumping: false, rider: -1 });
      hero.vx = 4 * (from || -hero.face);
      hero.vy = 5;
      keeper.hurled = true;
    }
    return;
  }
  world.lives--;
  world.news.push('life');
  if (world.lives > 0) comeBack(world);
}

function stepStorm(world: World, random: () => number): number {
  const { place: { waves, screen, level }, state, pace, arms: { speed } } = world;
  const { floats, wave } = STORM[pace];
  if (waves.length > 0 && !world.tide) {
    const before = world.swell;
    world.swell += DT * (before < 0 ? speed : 1);
    if (before < 0 && world.swell >= 0) world.news.push('swell');
    const [sign, rise, rest, fall] = WAVE;
    const t = world.swell - sign;
    const high = SEA - screen.crest + 0.6;
    const share = t < 0 ? 0 : t < rise ? Math.sin((t / rise) * Math.PI * 0.5) : t < rise + rest ? 1 : 1 - ((t - rise - rest) / fall) ** 2;
    world.crest = SEA - high * Math.max(0, share);
    // The wave carries a float up, and leaves it there; never on top of somebody that it carries.
    const carries = waves.some(([first, last]) => state.hero.x > first - 1 && state.hero.x < last + 2);
    if (before - sign < rise && t >= rise && state.things.length < floats && !carries) {
      const [first, last] = waves[Math.floor(random() * waves.length)];
      const x = (first + last + 1) / 2;
      const thing = thingAt(level, 'float', x, ROWS - world.crest, x < COLUMNS / 2 ? 1 : -1);
      thing.vy = 9 + random() * 4;
      state.things.push(thing);
    }
    if (t > rise + rest + fall) [world.swell, world.crest] = [-wave, SEA];
  }
  if (screen.gust > 0) {
    const before = world.blowing;
    world.blowing += DT;
    if (before < 0 && world.blowing >= 0) {
      world.wind = random() < 0.5 ? -1 : 1;
      world.news.push('gust');
    }
    if (world.blowing > GUST.sign + GUST.blow) [world.blowing, world.wind] = [-GUST.every, 0];
  }
  return gustOf(world) * screen.gust;
}

/** One step of 1/60 s. `asked.up` also jumps where there is nothing to climb: one finger is enough. */
export function stepWorld(world: World, asked: Input, random: () => number): void {
  const { place, state, keeper, arms, lit, oil, warm } = world;
  const { screen, level } = place;
  const { hero } = state;
  world.news.length = 0;
  if (world.lives <= 0) return;
  if (world.done >= 0) { world.done += DT; world.clock += DT; return see(world); }
  world.clock += DT;
  keeper.safe = Math.max(0, keeper.safe - DT);
  keeper.stun = Math.max(0, keeper.stun - DT);
  keeper.dark = keeper.flame || !world.taught ? 0 : keeper.dark + DT;
  if (keeper.dark > EMBERS[world.pace]) rekindle(world);

  // Feet on the ground hold: nobody is blown off a ledge.
  const gust = stepStorm(world, random);
  let push = hero.ground ? 0 : gust;
  stepArms(screen, arms, { row: Math.round(keeper.y), lit, random }, DT, ({ phase }) => world.news.push(phase === 'sign' ? 'sign' : 'act'));
  for (const [i, { column, row }] of place.ladders.entries()) state.shut[i] = arms.states.some((one) => holds(one) && one.arm.kind === 'wind' && one.arm.row === row && one.arm.columns[0] === column);

  // The round stair: behind the tower, and back.
  if (screen.round) {
    const edge = KEEPER.w / 2 + 0.02;
    const to = hero.x <= edge && asked.x < 0 ? COLUMNS - edge - 0.05 : hero.x >= COLUMNS - edge && asked.x > 0 ? edge + 0.05 : 0;
    if (to > 0) {
      hero.x = to;
      // The slope is not quite at its end there: the feet stay on the step that they come to.
      const step = hero.ground && place.ledges.find((one) => to > one.left && to < one.right && Math.abs(heightOn(one, to) - ROWS + hero.y) < 0.7);
      if (step) hero.y = ROWS - heightOn(step, to);
    }
  }
  const tilted = place.ledges.find((one) => one.tilts && hero.ground && Math.abs(ROWS - hero.y - one.row) < 0.1 && hero.x > one.left && hero.x < one.right);
  if (tilted) push += (SLIDE * leanOf(arms.states, tilted.row)) / LEAN * 2;

  const [before, x0, y0] = [hero.ground, hero.x, hero.y];
  const input: Input = keeper.stun > 0 ? { x: 0, push } : { ...asked, push };
  step(level, state, input, KEEPER);
  for (const { type } of state.events) if (type === 'jump' || type === 'hop') world.news.push(type);
  if (!before && hero.ground) world.news.push('land');
  if (state.events.some(({ type }) => type === 'hop')) world.score += POINTS.hop;
  const walked = keeper.way;
  if (hero.mode !== 'free' || hero.ground) keeper.way += Math.abs(hero.x - x0) + Math.abs(hero.y - y0);
  if (hero.ground && Math.floor(walked / 1.5) !== Math.floor(keeper.way / 1.5)) world.news.push('step');

  // A wave carries up whoever is in it, and takes the flame.
  const wet = world.swell > WAVE[0] && world.swell < WAVE[0] + WAVE[1] + WAVE[2] && ROWS - hero.y > world.crest;
  if (wet && place.waves.some(([first, last]) => hero.x > first && hero.x < last + 1)) {
    if (keeper.flame) { keeper.flame = false; world.news.push('out'); }
    Object.assign(hero, { mode: 'free', ground: false, jumping: false, rider: -1, rest: 8 });
    hero.vy = Math.max(hero.vy, 11);
    keeper.safe = Math.max(keeper.safe, 0.5);
    keeper.hurled = true;
  } else if (hero.y < -0.5) {
    world.news.push('splash');
    blow(world, 0, true);
  }
  see(world);

  // On its feet again for a moment: what comes next is another mistake.
  if (keeper.hurled && keeper.safe < 0.6 && (hero.ground || hero.mode !== 'free')) keeper.hurled = false;

  const feet = ROWS - hero.y;
  for (const [i, one] of arms.states.entries()) {
    const { arm: { kind, row, columns: [first, last] }, phase } = one;
    if (phase !== 'act') { warm[i] = 0; continue; }
    if (kind === 'sweep') {
      const at = sweepAt(one);
      if (Math.abs(hero.x - at) < 0.62 && Math.abs(floorUnder(place, row, hero.x) - 0.35 - feet) < 0.62) blow(world, hero.x < at ? -1 : 1);
      continue;
    }
    // Beside an arm that holds, the flame makes it let go.
    const ladder = kind === 'wind' ? place.ladders.find(({ column, row: foot }) => column === first && foot === row) : undefined;
    const close = ladder ? Math.abs(hero.x - ladder.x) < TOUCH && feet < ladder.bottom + 0.2 && feet > ladder.top - 0.2 : Math.abs(feet - row) < 1.2 && hero.x > first - 0.6 && hero.x < last + 1.6;
    warm[i] = close && keeper.flame ? warm[i] + DT : 0;
    if (warm[i] < WARM) continue;
    loosen(one);
    world.score += POINTS.loose;
    world.news.push('loose');
  }

  const things = state.things;
  for (const thing of things) stepFloat(world, thing);
  for (let i = things.length - 1; i >= 0; i--) if (things[i].age > 60 * 26 || things[i].y < -1) things.splice(i, 1);

  if (near(world, place.first) && !keeper.flame) rekindle(world);
  place.lamps.forEach((lamp, i) => {
    if (!near(world, lamp)) return;
    if (lit[i]) { if (!keeper.flame) rekindle(world); return; }
    // The mirrors are turned in the order of the beam.
    if (!keeper.flame || (screen.id === 'lantern' && lit.indexOf(false) !== i)) return;
    lit[i] = true;
    world.score += POINTS.lamp;
    world.news.push('lit');
    for (const one of arms.states) if (one.arm.lamp === i) loosen(one);
    if (lit.every(Boolean)) finish(world);
  });
  place.oil.forEach((spot, i) => {
    if (!oil[i] || !near(world, spot, 0.75)) return;
    oil[i] = false;
    if (!keeper.flame) rekindle(world);
    world.score += POINTS.oil;
    world.news.push('oil');
  });
}

function rekindle(world: World) {
  world.keeper.flame = true;
  world.taught = true;
  world.news.push('flame');
}

function finish(world: World) {
  world.done = 0;
  world.score += POINTS.screen + 10 * Math.max(0, Math.round(BOATS - world.clock));
  world.state.things.length = 0;
  for (const one of world.arms.states) loosen(one);
  world.news.push('done');
}

function stepFloat(world: World, thing: Thing) {
  const { state: { hero }, jumped, keeper } = world;
  thing.x = Math.min(COLUMNS - 0.5, Math.max(0.5, thing.x + gustOf(world) * 1.2 * DT));
  const [dx, dy] = [hero.x - thing.x, hero.y - thing.y];
  if (hero.vy > 0 && dy > 0.2) return;
  if (Math.abs(dx) < 0.62 && dy < 0.35 && dy > -1.3) return blow(world, dx < 0 ? -1 : 1);
  if (jumped.has(thing) || keeper.stance !== 'air' || Math.abs(dx) > 0.35 || dy < 0.7 || dy > 2.6) return;
  jumped.add(thing);
  world.score += POINTS.over;
  world.news.push('over');
}

/** What the views read. */
function see(world: World): void {
  const { keeper, state: { hero }, place, arms } = world;
  keeper.x = hero.x;
  keeper.y = ROWS - hero.y;
  keeper.vx = hero.vx;
  keeper.face = hero.face;
  if (hero.mode === 'ladder' && keeper.stance !== 'ladder') world.news.push('grab');
  keeper.stance = hero.mode === 'ladder' || hero.mode === 'rope' ? hero.mode : hero.ground ? 'ground' : 'air';
  for (const ledge of place.ledges) if (ledge.tilts && hero.ground && Math.abs(keeper.y - ledge.row) < 0.1 && hero.x > ledge.left && hero.x < ledge.right) {
    const lean = leanOf(arms.states, ledge.row);
    keeper.y = heightOn({ ...ledge, from: ledge.from - lean, to: ledge.to + lean }, hero.x);
  }
}
