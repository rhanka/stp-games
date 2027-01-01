/**
 * Thumbs of flesh for the balance of the races: they see late, tremble, go too far, forget to let go, and pass through the real hand and the real
 * rules. They are not players, and they are not the heads of the rivals: they tell one state of the game from another.
 */
import { createHand } from './hand';
import { type Cmd, createRace, idle, type Race, type RaceOptions, step } from './race';
import { buildTrack, clamp, read, type Track } from './ribbon';
import { CORNE_BLEUE } from './corneBleue';
import { RIDER_IDS, type RiderId } from './riders';

/**
 * late: seconds before the eye tells the thumb; shake: CSS pixels; gain: how much too hard it pulls; lets: share of the lips and of the walls where it
 * lets go in time; tries: share of the flights with a figure, and how many of them are flips; ends: share of the figures let go in time, the others
 * are held to the snow; wander: how far from the middle of the run it is content to ride; blasts: seconds it takes to notice a lit ring.
 */
export const HANDS = {
  weak: { late: 0.3, shake: 6, gain: 1.6, lets: 0.35, tries: 0.5, flips: 0.15, ends: 0.55, wander: 0.55, blasts: 7 },
  middle: { late: 0.22, shake: 4, gain: 1.3, lets: 0.6, tries: 0.8, flips: 0.35, ends: 0.75, wander: 0.4, blasts: 3.5 },
  good: { late: 0.16, shake: 2.5, gain: 1.1, lets: 0.85, tries: 0.95, flips: 0.5, ends: 0.9, wander: 0.25, blasts: 1.5 },
} as const;
export type Skill = keyof typeof HANDS;
/** What the thumb does at all: `steers` slides and lets go, nothing in the air and no blast. */
export type Style = 'nothing' | 'holds' | 'steers' | 'blasts' | 'figures' | 'all';

let built: Track | null = null;
export const track = () => (built ??= buildTrack(CORNE_BLEUE));

export interface Told { readonly place: number; readonly time: number; readonly falls: number; readonly rescues: number; readonly passes: number; readonly points: number; readonly blasts: number; readonly tunnel: boolean; readonly race: Race }

export function field(hero: RiderId, seed: number): RiderId[] {
  const others = RIDER_IDS.filter((id) => id !== hero), from = seed % 4;
  return [hero, ...others.slice(from), ...others.slice(0, from)];
}

