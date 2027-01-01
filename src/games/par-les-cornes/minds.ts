/** The heads of the computer: what each rider wants, and how much the pace of a rival may follow the person. */
import type { Cmd, Race } from './race';
import { clamp, liftAt, newLift, read } from './ribbon';
import { type RiderId, TEMPERS } from './riders';

export interface Mind {
  dice: number;
  readonly skill: number;
  lane: number; until: number; side: number;
  /** Drawn for the next place: the fork, a lip, a wall, the end of a figure. */
  taste: number;
  /** Seconds after which a figure is let go, and what this flight holds: nothing yet, a flip, a turn, a grab, nothing at all. */
  slip: number; plan: 0 | 1 | 2 | 3 | 4;
  /** Takes the tunnel in this race. */
  readonly tunnel: boolean;
  /** Keeps full horns for the next great leap. */
  show: boolean;
}

const roll = (m: { dice: number }) => {
  m.dice = (Math.imul(m.dice ^ (m.dice >>> 15), 0x2c1b3c6d) + 0x9e3779b9) | 0;
  return ((m.dice ^ (m.dice >>> 13)) >>> 0) / 4294967296;
};

export function createMinds(ids: readonly RiderId[], seed: number, skill: number): Mind[] {
  return ids.map((id, i) => {
    const m = { dice: seed * 7919 + i * 104729 + 17 }, temper = TEMPERS[id];
    for (let k = 0; k < 6; k++) roll(m);
    return {
      skill: clamp(skill + temper.nerve + (roll(m) - 0.5) * 0.16, 0.05, 1), lane: (roll(m) - 0.5) * 2 * temper.wander, until: 0, side: roll(m) < 0.5 ? -1 : 1,
      taste: roll(m), slip: 0, plan: 0, tunnel: roll(m) < temper.tunnel, show: roll(m) < temper.show, dice: m.dice,
    };
  });
}

/**
 * The one thing that a rival has and a person has not: a share of the wind and of the friction. It tells the skill of the level, then the help:
 * up to 5 hundredths more when the rival is behind the person, as many less when it is ahead, and `Help.wait` less again, little by little, when it
 * is more than `Help.near` metres ahead. All together it stays between `least` and `most`. Nobody is ever moved, and a rival that was passed is
 * never given more than that.
 */
export const PACE = { from: 0.965, skill: 0.07, behind: 0.05, ahead: 0.05, least: 0.84, most: 1.08 } as const;
export function paceOf({ riders, minds, help }: Race, seat: number, person: number): number {
  const own = PACE.from + PACE.skill * minds[seat].skill;
  if (person < 0) return own;
  const gap = riders[seat].s - riders[person].s;
  return clamp(own - clamp(gap * 0.0009, -PACE.behind, PACE.ahead) - clamp((gap - help.near) * 0.0012, 0, help.wait), PACE.least, PACE.most);
}

