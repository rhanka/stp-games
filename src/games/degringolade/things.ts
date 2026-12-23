/** Everything that rolls, bounces and hits: the gadgets, the loose things, the crates, the piano, and what they do to a car. */
import { clamp, cos, DT, length, sign, sin } from './maths';
import { type Body, boost, type Car, CARS, MOST_BODIES, type Mover, note, PILE, type Race, RACK, type ThingId } from './state';
import { HALF, STREET, VERGE } from './street';

export const GRAVITY = 20;

/** kg, radius, bounce, share of the slope that pulls, loss in m/s², drag in 1/m, life in seconds. */
export const THINGS: Readonly<Partial<Record<ThingId, { mass: number; radius: number; bounce: number; roll: number; loss: number; drag: number; life: number }>>> = {
  meule: { mass: 45, radius: 0.8, bounce: 0.5, roll: 0.67, loss: 0.25, drag: 0.0011, life: 14 },
  matelas: { mass: 20, radius: 1.3, bounce: 0.2, roll: 0.6, loss: 0.5, drag: 0.03, life: 12 },
  melon: { mass: 9, radius: 0.42, bounce: 0.45, roll: 0.7, loss: 0.3, drag: 0.0065, life: 11 },
  piano: { mass: 260, radius: 1.15, bounce: 0.4, roll: 0.85, loss: 0.3, drag: 0.0031, life: 40 },
  meuble: { mass: 14, radius: 0.7, bounce: 0.25, roll: 0.55, loss: 3.2, drag: 0.01, life: 14 },
  caisse: { mass: 30, radius: 0.8, bounce: 0, roll: 0, loss: 99, drag: 0, life: 1e9 },
};
/** An age that means: taken away at the end of the step. */
const GONE = 2e9;
const isGone = (body: Body) => body.age >= GONE;
const near = (a: { s: number; d: number }, b: { s: number; d: number }) => length(a.s - b.s, a.d - b.d);

export function addBody(race: Race, kind: ThingId, at: Pick<Body, 's' | 'd' | 'y' | 'vs' | 'vd' | 'vy'>, by = -1, chain = 0): Body | null {
  if (race.bodies.length >= MOST_BODIES) {
    const melon = race.bodies.findIndex((body) => body.kind === 'melon');
    if (melon < 0) return null;
    race.bodies.splice(melon, 1);
  }
  const body: Body = { id: race.nextId++, kind, ...at, age: 0, by, chain, last: -1, lastAt: 0 };
  race.bodies.push(body);
  return body;
}

const pourFoam = (race: Race, s: number, d: number, by: number) => void race.foams.push({ s, d, long: 2.6, half: 2.4, age: 0, by });

/** The last thing taken falls from the car, and goes on by itself. */
export function drop(race: Race, seat: number, side: number, chain = 0): void {
  const car = race.cars[seat];
  const what = car.load.pop();
  if (!what) return;
  car.lost++;
  note(race, 'drop', seat, { what, chain });
  const thrown = { vs: car.vs * 0.7, vd: car.vd + side * 3 };
  if (race.mode === 'removal') addBody(race, 'meuble', { s: car.s - 1.5, d: car.d + side * 1.4, y: 1.6, ...thrown, vy: 2 }, seat, chain);
  else if (what === 'mousse') pourFoam(race, car.s - 2, car.d, seat);
  else if (THINGS[what]) addBody(race, what, { s: car.s - 1.6, d: car.d + side, y: 1, ...thrown, vy: 3 }, seat, chain);
}

