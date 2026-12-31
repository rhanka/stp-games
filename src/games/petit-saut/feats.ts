/**
 * What the player does during one outing, counted from the state of the world after each step. The missions read these numbers.
 * Only new rows count, so that nobody has to walk up and down.
 */
import { chapterAt, isAbout } from './chapters';
import { type Lane, rowAt, type World } from './rules';

export const FEAT_IDS = [
  'rivers', 'run', 'straight', 'nears', 'springs', 'chain', 'lanterns', 'veil', 'narrow', 'crowd', 'row', 'efforts', 'ice', 'belts', 'dives', 'turns', 'shades', 'signs', 'sky', 'tossed',
] as const;
export type FeatId = (typeof FEAT_IDS)[number];
export type Feats = Record<FeatId, number>;
export const noFeats = (): Feats => Object.fromEntries(FEAT_IDS.map((id) => [id, 0])) as Feats;

/** Seconds on the ground after which the hero has stopped. */
export const STOP = 1.2;

export interface Counter {
  readonly feats: Feats;
  /** Call it once after each step of the world. Returns true when something new was counted. */
  observe(world: World, dt: number): boolean;
}

export function createCounter(): Counter {
  const feats = noFeats();
  let landings = 0;
  let lanterns = 0;
  let row = 0;
  let best = 0;
  let still = 0;
  /** Runs of now; `feats` keeps the longest ones. */
  let run = 0;
  let rivers = 0;
  let straight = 0;
  let chain = 0;
  let springs = 0;
  let aloft = false;

  const count = (world: World, index: number) => {
    const at = rowAt(world, index);
    const chapter = world.outline.chapters[chapterAt(world.outline, index)];
    feats.run = Math.max(feats.run, ++run);
    feats.straight = Math.max(feats.straight, ++straight);
    if (at.kind === 'stream') feats.rivers = Math.max(feats.rivers, ++rivers);
    if (isAbout(chapter, 'veil')) feats.veil++;
    if (isAbout(chapter, 'narrow')) feats.narrow++;
    if (isAbout(chapter, 'crowd')) feats.crowd++;
    if (at.kind === 'path' && at.belt) feats.belts++;
    if (at.kind === 'path' && at.trap?.kind === 'shades') feats.shades++;
    if (at.kind === 'stream' && at.trap?.kind === 'signs') feats.signs++;
    if (at.kind === 'path' && at.beat) feats[at.beat.kind]++;
    if (at.kind === 'stream' && !(at as Lane).trap && (at as Lane).items.some(({ dive }) => dive)) feats.dives++;
  };

  /** The lantern of the row where the hero stands: at once, also when a kite or a seed takes it there or puts it down. The ones that a giant reaches are not all on its row. */
  const gather = (world: World, big = false): boolean => {
    const taken = world.tally.lanterns - world.tally.sky;
    if (taken === lanterns) return false;
    const on = rowAt(world, world.hog.row);
    if (!big && on.kind !== 'stream' && on.ice) feats.ice += taken - lanterns;
    feats.lanterns = lanterns = taken;
    return true;
  };

  return {
    feats,
    observe(world, dt) {
      const { hog, tally } = world;
      // The rows under a kite or a giant are not crossed: a run waits, and goes on after the landing.
      if (world.flight || world.giant || aloft) {
        const big = aloft && world.giant !== null;
        if (!aloft) for (let index = best + 1; index <= world.best; index++) count(world, index);
        aloft = world.flight !== null || world.giant !== null;
        still = 0;
        best = feats.row = world.best;
        row = hog.row;
        landings = tally.landings;
        const gathered = gather(world, big);
        if (feats.sky === tally.sky && feats.tossed === tally.tossed) return gathered;
        feats.sky = tally.sky;
        feats.tossed = tally.tossed;
        return true;
      }
      if (!hog.hop && !world.end) {
        still += dt;
        if (still > STOP) run = rivers = 0;
      }
      if (tally.springs !== springs) {
        feats.springs += tally.springs - springs;
        feats.chain = Math.max(feats.chain, ++chain);
        springs = tally.springs;
      }
      if (tally.landings === landings) return false;
      landings = tally.landings;
      still = 0;
      if (world.end && world.end.cause !== 'goal') return false;
      if (hog.row === row) straight = 0;
      else if (hog.row < row) straight = run = rivers = 0;
      // A landing without a new leap ends the chain.
      if (!hog.hop) chain = 0;
      for (let index = best + 1; index <= world.best; index++) count(world, index);
      best = world.best;
      row = hog.row;
      feats.row = best;
      feats.nears = tally.nears;
      gather(world);
      const at = chapterAt(world.outline, hog.row);
      feats.efforts = Math.max(feats.efforts, at >> 1);
      return true;
    },
  };
}
