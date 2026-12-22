import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { STEP } from '../../core/testing';
import { decide } from './rivals';
import {
  type Bonus, BONUSES, type Controls, COUNTDOWN, createRace, EFFECT, type Kart, lapOf, LAPS, LEVELS, type Level, PILOTS, type Race, type RaceEvent,
  stepRace, TIME_LIMIT,
} from './rules';
import { VERGE, wrap } from './track';
import { TRACK_IDS, type TrackId } from './tracks';

const NOTHING: Controls = { steer: 0, drift: false, brake: false, bonus: false };
const create = (seed = 1, level: Level = 'moyen', track: TrackId = 'potager') => createRace(createRandom(seed), track, level, 'loir');

/** Runs some seconds and returns the events. `each` is called after each step. */
function run(race: Race, seconds: number, controls: Partial<Controls> = {}, each: () => void = () => {}): RaceEvent[] {
  const story: RaceEvent[] = [];
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    stepRace(race, { ...NOTHING, ...controls }, STEP);
    story.push(...race.events);
    each();
  }
  return story;
}

/** A race in progress where the player drives alone, the others far behind and still. */
function alone(level: Level = 'moyen'): Race {
  const race = create(1, level);
  run(race, COUNTDOWN + 0.1);
  for (const kart of race.karts.slice(1)) {
    kart.pace = 0;
    kart.speed = 0;
  }
  return race;
}

function give(race: Race, bonus: Bonus, index = 0): RaceEvent[] {
  race.karts[index].bonus = bonus;
  return run(race, STEP, { bonus: index === 0 });
}

const toTheEnd = (race: Race, controls: (race: Race) => Partial<Controls>, each: () => void = () => {}) => {
  let steps = 0;
  while (race.phase !== 'over' && steps < 180 / STEP) {
    stepRace(race, { ...NOTHING, ...controls(race) }, STEP);
    steps++;
    each();
  }
  return steps * STEP;
};