/** `push` is the change of speed given by the momentum, in m/s. A thing on the rack takes the first hit from behind. */
function hit(race: Race, seat: number, push: number, what: string, chain: number, behind: boolean): void {
  const car = race.cars[seat];
  if (car.safe > 0 || push < 1) return;
  if (behind && car.load.length > 0 && race.mode !== 'removal') {
    drop(race, seat, sign(car.d) || 1, chain + 1);
    car.safe = 0.8;
    note(race, 'saved', seat, { what });
    return;
  }
  car.stun = clamp(0.4 + push / 8, 0.5, 1.05);
  car.safe = car.stun + 1.3;
  car.slide = car.charge = car.boost = car.flame = 0;
  car.hits++;
  if (car.load.length > (race.mode === 'removal' ? 0 : 1)) drop(race, seat, sign(car.vd) || 1, chain + 1);
  note(race, 'hit', seat, { what, amount: push, chain });
}

/** Uses the last thing taken. `pull` throws it a little to the side. */
export function useThing(race: Race, seat: number, pull: number): void {
  const car = race.cars[seat];
  const what = car.load.pop();
  if (!what) return;
  const speed = Math.max(0, car.vs);
  note(race, 'use', seat, { what });
  if (what === 'meule') {
    const flight = { vs: (speed + 9) * cos(car.nose), vd: (speed + 9) * sin(car.nose) + pull * 3, vy: 0 };
    addBody(race, 'meule', { s: car.s + 2.2, d: car.d, y: 0.2, ...flight }, seat, 1);
  } else if (what === 'matelas') addBody(race, 'matelas', { s: car.s - 2.4, d: car.d, y: 0.2, vs: speed * 0.25, vd: 0, vy: 0 }, seat, 1);
  else if (what === 'mousse') pourFoam(race, car.s - 4, car.d, seat);
  else if (what === 'parapluie') car.umbrella = 4;
  else if (what === 'gant') {
    car.mitt = 0.36;
    car.mittDone = false;
  }
}

/** Thrown up by something. */
function jump(car: Car, up: number): void {
  if (car.air) return;
  car.vy = up;
  car.air = true;
  car.spin = car.turns = car.slide = car.charge = 0;
  car.hold = 1; // the thumb must come back before a pirouette
}

/** Momentum of two round things that touch within `reach`. Returns what went from one to the other, in kg·m/s. */
function knock(a: Mover, b: Mover, massA: number, massB: number, reach: number, bounce: number): number {
  const [along, across] = [b.s - a.s, b.d - a.d];
  const far = length(along, across);
  if (far >= reach || far === 0) return 0;
  const [nx, ny] = [along / far, across / far];
  const [over, all] = [reach - far, massA + massB];
  const closing = (a.vs - b.vs) * nx + (a.vd - b.vd) * ny;
  a.s -= (nx * over * massB) / all;
  a.d -= (ny * over * massB) / all;
  b.s += (nx * over * massA) / all;
  b.d += (ny * over * massA) / all;
  if (closing <= 0) return 0;
  const impulse = ((1 + bounce) * closing * massA * massB) / all;
  a.vs -= (impulse / massA) * nx;
  a.vd -= (impulse / massA) * ny;
  b.vs += (impulse / massB) * nx;
  b.vd += (impulse / massB) * ny;
  return impulse;
}

/** A crate opens: three melons go on without it. */
function smash(race: Race, crate: Body, speed: number, by: number, chain: number): void {
  if (isGone(crate)) return;
  crate.age = GONE;
  for (let i = -1; i <= 1; i++) {
    const start = { s: crate.s + 0.6 + 0.3 * i, d: clamp(crate.d + i * 0.9, -HALF, HALF), y: 0.7 };
    addBody(race, 'melon', { ...start, vs: speed * 0.55 + 3, vd: i * 2.6, vy: 4 }, by, chain);
  }
  note(race, 'smash', by, { chain });
}

