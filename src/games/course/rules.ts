/** The race: karts, laps, bonuses and podium. Pure and seeded, at a fixed step. It knows neither the screen nor the inputs. */
import { randomInt, shuffled } from '../../core/random';
import { aim, decide } from './rivals';
import { ahead, buildTrack, clamp, nearest, type Track, VERGE, wrap } from './track';
import { type TrackId, TRACKS } from './tracks';

export const PILOTS = ['loir', 'oie', 'taupe', 'escargot', 'grenouille'] as const;
export type PilotId = (typeof PILOTS)[number];
export const LEVELS = ['facile', 'moyen', 'difficile'] as const;
export type Level = (typeof LEVELS)[number];
export const BONUSES = ['vent', 'trampoline', 'carre', 'fanfare', 'cerfvolant'] as const;
export type Bonus = (typeof BONUSES)[number];

export const LAPS = 3;
export const COUNTDOWN = 3;
/** Seconds of race after which everybody goes to the podium, wherever they are. A round stays under three minutes. */
export const TIME_LIMIT = 150;
export const ARRIVAL_TIME = 1.8;
export const PODIUM_TIME = 4;

/** Seconds that each effect lasts. */
export const EFFECT = { wind: 2, kite: 3, hop: 0.9, square: 3, dance: 2.4 } as const;
/** Seconds after which a lantern lights up again. */
export const RELIGHT = 2.5;
/** Seconds before a trampoline catches anyone, then before it folds itself away. */
const SPRING_READY = 0.5;
export const SPRING_LIFE = 18;
const MOST_SPRINGS = 6;
/** Seconds of drift for a full charge. Half of it already gives a small dash. */
const CHARGE_TIME = 1.4;
const TURN_RADIUS = 11;
const DRIFT_RADIUS = 8.5;
/** Distance between the middles of two karts that touch. */
const KART_WIDTH = 1.85;
const REACH = 1.45;

interface LevelRules {
  /** Metres per second. */
  top: number;
  /** Steering help, from 0 to 1. At 1 the kart follows the road when nobody steers, and stays on it. */
  help: number;
  /** Speed of the rivals compared with the player: the slowest, then the fastest. */
  pace: readonly [number, number];
  /** How much a rival far ahead waits, and one far behind hurries. */
  pull: number;
  /** Speed left on the soft ground. */
  verge: number;
  /** Seconds without any other trick against the player after one. */
  truce: number;
}

export const LEVEL_RULES: Record<Level, LevelRules> = {
  facile: { top: 14, help: 1, pace: [0.91, 1.005], pull: 0.12, verge: 0.8, truce: 12 },
  moyen: { top: 17, help: 0.35, pace: [0.9, 0.985], pull: 0.06, verge: 0.68, truce: 7 },
  difficile: { top: 20, help: 0, pace: [0.93, 1.01], pull: 0.03, verge: 0.6, truce: 4 },
};

/** What a driver asks for during one step. */
export interface Controls {
  /** From -1, full left, to 1, full right. */
  steer: number;
  drift: boolean;
  brake: boolean;
  /** Uses the bonus, once. */
  bonus: boolean;
}

export interface Kart {
  readonly pilot: PilotId;
  x: number;
  z: number;
  heading: number;
  speed: number;
  /** Position of the wheels, which follow the controls quickly but not at once. */
  steer: number;
  /** Nearest sample of the track, distance to the middle of the road, and metres driven since the start line. */
  at: number;
  side: number;
  progress: number;
  /** Laps completed. It never goes down, even when a kart is pushed back over the line. */
  laps: number;
  /** A drift to the right (1) or to the left (-1), and its charge from 0 to 1. */
  drift: { hand: 1 | -1; charge: number } | null;
  /** A drift was asked for where there is no side to choose. */
  vain: boolean;
  bonus: Bonus | null;
  /** Seconds left for each effect; 0 when it is off. */
  dash: number;
  wind: number;
  kite: number;
  hop: number;
  square: number;
  dance: number;
  /** Nobody can play another trick on this kart meanwhile. */
  truce: number;
  /** Seconds before another contact is worth an event. */
  contact: number;
  /** Clock at the arrival. */
  finish: number | null;
  /** 1 for the first. */
  rank: number;
  /** Habits of a rival. */
  pace: number;
  lane: number;
  patience: number;
}

export interface Lantern { x: number; z: number; at: number; side: number; /** Seconds before it lights up. */ dark: number }
export interface Spring { x: number; z: number; at: number; side: number; age: number }

