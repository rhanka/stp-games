/**
 * What is heard of a round: the ball of steel that rolls, at most one short sound for each update, and the flippers. All of it is also seen or written.
 * In the file that a round does not wait for; it only reads the round.
 */
import type { GameContext, HeldSound, SoundEffect } from '../../core/contract';
import type { TablePart } from './part';
import type { Ball, PartKind } from './physics';
import type { Round, RoundEvent } from './rules';

const STORY: Readonly<Partial<Record<RoundEvent['type'], SoundEffect>>> = { told: 'step', step: 'step', goal: 'pickup', lost: 'error' };
/** What the ball of steel hits, by its matter. */
const HITS: Readonly<Partial<Record<PartKind, SoundEffect>>> = { bumper: 'brass', sling: 'rubber', target: 'wood', drop: 'wood', door: 'wood' };
/** The bumpers that are not of brass: the jellyfish, the lanterns and the giants of ice; the barrels. */
const matterOf = (id: string): SoundEffect | undefined => (/^(jelly|lantern|giant)/.test(id) ? 'glass' : /^barrel/.test(id) ? 'wood' : undefined);
/** The strongest first: a goal that is hit says that it is a goal. */
const ORDER: readonly SoundEffect[] = ['step', 'dive', 'splash', 'whistle', 'bell', 'gust', 'pickup', 'error', 'brass', 'glass', 'rubber', 'wood'];

/** On what the ball rolls: wood, the rails of metal, the bottom of the sea. */
const GROUNDS = ['rolling', 'rail', 'seabed'] as const satisfies readonly HeldSound[];
type Ground = (typeof GROUNDS)[number];
/** Ramps made of planks. */
const PLANKS = /^(plank|quay)$/;
/** Units per second: slower, the ball is at rest; at `FULL` it is as loud as it gets. */
const REST = 0.6;
const FULL = 24;
/** The change of speed in one update that is a hit: a curve of the frame, a push of the table and the slope stay under it. Then the seconds before the next one. */
const JOLT = 4.5;
const APART = 0.09;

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

/** Tells the hits on what has no name, the walls, the guides and the flippers: the speed of a ball changes at once. */
function createJolts({ sim }: Pick<Round, 'sim'>) {
  const known = new WeakMap<Ball, { vx: number; vz: number; free: boolean }>();
  let last = -1;
  return (): SoundEffect | undefined => {
    let heard: SoundEffect | undefined;
    for (const ball of sim.balls) {
      const { vx, vz, x, z } = ball;
      const free = !ball.rail && !ball.hole;
      const was = known.get(ball);
      if (was?.free && free && Math.hypot(vx - was.vx, vz - was.vz) > Math.max(JOLT, 0.25 * Math.hypot(was.vx, was.vz)) && sim.time - last > APART) {
        last = sim.time;
        // The rubber of a flipper; else the wood of a wall.
        const near = sim.flippers.some((one) => one.floor === ball.floor && Math.hypot(x - one.x - (one.ux * one.len) / 2, z - one.z - (one.uz * one.len) / 2) < one.len / 2 + 0.9);
        heard = near ? 'rubber' : 'wood';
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
  const jolt = createJolts(round);
  return () => {
    roll?.();
    const wall = jolt();
    if (!play) return;
    for (const n of [0, 1]) {
      const up = sim.flippers[n].a > 0;
      if (up && !risen[n]) play('flip');
      risen[n] = up;
    }
    if (events.length === 0 && sim.events.length === 0 && !wall) return;
    const heard = new Set(events.map(({ type }) => STORY[type]));
    for (const { type, id } of sim.events) {
      if (type === 'hit' || type === 'catch' || type === 'arrive') heard.add(own[id]);
      const kind = type === 'hit' ? kindOf(id) : undefined;
      if (kind) heard.add((kind === 'bumper' && matterOf(id)) || HITS[kind]);
    }
    if (heard.size === 0 || !ORDER.some((one) => heard.has(one))) heard.add(wall);
    const effect = ORDER.find((one) => heard.has(one));
    if (effect) play(effect);
  };
}