/** Cars against cars, the slipstream, and the mitts. */
export function stepContacts(race: Race): void {
  const { cars, bodies } = race;
  for (let i = 0; i < cars.length; i++) {
    const a = cars[i];
    if (a.finish !== null) continue;
    let behind = false;
    for (let j = 0; j < cars.length; j++) {
      const b = cars[j];
      if (i === j || b.finish !== null) continue;
      const gap = b.s - a.s;
      if (gap > 2.5 && gap < 13 && Math.abs(b.d - a.d) < 1.8) behind = true;
      if (j < i || Math.abs(a.y - b.y) >= 1.1) continue;
      const [massA, massB] = [CARS[a.car].mass, CARS[b.car].mass];
      const impulse = knock(a, b, massA, massB, 2, 0.35);
      if (impulse <= 0) continue;
      const [pushA, pushB] = [impulse / massA, impulse / massB];
      a.bump = b.bump = 0.2;
      a.leaning += pushA * 0.12;
      b.leaning -= pushB * 0.12;
      if (pushA > 1 || pushB > 1) note(race, 'bump', i, { amount: Math.max(pushA, pushB) });
      if (pushA > 6) hit(race, i, pushA * 0.5, 'car', 0, gap < 0);
      if (pushB > 6) hit(race, j, pushB * 0.5, 'car', 0, gap > 0);
    }
    for (const body of bodies) {
      if (body.kind === 'piano' && body.s - a.s > 2 && body.s - a.s < 13 && Math.abs(body.d - a.d) < 2) behind = true;
    }
    if (!behind && a.draft > 0.8 && a.stun === 0) {
      boost(a, 'draft');
      note(race, 'draft', i);
    }
    a.draft = behind ? a.draft + DT : 0;
    if (a.mitt > 0 && !a.mittDone) punch(race, i);
  }
}

/** A padded mitt on a folding arm: nine metres in a quarter of a second, and the same push on both ends. */
function punch(race: Race, seat: number): void {
  const car = race.cars[seat];
  const mass = CARS[car.car].mass;
  const out = clamp((0.36 - car.mitt) / 0.24, 0, 1) * 9 + 1;
  const [tipS, tipD] = [car.s + out * cos(car.nose), car.d + out * sin(car.nose)];
  const reaches = (other: { s: number; d: number; y: number }) => other.s > car.s + 0.5 && other.s < tipS + 0.9
    && Math.abs(other.d - (car.d + (other.s - car.s) * sin(car.nose))) < 1.5 && Math.abs(other.y - car.y) < 1.2;
  const push = (other: Mover, otherMass: number, impulse: number) => {
    other.vs += (impulse / otherMass) * 0.75;
    other.vd += ((sign(other.d - car.d) || 1) * impulse) / otherMass * 0.66;
    car.vs -= (impulse / mass) * 0.3;
    car.mittDone = true;
  };
  for (let i = 0; i < race.cars.length; i++) {
    const other = race.cars[i];
    if (i === seat || other.finish !== null || !reaches(other)) continue;
    if (other.umbrella > 0) {
      car.vs *= 0.7;
      car.mittDone = true;
      note(race, 'parry', i, { what: 'gant' });
      return;
    }
    push(other, CARS[other.car].mass, 1100);
    hit(race, i, 1100 / CARS[other.car].mass, 'gant', 1, true);
    return;
  }
  for (const body of race.bodies) {
    if (!reaches(body)) continue;
    if (body.kind === 'caisse') {
      smash(race, body, car.vs + 8, seat, 1);
      car.mittDone = true;
      return;
    }
    push(body, THINGS[body.kind]!.mass, body.kind === 'piano' ? 1100 : 320);
    body.by = seat;
    body.age = 0;
    body.chain = 1;
    return;
  }
  if (Math.abs(tipD) > HALF + VERGE + 1.5) { // in the hay, it throws back the one who used it
    car.vs -= 5;
    car.vd -= sign(tipD) * 3;
    car.mittDone = true;
    note(race, 'own', seat, { what: 'gant' });
  }
}