export type RaceEvent =
  | { type: 'count'; value: number }
  | { type: 'go' }
  | { type: 'podium' }
  /** The time is over and the player still drives. */
  | { type: 'late' }
  | { type: 'lap'; kart: number; lap: number }
  | { type: 'found' | 'used'; kart: number; bonus: Bonus }
  /** A bonus asked for with empty hands, or a drift asked for on a straight line. */
  | { type: 'empty' | 'straight' | 'bump' | 'edge' | 'drift'; kart: number }
  | { type: 'dash'; kart: number; full: boolean }
  | { type: 'tricked'; kart: number; bonus: Bonus }
  | { type: 'finish'; kart: number; rank: number };

export type Phase = 'countdown' | 'race' | 'arrival' | 'podium' | 'over';

export interface Race {
  readonly trackId: TrackId;
  readonly track: Track;
  readonly level: Level;
  readonly random: () => number;
  /** The player is the first one. */
  readonly karts: readonly Kart[];
  /** Indexes of the karts, the leader first. */
  readonly order: number[];
  readonly lanterns: readonly Lantern[];
  readonly springs: Spring[];
  phase: Phase;
  /** Seconds since the start; negative during the countdown. */
  clock: number;
  /** Seconds since the beginning of the phase. */
  elapsed: number;
  /** What happened during the last step. */
  readonly events: RaceEvent[];
}

const built = new Map<TrackId, Track>();
export function trackOf(id: TrackId): Track {
  let track = built.get(id);
  if (!track) built.set(id, (track = buildTrack(TRACKS[id])));
  return track;
}

/** Laps begun, from 1 to 3. */
export const lapOf = (kart: Kart): number => Math.min(LAPS, kart.laps + 1);

export function createRace(random: () => number, trackId: TrackId, level: Level, pilot: PilotId): Race {
  const track = trackOf(trackId);
  const [slow, fast] = LEVEL_RULES[level].pace;
  const rivals = shuffled(random, PILOTS.filter((other) => other !== pilot));
  // The player starts in the third place: somebody to catch, somebody behind.
  const slots = [2, 0, 1, 3, 4];
  const karts = [pilot, ...rivals].map((id, index): Kart => {
    const back = 5 + slots[index] * 2.7;
    const at = ahead(track, 0, -back);
    const side = (slots[index] % 2 === 0 ? -1 : 1) * track.half * 0.42;
    const heading = track.heading[at];
    return {
      pilot: id, x: track.x[at] + Math.cos(heading) * side, z: track.z[at] - Math.sin(heading) * side, heading,
      speed: 0, steer: 0, at, side, progress: at * track.spacing - track.length, laps: 0, drift: null, vain: false, bonus: null,
      dash: 0, wind: 0, kite: 0, hop: 0, square: 0, dance: 0, truce: 0, contact: 0, finish: null, rank: slots[index] + 1,
      pace: index === 0 ? 1 : fast - ((fast - slow) * (index - 1)) / (rivals.length - 1),
      lane: random() * 1.6 - 0.8, patience: 0,
    };
  });
  const order = karts.map((_, index) => index).sort((a, b) => karts[a].rank - karts[b].rank);
  return {
    trackId, track, level, random, karts, order,
    lanterns: track.lanterns.map((lantern) => ({ ...lantern, dark: 0 })),
    springs: [], phase: 'countdown', clock: -COUNTDOWN, elapsed: 0, events: [],
  };
}

/** The leader gets calm bonuses, the last ones get those that help to come back. */
function chooseBonus(race: Race, rank: number): Bonus {
  const pool: readonly Bonus[] = rank === 1 ? ['trampoline', 'vent']
    : rank <= 3 ? ['vent', 'vent', 'carre', 'carre', 'trampoline', 'fanfare']
      : ['cerfvolant', 'cerfvolant', 'fanfare', 'fanfare', 'vent', 'carre'];
  return pool[randomInt(race.random, pool.length)];
}

const canBeTricked = (kart: Kart) => kart.truce === 0 && kart.kite === 0 && kart.finish === null;

function trick(race: Race, index: number, bonus: 'trampoline' | 'carre' | 'fanfare'): void {
  const kart = race.karts[index];
  if (bonus === 'trampoline') kart.hop = EFFECT.hop;
  else if (bonus === 'carre') kart.square = EFFECT.square;
  else kart.dance = EFFECT.dance;
  const { truce } = LEVEL_RULES[race.level];
  kart.truce = EFFECT.square + (index === 0 ? truce : 1.5);
  race.events.push({ type: 'tricked', kart: index, bonus });
}

