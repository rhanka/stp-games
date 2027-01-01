/**
 * Three thumbs of flesh, for the balance of the races: they see late, tremble, go too far, and pass through the real wheel, the real help and the real rules.
 * They are not players: they tell one state of the game from another. Two corrections were made to them on 24 December 2026, for they never earned a boost. The good one
 * holds a slide until its first sparks nine times in ten, the middle one half of the time; and with the help, in a slide, the thumb answers what it sees of the bend.
 */
import { assist } from './assist';
import { trackOf } from './circuits';
import { createWheel } from './controls';
import { clamp, sign } from './maths';
import { isReady, nextOf } from './powers';
import { createRace, step } from './rules';
import { SPRINT, SPRINT_GRID, SPRINT_SEAT } from './sprint';
import { type Command, type Level, LEVELS, TURN } from './state';
import { LANES } from './things';
import { type CircuitId, read, wrap } from './track';

const DT = 1 / 60;
/**
 * late: seconds before the eye tells the hand; shake: CSS pixels; gain: how much too hard it pulls; over: how soon it settles; slides: share of the good bends where it slides;
 * keeps: share of these slides held until the sparks; start: share of the starts on time; aims: share of the time when it goes for boxes and pads; waits: seconds with a gadget in hand.
 */
export const HANDS = {
  weak: { late: 0.25, shake: 5, gain: 1.6, over: 0.45, slides: 0, keeps: 0, start: 0.2, aims: 0.3, waits: 4 },
  middle: { late: 0.2, shake: 3.5, gain: 1.3, over: 0.6, slides: 0.5, keeps: 0.5, start: 0.5, aims: 0.65, waits: 2.5 },
  good: { late: 0.15, shake: 2, gain: 1.1, over: 0.8, slides: 0.85, keeps: 0.9, start: 0.8, aims: 0.95, waits: 1.2 },
} as const;
export type Hand = keyof typeof HANDS;

const FIELD = [['comete', 'suie'], ['frelon', 'moka'], ['bulldog', 'bison'], ['comete', 'remi'], ['frelon', 'vesper'], ['lame', 'nox'], ['bulldog', 'croc']] as const;
const SEAT = 5;
/** CSS pixels of a logical unit on a phone of 360, and where the thumb comes down. */
const [PX, X, Y] = [360 / 336, 90, 380];

export function sprintRace(seed: number) {
  const { circuit, vitesse: level, tours } = SPRINT;
  const track = { ...trackOf(circuit), boxes: [] };
  const race = createRace({ circuit, level, laps: Number(tours), seed, karts: SPRINT_GRID }, track, true);
  return { race, track };
}

export interface Told {
  /** From 1 to 7, seconds, and seconds after the first of the others: below 0 for who won. */
  readonly place: number; readonly time: number; readonly gap: number;
  /** Shares of the race with nobody within 60 metres, and with nobody within 60 metres ahead for who is not the first. */
  readonly alone: number; readonly behind: number;
  readonly slides: number; readonly stages: number; readonly walls: number;
}