/** The foam runs down the street, and the cars on it hold a tenth of what they held. */
export function stepFoams(race: Race): void {
  for (const foam of race.foams) {
    foam.age += DT;
    foam.long = Math.min(5.5, 2.6 + foam.age * 0.7);
    foam.s += 0.7 * DT;
    race.cars.forEach((car, seat) => {
      if (car.finish !== null || car.y >= 0.4 || (seat === foam.by && foam.age < 0.7)) return;
      if (Math.abs(car.s - foam.s) >= foam.long || Math.abs(car.d - foam.d) >= foam.half) return;
      if (car.slip === 0) {
        note(race, 'foam', seat);
        if (car.slide !== 0) car.slide = car.charge = 0;
      }
      car.slip = 0.45;
    });
  }
  race.foams = race.foams.filter((foam) => foam.age < 9);
}

/** What is shown is what is taken. */
export function stepStalls(race: Race): void {
  for (const stall of race.stalls) {
    race.cars.forEach((car, seat) => {
      const past = car.s - stall.s;
      if (past < 0 || past > car.vs * DT * 1.2 || car.y > 1.6 || car.finish !== null) return;
      stall.lanes.forEach((d, lane) => {
        if (Math.abs(car.d - d) >= 1.4 || race.time - stall.taken[lane] <= 0.6 || car.load.length >= RACK) return;
        stall.taken[lane] = race.time;
        car.load.push(stall.shows[lane]);
        note(race, 'pick', seat, { what: stall.shows[lane] });
      });
    });
  }
}

export function wakePiano(race: Race): void {
  if (race.pianoAt < 0 || Math.max(...race.cars.map((car) => car.s)) <= race.pianoAt) return;
  race.pianoAt = -1;
  addBody(race, 'piano', { s: STREET.piano.rest, d: -3.8, y: 0, vs: 9, vd: 1.6, vy: 0 }, -1, 1);
  note(race, 'piano', -1);
}

export function stepBodies(race: Race): void {
  const { cars, bodies } = race;
  for (const body of bodies) roll(race, body);
  for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) meet(race, bodies[i], bodies[j]);
  for (const body of bodies) {
    if (isGone(body)) continue;
    for (let seat = 0; seat < cars.length; seat++) touch(race, seat, body); // two cars can touch it at the same time
  }
  const last = Math.min(...cars.map((car) => (car.finish === null ? car.s : STREET.length)));
  race.bodies = bodies.filter((body) => body.age < THINGS[body.kind]!.life && body.s < STREET.length && body.s > last - 45);
}

/** One thing, alone on the slope. */
function roll(race: Race, body: Body): void {
  body.age += DT;
  if (body.kind === 'caisse') return;
  const { bounce, roll: share, loss: still, drag } = THINGS[body.kind]!;
  const { slope, bend } = STREET.at(body.s);
  if (body.y > 0 || body.vy > 0) {
    body.vy -= GRAVITY * DT;
    body.y += body.vy * DT;
    if (body.y <= 0) {
      body.y = 0;
      body.vy = body.vy < -1.5 ? -body.vy * bounce : 0;
    }
  } else {
    const speed = length(body.vs, body.vd);
    let loss = still + drag * speed * speed;
    for (const foam of race.foams) if (Math.abs(body.s - foam.s) < foam.long && Math.abs(body.d - foam.d) < foam.half) loss *= 0.15;
    body.vs -= GRAVITY * share * slope * DT;
    if (speed > 0) {
      const cut = Math.min(1, (loss * DT) / speed);
      body.vs -= body.vs * cut;
      body.vd -= body.vd * cut;
    }
    // Its casters look for the gutter.
    if (body.kind === 'piano') body.vd += (bend * body.vs * body.vs * 0.55 - body.vd * 0.4 - body.d * 0.25) * DT;
  }
  const turn = bend * body.vs * DT; // the frame of the road turns under it
  const before = body.vs;
  body.vs += turn * body.vd;
  body.vd -= turn * before;
  body.s += body.vs * DT;
  body.d += body.vd * DT;
  if (Math.abs(body.d) > HALF + 0.6) {
    body.d = sign(body.d) * (HALF + 0.6);
    if (body.vd * body.d > 0) {
      body.vs *= 1 - 0.12 * Math.min(1, Math.abs(body.vd) / 8);
      body.vd *= -Math.max(0.35, bounce);
    }
  }
}