describe('a whole round', () => {
  it.each(TRACK_IDS.flatMap((track) => LEVELS.map((level) => [track, level] as const)))(
    'ends under three minutes on %s at the level %s, whatever the player does', (track, level) => {
      for (const steer of [0, 1, -1]) {
        const race = create(2, level, track);
        let [furthest, widest] = [0, 0];
        const seconds = toTheEnd(race, () => ({ steer }), () => {
          for (const kart of race.karts) {
            furthest = Math.max(furthest, Math.abs(kart.side));
            widest = Math.max(widest, Math.abs(wrap(kart.heading - race.track.heading[kart.at])));
          }
        });
        // Always between the posts, and never the wrong way.
        expect(furthest).toBeLessThan(race.track.half + VERGE);
        expect(widest).toBeLessThan(1.4);
        expect(race.phase).toBe('over');
        expect(seconds).toBeLessThan(175);
        expect([...race.order].sort()).toEqual([0, 1, 2, 3, 4]);
        expect(race.karts.map((kart) => kart.rank).sort()).toEqual([1, 2, 3, 4, 5]);
      }
    },
  );

  it('is the same for the same seed, and another one for another seed', () => {
    const play = (seed: number) => {
      const race = create(seed);
      const story: unknown[] = [];
      toTheEnd(race, ({ clock }) => ({ steer: Math.sin(clock), drift: clock % 5 < 1, bonus: true }), () => {
        story.push(...race.events.map((event) => ({ ...event, clock: race.clock })));
      });
      return JSON.stringify([story, race.order, race.karts.map((kart) => kart.progress)]);
    };
    expect(play(4)).toBe(play(4));
    expect(play(4)).not.toBe(play(5));
  });

  it('counts three laps, in order, then the arrival and the podium', () => {
    const race = create(3, 'facile');
    const story: string[] = [];
    toTheEnd(race, () => ({}), () => {
      for (const event of race.events) {
        if (event.type === 'lap' && event.kart === 0) story.push(`lap ${event.lap}`);
        else if (event.type === 'finish' && event.kart === 0) story.push(`rank ${event.rank}`);
        else if (event.type === 'podium' || event.type === 'go') story.push(event.type);
        else if (event.type === 'count') story.push(String(event.value));
      }
    });
    expect(story).toEqual(['3', '2', '1', 'go', 'lap 2', 'lap 3', `rank ${race.karts[0].rank}`, 'podium']);
    expect(race.karts[0].progress).toBeGreaterThan(LAPS * race.track.length);
  });

  /** Puts a kart `back` metres before the line, at the end of a lap. */
  const beforeLine = ({ track, karts }: Race, index: number, lap: number, back: number, side = 0) => {
    const at = track.count - 1;
    const heading = track.heading[at];
    const along = track.spacing - back;
    Object.assign(karts[index], {
      at, heading, side, speed: 17, hop: 0, kite: 0, laps: lap - 1, progress: lap * track.length - back,
      x: track.x[at] - Math.sin(heading) * along + Math.cos(heading) * side,
      z: track.z[at] - Math.cos(heading) * along - Math.sin(heading) * side,
    });
  };

  it('announces a lap at the line, once, even for a kart pushed back over it', () => {
    const race = alone();
    const [player] = race.karts;
    const { length } = race.track;
    beforeLine(race, 0, 2, 0.1);
    expect(run(race, STEP)).toContainEqual({ type: 'lap', kart: 0, lap: 3 });
    expect(player.progress).toBeGreaterThanOrEqual(2 * length);
    expect(player.progress).toBeLessThan(2 * length + 0.5);
    // Pushed back by two metres.
    player.x += Math.sin(player.heading) * 2;
    player.z += Math.cos(player.heading) * 2;
    const again = run(race, STEP);
    expect(player.progress).toBeLessThan(2 * length);
    expect(lapOf(player)).toBe(3);
    again.push(...run(race, 1));
    expect(player.progress).toBeGreaterThan(2 * length);
    expect(again.filter(({ type }) => type === 'lap')).toEqual([]);
  });

  it('announces the arrival of a kart pushed over the line, behind those who arrived before', () => {
    const race = create();
    run(race, COUNTDOWN + 1);
    beforeLine(race, 1, LAPS, 0.05, 2);
    expect(run(race, STEP)).toContainEqual({ type: 'finish', kart: 1, rank: 1 });
    // Another kart lies just behind: it pushes the player further than the speed does.
    beforeLine(race, 0, LAPS, 0.3, -2);
    beforeLine(race, 2, LAPS, 0.9, -2);
    Object.assign(race.karts[0], { speed: 1 });
    expect(run(race, STEP)).toContainEqual({ type: 'finish', kart: 0, rank: 2 });
    expect(race.karts[0].finish).toBeGreaterThanOrEqual(race.karts[1].finish!);
    const later = run(race, 10).filter((event) => event.type === 'finish');
    expect(later.map((event) => 'kart' in event && event.kart).sort()).toEqual([2, 3, 4].filter((index) => race.karts[index].finish !== null));
  });

  it('tells apart two karts that cross the line during the same step', () => {
    const race = create();
    run(race, COUNTDOWN + 1);
    beforeLine(race, 0, LAPS, 0.2, -2);
    beforeLine(race, 1, LAPS, 0.05, 2);
    const finishes = run(race, STEP).filter(({ type }) => type === 'finish');
    expect(finishes).toEqual([{ type: 'finish', kart: 1, rank: 1 }, { type: 'finish', kart: 0, rank: 2 }]);
  });

  it('takes everybody to the podium when the time is over', () => {
    const race = create();
    run(race, COUNTDOWN + 1);
    race.clock = TIME_LIMIT - 0.05;
    const story = run(race, 0.1);
    expect(story.some(({ type }) => type === 'late')).toBe(true);
    toTheEnd(race, () => ({}));
    expect(race.phase).toBe('over');
    expect(race.karts[0].finish).toBeNull();
    const progress = race.order.map((index) => race.karts[index].progress);
    expect(progress).toEqual([...progress].sort((a, b) => b - a));
  });

  it('can be won and can be lost', () => {
    const lost = create(1, 'difficile');
    toTheEnd(lost, () => ({}));
    expect(lost.karts[0].rank).toBe(5);
    const won = create(1, 'moyen');
    const controls = { ...NOTHING };
    toTheEnd(won, (race) => {
      decide(race, 0, controls, STEP);
      return controls;
    });
    expect(won.karts[0].rank).toBeLessThanOrEqual(3);
  });

  it('gives a child who steers by halves a place on the podium most of the time, at the easy level', () => {
    let podiums = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const race = create(seed, 'facile', TRACK_IDS[seed % TRACK_IDS.length]);
      const controls = { ...NOTHING };
      let step = 0;
      let steer = 0;
      toTheEnd(race, () => {
        // Looks three times per second, and turns fully or not at all.
        decide(race, 0, controls, STEP);
        if (step++ % 20 === 0) steer = Math.abs(controls.steer) < 0.3 ? 0 : Math.sign(controls.steer);
        return { steer, bonus: step % 240 === 0 };
      });
      if (race.karts[0].rank <= 3) podiums++;
    }
    expect(podiums).toBeGreaterThanOrEqual(4);
  });
});

