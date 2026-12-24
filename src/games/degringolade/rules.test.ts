import { describe, expect, it } from 'vitest';
import { trackOf } from './circuits';
import './testCircuit';
import { createMind, paceOf, rivalOf, rivalPace, think } from './rivals';
import { createRace, isOver, step } from './rules';
import { CHARGE, type Command, COUNT, giveBoost, type Level, LEVELS, type Race, stageOf } from './state';
import { drawGadget, hit } from './things';

const track = trackOf('ville');
const FIELD = [['comete', 'suie'], ['lame', 'nox'], ['frelon', 'moka'], ['bulldog', 'bison'], ['comete', 'remi'], ['frelon', 'vesper'], ['bulldog', 'croc']] as const;
const raceOf = (seed: number, level: Level = 'normal', count = 7) => createRace({ circuit: 'ville', level, seed, karts: FIELD.slice(0, count).map(([kart, pilot]) => ({ kart, pilot })) });
const none = (): Command => ({ pull: 0, slide: false, use: false, held: false });

/** Alone on the first straight, with this command, for some seconds after the start. */
function alone(seconds: number, command: (race: Race) => Command, level: Level = 'normal'): Race {
  const race = raceOf(1, level, 1);
  while (race.time < seconds) step(race, [command(race)]);
  return race;
}

/** A person who drives as well as this, in the last place of the grid. */
function playOut(seed: number, level: Level, skill: number) {
  const race = raceOf(seed, level);
  const seat = 6;
  race.minds[seat] = { ...createMind(seed * 77, 0.5), skill };
  const told: Record<string, number> = {};
  while (race.karts[seat].finish === null && race.time < 300) {
    const command = { ...think(race, track, seat) };
    step(race, race.karts.map((_, i) => (i === seat ? command : null)));
    for (const { kart, type } of race.events) if (kart === seat) told[type] = (told[type] ?? 0) + 1;
  }
  return { race, me: race.karts[seat], told };
}

