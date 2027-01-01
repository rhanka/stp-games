import { describe, expect, it } from 'vitest';
import { CORNE_BLEUE, MARKS } from './corneBleue';
import { FIRST, LEVELS } from './levels';
import { PACE, paceOf } from './minds';
import { type Cmd, createRace, idle, type Race, type Rider, RULES, stand, step, tumble } from './race';
import { buildTrack, crossAt, newCross, nextWay } from './ribbon';
import { RIDER_IDS, RIDERS, TEMPERS, weightOf } from './riders';
import { judge } from './tricks';

const track = buildTrack(CORNE_BLEUE);
const [TOP, TUBE, PIPE] = [0, 1, 2];
const robots = [null, null, null, null, null];
const alone = (id: Rider['id'] = 'sacha') => {
  const race = createRace(track, [id], 1);
  race.time = 1;
  return race;
};
const put = (race: Race, place: Partial<Rider>) => { Object.assign(race.riders[0], place); stand(race, 0, {}); };
const ride = (race: Race, seconds: number, cmd: Partial<Cmd> | ((me: Rider) => Partial<Cmd>) = {}, until: (me: Rider) => boolean = () => false) => {
  const events: string[] = [];
  for (let i = 0; i < seconds * 60 && !until(race.riders[0]); i++) {
    step(race, [{ ...idle(), ...(typeof cmd === 'function' ? cmd(race.riders[0]) : cmd) }]);
    events.push(...race.events.map(({ id }) => id));
  }
  return events;
};

describe('the same race for everybody', () => {
  it('gives the same race bit for bit for a seed, and another one for another seed', () => {
    const run = (seed: number) => {
      const race = createRace(track, [...RIDER_IDS], seed, LEVELS.vif);
      for (let i = 0; i < 60 * 40; i++) step(race, robots);
      return JSON.stringify(race.riders);
    };
    expect(run(7)).toBe(run(7));
    expect(run(7)).not.toBe(run(8));
  });

  it('gives five different places in the order of the times, however close the finish', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const race = createRace(track, [...RIDER_IDS], seed);
      for (let i = 0; i < 9000 && race.riders.some((r) => r.finish === null); i++) step(race, robots);
      const home = [...race.riders].sort((a, b) => a.finish! - b.finish!);
      expect(home.map((r) => r.rank)).toEqual([0, 1, 2, 3, 4]);
    }
  });

  it('brings all five down in about a minute, close to one another, in many races', () => {
    const times: number[] = [], gaps: number[] = [];
    let [passes, falls] = [0, 0];
    for (let seed = 1; seed <= 16; seed++) {
      const race = createRace(track, [...RIDER_IDS], seed);
      for (let i = 0; i < 60 * 110 && race.riders.some((r) => r.finish === null); i++) {
        step(race, robots);
        passes += race.events.filter(({ id }) => id === 'pass').length;
      }
      const at = race.riders.map((r) => r.finish ?? Infinity).sort((a, b) => a - b);
      times.push(...at);
      gaps.push(at[1] - at[0]);
      falls += race.riders.reduce((n, r) => n + r.falls + r.rescues, 0);
    }
    expect(Math.min(...times)).toBeGreaterThan(52);
    expect(Math.max(...times)).toBeLessThan(80);
    expect(gaps.sort((a, b) => a - b)[8]).toBeLessThan(3);
    expect(passes / 16).toBeGreaterThan(10);
    expect(falls / 16 / 5).toBeLessThan(1);
  });
});