describe('driving', () => {
  it('waits for the start, then accelerates by itself', () => {
    const race = create();
    const { x, z } = race.karts[0];
    run(race, COUNTDOWN - 0.1, { steer: 1 });
    expect(race.karts[0]).toMatchObject({ x, z, speed: 0, steer: 1 });
    run(race, 3);
    expect(race.karts[0].speed).toBeGreaterThan(12);
  });

  it('turns to the side asked for, and brakes', () => {
    const heading = (steer: number) => {
      const race = alone('difficile');
      run(race, 1, { steer });
      return race.karts[0].heading;
    };
    expect(heading(-1)).toBeGreaterThan(heading(0) + 0.2);
    expect(heading(1)).toBeLessThan(heading(0) - 0.2);
    const race = alone();
    run(race, 1);
    const { speed } = race.karts[0];
    run(race, 1, { brake: true });
    expect(race.karts[0].speed).toBeLessThan(speed * 0.8);
  });

  it('follows the road alone at the easy level, and never leaves it even with a side held', () => {
    for (const steer of [0, 1, -1]) {
      const race = create(1, 'facile', 'montagne');
      let rough = 0;
      let steps = 0;
      run(race, 60, { steer }, () => {
        steps++;
        if (Math.abs(race.karts[0].side) > race.track.half + 0.3) rough++;
      });
      expect(rough / steps).toBeLessThan(0.03);
    }
  });

  it('is slower out of the road', () => {
    const race = alone('difficile');
    run(race, 4, { steer: 1 });
    expect(Math.abs(race.karts[0].side)).toBeGreaterThan(race.track.half);
    expect(race.karts[0].speed).toBeLessThan(15);
  });

  it('charges a drift, and gives a dash on the release', () => {
    const race = alone('facile');
    const [player] = race.karts;
    while (Math.abs(race.track.bend[player.at]) < 1 / 30) run(race, STEP);
    const start = run(race, 0.1, { drift: true });
    expect(start).toContainEqual({ type: 'drift', kart: 0 });
    expect(player.drift!.hand).toBe(-Math.sign(race.track.bend[player.at]));
    run(race, 1.5, { drift: true });
    expect(player.drift!.charge).toBe(1);
    const { speed } = player;
    expect(run(race, STEP)).toContainEqual({ type: 'dash', kart: 0, full: true });
    run(race, 0.6);
    expect(player.speed).toBeGreaterThan(speed * 1.15);
  });

  it('says once that a drift needs a side', () => {
    const race = alone();
    const [player] = race.karts;
    race.track.bend.forEach((bend, i) => {
      if (Math.abs(bend) < 1 / 500) player.at = i;
    });
    Object.assign(player, { x: race.track.x[player.at], z: race.track.z[player.at], heading: race.track.heading[player.at], speed: 10 });
    const story = run(race, 0.1, { drift: true });
    expect(story.filter(({ type }) => type === 'straight').length).toBe(1);
  });

  it('keeps the karts apart without stopping them', () => {
    const race = create(1, 'moyen');
    let closest = Infinity;
    run(race, 30, {}, () => {
      const grounded = race.karts.filter((kart) => kart.hop === 0 && kart.kite === 0);
      grounded.forEach((a, i) => grounded.slice(i + 1).forEach((b) => (closest = Math.min(closest, Math.hypot(a.x - b.x, a.z - b.z)))));
    });
    expect(closest).toBeGreaterThan(0.7);
    for (const kart of race.karts) expect(kart.speed).toBeGreaterThan(5);
  });
});