/** First one ahead that can be tricked, the nearest first, then behind. */
function target(race: Race, index: number): number {
  const place = race.order.indexOf(index);
  for (let i = place - 1; i >= 0; i--) if (canBeTricked(race.karts[race.order[i]])) return race.order[i];
  for (let i = place + 1; i < race.order.length; i++) if (canBeTricked(race.karts[race.order[i]])) return race.order[i];
  return -1;
}

function useBonus(race: Race, index: number): void {
  const { karts, order, springs, track } = race;
  const kart = karts[index];
  const { bonus } = kart;
  if (!bonus) {
    race.events.push({ type: 'empty', kart: index });
    return;
  }
  kart.bonus = null;
  race.events.push({ type: 'used', kart: index, bonus });
  if (bonus === 'vent') kart.wind = EFFECT.wind;
  else if (bonus === 'cerfvolant') {
    kart.kite = EFFECT.kite;
    kart.drift = null;
    kart.hop = kart.square = kart.dance = 0;
  } else if (bonus === 'trampoline') {
    const x = kart.x + Math.sin(kart.heading) * 2.4;
    const z = kart.z + Math.cos(kart.heading) * 2.4;
    const at = nearest(track, kart.at, x, z);
    if (springs.length === MOST_SPRINGS) springs.shift();
    springs.push({ x, z, at, side: sideAt(track, at, x, z), age: 0 });
  } else if (bonus === 'carre') {
    const other = target(race, index);
    if (other >= 0) trick(race, other, 'carre');
  } else {
    // Everybody ahead dances; from the first place, everybody behind.
    const place = order.indexOf(index);
    for (let i = place === 0 ? 1 : 0; i < (place === 0 ? order.length : place); i++) {
      if (canBeTricked(karts[order[i]])) trick(race, order[i], 'fanfare');
    }
  }
}

const sideAt = (track: Track, at: number, x: number, z: number) =>
  (x - track.x[at]) * Math.cos(track.heading[at]) - (z - track.z[at]) * Math.sin(track.heading[at]);

/** Mixes what the driver wants with the help of the level. */
function assisted(race: Race, kart: Kart, wanted: number): number {
  const { help } = LEVEL_RULES[race.level];
  if (help === 0) return wanted;
  const { track } = race;
  const room = track.half - 1.3;
  const road = -aim(track, kart, 4 + kart.speed * 0.4, clamp(kart.side, -room, room)) * 2.6;
  if (wanted === 0) return clamp(road, -1, 1) * help;
  // Towards the edge of the road, the help holds the kart back.
  const outward = Math.sign(wanted) === Math.sign(kart.side) ? clamp((Math.abs(kart.side) - room + 1.6) / 1.6, 0, 1) : 0;
  return clamp(wanted * (1 - outward * help) + road * help * (0.35 + 0.65 * outward), -1, 1);
}

/** What counts down to 0 on a kart. */
const TIMERS = ['dash', 'wind', 'kite', 'hop', 'square', 'dance', 'truce', 'contact'] as const;

