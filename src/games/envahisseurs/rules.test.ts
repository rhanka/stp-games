import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { STEP } from '../../core/testing';
import {
  addShip, BLOCK, createGame, FIRE_EVERY, FIRST_ANNOUNCE, FRONT, type Game, type GameEvent, laneOf, LANES, laneX, LEVEL_RULES, NEAR, POWER_TIME,
  QUAY, ROW, SAFE_TIME, sendBouquet, SHELTER_COLUMNS, SHELTER_ROWS, SHELTERS, steerTo, stepGame,
} from './rules';
import { COLUMNS, LETTERS, LEVELS, waveAt, waveCount, WAVES } from './waves';

const start = (seed = 1, level: (typeof LEVELS)[number] = 'moyen', night: 'courte' | 'fete' | 'sansfin' = 'fete') =>
  createGame({ random: createRandom(seed), level, night });
/** Runs the rules and returns what happened. */
const run = (game: Game, seconds: number, each = () => {}): GameEvent[] => {
  const story: GameEvent[] = [];
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    each();
    stepGame(game, STEP);
    story.push(...game.events);
    game.events.length = 0;
  }
  return story;
};
/** An empty sky where nothing happens by itself, except what a test puts there. */
const quiet = (level: (typeof LEVELS)[number] = 'moyen'): Game => {
  return createGame({ random: createRandom(1), level, night: 'fete', prepared: 'glisse' });
};
const types = (story: GameEvent[]) => story.map(({ type }) => type);

describe('waves', () => {
  it('has twelve waves in three acts, each one closed by its own giant', () => {
    expect(WAVES).toHaveLength(12);
    expect(WAVES.flatMap(({ giant }, i) => (giant ? [[i + 1, giant]] : []))).toEqual([[4, 'carp'], [8, 'carousel'], [12, 'moon']]);
    expect([waveCount('courte'), waveCount('fete'), waveCount('sansfin')]).toEqual([4, 12, null]);
    for (const { rows } of WAVES) {
      expect(rows.length).toBeLessThanOrEqual(4);
      for (const row of rows) expect(row).toMatch(new RegExp(`^[.${Object.keys(LETTERS).join('')}]{${COLUMNS}}$`));
    }
  });

  it('shows each kind of ship once before it mixes them', () => {
    const kinds = WAVES.map(({ rows, big }) => new Set([...rows.join('')].map((letter) => LETTERS[letter]).concat(big ? 'big' : [])));
    const first = (kind: string) => kinds.findIndex((set) => set.has(kind as never)) + 1;
    expect(['plain', 'shield', 'diver', 'twin', 'dancer', 'big'].map(first)).toEqual([1, 2, 3, 5, 6, 7]);
  });

  it('draws an endless night from the seed, with a giant every fifth wave', () => {
    const draw = (seed: number) => {
      const random = createRandom(seed);
      return Array.from({ length: 20 }, (_, i) => waveAt('sansfin', i, random));
    };
    expect(draw(3)).toEqual(draw(3));
    expect(draw(3)).not.toEqual(draw(4));
    expect(draw(3).flatMap(({ giant }, i) => (giant ? [i] : []))).toEqual([4, 9, 14, 19]);
  });
});

describe('formation', () => {
  it('flies in during the announcement, without a shot, then stands on lanes', () => {
    const game = start();
    expect(game.ships.every(({ d }) => d > FRONT + 10)).toBe(true);
    const story = run(game, FIRST_ANNOUNCE - 2 * STEP);
    expect(types(story)).toEqual(['wave']);
    expect(game.rockets).toHaveLength(0);
    run(game, 3 * STEP);
    expect(game.phase).toBe('wave');
    for (const { x, d, row } of game.ships) {
      expect(x).toBeCloseTo(laneX(laneOf(x)), 6);
      expect(d).toBeCloseTo(FRONT + row * ROW, 6);
    }
  });

  it('steps from lane to lane, turns at the edge one step nearer, and never leaves the lanes', () => {
    const game = start(2);
    run(game, FIRST_ANNOUNCE);
    game.fire = Infinity;
    let turns = 0;
    let { direction } = game.form;
    run(game, 20, () => {
      if (game.form.direction !== direction) {
        turns++;
        direction = game.form.direction;
      }
      for (const { x } of game.ships) expect(Math.abs(x)).toBeLessThanOrEqual(laneX(LANES - 1) + 1e-6);
    });
    expect(turns).toBeGreaterThan(3);
    expect(game.form.advance).toBeGreaterThan(3);
  });

  it('speeds up when few ships are left', () => {
    const beats = (left: number) => {
      const game = start(2);
      run(game, FIRST_ANNOUNCE);
      game.fire = game.blowIn = game.goldenIn = Infinity;
      game.ships.length = left;
      let steps = 0;
      let { beat } = game.form;
      run(game, 8, () => {
        if (game.form.beat > beat) steps++;
        beat = game.form.beat;
      });
      return steps;
    };
    expect(beats(2)).toBeGreaterThan(beats(13) * 1.5);
  });

  it('warns before it reaches the quay, takes one lantern only, then goes back up', () => {
    const game = start(3, 'facile');
    run(game, FIRST_ANNOUNCE);
    game.fire = game.blowIn = Infinity;
    const times: Record<string, number> = {};
    let clock = 0;
    while (!times.lost && clock < 200) {
      clock += STEP;
      for (const { type } of run(game, STEP)) times[type] ??= clock;
    }
    expect(times.near).toBeDefined();
    // Time enough to do something about it.
    expect(times.lost - times.near).toBeGreaterThan(5);
    expect(game.lanterns).toBe(LEVEL_RULES.facile.lanterns - 1);
    run(game, 0.5);
    const front = () => Math.min(...game.ships.map(({ d }) => d));
    expect(front()).toBeGreaterThan(NEAR);
    expect(front()).toBeGreaterThan(QUAY + 5);
  });
});

