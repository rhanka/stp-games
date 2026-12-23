/**
 * The race: pure, seeded, in steps of 1/60 s. Every seat obeys the same lines, and a server could run them. How a car drives is here;
 * what rolls beside it is in things.ts, and the thumbs of the computer in rivals.ts.
 */
import { clamp, cos, DT, length, sign, sin } from './maths';
import { createThumb, keepCompany, think } from './rivals';
import {
  AIM, BITE_IN, boost, type BoostId, type Car, type CarId, CARS, CHARGE, type DriverId, type HandId, type Level, LEVELS, type Mode,
  MOST_FLAME, note, PILE, type Race, THUMB,
} from './state';
import { HALF, STREET, VERGE } from './street';
import { drop, GRAVITY, stepBodies, stepContacts, stepFoams, stepStalls, useThing, wakePiano } from './things';

export { DT } from './maths';
export { CARS, CHARGE, THUMB } from './state';
export type { Car, CarId, DriverId, Level, Mode, Race, RaceEvent } from './state';

/** What a thumb asks for: -100 to 100 to the right, 0 when it is up. Null: the computer drives. */
export type Command = { pull: number; use: boolean } | null;

export interface RaceInit {
  level: Level;
  mode: Mode;
  /** From the best place of the start to the last one. `hand` is the thumb of the computer on this seat. */
  cars: readonly { car: CarId; driver: DriverId; hand?: HandId }[];
  seed: number;
}

/** Thumbs of the seats, for each level. */
const COMPANY: Readonly<Record<Level, readonly HandId[]>> = {
  tranquille: ['careful', 'careful', 'careful', 'careful'],
  normal: ['average', 'careful', 'average', 'average'],
  fou: ['expert', 'average', 'expert', 'expert'],
};
const START_LANES = [-3.6, -1.2, 1.2, 3.6];

/** Share of the speed lost at the end of the grip: who does not slide goes round, slower. */
const SCRUB = 0.27;
const SLIDE_COST = 0.86;
/** Top speed in a boost, then what each golden slide in a row adds. */
const BOOST_TOP = 1.2;
const FLAME = 0.07;
/** The wheels hold better in a boost: a prize must never throw the winner into the hay. */
const BOOST_GRIP = 1.4;
/** Seconds of one turn in the air. */
const SPIN = 0.46;

export function createRace({ level, mode, cars, seed }: RaceInit): Race {
  const alone = mode === 'descent';
  return {
    level,
    mode,
    time: 0,
    cars: cars.map(({ car, driver }, i): Car => ({
      car, driver,
      s: alone ? 8 : 8 - (i % 2) * 2.6, d: alone ? (i - (cars.length - 1) / 2) * 2.4 : START_LANES[(i + seed) % START_LANES.length], y: 0,
      vs: mode === 'removal' ? 8 : 12, vd: 0, vy: 0, nose: 0, turning: 0,
      air: false, spin: 0, spun: 0, turns: 0, slide: 0, hold: 0, charge: 0,
      boost: 0, stun: 0, safe: 0, slip: 0, bump: 0, wall: 0, umbrella: 0, mitt: 0, mittDone: false, flame: 0, draft: 0,
      load: mode === 'removal' ? Array.from({ length: PILE.start }, () => 'meuble' as const) : [],
      lean: 0, leaning: 0, finish: null, lost: 0, hits: 0,
    })),
    thumbs: cars.map(({ hand }, i) => createThumb(hand ?? COMPANY[level][i % 4], seed * 131 + i * 17 + 3)),
    bodies: alone ? [] : STREET.crates.map(({ s, d }, i) => (
      { id: -1 - i, kind: 'caisse', s, d, y: 0, vs: 0, vd: 0, vy: 0, age: 0, by: -1, chain: 0, last: -1, lastAt: 0 })),
    foams: [],
    stalls: mode === 'race' ? STREET.stalls.map((stall) => ({ ...stall, taken: [-9, -9, -9] })) : [],
    nextId: 1,
    pianoAt: mode === 'race' ? STREET.piano.wakes : -1,
    events: [],
  };
}

/** Everybody is in, or the boat of the removal has left. */
export function isOver({ mode, time, cars }: Race): boolean {
  if (cars.every((car) => car.finish !== null)) return true;
  const first = Math.min(...cars.map((car) => car.finish ?? Infinity));
  return mode === 'removal' && time >= first + PILE.boat;
}

/** One step of 1/60 s. `commands` has one entry for each seat. */
export function step(race: Race, commands: readonly Command[]): void {
  const { cars, thumbs } = race;
  race.events = [];
  race.time += DT;
  const people = cars.filter((car, seat) => commands[seat] && car.finish === null);
  const asked = cars.map((car, seat): Command => {
    if (car.finish !== null || commands[seat]) return commands[seat] ?? null;
    if (race.mode !== 'removal') keepCompany(car, thumbs[seat], people);
    return think(race, seat, thumbs[seat]);
  });
  cars.forEach((car, seat) => {
    if (car.finish === null) drive(race, seat, asked[seat]!);
  });
  stepContacts(race);
  stepFoams(race);
  stepBodies(race);
  stepStalls(race);
  wakePiano(race);
  cars.forEach((car, seat) => {
    if (car.finish !== null || car.s < STREET.length) return;
    car.finish = race.time;
    note(race, 'finish', seat);
  });
}

