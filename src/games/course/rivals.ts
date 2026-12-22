/** Drives the rivals, with the same controls as the player: they see the road, the lanterns, the trampolines and each other. */
import type { Controls, Race } from './rules';
import { ahead, clamp, type Track, wrap } from './track';

/** Angle from the heading to a point of the road `metres` further, `side` metres from its middle. Positive to the left. */
export function aim(track: Track, from: { x: number; z: number; heading: number; at: number }, metres: number, side: number): number {
  const i = ahead(track, from.at, metres);
  const x = track.x[i] + Math.cos(track.heading[i]) * side;
  const z = track.z[i] - Math.sin(track.heading[i]) * side;
  return wrap(Math.atan2(-(x - from.x), -(z - from.z)) - from.heading);
}

/** Writes in `out` what the kart asks for. Also drives the player after the arrival. */
export function decide(race: Race, index: number, out: Controls, dt: number): void {
  const { track, karts, lanterns, springs, random } = race;
  const kart = karts[index];
  const lap = track.length;
  /** Metres from the kart to something on the lap, from 0 to a full lap. */
  const reach = (at: number) => (((at - kart.progress) % lap) + lap) % lap;

  const bend = track.bend[ahead(track, kart.at, 8)];
  // The inside of the bend, around a lane of its own.
  let goal = kart.lane * track.half * 0.7 - clamp(bend * 25, -1, 1) * track.half * 0.25;

  if (!kart.bonus && kart.finish === null) {
    let least = Infinity;
    for (const lantern of lanterns) {
      const distance = reach(lantern.at);
      if (distance < 3 || distance > 26 || lantern.dark > distance / (kart.speed + 1)) continue;
      const aside = Math.abs(lantern.side - kart.side - kart.lane);
      if (aside >= least) continue;
      least = aside;
      goal = lantern.side;
    }
  }
  for (const other of karts) {
    if (other === kart) continue;
    const distance = other.progress - kart.progress;
    if (distance < 0.5 || distance > 5 || Math.abs(other.side - goal) > 1.6 || other.speed > kart.speed + 0.5) continue;
    goal = other.side + (other.side > 0 ? -2.2 : 2.2);
  }
  for (const spring of springs) {
    const distance = reach(spring.at * track.spacing);
    if (distance < 15 && Math.abs(spring.side - goal) < 1.9) goal = spring.side + (spring.side > 0 ? -2.6 : 2.6);
  }
  const room = track.half - 1.1;
  // After the arrival, along the side of the road: the others still race.
  if (kart.finish !== null) goal = kart.lane > 0 ? room : -room;
  goal = clamp(goal, -room, room);

  out.steer = clamp(-aim(track, kart, 4.5 + kart.speed * 0.42, goal) * 2.8, -1, 1);
  const here = track.bend[ahead(track, kart.at, 4)];
  // Only into the bend: a drift cannot turn the other way.
  const hand = kart.drift?.hand ?? Math.sign(out.steer);
  const roomy = kart.side * hand < track.half - 1.8;
  out.drift = race.level !== 'facile' && kart.finish === null && roomy && -here * hand > (kart.drift ? 1 / 40 : 1 / 26);
  out.brake = false;
  out.bonus = false;
  if (kart.bonus && kart.finish === null) {
    kart.patience -= dt;
    // Wind and kite serve on the way out of a bend; the others at any time.
    const calm = Math.abs(track.bend[ahead(track, kart.at, 16)]) < 1 / 35;
    if (kart.patience <= 0 && (calm || kart.bonus !== 'vent')) {
      out.bonus = true;
      kart.lane = random() * 1.6 - 0.8;
    }
  }
}