/** A race of three laps on a phone held upright, driven with one thumb and the button of the slide. */
export function raceOfHand(who: Hand, circuit: CircuitId, level: Level, seed: number, helped = level !== 'fou', duel?: ReturnType<typeof sprintRace>) {
  const hand = HANDS[who];
  const track = duel?.track ?? trackOf(circuit);
  const race = duel?.race ?? createRace({ circuit, level, seed, karts: FIELD.map(([kart, pilot]) => ({ kart, pilot })) });
  const seat = duel ? SPRINT_SEAT : SEAT;
  const me = race.karts[seat];
  let dice = seed * 7919;
  const random = () => (dice = (dice * 48271) % 2147483647) / 2147483647;
  const gauss = () => Math.sqrt(-2 * Math.log(random() + 1e-9)) * Math.cos(6.283 * random());
  const wheel = createWheel();
  wheel.fit(PX, 360);
  const travel = wheel.travel * PX;
  const past: { s: number; d: number; vs: number; vd: number; slide: number; charge: number }[] = [];
  let [pos, speed, noise, lane, laneAt, gadgetAt, aimAt] = [0, 0, 0, 0, 0, 0, 0];
  let [aims, keeps, presses] = [false, false, false];
  /** The side of the slide that it wants, 9 for a bend without one or a slide that is over, 0 on a straight road. */
  let wish = 0;
  const onTime = random() < hand.start;
  const told = { steps: 0, alone: 0, behind: 0, slides: 0, stages: 0, walls: 0 };
  const commands: (Command | null)[] = race.karts.map(() => null);
  wheel.input({ type: 'pointer', phase: 'down', x: X, y: Y, finger: 0 });

  while (me.finish === null && race.time < 420) {
    past.push({ s: me.s, d: me.d, vs: me.vs, vd: me.vd, slide: me.slide, charge: me.charge });
    if (past.length > 61) past.shift();
    const seen = past[Math.max(0, past.length - 1 - Math.round(hand.late * 60))];
    const v = Math.max(12, seen.vs);
    const at = wrap(track, seen.s + seen.vs * hand.late);
    const d = seen.d + seen.vd * hand.late * 0.8;
    const bend = (seconds: number) => read(track.bend, at + v * seconds);
    const near = (bend(0.12) + bend(0.24) + bend(0.36)) / 3;
    const next = (bend(0.55) + bend(0.85) + bend(1.15)) / 3;
    const half = read(track.half, at) - 1.5;

    // Where it wants to be: the inside of the next bend, a box or a pad.
    if (race.time > laneAt) [laneAt, lane] = [race.time + 1 + 2 * random(), (random() - 0.5) * 1.2];
    if (race.time > aimAt) [aimAt, aims] = [race.time + 2, random() < hand.aims];
    const line = Math.abs(next) > 1 / 130 ? sign(next) * half * 0.45 + lane : lane * half;
    let goal = line;
    if (aims) {
      if (duel) {
        const nut = track.nuts.find(nut => wrap(track, nut.s - at) < 42 && Math.abs(nut.d - d) < 3);
        if (nut) goal = nut.d;
      }
      if (me.gadget === null && me.opening === 0 && track.boxes.some((s) => wrap(track, s - at) < 60)) {
        goal = LANES.map((one) => one * (half - 0.3)).reduce((best, one) => (Math.abs(one - line) < Math.abs(best - line) ? one : best));
      }
      for (const pad of track.pads) if (wrap(track, pad.s - at) < 55 && Math.abs(pad.d - d) < 5) goal = pad.d;
    }
    const way = seen.vd / v;
    const curve = near + ((clamp((goal - d) / (v * 1.2), -0.2, 0.2) - way) * 2) / v;

    // Whether it slides in this bend: decided once.
    if (wish === 0 && Math.abs(near) > 1 / 65 && near * next > 0 && Math.abs(next) > 1 / 100 && d * sign(near) < half * 0.5) [wish, keeps] = [random() < hand.slides ? sign(near) : 9, random() < hand.keeps];
    const waits = keeps && Math.abs(wish) === 1 && seen.slide === wish && seen.charge < 0.6 && d * wish < half * 0.95;
    if (!waits) {
      if (Math.abs(near) < 1 / 160) wish = 0;
      else if (Math.abs(wish) === 1 && (near * wish < 1 / 95 || d * wish > half * 0.75 || curve * wish < 1 / 130)) wish = 9;
    }
    const wants = Math.abs(wish) === 1;

    // How far to pull for that curve, then a thumb that goes there, too far and trembling.
    let pull: number;
    if (wants && seen.slide !== 0) pull = helped ? seen.slide * clamp(((curve - near) * seen.slide) / 0.0225, -1, 1) : seen.slide * clamp((2 * (curve * seen.slide - TURN.slideFrom)) / (TURN.slideTo - TURN.slideFrom) - 1, -1, 1);
    else {
      const asked = (curve - LEVELS[level].hold * near) / TURN.wheels;
      pull = clamp(sign(asked) * ((Math.sqrt(0.1225 + 2.6 * Math.abs(asked)) - 0.35) / 1.3) * hand.gain, -1, 1);
    }
    const feel = pull && Math.sign(pull) * Math.min(1, 0.08 + (0.92 * (Math.sqrt(0.36 + 1.6 * Math.abs(pull)) - 0.6)) / 0.8);
    noise += (-noise * 5 + (gauss() * hand.shake * 3.2) / Math.sqrt(DT)) * DT;
    const anchor = wheel.ring!.x * PX;
    speed += ((feel * travel + anchor - (X * PX + pos)) * 196 - speed * 28 * hand.over) * DT;
    pos += speed * DT;
    wheel.input({ type: 'pointer', phase: 'move', x: X + (pos + noise) / PX, y: Y + noise * 0.3, finger: 0 });
    if (wants !== presses) {
      presses = wants;
      wheel.input({ type: 'pointer', phase: presses ? 'down' : 'up', x: wheel.buttons.slide.x, y: wheel.buttons.slide.y, finger: 1 });
    }
    const command = { ...wheel.step(me.slide) };
    if (race.time < 0) command.held = -race.time < (onTime ? 0.45 : 1.4);
    else if (me.gadget === null && !isReady(me)) gadgetAt = race.time + hand.waits * (0.5 + random());
    else if (race.time > gadgetAt) {
      const gaps = race.karts.filter((kart) => kart !== me).map((kart) => ({ gap: kart.s - me.s, beside: Math.abs(kart.d - me.d) < 2 }));
      const ahead = Math.min(1e9, ...gaps.filter(({ gap, beside }) => gap > 0 && beside).map(({ gap }) => gap));
      const good = me.gadget === null || (me.gadget === 'pneu' ? ahead < 45 : me.gadget === 'gant' ? ahead < 11
        : me.gadget === 'matelas' || me.gadget === 'mousse' ? gaps.some(({ gap }) => gap < 0 && gap > -30) : me.gadget !== 'canette' || (me.boost === 0 && me.slide === 0));
      if (good && (me.gadget !== null || me.pilot === 'nox' || nextOf(race, seat, 40) >= 0)) [command.use, gadgetAt] = [true, race.time + 1];
    }
    if (helped) assist(command, me, track);
    commands[seat] = command;
    step(race, commands, track);
    if (race.time < 0) continue;
    told.steps++;
    const gaps = race.karts.filter((kart) => kart !== me).map((kart) => kart.s - me.s);
    if (gaps.every((gap) => Math.abs(gap) > 60)) told.alone++;
    if (me.rank > 0 && gaps.every((gap) => gap <= 0 || gap > 60)) told.behind++;
    for (const { kart, type } of race.events) if (kart === seat) {
      if (type === 'slide') told.slides++;
      if (type === 'stage') told.stages++;
      if (type === 'wall') told.walls++;
    }
  }
  const [place, time] = [me.rank + 1, me.finish ?? 420];
  commands[seat] = null;
  while (race.karts.every((kart) => kart === me || kart.finish === null) && race.time < 460) step(race, commands, track);
  const first = Math.min(...race.karts.filter((kart) => kart !== me).map((kart) => kart.finish ?? 460));
  return { place, time, gap: time - first, alone: told.alone / told.steps, behind: told.behind / told.steps,
    slides: told.slides, stages: told.stages, walls: told.walls, pairs: (race.socks?.[seat].unique ?? 0) >> 1, rivalTime: first };
}
