/**
 * What is heard of a round: the ball of steel that rolls, at most one short sound for each update, and the flippers. All of it is also seen or written.
 * In the file that a round does not wait for; it only reads the round.
 */
import type { GameContext, HeldSound, SoundEffect } from '../../core/contract';
import type { TablePart } from './part';
import type { Ball, PartKind } from './physics';
import type { Round, RoundEvent } from './rules';

const STORY: Readonly<Partial<Record<RoundEvent['type'], SoundEffect>>> = { told: 'step', step: 'step', goal: 'pickup', lost: 'error', saved: 'spring' };
/** What the ball of steel hits, by its matter. */
const HITS: Readonly<Partial<Record<PartKind, SoundEffect>>> = { bumper: 'brass', sling: 'rubber', target: 'wood', drop: 'wood', door: 'wood' };
/** The bumpers that are not of brass: the jellyfish, the lanterns and the giants of ice; the barrels. */
const matterOf = (id: string): SoundEffect | undefined => (/^(jelly|lantern|giant)/.test(id) ? 'glass' : /^barrel/.test(id) ? 'wood' : undefined);
/** The strongest first: a goal that is hit says that it is a goal. */
const ORDER: readonly SoundEffect[] = [
  'step', 'dive', 'splash', 'whistle', 'bell', 'gust', 'pickup', 'error', 'spring', 'crank', 'brass', 'glass', 'rubber', 'wood',
];

/** On what the ball rolls: wood, the rails of metal, the bottom of the sea. */
const GROUNDS = ['rolling', 'rail', 'seabed'] as const satisfies readonly HeldSound[];
type Ground = (typeof GROUNDS)[number];
/** Ramps made of planks. */
const PLANKS = /^(plank|quay)$/;
/** Units per second: slower, the ball is at rest; at `FULL` it is as loud as it gets. */
const REST = 0.6;
const FULL = 24;
/** The change of speed in one update that is a hit: the slope and a curve of the frame stay under it. Then the seconds before the next one, unless it is harder. */
const JOLT = 1.5;
const APART = 0.09;
/** What a push of the whole table gives to a ball, to the left, to the right or away from the player: it hits nothing. `nudge` in physics.ts. */
const PUSHES = [[0, 0], [-3.2, 0], [3.2, 0], [0, -3.2]] as const;
/** Units per second against a thing: from there a hit has its whole force. What strikes back, a bumper, or a sling that kicks, is never heard as a touch. */
const HARD = 24;
const STRIKES = 0.6;
/** A ball that trembles in one place: its soft hits are heard so many times, then it must have moved so far. */
const SOFT = 0.3;
const TREMBLES = 3;
const FAR = 0.8;

/** One rolling for the whole table, that of the ball which is heard most. */
export function createRolling(hold: NonNullable<GameContext['hold']>, { sim }: Pick<Round, 'sim'>): () => void {
  let ground: Ground = 'rolling';
  const groundOf = ({ rail }: Ball): Ground => (sim.feel.pull < 1 ? 'seabed' : rail && !PLANKS.test(rail.part.id) ? 'rail' : 'rolling');
  /** 0 in a hole, on a ride, which carries the ball, and at rest. */
  const speedOf = ({ rail, hole, v, vx, vz }: Ball) => {
    const speed = hole || rail?.ride ? 0 : rail ? Math.abs(v) : Math.hypot(vx, vz);
    return speed < REST ? 0 : speed;
  };
  return () => {
    let speed = 0;
    let next = ground;
    let most = 0;
    for (const ball of sim.balls) {
      const own = speedOf(ball);
      const on = groundOf(ball);
      // Two balls on two grounds: it does not go from one to the other for nothing.
      const weight = own * (on === ground ? 1.3 : 1);
      if (weight > most) [most, speed, next] = [weight, own, on];
    }
    if (speed) ground = next;
    const pace = Math.min(1.3, speed / FULL);
    for (const one of GROUNDS) hold(one, speed && one === ground ? Math.min(1, 0.15 + 0.85 * pace) : 0, 0.65 + 0.75 * pace);
  };
}

/** Lets through the hits of a ball that goes somewhere, and the hard ones. */
function createSieve() {
  const places = new WeakMap<Ball, { x: number; z: number; soft: number }>();
  return (ball: Ball | null, force: number): boolean => {
    if (!ball || force >= SOFT) return true;
    const { x, z } = ball;
    let place = places.get(ball);
    if (!place || Math.hypot(x - place.x, z - place.z) > FAR) places.set(ball, (place = { x, z, soft: 0 }));
    return ++place.soft <= TREMBLES;
  };
}

/** Tells the hits on what has no name, the walls, the guides and the flippers: the speed of a ball changes at once. */
function createJolts({ sim }: Pick<Round, 'sim'>, passes: ReturnType<typeof createSieve>) {
  const known = new WeakMap<Ball, { vx: number; vz: number; free: boolean }>();
  let last = -1;
  let least = 0;
  let rested = 0;
  return (): { effect: SoundEffect; force: number } | undefined => {
    let heard: { effect: SoundEffect; force: number } | undefined;
    const pushes = sim.rested > rested ? PUSHES : PUSHES.slice(0, 1);
    rested = sim.rested;
    for (const ball of sim.balls) {
      const { vx, vz, x, z } = ball;
      const free = !ball.rail && !ball.hole;
      const was = known.get(ball);
      // A part with a name tells its own hits.
      const jolt = was?.free && free && !sim.events.some((one) => one.type === 'hit' && one.ball === ball) ? Math.min(...pushes.map(([dx, dz]) => Math.hypot(vx - was.vx - dx, vz - was.vz - dz))) : 0;
      const force = Math.min(1, jolt / 1.4 / HARD); // it comes back at about 0.4 of its speed
      if (was && jolt > Math.max(JOLT, 0.25 * Math.hypot(was.vx, was.vz)) && (sim.time - last > APART || force > 2 * least) && force > (heard?.force ?? 0) && passes(ball, force)) {
        last = sim.time;
        least = force;
        // The rubber of a flipper; else the wood of a wall.
        const near = sim.flippers.some((one) => one.floor === ball.floor && Math.hypot(x - one.x - (one.ux * one.len) / 2, z - one.z - (one.uz * one.len) / 2) < one.len / 2 + 0.9);
        heard = { effect: near ? 'rubber' : 'wood', force };
      }
      if (was) Object.assign(was, { vx, vz, free });
      else known.set(ball, { vx, vz, free });
    }
    return heard;
  };
}