describe('ships', () => {
  /** One ship over the cart, on a quiet sky. */
  const alone = (kind: Parameters<typeof addShip>[1]) => {
    const game = quiet();
    addShip(game, kind, 2, 0);
    game.fire = 0;
    return game;
  };
  const hits = (game: Game, seconds: number) => run(game, seconds).flatMap((event) => (event.type === 'hit' ? [`${event.kind} ${event.hits}`] : []));

  it('goes home at the first hit, and a parasol needs two', () => {
    expect(hits(alone('plain'), 3)).toEqual(['plain 0']);
    expect(hits(alone('shield'), 3)).toEqual(['shield 1', 'shield 0']);
  });

  it('splits a twin into two halves on the lanes beside it', () => {
    const game = alone('twin');
    expect(hits(game, 2)).toEqual(['twin 0']);
    expect(game.ships.map(({ kind, x }) => [kind, x])).toEqual([['half', laneX(2)], ['half', laneX(4)]]);
  });

  it('shakes before it dives, straight down its lane, then goes back to its place', () => {
    const game = quiet();
    const ship = addShip(game, 'diver', 2, 0);
    game.trickIn = 0;
    steerTo(game, laneX(6));
    const story = run(game, LEVEL_RULES.moyen.warn - 2 * STEP);
    expect(types(story)).toContain('warn');
    expect(ship.d).toBeCloseTo(FRONT, 6);
    game.trickIn = Infinity;
    const lanes = new Set<number>();
    let lowest = Infinity;
    run(game, 6, () => {
      if (ship.mode !== 'dive') return;
      lanes.add(ship.x);
      lowest = Math.min(lowest, ship.d);
    });
    expect([...lanes]).toEqual([laneX(3)]);
    expect(lowest).toBeLessThan(-2);
    expect([ship.mode, ship.d]).toEqual(['march', FRONT]);
    expect(game.lanterns).toBe(LEVEL_RULES.moyen.lanterns);
  });

  it('takes a lantern when it dives on the cart', () => {
    const game = quiet();
    addShip(game, 'diver', 2, 0);
    game.trickIn = 0;
    expect(run(game, 4).filter(({ type }) => type === 'lost')).toEqual([{ type: 'lost', why: 'ship', left: 3, x: 0 }]);
  });

  it('leans before two dancers exchange their columns', () => {
    const game = quiet();
    const dancer = addShip(game, 'dancer', 0, 0);
    const other = addShip(game, 'plain', 1, 0);
    game.trickIn = 0;
    run(game, LEVEL_RULES.moyen.warn - 2 * STEP);
    expect([dancer.col, other.col]).toEqual([0, 1]);
    game.trickIn = Infinity;
    run(game, 1);
    expect([dancer.col, other.col]).toEqual([1, 0]);
    expect([dancer.x, other.x]).toEqual([laneX(2), laneX(1)]);
  });

  it('lets the big one come down slowly, warns, then takes a lantern', () => {
    const game = quiet();
    const big = addShip(game, 'big', 3, 0, 'free');
    big.d = 8;
    const story = run(game, 14);
    expect(types(story).filter((type) => type === 'near' || type === 'lost')).toEqual(['near', 'lost']);
    expect(game.ships).toHaveLength(0);
  });

  it('gives a drop and a full gauge for the golden ship', () => {
    const game = quiet();
    game.goldenIn = 0;
    run(game, STEP);
    const [golden] = game.ships;
    expect([golden.kind, Math.abs(golden.x) > 9]).toEqual(['golden', true]);
    golden.x = 0;
    golden.timer = 0;
    game.fire = 0;
    const story = types(run(game, 2));
    expect(story).toEqual(expect.arrayContaining(['full', 'drop']));
    expect(game.gauge).toBe(LEVEL_RULES.moyen.gauge);
  });
});