describe('bonuses', () => {
  const ahead = (race: Race): Kart[] => race.order.slice(0, race.karts[0].rank - 1).map((index) => race.karts[index]);

  it('come from the lanterns, which light up again', () => {
    const race = alone();
    const [player] = race.karts;
    const lantern = race.lanterns[0];
    Object.assign(player, { x: lantern.x, z: lantern.z });
    const [found] = run(race, STEP).filter(({ type }) => type === 'found');
    expect(found).toEqual({ type: 'found', kart: 0, bonus: player.bonus });
    expect(lantern.dark).toBeGreaterThan(0);
    const { bonus } = player;
    run(race, 2.6);
    expect(lantern.dark).toBe(0);
    // Full hands: a small dash, and the bonus stays the same.
    Object.assign(player, { x: lantern.x, z: lantern.z, at: 0 });
    player.at = Math.round(lantern.at / race.track.spacing);
    expect(run(race, STEP)).toContainEqual({ type: 'dash', kart: 0, full: false });
    expect(player.bonus).toBe(bonus);
  });

  it('stay in the lanterns for a kart that flies over them', () => {
    for (const effect of ['kite', 'hop'] as const) {
      const race = alone();
      const [player] = race.karts;
      const [lantern] = race.lanterns;
      const at = Math.round(lantern.at / race.track.spacing);
      const over = { x: lantern.x, z: lantern.z, at, bonus: null };
      Object.assign(player, over, { [effect]: 0.5 });
      expect(run(race, STEP).filter(({ type }) => type === 'found')).toEqual([]);
      expect(lantern.dark).toBe(0);
      Object.assign(player, over, { [effect]: 0 });
      expect(run(race, STEP).filter(({ type }) => type === 'found').length).toBe(1);
    }
  });

  it('answer to empty hands', () => {
    const race = alone();
    expect(run(race, STEP, { bonus: true })).toContainEqual({ type: 'empty', kart: 0 });
  });

  it('push with the wind, and fly with the kite over the soft ground', () => {
    for (const bonus of ['vent', 'cerfvolant'] as const) {
      const race = alone('difficile');
      run(race, 2);
      const { speed } = race.karts[0];
      give(race, bonus);
      run(race, 1.2);
      expect(race.karts[0].speed).toBeGreaterThan(speed * 1.1);
      if (bonus === 'cerfvolant') expect(Math.abs(race.karts[0].side)).toBeLessThan(race.track.half);
    }
  });

  it('leave a trampoline that makes one kart jump, then goes away', () => {
    const race = alone();
    while (Math.abs(Math.sin(race.karts[0].heading)) < 0.5) run(race, STEP);
    give(race, 'trampoline');
    expect(race.springs.length).toBe(1);
    // Behind the kart, as the text says.
    const [left, { x, z, heading }] = [race.springs[0], race.karts[0]];
    expect(-(left.x - x) * Math.sin(heading) - (left.z - z) * Math.cos(heading)).toBeLessThan(-2);
    expect(Math.abs((left.x - x) * Math.cos(heading) - (left.z - z) * Math.sin(heading))).toBeLessThan(0.3);
    run(race, 0.6);
    const [spring] = race.springs;
    const other = race.karts[1];
    Object.assign(other, { x: spring.x, z: spring.z, at: spring.at });
    expect(run(race, STEP)).toContainEqual({ type: 'tricked', kart: 1, bonus: 'trampoline' });
    expect(other.hop).toBeGreaterThan(0);
    expect(race.springs.length).toBe(0);
    run(race, EFFECT.hop + 0.1);
    expect(other.hop).toBe(0);
  });

  it('put square wheels on the kart just ahead, or behind when there is none', () => {
    const race = create();
    run(race, COUNTDOWN + 1);
    const goal = ahead(race).at(-1)!;
    give(race, 'carre');
    expect(goal.square).toBeGreaterThan(0);
    const first = alone();
    run(first, 2);
    expect(first.karts[0].rank).toBe(1);
    give(first, 'carre');
    expect(first.karts[first.order[1]].square).toBeGreaterThan(0);
  });

  it('make everybody ahead dance', () => {
    const race = create();
    run(race, COUNTDOWN + 1);
    const goals = ahead(race);
    expect(goals.length).toBeGreaterThan(0);
    give(race, 'fanfare');
    for (const kart of race.karts) expect(kart.dance > 0).toBe(goals.includes(kart));
  });

  it('are never cruel: a trick only slows down, ends soon, and none follows it at once', () => {
    for (const bonus of ['carre', 'fanfare'] as const) {
      const race = create(1, 'facile');
      run(race, COUNTDOWN + 2);
      // The last one plays a trick on those ahead.
      const last = race.order[4];
      const [player] = race.karts;
      expect(last).not.toBe(0);
      race.karts[last].bonus = bonus;
      race.karts[last].patience = 0;
      for (let i = 0; i < 60 * 8 && player.square + player.dance === 0; i++) {
        race.karts[last].bonus = bonus;
        race.karts[last].patience = 0;
        run(race, STEP);
      }
      expect(player.square + player.dance).toBeGreaterThan(0);
      expect(player.truce).toBeGreaterThan(8);
      run(race, 1);
      expect(player.speed).toBeGreaterThan(14 * 0.6);
      run(race, 2.5, {}, () => (race.karts[last].bonus = null));
      expect(player.square + player.dance).toBe(0);
    }
  });

  it('all appear in races, for the player as for the rivals', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 4; seed++) {
      const race = create(seed, 'moyen', TRACK_IDS[seed % 3]);
      toTheEnd(race, () => ({}), () => {
        for (const event of race.events) if (event.type === 'used') seen.add(event.bonus);
      });
    }
    expect([...seen].sort()).toEqual([...BONUSES].sort());
  });
});

it('starts with the player in the third place and every pilot once', () => {
  for (const pilot of PILOTS) {
    const race = createRace(createRandom(7), 'plage', 'facile', pilot);
    expect(race.karts[0]).toMatchObject({ pilot, rank: 3 });
    expect(race.karts.map((kart) => kart.pilot).sort()).toEqual([...PILOTS].sort());
  }
});