describe('race', () => {
  it('is the same twice, and is only made of plain data', () => {
    const [a, b] = [raceOf(5), raceOf(5)];
    for (let i = 0; i < 1500; i++) for (const race of [a, b]) step(race, race.karts.map(() => null));
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    const copy = JSON.parse(JSON.stringify(a)) as Race;
    for (let i = 0; i < 300; i++) for (const race of [a, copy]) step(race, race.karts.map(() => null));
    expect(JSON.stringify(copy)).toBe(JSON.stringify(a));
  });

  it('waits for the start, then goes fast at once', () => {
    expect(alone(-0.1, none).karts[0].s).toBe(-5);
    expect(alone(2.2, none).karts[0].vs).toBeGreaterThan(LEVELS.normal.top * 0.85);
  });

  it('gives a boost to a thumb that comes down just before the start, and nothing to one that was there before', () => {
    const start = (before: number) => alone(0.3, (race) => ({ ...none(), held: race.time > -before })).karts[0].boost;
    expect(start(0.4)).toBeGreaterThan(0.8);
    expect(start(2)).toBe(0);
    expect(start(0.05)).toBe(0);
  });

  it('puts back on its way who was turned around, and never in a loop, even for a thumb that pulls on', () => {
    for (const level of ['nuit', 'normal', 'fou'] as const) for (const [pull, slide] of [[0, false], [100, false], [-100, true]] as const) {
      const race = createRace({ circuit: 'paris', level, seed: 3, karts: [{ kart: 'lame', pilot: 'nox' }] });
      const [kart] = race.karts;
      while (race.time < 4) step(race, [none()]);
      const { s } = kart;
      kart.vs = -25;
      let backs = 0;
      for (let i = 0; i < 60 * 60; i++) {
        step(race, [{ ...none(), pull, slide }]);
        backs += race.events.filter(({ type }) => type === 'back').length;
      }
      expect(backs, `${level} ${pull}`).toBeLessThanOrEqual(6);
      expect(kart.s - s, `${level} ${pull}: metres in a minute`).toBeGreaterThan(600);
    }
  });

  it('gives each kart a place of its own, side by side to the last digit', () => {
    const race = raceOf(1);
    while (race.time < 5) step(race, race.karts.map(() => null));
    for (const kart of race.karts) Object.assign(kart, { s: 400, d: 0, vs: 30, vd: 0, air: false });
    step(race, race.karts.map(() => none()));
    expect(race.karts.map(({ rank }) => rank).sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('charges a slide by stages, and pays each one more', () => {
    const paid = CHARGE.map((charge) => {
      const race = alone(1.5, none);
      const [kart] = race.karts;
      kart.slide = 1;
      kart.charge = charge + 0.01;
      step(race, [none()]);
      return [kart.boosted, kart.boost, kart.power] as const;
    });
    expect(paid.map(([id]) => id)).toEqual(['one', 'two', 'three']);
    expect(paid[0][1]).toBeLessThan(paid[1][1]);
    expect(paid[1][2]).toBeLessThan(paid[2][2]);
    expect([0, 0.4, 0.8, 1.3].map(stageOf)).toEqual([0, 1, 2, 3]);
  });

  it('charges a slide by the metre: the same at three speeds, slower or faster than the level goes', () => {
    const perMetre = (level: Level, speed: number) => {
      const race = alone(1.5, none, level);
      const [kart] = race.karts;
      [kart.slide, kart.spent, kart.charge, kart.boost] = [1, true, 0, 0];
      let metres = 0;
      for (let i = 0; i < 30; i++) {
        [kart.d, kart.vd, kart.vs, kart.curve] = [0, 0, speed, 0];
        step(race, [{ ...none(), pull: 100, slide: true }]);
        metres += Math.hypot(kart.vs, kart.vd) / 60;
      }
      return kart.charge / metres;
    };
    const right = perMetre('normal', 40);
    expect(right).toBeGreaterThan(0.02);
    for (const [level, speed] of [['normal', 16], ['normal', 28], ['nuit', 34], ['fou', 60]] as const) expect(perMetre(level, speed) / right, `${level} ${speed}`).toBeCloseTo(1, 2);
  });

  it('charges twice as fast under the power of Vesper, for a computer as for a person', () => {
    const charged = (special: number, person: boolean) => {
      const race = raceOf(1);
      race.time = 5;
      const [kart, mind] = [race.karts[5], race.minds[5]];
      Object.assign(kart, { s: 20, vs: 35, slide: 1, spent: true, special });
      Object.assign(mind, { slide: true, goal: 9 });
      const command = person ? { ...none(), pull: 100, slide: true } : null;
      step(race, race.karts.map((_, i) => (i === 5 ? command : null)));
      return kart.charge;
    };
    expect(raceOf(1).karts[5].pilot).toBe('vesper');
    for (const person of [false, true]) {
      expect(charged(0, person)).toBeGreaterThan(0);
      expect(charged(3, person) / charged(0, person)).toBeCloseTo(2, 6);
    }
  });

  it('starts one slide for each pull: a button held down is not a second one', () => {
    const race = alone(1.5, none);
    let slides = 0;
    const hold = { ...none(), pull: 100, slide: true };
    for (let i = 0; i < 200; i++) {
      step(race, [hold]);
      race.karts[0].d = 0;
      race.karts[0].vd = 0;
      slides += race.events.filter(({ type }) => type === 'slide').length;
    }
    expect(slides).toBe(1);
  });

  it('never takes a stronger boost away', () => {
    const race = alone(1.5, none);
    giveBoost(race, 0, 'three');
    giveBoost(race, 0, 'draft');
    expect(race.karts[0].power).toBe(1.36);
  });

  it('throws the karts in the air on a ramp, and pays a figure at the landing', () => {
    const race = alone(1, none);
    const [kart] = race.karts;
    kart.s = Math.round(0.5 * track.length) - 10;
    kart.vs = 40;
    const told: string[] = [];
    for (let i = 0; i < 150; i++) {
      step(race, [{ ...none(), slide: kart.air }]);
      told.push(...race.events.map(({ type, what }) => what ?? type));
    }
    expect(told).toEqual(expect.arrayContaining(['trick', 'land']));
    expect(told.lastIndexOf('trick')).toBeGreaterThan(told.indexOf('trick')); // the event, then the boost of the same name
  });

  it('costs less than a second to be hit, and not twice in a row', () => {
    const [free, struck] = [alone(3, none), alone(3, none)];
    expect(hit(struck, 0, 'pneu')).toBe(true);
    expect(hit(struck, 0, 'pneu')).toBe(false);
    for (let i = 0; i < 180; i++) for (const race of [free, struck]) {
      race.karts[0].d = race.karts[0].vd = 0;
      step(race, [none()]);
    }
    const lost = (free.karts[0].s - struck.karts[0].s) / LEVELS.normal.top;
    expect(lost).toBeGreaterThan(0.1);
    expect(lost).toBeLessThan(1);
  });

  it('helps the last ones more than the first', () => {
    const race = raceOf(9);
    const count = (rank: number, ids: string[]) => Array.from({ length: 400 }, () => drawGadget(race, rank)).filter((id) => ids.includes(id)).length;
    expect(count(6, ['canette', 'piano'])).toBeGreaterThan(200);
    expect(count(0, ['canette', 'piano'])).toBeLessThan(40);
    expect(count(0, ['piano', 'gant'])).toBe(0);
  });

  it('goes from the first second to the last with a middle player: overtakings, boosts, short hits', () => {
    const games = [1, 2, 3, 4].map((seed) => playOut(seed, 'normal', 0.5));
    const mean = (value: (game: (typeof games)[number]) => number) => games.reduce((sum, game) => sum + value(game), 0) / games.length;
    expect(mean(({ me }) => me.passed)).toBeGreaterThanOrEqual(5);
    expect(mean(({ me }) => me.finish!)).toBeGreaterThan(80);
    expect(mean(({ me }) => me.finish!)).toBeLessThan(150);
    expect(mean(({ me }) => me.fast / me.finish!)).toBeGreaterThan(0.2);
    expect(mean(({ me }) => me.hits)).toBeLessThan(5);
    expect(mean(({ told }) => told.slide)).toBeGreaterThan(9);
  });

  it('ends for everybody', () => {
    const race = raceOf(2);
    for (let i = 0; i < 60 * 220 && !isOver(race); i++) step(race, race.karts.map(() => null));
    expect(isOver(race)).toBe(true);
    expect(new Set(race.karts.map(({ rank }) => rank)).size).toBe(7);
    for (const kart of race.karts) for (const value of Object.values(kart)) if (typeof value === 'number') expect(Number.isFinite(value)).toBe(true);
  });
});

describe('powers', () => {
  const ready = (pilot: number) => {
    const race = raceOf(3);
    for (let i = 0; i < 60 * 9; i++) step(race, race.karts.map(() => null));
    const seat = race.karts.findIndex((kart) => kart.pilot === FIELD[pilot][1]);
    Object.assign(race.karts[seat], { gadget: null, opening: 0, ride: 0, stun: 0, energy: 1 });
    return { race, seat, kart: race.karts[seat] };
  };
  it('are earned by slides and used once', () => {
    for (let pilot = 0; pilot < 7; pilot++) {
      const { race, seat, kart } = ready(pilot);
      step(race, race.karts.map((_, i) => (i === seat ? { ...none(), use: true } : null)));
      expect(race.events.some(({ type, kart: who }) => type === 'power' && who === seat)).toBe(true);
      expect(kart.energy).toBeLessThan(1);
    }
  });
  it('let Nox go through everything', () => {
    const { race, seat, kart } = ready(1);
    kart.special = 1;
    kart.safe = 0;
    expect(hit(race, seat, 'pneu')).toBe(false);
  });
});

it('counts the seconds before the start', () => expect(raceOf(1).time).toBe(-COUNT));

describe('the leaders', () => {
  it('wait more and more from 45 to 125 metres before the player, then no more, and never stop', () => {
    const [mind, race] = [{ ...createMind(1, 0.5), skill: 0.5 }, raceOf(1)];
    const [kart, person] = race.karts;
    const lost = (gap: number) => {
      [person.s, kart.s] = [1000, 1000 + gap];
      // Without the 4 % of the small gaps.
      return 1 + 0.035 * mind.skill - Math.min(0.04, gap * 0.0005) - paceOf(mind, kart, person, 1);
    };
    for (const gap of [0, 44, 45]) expect(lost(gap), `${gap} m`).toBeCloseTo(0, 6);
    expect(lost(85)).toBeCloseTo(0.08, 6);
    for (const gap of [125, 600, 9000]) expect(lost(gap), `${gap} m`).toBeCloseTo(0.16, 6);
    expect(paceOf({ ...mind, skill: 0 }, kart, person, LEVELS.nuit.pace)).toBeGreaterThan(0.75);
  });
});

describe('the rival', () => {
  /** What happens between the two in some races, as in the page: the person starts sixth. */
  const played = [1, 2, 3, 4].map((seed) => {
    const race = raceOf(seed);
    const [seat, foe] = [5, rivalOf(5)];
    race.minds[seat] = { ...createMind(seed * 77, 0.5), skill: 0.6 };
    const told = { steps: 0, near: 0, doors: 0, answers: 0, passes: 0, longest: 0 };
    let [door, answer, ahead] = [0, 0, false];
    while (race.karts[seat].finish === null && race.time < 300) {
      const command = { ...think(race, track, seat) };
      step(race, race.karts.map((_, i) => (i === seat ? command : null)));
      const gap = race.karts[foe].s - race.karts[seat].s;
      const mind = race.minds[foe];
      told.steps++;
      if (Math.abs(gap) < 25) told.near++;
      if (mind.door > door) told.doors++;
      if (mind.answer > answer) told.answers++;
      if (gap > 1 && !ahead) told.passes++;
      if (Math.abs(gap) > 1) ahead = gap > 1;
      told.longest = Math.max(told.longest, mind.door);
      [door, answer] = [mind.door, mind.answer];
    }
    return told;
  });
  const sum = (key: keyof (typeof played)[number]) => played.reduce((all, one) => all + one[key], 0);

  it('stays near, closes the door for a second, and answers who passes it', () => {
    expect(sum('near') / sum('steps')).toBeGreaterThan(0.4);
    expect(sum('doors')).toBeGreaterThan(4);
    expect(Math.max(...played.map(({ longest }) => longest))).toBeLessThanOrEqual(1.1);
    expect(sum('answers')).toBeGreaterThan(4);
    expect(sum('passes')).toBeGreaterThan(4);
  });

  it('closes no door in the last 300 metres, and ends one that it had begun', () => {
    const doors = (left: number) => {
      const race = raceOf(1);
      race.time = 30;
      const [kart, person] = [race.karts[4], race.karts[5]];
      person.s = race.laps * track.length - left;
      kart.s = person.s + 8;
      person.vs = kart.vs = 30;
      const mind = race.minds[4];
      const first = (think(race, track, 4, person), mind.door);
      mind.door = 1;
      mind.answer = 3;
      think(race, track, 4, person);
      return [first > 0, mind.door > 0, mind.answer > 0];
    };
    expect(doors(320)).toEqual([true, true, true]);
    expect(doors(299)).toEqual([false, false, false]);
  });

  it('has only what it is worth in the last 300 metres', () => {
    const [mind, race] = [{ ...createMind(1, 0.5), skill: 0.5 }, raceOf(1)];
    const [kart, person] = race.karts;
    const more = (s: number, gap: number) => {
      [person.s, kart.s] = [s, s + gap];
      return rivalPace(mind, kart, person, 1, 3000) - 1 - 0.035 * mind.skill;
    };
    expect(more(1000, -200)).toBeCloseTo(0.09, 6);
    expect(more(1000, 200)).toBeCloseTo(-0.15, 6);
    expect(more(2800, -200)).toBeCloseTo(0.03, 6);
    expect(more(2800, 200)).toBeCloseTo(-0.03, 6);
    // Nor for having been passed.
    mind.answer = 5;
    expect(more(1000, -200)).toBeCloseTo(0.11, 6);
    expect([more(2800, -200), more(2800, -1)].every((one) => one <= 0.03 + 1e-9)).toBe(true);
    expect(more(2800, -1)).toBeCloseTo(0.003, 6);
  });
});

describe.each(['plage', 'jungle'] as const)('two ways: %s', (circuit) => {
  const track = trackOf(circuit);
  const fork = track.fork!;
  /** Alone, on a straight line at this place of the road, from 3 metres before the ramp. */
  function cross(level: Level, d: number, speed: number) {
    const race = createRace({ circuit, level, seed: 1, karts: [{ kart: 'comete', pilot: 'suie' }] });
    race.time = 5;
    const [kart] = race.karts;
    Object.assign(kart, { s: fork.s - 3, d, vs: speed });
    const told: string[] = [];
    let swam = 0;
    while (kart.s < fork.s + 90 && race.time < 20) {
      step(race, [none()]);
      if (kart.wet > 0) swam += 1 / 60;
      told.push(...race.events.map(({ type }) => type));
    }
    return { told, swam, time: race.time - 5, kart };
  }

  it('flies over the water with some speed, falls without it, and the planks are dry at any speed', () => {
    for (const level of ['nuit', 'normal', 'fou'] as const) {
      const { top } = LEVELS[level];
      expect(cross(level, 3.5, top * 1.25).told, `${level}, after a pad`).not.toContain('splash');
      expect(cross(level, 6.3, 18).told, `${level}, slow, beside the pad`).toContain('splash');
      for (const speed of [12, top, top * 1.36]) expect(cross(level, fork.back, speed).told, `${level}, planks at ${speed}`).not.toContain('splash');
    }
  });

  it('gives back who fell on the planks, sooner at the slowest speed', () => {
    const [slow, middle, fast] = (['nuit', 'normal', 'fou'] as const).map((level) => cross(level, 6.3, 18));
    for (const { told, kart } of [slow, middle, fast]) {
      expect(told.filter((type) => type === 'splash')).toHaveLength(1);
      expect(told).toContain('back');
      expect(kart.wet).toBe(0);
      expect(kart.d).toBeLessThan(fork.from);
    }
    expect(slow.swam).toBeLessThan(1.4);
    expect(slow.swam).toBeLessThan(middle.swam);
    expect(middle.swam).toBeLessThan(fast.swam);
  });

  it('slides wide and fast on the wet side, and holds on the other', () => {
    const on = (d: number) => {
      const race = createRace({ circuit, level: 'normal', seed: 1, karts: [{ kart: 'comete', pilot: 'suie' }] });
      race.time = 5;
      const [kart] = race.karts;
      Object.assign(kart, { s: track.sand![0] + 78, d, vs: 36 });
      for (let i = 0; i < 20; i++) step(race, [{ ...none(), pull: 60 }]);
      return { curve: kart.curve, speed: Math.hypot(kart.vs, kart.vd) };
    };
    const [wet, dry] = [on(-6), on(2)];
    expect(wet.curve).toBeLessThan(dry.curve * 0.85);
    expect(wet.speed).toBeGreaterThan(dry.speed);
  });

  it('is raced to its end by the computer at the three speeds, which falls now and then at most', () => {
    for (const level of ['nuit', 'normal', 'fou'] as const) {
      const race = createRace({ circuit, level, seed: 4, karts: FIELD.map(([kart, pilot]) => ({ kart, pilot })) });
      let falls = 0;
      let jumps = 0;
      while (!isOver(race) && race.time < 400) {
        step(race, race.karts.map(() => null));
        falls += race.events.filter(({ type }) => type === 'splash').length;
        for (const { kart, type } of race.events) if (type === 'jump' && race.karts[kart].d > fork.from) jumps++;
      }
      expect(isOver(race), level).toBe(true);
      expect(falls, `${level}: falls of seven in three laps`).toBeLessThanOrEqual(5);
      if (level !== 'nuit') expect(jumps, level).toBeGreaterThan(2);
      expect(Math.max(...race.karts.map(({ finish }) => finish!)), level).toBeLessThan({ nuit: 270, normal: 230, fou: 200 }[level]);
    }
  });
});

it('is raced to its end by the computer in Paris 1900, at the three speeds', () => {
  const { length } = trackOf('paris1900');
  for (const level of ['nuit', 'normal', 'fou'] as const) {
    const race = createRace({ circuit: 'paris1900', level, seed: 4, karts: FIELD.map(([kart, pilot]) => ({ kart, pilot })) });
    while (!isOver(race) && race.time < 400) step(race, race.karts.map(() => null));
    expect(isOver(race), level).toBe(true);
    expect(new Set(race.karts.map(({ rank }) => rank)).size, level).toBe(7);
    for (const { finish, s } of race.karts) {
      expect(s, level).toBeGreaterThan(race.laps * length);
      expect(finish!, level).toBeLessThan({ nuit: 330, normal: 280, fou: 240 }[level]);
    }
  }
}, 30_000);
