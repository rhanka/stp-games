/**
 * Players for the tests: they look ahead with the same physics, then press with a human error. For tests only. Port of
 * `docs/design/pinball/robot.mjs`: the same seeds give the same gestures.
 */
import { createRandom } from '../../../core/random';
import { createSim, LANE, type Ball, type Flipper, type Sim, type World } from '../physics';

/** `error`: spread of the time of a press, in seconds. `aims`: share of the presses meant for a lit goal, the others only keep the ball. */
export const PLAYERS = { child: { error: 0.06, aims: 0.1 }, adult: { error: 0.035, aims: 0.55 }, fan: { error: 0.015, aims: 0.95 } } as const;
export type Player = keyof typeof PLAYERS;

const HOLD = 10; //    updates of a press
const AHEAD = 110; //  updates looked ahead after a press

/** The state of `sim` with one ball only, to try something. */
function copy(sim: Sim, ball: Ball): Sim {
  const made = createSim(sim.world, 1);
  made.on.splice(0, made.on.length, ...sim.on);
  made.flippers.forEach((f, i) => Object.assign(f, sim.flippers[i]));
  made.balls.push({ ...ball });
  made.goals = sim.goals;
  made.feel = sim.feel;
  made.size = sim.size;
  return made;
}

/**
 * What the ball meets when the flipper `side` is pressed in `wait` updates: names of parts, up to the first one that turns it away or takes it.
 * `lost` when the ball falls before, null when the press sends it nowhere.
 */
export function tryShot(sim: Sim, ball: Ball, side: -1 | 1, wait: number): string[] | 'lost' | null {
  const s = copy(sim, ball);
  const b = s.balls[0];
  let met: string[] | null = null;
  for (let i = 0; i < wait + AHEAD; i++) {
    if (i === wait) s.hold(side, true);
    if (i === wait + 12) s.hold(side, false);
    s.step();
    if (!b.live) return met ?? 'lost';
    for (const e of s.events) {
      if (e.type === 'shot') met ??= [];
      if (!met) continue;
      const { id } = e;
      if (e.type === 'climb') return climbs(s, b) ? [...met, id] : met;
      if (e.type === 'hit' || e.type === 'catch') return [...met, id];
      if (e.type === 'pass' && id !== 'inL' && id !== 'inR') met.push(id);
    }
    if (met && b.z > 16 && b.vz > 0) return met;
  }
  return met;
}
/** Whether a ball that has just entered a rail gets to its end. */
function climbs(s: Sim, b: Ball): boolean {
  for (let i = 0; i < 240 && b.live; i++) {
    s.step();
    if (s.events.some((e) => e.type === 'back')) return false;
    if (s.events.some((e) => e.type === 'arrive')) return true;
  }
  return false;
}

interface Hand { f: Flipper; press: number | null; rest: number; idle: number }