/** A whole race of one thumb on a phone of 412 pixels. */
export function raceOfHand(who: Skill, style: Style, seed: number, options: RaceOptions, hero: RiderId = 'sacha', tunnel = false): Told {
  const like = HANDS[who], hand = createHand(), race = createRace(track(), field(hero, seed), seed, options), me = race.riders[0], cmd: Cmd = idle();
  let dice = seed * 7919 + 13;
  const random = () => (dice = (dice * 48271) % 2147483647) / 2147483647;
  const gauss = () => Math.sqrt(-2 * Math.log(random() + 1e-9)) * Math.cos(6.283 * random());
  const X = 206, Y = 640;
  let [x, y, noise, down, lane, laneAt, press, lit, blasts] = [X, Y, 0, false, 0, 0, 0, 0, 0];
  let flight = { asked: 0, plan: 0, side: 1, until: 0 }, lets = false, near = false, wasAir = false, flicking = 0, took = false;
  const past: { a: number; va: number; vs: number; s: number }[] = [];
  const send = (phase: 'down' | 'move' | 'up') => hand.input({ type: 'pointer', phase, x, y });
  const wants = style !== 'nothing', steers = wants && style !== 'holds', flies = style === 'figures' || style === 'all', fires = style === 'blasts' || style === 'all';
  for (let i = 0; i < 60 * 170 && me.finish === null; i++) {
    past.push({ a: me.a, va: me.va, vs: me.vs, s: me.s });
    if (past.length > 30) past.shift();
    const seen = past[Math.max(0, past.length - 1 - Math.round(like.late * 60))], way = race.track.ways[me.way], at = me.s - way.from, v = Math.max(10, seen.vs);
    noise += (-noise * 5 + (gauss() * like.shake * 3.2) * Math.sqrt(60)) / 60;
    let press0 = wants, aimX = X, aimY = Y;
    if (me.air !== wasAir) {
      wasAir = me.air; near = false;
      if (me.air) {
        const time = me.hang, tries = flies && time > 0.9 && random() < like.tries;
        const flip = random() < like.flips && time > 1.4;
        // A turn takes three quarters of a second: the thumb holds for what the flight seems to allow, and now and then to the end.
        flight = { asked: like.late, plan: !tries ? 0 : random() < 0.12 ? 3 : flip ? 1 : 2, side: random() < 0.5 ? -1 : 1, until: random() < like.ends ? time * (0.35 + 0.35 * random()) : time };
      }
    }
    if (me.air) {
      const busy = flight.plan > 0 && me.airTime > flight.asked && me.airTime < flight.until;
      if (flight.plan === 0) press0 = style === 'holds' || me.airTime > 0.3;
      if (busy && flight.plan === 1) aimY = Y + flight.side * 58;
      if (busy && flight.plan === 2) aimX = X + flight.side * 58;
      if (!busy && flight.plan && flight.plan < 3 && me.airTime > flight.asked && hand.thumb) { aimX = hand.thumb.ax; aimY = hand.thumb.ay; if (!flies) press0 = false; }
    } else if (steers) {
      const half = read(way.flat, at), steep = read(seen.a < 0 ? way.left.angle : way.right.angle, at);
      if (race.time > laneAt) { laneAt = race.time + 1.5 + 2 * random(); lane = (random() - 0.5) * 2 * like.wander; }
      const heading = Math.atan2(seen.va, v);
      let pull: number;
      if (steep > 1.2 && steep < 3) {
        const side = Math.sign(seen.va) || 1;
        pull = Math.abs(seen.a) < half + 3 && Math.abs(heading) < 0.5 ? side * 0.9 : 0;
        const climbs = seen.va * seen.a > 0 && Math.abs(seen.a) > half + 2.5;
        if (climbs && !near) { near = true; lets = random() < like.lets; }
        if (!climbs) near = false;
        if (climbs && lets) press0 = false;
      } else {
        let goal = lane * half;
        if (way.to - seen.s < 130 && me.way === 0) { if (tunnel) goal = -9.6; else goal = Math.max(goal, -2); }
        for (const o of race.riders) if (o !== me && !o.air && o.s - seen.s > 1 && o.s - seen.s < 12 && Math.abs(o.a - goal) < 1.5) goal = o.a + (o.a > goal ? -2.2 : 2.2);
        pull = clamp((clamp((goal - seen.a) / (v * 0.9), -0.3, 0.3) - heading) * 2.6, -1, 1);
        const kick = way.kicks.find((k) => k.s > me.s && k.s - me.s < v * 0.16);
        if (kick && !near) { near = true; lets = random() < like.lets; }
        if (!kick && near && !way.kicks.some((k) => k.s > me.s && k.s - me.s < v * 0.3)) near = false;
        if (kick && lets) press0 = false;
        // The bumps: lets go on some of their tops.
        const bump = way.bumps.find((b) => me.s > b.from && me.s < b.to);
        if (bump) { const u = ((me.s - bump.from) / bump.long) % 1; press0 = !(u > 0.72 && random() < like.lets + 0.2); }
      }
      aimX = X + clamp(pull * like.gain, -1, 1) * 62;
    }
    lit = me.gauge >= 1 / 3 && me.boost <= 0 && !me.air ? lit + 1 / 60 : 0;
    if (fires && lit > like.blasts * 0.5 && !flicking && !near && down) { flicking = 9; lit = 0; }
    if (flicking) { flicking--; y -= 7; x += (X - x) * 0.1; } else { x += (aimX + noise - x) * 0.35; y += (aimY + noise * 0.5 - y) * 0.35; }
    // The countdown: most let go at the word.
    if (race.time > 0.1 && race.time < 0.25 && steers && press === 0) { press = 1; lets = random() < like.lets; }
    if (press === 1 && race.time < 0.3 && lets) press0 = false;
    if (press0 !== down) { down = press0; if (down) { x = X; y = Y; flicking = 0; } send(down ? 'down' : 'up'); } else if (down) send('move');
    hand.read(me.air, cmd);
    step(race, [cmd, null, null, null, null]);
    for (const e of race.events) if (e.id === 'turbo' && e.seat === 0) blasts++;
    took ||= race.track.ways[me.way].spec.id === 'tube';
  }
  const time = me.finish ?? 170;
  return { place: 1 + race.riders.filter((o) => o !== me && o.finish !== null && o.finish < time).length, time, falls: me.falls, rescues: me.rescues, passes: me.passed, points: me.points, blasts, tunnel: took, race };
}