describe('the snow', () => {
  it('pays legs that open on a curve, and not on a flat floor', () => {
    const gain = (a: number, va: number) => {
      const climbs = [true, false].map((pushes) => {
        const race = alone();
        put(race, { way: PIPE, s: 760, a, vs: 20, va, crouch: 1, wasLow: true });
        ride(race, 0.15, { low: !pushes });
        return race.riders[0].va;
      });
      return climbs[0] - climbs[1];
    };
    expect(gain(7, 9)).toBeGreaterThan(0.25);
    expect(gain(0, 0)).toBeLessThan(0.05);
  });

  it('ends a slow climb of the wall in a small hop, and a fast one high over the lip', () => {
    for (const side of [-1, 1]) {
      const fly = (va: number) => {
        const race = alone(), lip = crossAt(track.ways[PIPE], 760, 99 * side, newCross()).lip;
        put(race, { way: PIPE, s: 760, a: side * (lip - 0.05), vs: 20, va: side * va });
        ride(race, 0.1);
        expect(race.riders[0].air, `${va}`).toBe(true);
        ride(race, 4, {}, (me) => !me.air);
        expect(race.riders[0]).toMatchObject({ falls: 0, rescues: 0 });
        return race.riders[0].highest;
      };
      const [slow, fast] = [fly(1.3), fly(9)];
      expect(slow).toBeGreaterThan(0.4);
      expect(slow).toBeLessThan(1.6);
      expect(fast).toBeGreaterThan(2.5);
    }
  });

  it.each([['glacier', TOP, MARKS.leap], ['village', 3, MARKS.last]])('carries anybody over the %s, from 86 to 180 km/h, without a rescue', (_, way, leap) => {
    for (const id of RIDER_IDS) for (const kmh of [86, 130, 180]) for (const a of [-7, 0, 7]) {
      const race = alone(id);
      put(race, { way, s: leap - 90, a, vs: kmh / 3.6 });
      ride(race, 15, { low: true }, (me) => me.s > leap + 130);
      expect(race.riders[0], `${id} ${kmh} ${a}`).toMatchObject({ clears: 1, rescues: 0 });
    }
  });

  it('puts back on the run who falls into the void, and counts it apart from a fall', () => {
    const race = alone();
    put(race, { s: MARKS.leap + 3, a: 0, vs: 9 });
    ride(race, 8, {}, (me) => me.rescues > 0 && me.rescue <= 0);
    expect(race.riders[0]).toMatchObject({ rescues: 1, falls: 0, clears: 0, air: false });
    expect(race.riders[0].s).toBeGreaterThan(MARKS.leap + 74);
  });
});

describe('the fork', () => {
  it('has the U straight ahead and the tunnel on the left', () => {
    for (const a of [-5, 0, 6, 12]) expect(nextWay(track, track.ways[TOP], MARKS.fork, a).way, `${a}`).toBe(PIPE);
    expect(nextWay(track, track.ways[TOP], MARKS.fork, -9).way).toBe(TUBE);
  });

  it('closes the tunnel in the very first race: everybody rides the U, whoever wants the left', () => {
    const race = createRace(track, [...RIDER_IDS], 3, FIRST), been = new Set<number>();
    for (let i = 0; i < 60 * 60 && race.riders.some((r) => r.s < MARKS.meet); i++) {
      step(race, [{ ...idle(), low: true, steer: -0.6 }, null, null, null, null]);
      for (const r of race.riders) been.add(r.way);
    }
    expect([...been].sort()).toEqual([TOP, PIPE, 3]);
  });
});