/** Returns a function to call before each update. `wants(id)` says that a goal is lit. */
export function createRobot(sim: Sim, { error, aims }: { error: number; aims: number }, seed: number, wants: (id: string) => boolean): () => void {
  const random = createRandom(seed);
  const spread = () => {
    let s = 0;
    for (let i = 0; i < 6; i++) s += random();
    return (error * 60 * (s - 3)) / 0.707;
  };
  const hand = (f: Flipper): Hand => ({ f, press: null, rest: 0, idle: 0 });
  const hands = sim.flippers.slice(0, 2).map(hand);
  const others = sim.flippers.slice(2).map(hand);
  let waited = 0;
  let steering: -1 | 0 | 1 | null = null;

  const free = (b: Ball) => b.live && !b.rail && !b.hole;
  /** Counts down to the press, then to its end. */
  const run = (hand: Hand, press: number) => {
    hand.press = press - 1;
    if (hand.press === 0) sim.hold(hand.f.side, true);
    if (hand.press > -HOLD) return;
    sim.hold(hand.f.side, false);
    hand.press = null;
  };

  /** The best time of a press for the ball `b`: towards a lit goal, else anywhere up, else just before it is lost. */
  function choose(b: Ball, side: -1 | 1): number | null {
    const aimed = random() <= aims;
    const up: number[] = [];
    let goal: number | null = null;
    let last: number | null = null;
    for (let wait = 0; wait <= 64; wait += wait < 24 ? 2 : 5) {
      const met = tryShot(sim, b, side, wait);
      if (met === 'lost') {
        if (!up.length && last !== null) up.push(last);
        break;
      }
      if (met === null) last = wait;
      else {
        up.push(wait);
        if (goal === null && met.some(wants)) goal = wait;
      }
    }
    return aimed && goal !== null ? goal : up[Math.floor(random() * up.length)] ?? null;
  }

  function play(hand: Hand) {
    if (hand.press !== null) return run(hand, hand.press);
    if (hand.rest > 0) {
      hand.rest--;
      return;
    }
    const { f } = hand;
    const along = (b: Ball) => (b.x - f.x) * -f.side;
    const b = sim.balls.find((q) => free(q) && q.z > 16.4 && q.vz >= -1 && along(q) > -0.6 && along(q) < f.len + 0.8);
    if (!b) return;
    if (Math.abs(b.vx) + Math.abs(b.vz) < 0.2) { // the ball lies on the flipper
      hand.idle++;
      if (hand.idle > 3) hand.rest = 20;
      if (hand.idle > 12) {
        hand.idle = 0;
        hand.press = 1;
      }
      if (hand.idle > 3 || hand.press) return;
    } else hand.idle = 0;
    const wait = choose(b, f.side);
    if (wait === null) hand.rest = 5;
    else hand.press = Math.max(1, wait + 1 + Math.round(spread()));
  }

  return function act() {
    for (const b of sim.balls) {
      if (free(b) && b.x > LANE && b.z > 19.9 && Math.abs(b.vz) < 0.3 && ++waited > 30) {
        sim.launch(0.25 + 0.7 * random());
        waited = 0;
      }
    }
    for (const hand of others) { // an extra flipper strikes when a ball comes near; on a second floor, only while there is something to do there
      const { f } = hand;
      if (f.floor && hand.press === null && !sim.world.parts.some((p) => p.def.floor === f.floor && wants(p.id))) continue;
      const along = (b: Ball) => (b.x - f.x) * -f.side;
      if (hand.press !== null) run(hand, hand.press);
      else if (sim.balls.some((b) => free(b) && b.floor === f.floor && Math.abs(b.z - f.z) < 1.3 && b.vz > 0 && along(b) > 0.25 * f.len && along(b) < f.len + 0.3)) {
        hand.press = Math.max(1, Math.round(error * 40 + spread()));
      }
    }
    const fork = sim.balls.find((b) => b.rail?.fork)?.rail?.fork;
    if (fork) { // hold the side of the wanted end
      const side = ([-1, 0, 1] as const)[fork.findIndex(wants)] ?? 0;
      if (steering !== side) {
        steering = side;
        sim.hold(-1, side === -1);
        sim.hold(1, side === 1);
        for (const hand of hands) hand.press = null;
      }
      return;
    }
    if (steering !== null) {
      steering = null;
      sim.hold(0, false);
    }
    hands.forEach(play);
  };
}

/** The usual ways in which a ball comes to a flipper: through the inner lane, held, or from above. */
export const FEEDS = ([-1, 1] as const).flatMap((side): { name: string; side: -1 | 1; ball: Partial<Ball>; held?: boolean }[] => [
  { name: 'lane, slow', side, ball: { x: side < 0 ? -3.7 : 2.9, z: 14.6, vz: 2 } },
  { name: 'lane, fast', side, ball: { x: side < 0 ? -3.7 : 2.9, z: 14.6, vz: 8 } },
  { name: 'held', side, ball: { x: side < 0 ? -3 : 2.2, z: 17.2 }, held: true },
  { name: 'from above', side, ball: { x: side < 0 ? -1.9 : 1.1, z: 13, vz: 6 } },
]);

/**
 * The widest press that reaches the part `goal` when it is lit, in milliseconds of real time. `set(sim)` prepares the step of the story.
 * `enough`: the search ends as soon as so many milliseconds are found.
 */
export function reach(world: World, set: (sim: Sim) => void, goal: string, at: { x: number; z: number }, enough = Infinity): number {
  const ms = (updates: number) => Math.round((updates * 1000) / 60);
  let widest = 0;
  for (const { side, ball, held } of FEEDS) {
    const s = createSim(world, 1);
    set(s);
    s.goals = [at];
    const b = s.add(ball);
    if (held) {
      s.hold(side, true);
      for (let i = 0; i < 200; i++) s.step();
      s.hold(side, false);
    }
    let run = 0;
    for (let i = 0; i < 90 && b.live; i++) {
      const met = tryShot(s, b, side, 0);
      run = Array.isArray(met) && met.includes(goal) ? run + 1 : 0;
      widest = Math.max(widest, run);
      if (ms(widest) >= enough) return ms(widest);
      s.step();
    }
  }
  return ms(widest);
}