const TIMERS = ['boost', 'stun', 'safe', 'slip', 'bump', 'umbrella', 'mitt', 'wall'] as const;

/** One car. `u` is its speed along the nose and `v` across it. */
function drive(race: Race, seat: number, command: NonNullable<Command>): void {
  const car = race.cars[seat];
  const make = CARS[car.car];
  const level = LEVELS[race.level];
  const { bend, slope } = STREET.at(car.s);
  for (const timer of TIMERS) if (car[timer] > 0) car[timer] = Math.max(0, car[timer] - DT);
  let u = 0;
  let v = 0;
  const readSpeed = () => {
    const [along, across] = [cos(car.nose), sin(car.nose)];
    u = car.vs * along + car.vd * across;
    v = -car.vs * across + car.vd * along;
  };
  readSpeed();
  const loose = car.stun > 0;
  const pull = loose ? 0 : clamp(command.pull / 100, -1, 1);
  const far = Math.abs(pull);
  if (command.use && !loose && car.mitt === 0) useThing(race, seat, pull);

  // The slide: past the notch, hold, let go.
  if (!car.air) {
    if (car.slide === 0) {
      car.hold = far > THUMB.notch ? car.hold + DT : 0;
      if (car.hold > THUMB.hold && u > 9) {
        car.slide = sign(pull);
        car.charge = 0;
        car.nose += car.slide * BITE_IN;
        note(race, 'slide', seat);
      }
    } else if (loose || u < 7) car.slide = car.charge = 0;
    else if (pull * car.slide < THUMB.leave) letGo(race, seat);
    readSpeed();
  }

  // Turning. The side hold is an acceleration, so the faster, the wider: a boost inside a bend is a risk.
  const grip = car.boost > 0 ? BOOST_GRIP : 1;
  const speed = Math.max(u, 6);
  const most = Math.min(1.9, (make.grip * (car.wall > 0 ? 1.4 : grip)) / speed);
  let want: number;
  let side = 10;
  if (loose) {
    want = bend * car.vs - 1.6 * car.nose;
    side = 3;
  } else if (car.slide !== 0) {
    const depth = clamp((pull * car.slide - THUMB.leave) / (1 - THUMB.leave), 0, 1);
    want = car.slide * Math.min(2.4, (make.slide * grip) / speed) * (0.3 + 0.7 * depth);
    side = 4.4;
    car.charge += DT * make.charge;
  } else {
    const share = clamp(far / THUMB.full, 0, 1);
    const aim = sign(pull) * share * Math.sqrt(share) * AIM.most;
    want = clamp(level.hold * bend * car.vs + AIM.speed * (aim - car.nose), -most, most);
  }
  if (car.slip > 0) {
    want *= 0.35;
    side = 0.9;
  }
  if (car.bump > 0) side = Math.min(side, 3);
  if (car.air) {
    side = 0;
    want *= 0.4;
    if (far < THUMB.leave) car.hold = 0;
    if (far > THUMB.notch && car.spin === 0 && car.hold === 0) {
      car.spin = sign(pull);
      car.spun = 0;
      car.hold = 1;
      note(race, 'spin', seat);
    }
    if (car.spin !== 0) {
      want = 0;
      car.spun += DT / SPIN;
      if (car.spun >= 1) {
        car.spin = 0;
        car.turns++;
      }
    }
  }
  car.turning += (want - car.turning) * Math.min(1, 13 * DT);
  car.nose = clamp(car.nose + (car.turning - (bend * car.vs) / (1 - bend * car.d)) * DT, -1.3, 1.3);
  const angle = car.turning * DT;
  [u, v] = [u * cos(angle) + v * sin(angle), v * cos(angle) - u * sin(angle)];

  // The push, the slope and the verge.
  let goal = make.top * level.pace * (race.mode === 'removal' ? PILE.pace : 1) * (1 - 1.15 * clamp(slope, -0.16, 0.1));
  let push = make.push;
  if (car.boost > 0) {
    goal *= BOOST_TOP + FLAME * car.flame;
    push *= 1.7;
  } else if (car.draft > 0.2) goal *= 1.07;
  if (!car.air && Math.abs(car.d) > HALF && car.boost === 0) goal *= 0.74;
  if (loose) goal *= 0.5;
  if (car.slip > 0) push *= 0.4;
  if (car.slide !== 0) {
    goal *= SLIDE_COST;
    push *= 1.5;
  } else if (!car.air && !loose) { // a car at the end of its grip scrubs
    const tight = clamp((Math.abs(car.turning) / most - 0.6) / 0.4, 0, 1);
    goal *= 1 - SCRUB * tight;
    if (car.boost === 0) u -= SCRUB * 12 * tight * DT;
  }
  if (!car.air) {
    if (u < goal) u += Math.min(goal - u, push * (1 - 0.88 * (u / goal) ** 2) * DT);
    else u -= Math.min(u - goal, (loose ? 18 : 3 + (u - goal) * 1.1) * DT);
    // The speed turns towards the nose.
    const all = u * u + v * v;
    const kept = car.slide !== 0 ? 0.93 : car.slip > 0 || loose ? 0.4 : 0.97;
    v -= v * Math.min(1, side * DT);
    u += (Math.sqrt(Math.max(0, all - v * v)) * sign(u || 1) - u) * kept;
  }
  const [along, across] = [cos(car.nose), sin(car.nose)];
  car.vs = u * along - v * across;
  car.vd = u * across + v * along;
  const turn = ((bend * car.vs) / (1 - bend * car.d)) * DT; // the frame of the road turns under the car
  const before = car.vs;
  car.vs += turn * car.vd;
  car.vd -= turn * before;
  const ahead = (car.vs / (1 - bend * car.d)) * DT;
  car.s += ahead;
  car.d += car.vd * DT;

  if (car.air) {
    car.vy -= GRAVITY * (car.umbrella > 0 && car.vy < 0 ? 0.45 : 1) * DT;
    car.y += car.vy * DT;
    if (car.y <= 0) land(race, seat);
  } else {
    const ramp = STREET.ramps.find(({ s }) => car.s >= s && car.s - ahead < s);
    if (ramp && u > 9) {
      if (car.slide !== 0) letGo(race, seat);
      car.vy = ramp.up + u * ramp.tan;
      car.air = true;
      car.spin = car.turns = car.hold = 0;
      note(race, 'ramp', seat, { amount: car.vy });
    }
  }
  if (Math.abs(car.d) > HALF + VERGE) touchHay(race, seat);
  if (race.mode === 'removal' && car.load.length > 0) swingPile(race, seat, u);
}