function steerAndRoll(race: Race, index: number, controls: Controls, dt: number): void {
  const { track, events } = race;
  const kart = race.karts[index];
  const level = LEVEL_RULES[race.level];
  const flying = kart.kite > 0;
  const loose = kart.hop > 0;

  let wanted = clamp(controls.steer, -1, 1);
  if (flying) wanted = clamp(-aim(track, kart, 9, 0) * 2.6, -1, 1);
  else if (index === 0 && kart.finish === null) wanted = assisted(race, kart, wanted);
  kart.steer += clamp(wanted - kart.steer, -9 * dt, 9 * dt);

  if (controls.drift && !flying && !loose && kart.speed > 6) {
    if (!kart.drift) {
      const bend = track.bend[ahead(track, kart.at, 5)];
      const hand = Math.abs(controls.steer) > 0.2 ? Math.sign(controls.steer) : Math.abs(bend) > 1 / 60 ? -Math.sign(bend) : 0;
      if (hand !== 0) {
        kart.drift = { hand: hand as 1 | -1, charge: 0 };
        events.push({ type: 'drift', kart: index });
      } else if (!kart.vain) {
        kart.vain = true;
        events.push({ type: 'straight', kart: index });
      }
    } else {
      kart.drift.charge = Math.min(1, kart.drift.charge + dt / CHARGE_TIME);
    }
  } else if (kart.drift) {
    const { charge } = kart.drift;
    kart.drift = null;
    if (charge >= 0.5) {
      kart.dash = Math.max(kart.dash, charge === 1 ? 1.1 : 0.6);
      events.push({ type: 'dash', kart: index, full: charge === 1 });
    }
  }

  if (!controls.drift) kart.vain = false;

  const rough = !flying && !loose && Math.abs(kart.side) > track.half + 0.3;
  let goal = level.top * kart.pace;
  if (index !== 0 && race.karts[0].finish === null) {
    goal *= 1 - clamp((kart.progress - race.karts[0].progress) / 40, -1, 1) * level.pull;
  }
  if (kart.finish !== null) goal = level.top * 0.55;
  else if (flying) goal = level.top * 1.32;
  else if (kart.wind > 0 || kart.dash > 0) goal *= 1.28;
  else if (rough) goal *= level.verge;
  if (kart.square > 0) goal *= 0.74;
  if (kart.dance > 0) goal *= 0.78;
  if (controls.brake && !flying) goal *= 0.45;
  kart.speed += clamp(goal - kart.speed, -16 * dt, (kart.wind > 0 || kart.dash > 0 || flying ? 18 : 9) * dt);

  // In the air, the kart goes straight on.
  if (!loose) {
    const { drift } = kart;
    const turn = drift ? (drift.hand * (0.55 + 0.45 * drift.hand * kart.steer)) / DRIFT_RADIUS : kart.steer / TURN_RADIUS;
    kart.heading = wrap(kart.heading - turn * kart.speed * dt);
  }
  // Never the wrong way, whatever the hands do.
  const road = track.heading[kart.at];
  kart.heading = wrap(road + clamp(wrap(kart.heading - road), -1.1, 1.1));
  kart.x -= Math.sin(kart.heading) * kart.speed * dt;
  kart.z -= Math.cos(kart.heading) * kart.speed * dt;

  for (const effect of TIMERS) {
    if (kart[effect] > 0) kart[effect] = Math.max(0, kart[effect] - dt);
  }
}

/** Karts that touch slide apart. Nobody is stopped. */
function separate(race: Race): void {
  const { karts, events } = race;
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i];
      const b = karts[j];
      if (a.kite > 0 || b.kite > 0 || a.hop > 0 || b.hop > 0) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const gap = Math.hypot(dx, dz);
      if (gap >= KART_WIDTH) continue;
      const push = (KART_WIDTH - gap) / 2 / (gap || 1);
      a.x -= dx * push;
      a.z -= dz * push;
      b.x += dx * push;
      b.z += dz * push;
      if (i === 0 && a.contact === 0) events.push({ type: 'bump', kart: 0 });
      a.contact = b.contact = 0.6;
    }
  }
}

/** Finds the kart again on the track, and keeps it between the posts. `before` is the clock at the start of the step. */
function locate(race: Race, index: number, before: number): void {
  const { track, events } = race;
  const kart = race.karts[index];
  let at = nearest(track, kart.at, kart.x, kart.z);
  let side = sideAt(track, at, kart.x, kart.z);
  const limit = track.half + VERGE - 0.7;
  if (Math.abs(side) > limit) {
    const back = Math.sign(side) * limit - side;
    const road = track.heading[at];
    kart.x += Math.cos(road) * back;
    kart.z -= Math.sin(road) * back;
    at = nearest(track, at, kart.x, kart.z);
    side = sideAt(track, at, kart.x, kart.z);
    // The posts turn the kart back along the road, slightly inwards.
    const inward = Math.sign(side) * 0.15;
    const angle = wrap(kart.heading - road);
    if ((inward - angle) * Math.sign(side) > 0) {
      kart.heading = wrap(road + angle + (inward - angle) * 0.25);
      if (kart.contact === 0) {
        kart.speed *= 0.85;
        events.push({ type: 'edge', kart: index });
      }
      kart.contact = 0.6;
    }
  }
  const road = track.heading[at];
  const along = (track.x[at] - kart.x) * Math.sin(road) + (track.z[at] - kart.z) * Math.cos(road);
  const moved = at * track.spacing + along - kart.progress;
  kart.progress += moved - Math.round(moved / track.length) * track.length;
  kart.at = at;
  kart.side = side;
  if (kart.finish !== null) return;
  const lap = Math.floor(kart.progress / track.length);
  if (lap <= kart.laps) return;
  kart.laps = lap;
  // Two karts can cross the line during the same step: the metres after the line tell them apart. A push can add metres that
  // the speed does not explain, but nobody arrives before those of the previous steps.
  if (lap === LAPS) kart.finish = Math.max(before, race.clock - (kart.progress - LAPS * track.length) / Math.max(1, kart.speed));
  else events.push({ type: 'lap', kart: index, lap: lap + 1 });
}

const near = (kart: Kart, thing: { x: number; z: number }) => (thing.x - kart.x) ** 2 + (thing.z - kart.z) ** 2 < REACH ** 2;