/** Two things. */
function meet(race: Race, a: Body, b: Body): void {
  if (Math.abs(a.s - b.s) > 3 || Math.abs(a.y - b.y) > 1.2 || isGone(a) || isGone(b)) return;
  const [first, second] = [THINGS[a.kind]!, THINGS[b.kind]!];
  const touching = near(a, b) < first.radius + second.radius;
  const link = Math.max(a.chain, b.chain) + 1;
  if (a.kind === 'caisse' || b.kind === 'caisse') {
    const [crate, other] = a.kind === 'caisse' ? [a, b] : [b, a];
    if (touching && other.kind !== 'caisse' && other.kind !== 'melon') smash(race, crate, other.vs, other.by, other.chain + 1);
  } else if (a.kind === 'matelas' || b.kind === 'matelas') {
    const other = a.kind === 'matelas' ? b : a;
    if (!touching || other.kind === 'matelas' || other.y >= 0.4) return;
    other.vy = 8;
    other.chain = link;
    note(race, 'spring', -1, { what: other.kind, chain: link });
  } else if (knock(a, b, first.mass, second.mass, (first.radius + second.radius) * 0.9, 0.5) > 40) {
    a.chain = b.chain = link;
    note(race, 'clash', -1, { what: `${a.kind}-${b.kind}`, chain: link });
  }
}

/** A thing and a car. */
function touch(race: Race, seat: number, body: Body): void {
  const car = race.cars[seat];
  const { mass, radius, bounce } = THINGS[body.kind]!;
  if (car.finish !== null || (seat === body.by && body.age < 0.6) || Math.abs(car.s - body.s) > 3 || Math.abs(car.y - body.y) > 0.9) return;
  if (near(car, body) > radius + 0.95) return;
  const { chain } = body;
  const behind = body.s < car.s;
  const carMass = CARS[car.car].mass;
  if (body.kind === 'caisse') {
    smash(race, body, car.vs, seat, 1);
    car.vs *= 0.9;
    car.leaning += 0.6;
  } else if (car.umbrella > 0 && body.kind !== 'matelas') {
    knock(car, body, carMass * 6, mass, radius + 1, 0.9);
    body.by = seat;
    body.age = 0;
    note(race, 'parry', seat, { what: body.kind });
  } else if (body.kind === 'matelas') {
    if (car.air || (body.last === seat && body.age - body.lastAt < 1)) return;
    body.last = seat;
    body.lastAt = body.age;
    jump(car, 8.6);
    car.vs *= 0.86;
    car.leaning += 1.4;
    note(race, 'spring', seat, { what: 'car', chain });
  } else if (body.kind === 'meuble') {
    if (body.age <= 0.8 || car.stun > 0 || car.load.length >= PILE.most) return;
    car.load.push(body.kind);
    car.leaning += 0.25 * (body.d > car.d ? 1 : -1);
    body.age = GONE;
    note(race, 'pick', seat, { what: body.kind });
  } else if (car.safe > 0) {
    return;
  } else if (body.kind === 'melon') {
    if (car.air) return;
    jump(car, 3.4);
    car.vs *= 0.94;
    car.safe = 0.7;
    car.leaning += 0.8 * (car.lean >= 0 ? 1 : -1);
    car.bump = 0.35;
    body.age = GONE;
    note(race, 'melon', seat, { chain });
  } else {
    const impulse = knock(car, body, carMass, mass, radius + 0.95, bounce);
    if (impulse <= 0) return;
    hit(race, seat, body.kind === 'piano' ? 3.4 : Math.max(impulse / carMass, 2.2), body.kind, chain, behind);
    body.chain++;
  }
}