/** The nose snaps back towards the way the car really goes: the kick pushes down the street. */
function letGo(race: Race, seat: number): void {
  const car = race.cars[seat];
  const { charge } = car;
  const kind: BoostId | null = charge < CHARGE.small ? null : charge < CHARGE.gold ? 'small' : charge < CHARGE.late ? 'gold' : 'late';
  const speed = length(car.vs, car.vd);
  const way = car.vd / Math.max(1, speed);
  car.nose = clamp(way, -0.6, 0.6) + 0.3 * (car.nose - way);
  car.vs = speed * cos(car.nose);
  car.vd = speed * sin(car.nose);
  car.slide = car.hold = car.charge = 0;
  car.turning *= 0.35;
  if (kind === 'gold') car.flame = Math.min(MOST_FLAME, car.flame + 1);
  else if (kind === 'late') car.flame = 0;
  if (kind) boost(car, kind);
  note(race, 'release', seat, { what: kind ?? 'none', amount: charge });
}

function land(race: Race, seat: number): void {
  const car = race.cars[seat];
  const fall = -car.vy;
  car.y = car.vy = 0;
  car.air = false;
  car.leaning += (car.lean >= 0 ? 1 : -1) * fall * 0.06;
  if (car.spin !== 0 && car.spun < 0.85 && race.level !== 'tranquille') { // it sits down
    car.vs *= 0.72;
    car.stun = Math.max(car.stun, 0.3);
    car.flame = 0;
    note(race, 'sat', seat);
  } else if (car.spin !== 0 || car.turns > 0) {
    const turns = Math.max(1, car.turns);
    for (let i = 0; i < turns; i++) boost(car, 'spin');
    note(race, 'landed', seat, { amount: turns });
  }
  car.spin = car.turns = car.hold = 0;
  note(race, 'land', seat, { amount: fall });
}

/** The sides of the street give back a part of the speed, and turn the nose towards the street. */
function touchHay(race: Race, seat: number): void {
  const car = race.cars[seat];
  const side = sign(car.d);
  const into = car.vd * side;
  car.d = side * (HALF + VERGE);
  if (into <= 0) return;
  car.vd = -0.35 * car.vd - side * 1.4;
  car.vs *= 1 - 0.12 - 0.3 * Math.min(1, into / 7);
  if (car.nose * side > -0.1) car.nose = -side * 0.1;
  car.wall = 0.4;
  if (into <= 2.2) return;
  car.flame = car.slide = car.charge = 0;
  car.leaning += side * into * 0.3;
  note(race, 'wall', seat, { amount: into });
}

/** The pile of the removal: a pendulum upside down. */
function swingPile(race: Race, seat: number, speed: number): void {
  const car = race.cars[seat];
  const count = car.load.length;
  const spring = 3.0 + 5.2 / count;
  const rest = -(car.air ? 0 : car.turning * speed) * PILE.lean;
  car.leaning += (-spring * spring * (car.lean - rest) - PILE.calm * spring * car.leaning) * DT;
  car.lean += car.leaning * DT;
  if (Math.abs(car.lean) <= 0.235 + 0.42 / count) return;
  drop(race, seat, sign(car.lean));
  car.lean *= 0.4;
  car.leaning *= 0.2;
}