function meet(race: Race, index: number): void {
  const { lanterns, springs, events } = race;
  const kart = race.karts[index];
  // Those who fly pass over everything.
  if (kart.finish !== null || kart.kite > 0 || kart.hop > 0) return;
  for (const lantern of lanterns) {
    if (lantern.dark > 0 || !near(kart, lantern)) continue;
    lantern.dark = RELIGHT;
    if (kart.bonus) {
      // Full hands: the lantern still gives a little breeze.
      kart.dash = Math.max(kart.dash, 0.4);
      events.push({ type: 'dash', kart: index, full: false });
      continue;
    }
    kart.bonus = chooseBonus(race, kart.rank);
    kart.patience = 1.2 + race.random() * 4;
    events.push({ type: 'found', kart: index, bonus: kart.bonus });
  }
  if (!canBeTricked(kart)) return;
  for (let i = 0; i < springs.length; i++) {
    if (springs[i].age <= SPRING_READY || !near(kart, springs[i])) continue;
    springs.splice(i, 1);
    kart.drift = null;
    trick(race, index, 'trampoline');
    return;
  }
}

/** Those who arrived, in their order, then the others from the furthest to the nearest to the start. */
function sortRanks(race: Race): void {
  const { karts, order } = race;
  const before = (a: Kart, b: Kart) => {
    if (a.finish !== null || b.finish !== null) return (a.finish ?? Infinity) < (b.finish ?? Infinity);
    return a.progress > b.progress;
  };
  for (let i = 1; i < order.length; i++) {
    for (let j = i; j > 0 && before(karts[order[j]], karts[order[j - 1]]); j--) [order[j], order[j - 1]] = [order[j - 1], order[j]];
  }
  for (let i = 0; i < order.length; i++) karts[order[i]].rank = i + 1;
}

function enter(race: Race, phase: Phase): void {
  race.phase = phase;
  race.elapsed = 0;
}

/** Written again for each rival. */
const rival: Controls = { steer: 0, drift: false, brake: false, bonus: false };

/** One fixed step. `player` holds what the player asks for. */
export function stepRace(race: Race, player: Readonly<Controls>, dt: number): void {
  const { events, karts } = race;
  events.length = 0;
  if (race.phase === 'over') return;
  const before = race.clock;
  race.clock += dt;
  race.elapsed += dt;

  if (race.phase === 'podium') {
    if (race.elapsed >= PODIUM_TIME) enter(race, 'over');
    return;
  }
  if (race.phase === 'countdown') {
    // The wheels already answer.
    karts[0].steer += clamp(player.steer - karts[0].steer, -9 * dt, 9 * dt);
    if (player.bonus) events.push({ type: 'empty', kart: 0 });
    const left = Math.ceil(-race.clock);
    if (race.elapsed === dt || left < Math.ceil(-before)) events.push(left > 0 ? { type: 'count', value: left } : { type: 'go' });
    if (race.clock < 0) return;
    race.clock = 0;
    enter(race, 'race');
    return;
  }

  for (let index = 0; index < karts.length; index++) {
    const kart = karts[index];
    let controls: Readonly<Controls> = player;
    if (index > 0 || kart.finish !== null) {
      decide(race, index, rival, dt);
      controls = rival;
    }
    if (controls.bonus && kart.finish === null) useBonus(race, index);
    steerAndRoll(race, index, controls, dt);
  }
  separate(race);
  let arrived = 0;
  let arriving = 0;
  for (let index = 0; index < karts.length; index++) {
    const racing = karts[index].finish === null;
    locate(race, index, before);
    meet(race, index);
    if (karts[index].finish === null) continue;
    arrived++;
    if (racing) arriving++;
  }
  sortRanks(race);
  // Those who arrive during this step come right after the others who arrived.
  for (let place = arrived - arriving; place < arrived; place++) {
    events.push({ type: 'finish', kart: race.order[place], rank: place + 1 });
  }
  for (const lantern of race.lanterns) lantern.dark = Math.max(0, lantern.dark - dt);
  for (const spring of race.springs) spring.age += dt;
  while (race.springs.length > 0 && race.springs[0].age > SPRING_LIFE) race.springs.shift();

  if (race.phase === 'race' && (karts[0].finish !== null || race.clock >= TIME_LIMIT)) {
    if (karts[0].finish === null) events.push({ type: 'late' });
    enter(race, 'arrival');
  } else if (race.phase === 'arrival' && race.elapsed >= ARRIVAL_TIME) {
    enter(race, 'podium');
    events.push({ type: 'podium' });
  }
}