/** Call the result after each update of the round. `own`: the parts that have a sound of their table, when they are hit, when a hole takes the ball, or at the end of the rail. */
export function createSounds({ sound: play, hold }: Pick<GameContext, 'sound' | 'hold'>, round: Round, kindOf: (id: string) => PartKind | undefined, own: TablePart['sounds'] = {}): () => void {
  const { sim, events } = round;
  const risen = [false, false];
  const roll = hold && createRolling(hold, round);
  const passes = createSieve();
  const jolt = createJolts(round, passes);
  let lastChain = 1;
  let wasAboard = Boolean(round.aboard);
  let treasureNote = 0;
  let lastClink = -1;
  const checkClink = () => {
    if (sim.balls.length < 2 || sim.time - lastClink < 0.3) return false;
    for (let i = 0; i < sim.balls.length; i++) {
      const a = sim.balls[i];
      if (!a.live || a.rail || a.hole) continue;
      for (let j = i + 1; j < sim.balls.length; j++) {
        const b = sim.balls[j];
        if (!b.live || b.rail || b.hole || a.floor !== b.floor) continue;
        if (Math.hypot(b.x - a.x, b.z - a.z) > a.r + b.r + 0.15) continue;
        if (Math.hypot(b.vx - a.vx, b.vz - a.vz) < 2) continue;
        lastClink = sim.time;
        return true;
      }
    }
    return false;
  };
  return () => {
    roll?.();
    const wall = jolt();
    if (!play) return;
    for (const n of [0, 1]) {
      const up = sim.flippers[n].a > 0;
      if (up && !risen[n]) play('flip');
      risen[n] = up;
    }
    if (round.window <= 0) lastChain = 1;
    const aboard = Boolean(round.aboard);
    const crank = aboard && !wasAboard;
    wasAboard = aboard;
    const clink = checkClink();
    if (events.length === 0 && sim.events.length === 0 && !wall && !crank && !clink) return;
    /** How hard, for what has a matter; the others have their whole level. The hardest of an update is kept. */
    const heard = new Map<SoundEffect, { force: number; note?: number }>();
    const add = (effect: SoundEffect | undefined, force = 1, note?: number) => {
      if (!effect) return;
      const prev = heard.get(effect);
      if (!prev || force >= prev.force) heard.set(effect, { force, note: note ?? prev?.note });
    };
    let chain = 0;
    let step = false;
    let told = false;
    let freed = false;
    let gotTreasure = false;
    let back: SoundEffect | undefined;
    for (const e of events) {
      add(STORY[e.type]);
      if (e.type === 'step') step = true;
      else if (e.type === 'told') told = step = true;
      else if (e.type === 'loose') freed = true;
      else if (e.type === 'treasure') gotTreasure = true;
      else if (e.type === 'gain' && e.chain > chain) chain = e.chain;
    }
    if (crank) add('crank');
    if (clink) add('glass', 0.35);
    for (const { type, id, speed, ball } of sim.events) {
      if (type === 'hit' || type === 'catch' || type === 'arrive') {
        add(own[id]);
        if (type === 'arrive' && round.loose && own[id]) back = own[id];
      }
      const kind = type === 'hit' ? kindOf(id) : undefined;
      const matter = kind && ((kind === 'bumper' && matterOf(id)) || HITS[kind]);
      if (!matter) continue;
      const force = Math.max(kind === 'bumper' || (kind === 'sling' && speed > 3) ? STRIKES : 0, Number.isFinite(speed) ? Math.min(1, speed / HARD) : 1);
      if (passes(ball, force)) add(matter, force);
    }
    if (told) {
      play('step');
      play('bell', 0.12);
      play('bell', 0.24);
      if (back) play(back);
      if (chain > lastChain) lastChain = chain;
      return;
    }
    if (freed) {
      play('brass', 0, undefined, 1);
      play('bell', 0.12);
      play('bell', 0.24);
      if (back) play(back);
      if (chain > lastChain) lastChain = chain;
      return;
    }
    if (gotTreasure) {
      play('bell', 0, treasureNote);
      treasureNote = Math.min(5, treasureNote + 1);
      if (back) play(back);
      if (chain > lastChain) lastChain = chain;
      return;
    }
    // A rising chain note beats own-part sounds, while step and told still win.
    if (chain >= 2 && chain > lastChain && !step) {
      lastChain = chain;
      play('pickup', 0, Math.min(8, 2 * (chain - 1)));
      if (back) play(back);
      return;
    }
    if (chain > lastChain) lastChain = chain;
    if (wall && !ORDER.some((one) => heard.has(one))) add(wall.effect, wall.force);
    const effect = ORDER.find((one) => heard.has(one));
    if (!effect) return;
    const { force, note } = heard.get(effect)!;
    if (force === 1 && note === undefined) play(effect);
    else play(effect, 0, note, force);
    if (back && back !== effect) play(back);
  };
}