const L = newLift();
const CMD: Cmd = { steer: 0, low: false, spin: 0, flip: 0, grab: false, turbo: false };
/** The thumbs of the computer: the same six wishes as a person, a little late or a little early. */
export function think(race: Race, seat: number): Cmd {
  const r = race.riders[seat], m = race.minds[seat], way = race.track.ways[r.way], { skill } = m, temper = TEMPERS[r.id];
  CMD.steer = CMD.spin = CMD.flip = 0;
  CMD.low = CMD.grab = CMD.turbo = false;
  if (r.finish !== null) { CMD.steer = clamp(-r.a * 0.1 - r.va * 0.1, -1, 1); return CMD; }
  if (race.time > m.until) { m.until = race.time + 1 + 2.2 * roll(m); m.lane = (roll(m) - 0.5) * 2.4 * (0.3 + 0.7 * temper.wander); }
  const at = r.s - way.from, half = read(way.flat, at), steep = read(r.a < 0 ? way.left.angle : way.right.angle, at);
  if (r.air) {
    if (!m.plan && r.airTime > 0.12) {
      const time = r.hang - 0.25, brave = 0.35 + 0.65 * skill;
      const signs = m.show && r.gauge >= 0.99 && time > 1.1;
      if (signs) m.plan = 3;
      else if (time < 0.7) m.plan = 4;
      else if (roll(m) < temper.grabs) m.plan = 3;
      else m.plan = roll(m) < temper.flips * 1.5 * brave && time > 1 ? 1 : 2;
      m.side = roll(m) < 0.5 ? -1 : 1;
      m.taste = roll(m);
      m.slip = time * (0.25 + 0.2 * temper.bold + 0.6 * brave * roll(m)) + 0.2;
      m.show = signs || roll(m) < temper.show;
    }
    const late = (m.taste * 7) % 1 > 0.62 - 0.2 * temper.bold + 0.45 * skill;
    const going = r.hang > (late ? 0.06 : 0.55) && r.airTime < m.slip + 0.3;
    if (m.plan === 1 && going) CMD.flip = m.side;
    if (m.plan === 2 && going) CMD.spin = m.side;
    if (m.plan === 3) CMD.grab = r.hang > 0.3;
    if ((m.plan === 1 || m.plan === 2) && !going) CMD.grab = r.hang > 0.5 && skill > 0.5;
    return CMD;
  }
  const speed = Math.max(10, r.vs);
  let goal = m.lane * half * 0.8;
  const kick = way.kicks.find((k) => k.s > r.s && k.s - r.s < 95);
  if (kick) goal = clamp(goal, kick.a0 + 2.2, kick.a1 - 2.2);
  if (r.way === 0 && way.to - r.s < 130 && !race.shut) goal = m.tunnel ? -9.6 : 3 + m.lane * 3;
  for (const o of race.riders) {
    const far = o.s - r.s;
    if (o === r || o.way !== r.way || o.air) continue;
    // Somebody in the way: around them. Somebody beside: lean on them, for who likes that.
    if (far > 1 && far < 9 && Math.abs(o.a - goal) < 1.5) goal = o.a + (o.a > goal ? -2.2 : 2.2);
    else if (Math.abs(far) < 1.6 && Math.abs(o.a - r.a) < 3 && m.taste < temper.shove && !kick) goal = o.a;
  }
  const heading = Math.atan2(r.va, speed);
  if (steep > 1.2 && steep < 3) {
    // From wall to wall: towards the side it goes to, then the wall does the rest.
    const side = Math.sign(r.va) || m.side, flat = Math.abs(r.a) < half + 3;
    CMD.steer = flat && Math.abs(heading) < 0.42 + 0.16 * skill ? side * (0.7 + 0.3 * skill) : 0;
    const climbing = r.va * r.a > 0;
    CMD.low = !(climbing && Math.abs(r.a) > half + 2 + 4 * (1 - skill) * m.taste);
  } else if (steep >= 3) {
    // Around the tunnel and around again, always towards the same side; who does not dare keeps to the floor.
    const turns = m.taste > 0.45 - 0.3 * skill;
    CMD.steer = turns ? (Math.abs(heading) < 0.62 ? m.side : 0) : clamp((-r.a / speed - heading) * 3, -1, 1);
    CMD.low = !(turns && r.va * r.a > 0 && Math.abs(r.a) > 3);
  } else {
    const wanted = clamp((goal - r.a) / (speed * 0.9), -0.3, 0.3);
    CMD.steer = clamp((wanted - heading) * 3.2, -1, 1);
    CMD.low = true;
    const bumpy = way.bumps.some((b) => r.s > b.from - 4 && r.s < b.to);
    if (bumpy) CMD.low = !(liftAt(way, r.s, r.a, L).k > 0.02 && skill > 0.35);
    if (kick && kick.s - r.s < speed * (0.05 + 0.3 * (1 - skill) * (0.3 * m.taste + 0.7 * temper.late))) CMD.low = false;
  }
  // Full horns wait for the next great leap when there is one to come and a show to give.
  const waits = m.show && r.gauge > 0.6 && way.kicks.some((k) => k.big && k.s > r.s);
  if (r.gauge > temper.save && !waits && !kick && Math.abs(heading) < 0.2 && r.boost <= 0 && steep < 1.2) CMD.turbo = true;
  return CMD;
}