describe('wind', () => {
  it('swells before it blows, for longer on the easy level', () => {
    for (const level of LEVELS) {
      const game = quiet(level);
      const ship = addShip(game, 'plain', 2, 0);
      game.blowIn = 0;
      run(game, STEP);
      expect(ship.blow).toBeCloseTo(LEVEL_RULES[level].inhale, 6);
      game.blowIn = Infinity;
      let time = 0;
      while (game.puffs.length === 0) {
        run(game, STEP);
        time += STEP;
      }
      // From the first sign to the quay: more than twice the reaction of a child on every level.
      const flight = game.puffs[0].d / LEVEL_RULES[level].puffSpeed;
      expect(time + flight).toBeGreaterThan(level === 'facile' ? 3 : 1.6);
    }
  });

  it('is stopped by the screens, one block at a time, until nothing is left', () => {
    const game = quiet();
    steerTo(game, laneX(6));
    const blocks = () => game.shelters[1].reduce((sum, left) => sum + left, 0);
    expect(blocks()).toBe(SHELTER_COLUMNS * SHELTER_ROWS);
    for (let left = blocks() - 1; left >= 2; left--) {
      game.puffs.push({ x: SHELTERS[1] + BLOCK / 2, d: 4 });
      expect(types(run(game, 0.5))).toContain('crumble');
      expect(blocks()).toBe(left);
    }
    // Nothing is left in front of this puff: the last blocks are too far aside.
    game.puffs.push({ x: SHELTERS[1] + BLOCK / 2, d: 4 });
    expect(types(run(game, 1))).not.toContain('crumble');
  });

  it('blows out one lantern, and none more for a while', () => {
    const game = quiet();
    steerTo(game, laneX(0));
    run(game, 1);
    game.puffs.push({ x: laneX(0), d: 2 }, { x: laneX(0), d: 5 });
    const story = run(game, 1);
    expect(story.filter(({ type }) => type === 'lost')).toEqual([{ type: 'lost', why: 'puff', left: 3, x: laneX(0) }]);
    run(game, SAFE_TIME);
    game.puffs.push({ x: laneX(0), d: 2 });
    run(game, 1);
    expect(game.lanterns).toBe(2);
  });

  it('misses a cart that moved one lane away', () => {
    const game = quiet();
    game.puffs.push({ x: laneX(0), d: 2 });
    steerTo(game, laneX(1));
    expect(types(run(game, 1))).toContain('dodged');
    expect(game.lanterns).toBe(4);
  });
});

describe('rockets', () => {
  it('leave at a steady rhythm', () => {
    const game = quiet();
    game.fire = 0;
    expect(types(run(game, FIRE_EVERY * 10)).filter((type) => type === 'launch')).toHaveLength(10);
  });

  it('change for ten seconds with a drop: three ways, bounces, rain', () => {
    for (const power of ['fan', 'bounce', 'rain'] as const) {
      const game = quiet();
      game.drops.push({ x: 1, d: 2, power, rest: 2 });
      expect(types(run(game, 1))).toContain('caught');
      expect(game.power).toBe(power);
      game.fire = 0;
      run(game, STEP);
      expect(game.rockets).toHaveLength(power === 'fan' ? 3 : 1);
      game.fire = Infinity;
      for (const col of [1, 2, 3]) addShip(game, 'plain', col, 0);
      run(game, 2.5);
      // One shot in the middle: a plain rocket would send one ship home, and leave two.
      expect(game.ships).toHaveLength(0);
      run(game, POWER_TIME);
      expect(game.power).toBeNull();
    }
  });

  it('wait on the quay for a while, then drops are gone', () => {
    const game = quiet();
    game.drops.push({ x: 6, d: 1, power: 'fan', rest: 2.5 });
    run(game, 2);
    expect(game.drops).toHaveLength(1);
    run(game, 1);
    expect(game.drops).toHaveLength(0);
    expect(game.power).toBeNull();
  });

  it('fill the gauge of the big firework, which clears the wind and the nearest ships', () => {
    const game = quiet();
    expect(sendBouquet(game)).toBe(false);
    expect(types(game.events)).toEqual(['empty']);
    game.gauge = LEVEL_RULES.moyen.gauge;
    for (const col of [1, 2, 3]) addShip(game, 'shield', col, 0);
    game.puffs.push({ x: 0, d: 9 });
    run(game, STEP);
    expect(sendBouquet(game)).toBe(true);
    expect(game.puffs).toHaveLength(0);
    run(game, 1);
    expect(game.ships).toHaveLength(0);
    expect(game.gauge).toBeLessThan(LEVEL_RULES.moyen.gauge);
  });
});