describe('figures and horns', () => {
  const leap = (cmd: (me: Rider) => Partial<Cmd>, before: Partial<Rider> = {}) => {
    const race = alone();
    put(race, { s: MARKS.leap - 6, a: 0, vs: 30, crouch: 1, ...before });
    ride(race, 1, { low: true }, (me) => me.air);
    const events = ride(race, 8, cmd, (me) => !me.air);
    return { me: race.riders[0], events };
  };

  it('starts with one blast lit, and asks for a new gesture for each', () => {
    const race = alone();
    put(race, { s: 200, vs: 25 });
    expect(race.riders[0].gauge).toBe(RULES.start);
    const held = ride(race, 6, { turbo: true });
    expect(held.filter((id) => id === 'turbo')).toHaveLength(1);
    put(race, { gauge: 0.9, boost: 0 });
    expect(ride(race, 1, { turbo: true })).not.toContain('turbo');
    ride(race, 0.1);
    expect(ride(race, 0.1, { turbo: true })).toContain('turbo');
  });

  it('gives a little to the first turn that lands, and more to a bigger one', () => {
    const one = leap((me) => ({ spin: Math.abs(me.spin) < 4.6 ? 1 : 0 }), { gauge: 0 });
    expect(one.me.last?.trick).toMatchObject({ spin: 360, flips: 0 });
    expect(one.me.gauge).toBeGreaterThanOrEqual(RULES.least);
    expect(one.events).toContain('boost');
    const flip = leap((me) => ({ flip: Math.abs(me.flip) < 4.6 ? 1 : 0 }), { gauge: 0 });
    expect(flip.me.last?.trick).toMatchObject({ flips: 1, front: false });
    expect(flip.me.gauge).toBeGreaterThan(one.me.gauge);
  });

  it('finishes a figure that is let go, and throws down one held to the snow in a bad place', () => {
    const results = [0.4, 0.8, 1.2, 1.6].map((seconds) => leap((me) => ({ flip: me.airTime < seconds ? -1 : 0 })).me);
    for (const me of results) expect(me.falls).toBe(0);
    const held = [1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7].map((rate) => leap(() => ({ flip: rate / 1.7 })).me.falls);
    expect(Math.max(...held)).toBe(1);
  });

  it('brings the board round for a beginner whose thumb slides until the snow', () => {
    const falls = (options: typeof FIRST) => Array.from({ length: 16 }, (_, i) => 0.25 + i / 20).filter((spin) => {
      const race = createRace(track, ['sacha'], 1, options);
      race.time = 1;
      put(race, { s: 352, vs: 27 });
      ride(race, 7, (me) => (me.air ? { spin } : { low: me.s < MARKS.leap - 3 }), (me) => me.airTime > 0.8 && !me.air);
      return race.riders[0].falls > 0;
    }).length;
    expect(falls(LEVELS.tranquille)).toBe(0);
    expect(falls(FIRST)).toBe(0);
    expect(falls(LEVELS.vif)).toBeGreaterThan(0);
  });

  it('signs only with full horns and a board held for a while, and spends them even in a fall', () => {
    expect(leap((me) => ({ grab: me.airTime < 0.35 }), { gauge: 1 }).me.last?.trick.signature).toBe(false);
    expect(leap(() => ({ grab: true }), { gauge: 0.9 }).me.last?.trick.signature).toBe(false);
    const signed = leap(() => ({ grab: true }), { gauge: 1 }).me;
    expect(signed.last?.trick.signature).toBe(true);
    expect(signed.gauge).toBe(0);
    const race = alone();
    put(race, { gauge: 1, signed: true });
    tumble(race, 0);
    expect(race.riders[0].gauge).toBe(0);
  });

  it('pays the same figure less each time', () => {
    const trick = { spin: 360, flips: 0, front: false, grab: 0, signature: false };
    const first = judge(trick, {}, [], 1)!, second = judge(trick, first.used, first.keys, first.chain)!;
    expect([first.award.points, second.award.points]).toEqual([450, 273]);
    expect(second.award.again).toBe(true);
    expect(judge({ ...trick, spin: 0 }, {}, [], 1)).toBeNull();
  });
});

describe('the others', () => {
  it('keeps every rider within a tenth of the middle, and the shoulder within half as much again', () => {
    for (const { top, turn, air, trick } of Object.values(RIDERS)) for (const share of [top, turn, air, trick]) expect(Math.abs(share - 1)).toBeLessThanOrEqual(0.1);
    const weights = RIDER_IDS.map(weightOf);
    expect(Math.max(...weights) / Math.min(...weights)).toBeLessThan(1.5);
  });

  it('gives each one a head of their own, the same in every race', () => {
    const heads = Object.values(TEMPERS).map((temper) => JSON.stringify(temper));
    expect(new Set(heads).size).toBe(heads.length);
    const tunnels = (id: Rider['id']) => Array.from({ length: 60 }, (_, seed) => createRace(track, [id], seed).minds[0].tunnel).filter(Boolean).length;
    expect(tunnels('tonnerre')).toBeGreaterThan(tunnels('plume') * 2);
  });

  it('never helps a rival by more than what is written', () => {
    for (const level of Object.values(LEVELS)) {
      const race = createRace(track, [...RIDER_IDS], 5, level);
      for (const gap of [-900, -60, 0, 60, 900]) {
        race.riders[1].s = race.riders[0].s + gap;
        const [pace, own] = [paceOf(race, 1, 0), paceOf(race, 1, -1)];
        expect(pace).toBeLessThanOrEqual(Math.min(PACE.most, own + PACE.behind + 1e-9));
        expect(pace).toBeGreaterThanOrEqual(PACE.least);
      }
    }
  });

  it('gives the shoulder to who leans in, and lets the other pay it back', () => {
    const race = createRace(track, ['sacha', 'tuba'], 1);
    race.time = 1;
    Object.assign(race.riders[0], { s: 150, a: -0.5, vs: 25, edge: 0.9 });
    Object.assign(race.riders[1], { s: 150, a: 0.5, vs: 25 });
    step(race, [{ ...idle(), steer: 1 }, idle()]);
    expect(race.riders[1]).toMatchObject({ rival: 0 });
    expect(race.riders[1].grudge).toBeGreaterThan(0);
    expect(race.riders[0].bumps).toBe(1);
  });
});
