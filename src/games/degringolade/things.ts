/** What lies on the road and what is thrown on it: boxes, nuts, gadgets, the danger of the circuit, and karts against karts. */
import { clamp, DT, length, roll, sign } from './maths';
import {
  type Body, type BodyId, type GadgetId, giveBoost, type Kart, KARTS, LEVELS, MOST_NUTS, type Mover, note, type Race,
} from './state';
import { isCovered, isReady, nextOf, under } from './powers';
import { edgeAt, groundAt, read, sideAt, type Track, wrap } from './track';

export const GRAVITY = 30;
/** kg, radius, share of the speed given back by a side, seconds of life. */
export const BODIES: Readonly<Record<BodyId, { mass: number; radius: number; bounce: number; life: number }>> = {
  pneu: { mass: 40, radius: 0.75, bounce: 0.95, life: 6 },
  matelas: { mass: 60, radius: 1.5, bounce: 0.2, life: 25 },
  danger: { mass: 500, radius: 1.5, bounce: 0.6, life: 16 },
};
const MOST_BODIES = 14;
export const FOAM = { long: 6, half: 3.4, life: 9 };
/** Metres and seconds of the arm. */
export const ARM = { reach: 13, time: 0.5 };
/** Boxes of a row, as shares of the half width. */
export const LANES = [-0.8, -0.4, 0, 0.4, 0.8] as const;
/** Draw and collect a box in the same lane, with room for it to spin inside the kerb. */
export function boxAcross(track: Track, s: number, lane: number) {
  const width = edgeAt(track, s, lane);
  return track.edges ? Math.sign(lane) * Math.min(Math.abs(lane) * width, Math.max(0, width - 0.8)) : lane * width;
}

const BACK = { box: 2.2, nut: 9 };
const OPENING = 0.9;

/** What a box holds, by place: the first ones defend themselves, the last ones come back. */
const LUCK: Readonly<Record<GadgetId, readonly [first: number, middle: number, last: number]>> = {
  matelas: [30, 16, 2],
  mousse: [26, 14, 3],
  parapluie: [28, 12, 4],
  pneu: [14, 26, 16],
  gant: [0, 18, 14],
  canette: [2, 14, 34],
  piano: [0, 0, 27],
};
const GADGETS = Object.keys(LUCK) as GadgetId[];

export function drawGadget(race: Race, rank: number): GadgetId {
  const place = race.karts.length > 1 ? (rank / (race.karts.length - 1)) * 2 : 1;
  const weight = (id: GadgetId) => {
    const [first, middle, last] = LUCK[id];
    return place < 1 ? first + (middle - first) * place : middle + (last - middle) * (place - 1);
  };
  let left = roll(race.dice) * GADGETS.reduce((sum, id) => sum + weight(id), 0);
  for (const id of GADGETS) if ((left -= weight(id)) < 0) return id;
  return 'pneu';
}

function addBody(race: Race, kind: BodyId, at: Mover & { y: number; vy: number }, by: number): void {
  if (race.bodies.length >= MOST_BODIES) race.bodies.splice(Math.max(0, race.bodies.findIndex((body) => body.kind !== 'danger')), 1);
  race.bodies.push({ id: race.nextId++, kind, ...at, age: 0, by });
}

/** Under a second lost, and never twice in a row. */
export function hit(race: Race, seat: number, what: string): boolean {
  const kart = race.karts[seat];
  if (isCovered(race, seat, what)) return false;
  kart.stun = 0.62;
  kart.safe = 2.1;
  kart.slide = kart.charge = kart.boost = kart.draft = 0;
  kart.vs *= 0.62;
  kart.vd *= 0.4;
  kart.nuts = Math.max(0, kart.nuts - 3);
  kart.hits++;
  note(race, 'hit', seat, what);
  return true;
}