describe('giants', () => {
  const facing = (index: number) => {
    const game = start(5, 'facile');
    game.waveIndex = index - 1;
    game.phase = 'clear';
    game.timer = 0;
    run(game, 2.5);
    expect(game.giant?.kind).toBe(WAVES[index].giant);
    return game;
  };

  it('refuses a rocket on a shut window, and shows an opening before it happens', () => {
    for (const index of [3, 11]) {
      const game = facing(index);
      game.fire = Infinity;
      const point = game.giant!.points[1];
      let hinted = 0;
      let opened = false;
      run(game, 20, () => {
        if (point.hint > 0 && !point.open && !opened) hinted += STEP;
        opened ||= point.open;
      });
      expect(opened).toBe(true);
      expect(hinted).toBeGreaterThan(0.7);
    }
    const game = facing(3);
    for (const point of game.giant!.points) point.open = false;
    game.giant!.timer = 5;
    game.giant!.points.forEach((point) => (point.hint = 0.01));
    game.rockets.push({ x: game.giant!.x, d: game.giant!.d, vx: 0, vd: 21, power: null, bounces: 0, last: 0 });
    expect(types(run(game, STEP))).toContain('blocked');
  });

  it('are beaten by a cart that follows the lit points, and give a lantern back', () => {
    for (const index of [3, 7, 11]) {
      const game = facing(index);
      game.lanterns = 2;
      let seconds = 0;
      let out = false;
      while (!out && seconds < 90) {
        const { giant } = game;
        const point = giant?.points.find(({ hint, hits }) => hint > 0 && hits > 0);
        if (point) steerTo(game, giant!.x + point.offset);
        game.safe = 1; // this test is about the points
        out = types(run(game, STEP)).includes('giant-out');
        seconds += STEP;
      }
      expect(out, WAVES[index].name).toBe(true);
      expect(seconds).toBeGreaterThan(5);
      expect(game.lanterns).toBe(3);
      run(game, 1);
      expect(['clear', 'announce', 'winning']).toContain(game.phase);
    }
  });

  it('always leave free lanes between their breaths', () => {
    const game = facing(11);
    (game as { rules: Game['rules'] }).rules = LEVEL_RULES.difficile;
    game.fire = Infinity;
    let most = 0;
    run(game, 20, () => {
      const lanes = new Set(game.giant!.lanes);
      expect(lanes.size).toBe(game.giant!.lanes.length);
      most = Math.max(most, lanes.size);
    });
    expect(most).toBe(3);
  });
});

describe('round', () => {
  it('gives the same round for the same seed and the same gestures', () => {
    const play = (seed: number) => {
      const game = start(seed);
      const hand = createRandom(9);
      const story = run(game, 60, () => {
        if (hand() < 0.02) steerTo(game, laneX(Math.floor(hand() * LANES)));
      });
      return JSON.stringify([story, game.score, game.ships]);
    };
    expect(play(6)).toBe(play(6));
    expect(play(6)).not.toBe(play(7));
  });

  it('ends after the last lantern, or after the last wave', () => {
    const lost = start(1, 'difficile');
    run(lost, FIRST_ANNOUNCE + STEP);
    lost.lanterns = 1;
    lost.puffs.push({ x: lost.cart, d: 1 });
    expect(types(run(lost, 0.5))).toEqual(expect.arrayContaining(['lost', 'lose']));
    run(lost, 2.5);
    expect(lost.phase).toBe('lost');

    const won = start(1, 'facile', 'courte');
    won.waveIndex = 3;
    won.phase = 'wave';
    won.ships = [];
    expect(types(run(won, STEP))).toContain('win');
    run(won, 2.5);
    expect(won.phase).toBe('won');
  });

  it('gives what was still falling at the end of a wave', () => {
    const game = start(1, 'facile');
    run(game, FIRST_ANNOUNCE + STEP);
    game.ships = [];
    game.drops.push({ x: 6, d: 12, power: 'rain', rest: 1 });
    run(game, STEP);
    expect([game.phase, game.power]).toEqual(['clear', 'rain']);
  });
});