export function useGadget(race: Race, track: Track, seat: number): void {
  const kart = race.karts[seat];
  const { gadget } = kart;
  if (!gadget || kart.opening > 0 || kart.ride > 0) return;
  if (--kart.count <= 0) kart.gadget = null;
  note(race, 'use', seat, gadget);
  const fast = LEVELS[race.level].top;
  const flat = { y: kart.y + 0.1, vy: kart.air ? kart.vy : 0 };
  if (gadget === 'pneu') {
    const speed = Math.max(kart.vs, fast) + 17;
    addBody(race, 'pneu', { s: kart.s + 3, d: kart.d, vs: speed, vd: (kart.vd / Math.max(8, kart.vs)) * speed, ...flat }, seat);
  } else if (gadget === 'matelas') addBody(race, 'matelas', { s: kart.s - 3, d: kart.d, vs: kart.vs * 0.25, vd: 0, ...flat }, seat);
  else if (gadget === 'mousse') race.foams.push({ s: wrap(track, kart.s - 4), d: kart.d, age: 0, by: seat });
  else if (gadget === 'parapluie') kart.shield = 7;
  else if (gadget === 'gant') kart.arm = ARM.time;
  else if (gadget === 'canette') giveBoost(race, seat, 'can');
  else {
    kart.ride = 4.2;
    kart.stun = kart.slip = 0;
  }
}

/** Metres between two places of a ring, the shortest way. */
const gapOf = (track: Track, a: number, b: number): number => {
  const gap = wrap(track, a - b);
  return gap > track.length / 2 ? gap - track.length : gap;
};

export type Threat = BodyId | 'mousse' | 'gant' | 'piano' | 'bison' | 'moka' | 'remi' | 'croc';

/** The next obstacle in the player's lane, or a rival close enough to use a trick. */
export function threatTo(race: Race, track: Track, seat: number): Threat | null {
  const kart = race.karts[seat];
  if (kart.ride > 0 || under(kart, 'nox')) return null;
  let soonest = 1.7;
  let threat: Threat | null = null;
  const mark = (kind: Threat, distance: number, closing: number) => {
    if (closing <= 0 || distance < 0) return;
    const seconds = distance / closing;
    if (seconds >= soonest) return;
    soonest = seconds;
    threat = kind;
  };
  for (const body of race.bodies) {
    const gap = gapOf(track, body.s, kart.s);
    if ((body.by === seat && body.age < 0.7) || Math.abs(body.d - kart.d) > BODIES[body.kind].radius + 2) continue;
    if (gap >= 0) mark(body.kind, gap, kart.vs - body.vs);
    else mark(body.kind, -gap, body.vs - kart.vs);
  }
  for (const foam of race.foams) {
    if (Math.abs(kart.d - foam.d) <= FOAM.half + 1 && (foam.by !== seat || foam.age >= 1.2)) {
      mark('mousse', gapOf(track, foam.s, kart.s), kart.vs);
    }
  }
  for (let i = 0; i < race.karts.length; i++) {
    if (i === seat) continue;
    const rival = race.karts[i];
    if (rival.finish !== null) continue;
    const gap = kart.s - rival.s;
    const across = Math.abs(rival.d - kart.d);
    if (gap > 0 && gap < 30 && across < 3 && (rival.gadget === 'gant' || rival.arm > 0)) mark('gant', gap, 20);
    if (Math.abs(gap) < 25 && across < 4) {
      if (rival.ride > 0) mark('piano', Math.abs(gap), 22);
      if (under(rival, 'bison') || (rival.pilot === 'bison' && isReady(rival))) mark('bison', Math.abs(gap), 22);
    }
    if (!isReady(rival)) continue;
    if (rival.pilot === 'remi' && Math.abs(gap) < 60) mark('remi', Math.abs(gap), 40);
    if (rival.pilot === 'croc' && nextOf(race, i, 70) === seat) mark('croc', gap, 44);
    if (rival.pilot === 'moka' && kart.gadget && nextOf(race, i, 90) === seat) mark('moka', gap, 56);
  }
  return threat;
}

/** Karts against karts, the arm, the piano that one rides. */
export function stepContacts(race: Race, contact?: (a: number, b: number) => void): void {
  const { karts } = race;
  for (let i = 0; i < karts.length; i++) {
    const a = karts[i];
    if (a.arm > 0) punch(race, i);
    for (let j = i + 1; j < karts.length; j++) {
      const b = karts[j];
      const [along, across] = [b.s - a.s, b.d - a.d];
      if (Math.abs(along) > 2.6 || Math.abs(across) > 1.9 || Math.abs(a.y - b.y) > 1.2 || under(a, 'nox') || under(b, 'nox')) continue;
      contact?.(i, j);
      if (under(a, 'bison') && hit(race, j, 'bison')) b.vd += (sign(across) || 1) * 7;
      if (under(b, 'bison') && hit(race, i, 'bison')) a.vd -= (sign(across) || 1) * 7;
      if (a.ride > 0 && hit(race, j, 'piano')) continue;
      if (b.ride > 0 && hit(race, i, 'piano')) continue;
      const [massA, massB] = [KARTS[a.kart].mass * (a.ride > 0 ? 4 : 1), KARTS[b.kart].mass * (b.ride > 0 ? 4 : 1)];
      const all = massA + massB;
      // Side by side they push each other away; one behind the other, the slow one gets a push.
      const [overS, overD] = [2.6 - Math.abs(along), 1.9 - Math.abs(across)];
      if (overD < overS) {
        const side = sign(across) || 1;
        const force = Math.max(2.4, (a.vd - b.vd) * side);
        a.d -= (side * overD * massB) / all;
        b.d += (side * overD * massA) / all;
        a.vd -= (side * force * 1.5 * massB) / all;
        b.vd += (side * force * 1.5 * massA) / all;
        if (force > 3.4) note(race, 'bump', i, undefined, force);
      } else {
        const side = sign(along) || 1;
        const closing = (a.vs - b.vs) * side;
        a.s -= (side * overS * massB) / all;
        b.s += (side * overS * massA) / all;
        if (closing <= 0) continue;
        a.vs -= (side * closing * 1.1 * massB) / all;
        b.vs += (side * closing * 1.1 * massA) / all;
        if (closing > 4) note(race, 'bump', i, undefined, closing);
      }
    }
  }
}

/** Where the glove is, in metres ahead of the kart. */
export const armOf = ({ arm }: Pick<Kart, 'arm'>): number => {
  const share = 1 - arm / ARM.time;
  return ARM.reach * (share < 0.4 ? share / 0.4 : 1 - (share - 0.4) / 0.6);
};

function punch(race: Race, seat: number): void {
  const kart = race.karts[seat];
  const out = armOf(kart);
  for (let i = 0; i < race.karts.length; i++) {
    const other = race.karts[i];
    const gap = other.s - kart.s;
    if (i === seat || gap < 1 || gap > out + 2 || Math.abs(other.d - kart.d) > 1.7 || Math.abs(other.y - kart.y) > 1.5) continue;
    if (!hit(race, i, 'gant')) continue;
    other.vd += (sign(other.d - kart.d) || 1) * 5;
    kart.arm = Math.min(kart.arm, ARM.time * 0.6);
  }
}

export function stepBoxes(race: Race, track: Track): void {
  const { karts, boxes, nuts, time } = race;
  for (let seat = 0; seat < karts.length; seat++) {
    const kart = karts[seat];
    if (kart.opening > 0 && (kart.opening -= DT) <= 0) {
      kart.opening = 0;
      kart.gadget = drawGadget(race, kart.rank);
      kart.count = kart.gadget === 'canette' && kart.rank > race.karts.length * 0.6 ? 3 : 1;
      note(race, 'gadget', seat, kart.gadget);
    }
    if (kart.y > 2.4) continue;
    const at = wrap(track, kart.s);
    const step = kart.vs * DT + 1;
    track.boxes.forEach((s, row) => {
      const past = wrap(track, at - s);
      if (past > step) return;
      LANES.forEach((lane, i) => {
        const index = row * LANES.length + i;
        if (boxes[index] > time || Math.abs(kart.d - boxAcross(track, s, lane)) > 1.6) return;
        boxes[index] = time + BACK.box;
        note(race, 'box', seat, undefined, index);
        if (!kart.gadget && kart.opening === 0) kart.opening = OPENING;
      });
    });
    for (let i = 0; i < nuts.length; i++) {
      const { s, d } = track.nuts[i];
      if (nuts[i] > time || Math.abs(kart.d - d) > 1.5 || wrap(track, at - s) > step) continue;
      nuts[i] = time + BACK.nut;
      kart.nuts = Math.min(MOST_NUTS, kart.nuts + 1);
      note(race, 'nut', seat, undefined, i);
    }
  }
}

export function stepBodies(race: Race, track: Track): void {
  const { karts, bodies, foams } = race;
  let first = karts[0];
  for (const kart of karts) if (kart.s > first.s) first = kart;
  // One danger for each lap: it starts ahead of the first one, and everybody has to do with it.
  if (first.s > race.dangers * track.length + track.danger - 60 && race.dangers < race.laps) {
    const s = race.dangers * track.length + track.danger;
    race.dangers++;
    addBody(race, 'danger', { s, d: (roll(race.dice) - 0.5) * 8, vs: LEVELS[race.level].top * 0.62, vd: 3.4, y: 0, vy: 0 }, -1);
    note(race, 'danger', -1);
  }
  for (const body of bodies) move(track, body);
  for (const body of bodies) for (let seat = 0; seat < karts.length; seat++) touch(race, track, seat, body);
  let kept = 0;
  for (const body of bodies) if (body.age < BODIES[body.kind].life) bodies[kept++] = body;
  bodies.length = kept;

  kept = 0;
  for (const foam of foams) {
    foam.age += DT;
    for (let seat = 0; seat < karts.length; seat++) {
      const kart = karts[seat];
      if (kart.air || kart.safe > 0 || kart.ride > 0 || under(kart, 'nox') || (seat === foam.by && foam.age < 1.2)) continue;
      if (Math.abs(gapOf(track, kart.s, foam.s)) > FOAM.long || Math.abs(kart.d - foam.d) > FOAM.half) continue;
      if (kart.slip === 0) {
        note(race, 'foam', seat);
        kart.slide = kart.charge = 0;
        kart.vs *= 0.86;
      }
      kart.slip = 0.7;
    }
    if (foam.age < FOAM.life) foams[kept++] = foam;
  }
  foams.length = kept;
}

/** Sent down the road: a tyre and the danger roll on, a mattress comes to rest. */
function move(track: Track, body: Body): void {
  body.age += DT;
  const at = wrap(track, body.s);
  const bend = read(track.bend, at);
  if (body.kind === 'matelas') body.vs -= body.vs * Math.min(1, 2.5 * DT);
  else if (body.kind === 'pneu') body.vd += (bend * body.vs * body.vs * 0.82) * DT; // it follows the road, not well
  else body.vd += (bend * body.vs * body.vs) * DT;
  const before = groundAt(track, body.s, body.d);
  const ahead = (body.vs / Math.max(0.3, 1 - bend * body.d)) * DT;
  const drift = bend * ahead;
  const { vs, vd } = body;
  body.vs = vs + vd * drift;
  body.vd = vd - vs * drift;
  body.s += ahead;
  body.d += body.vd * DT;
  const road = groundAt(track, body.s, body.d);
  body.vy -= GRAVITY * DT;
  body.y += before - road + body.vy * DT;
  if (body.y <= 0) {
    body.y = 0;
    body.vy = body.vy < -5 ? -body.vy * 0.45 : 0;
  }
  const side = sign(body.d);
  const edge = Math.min(sideAt(track, body.s, side), read(track.half, body.s));
  if (Math.abs(body.d) > edge) {
    body.d = side * edge;
    if (body.vd * side > 0) body.vd = -side * Math.max(2.5, Math.abs(body.vd) * BODIES[body.kind].bounce);
  }
}

function touch(race: Race, track: Track, seat: number, body: Body): void {
  const kart = race.karts[seat];
  if (body.age > 1e8 || (seat === body.by && body.age < 0.7) || Math.abs(kart.y - body.y) > 1.3 || under(kart, 'nox')) return;
  const { radius, life } = BODIES[body.kind];
  const along = gapOf(track, kart.s, body.s);
  const across = kart.d - body.d;
  if (Math.abs(along) > 4 || length(along, across) > radius + 1.05) return;
  if (body.kind === 'matelas') {
    if (kart.air || kart.ride > 0) return;
    if (kart.shield > 0) {
      hit(race, seat, 'matelas');
      return;
    }
    // Thrown up: slower, but a figure in the air pays the way back.
    kart.air = true;
    kart.vy = Math.max(kart.vy, 0) + 11;
    kart.vs *= 0.8;
    kart.slide = kart.charge = 0;
    kart.trick = kart.turned = 0;
    kart.spent = true;
    note(race, 'spring', seat);
    body.age = Math.max(body.age, life - 1.2); // it has served
    return;
  }
  const parried = kart.shield > 0;
  hit(race, seat, body.kind);
  if (body.kind === 'pneu') {
    if (parried && body.by >= 0) {
      // Sent back to where it came from.
      body.by = seat;
      body.age = 0.1;
      body.vs = -Math.abs(body.vs) * 0.5;
    } else body.age = 1e9;
    return;
  }
  const side = sign(across) || 1;
  kart.vd += side * 4;
  body.vd -= side * 1.5;
  kart.d = clamp(kart.d + side * 0.4, -20, 20);
}
