import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { STEP } from '../../core/testing';
import {
  aimAt, type Comet, createGame, createHelm, DEPTH, distance, type Game, type GameEvent, type Helm, isOver, launch, lineUse, LONGEST,
  RADII, radiusOf, SAFE_START, SHIP_RADIUS, stepGame, TOP_SPEED, useLine, WIDTH,
} from './rules';
import { type CometKind, type Level, SECTORS, sectorOf, type Size, type Trip, TRIPS } from './sectors';

const start = (seed = 1, level: Level = 'moyen', trip: Trip = 'proche') => createGame({ random: createRandom(seed), level, trip });
/** A field in play with nothing in it. */
function empty(level: Level = 'moyen', trip: Trip = 'proche'): Game {
  const game = start(1, level, trip);
  launch(game);
  Object.assign(game, { comets: [], crystals: [], nextArrival: Infinity, nextSmuggler: Infinity, events: [] });
  Object.assign(game.ship, { x: 5, y: 12, vx: 0, vy: 0, angle: 0, turret: 0 });
  Object.assign(game.lighthouse, { x: 9.5, y: 3 });
  game.sector = { ...game.sector, keep: 0 };
  return game;
}
let id = 1000;
function put(game: Game, x: number, y: number, size: Size = 1, kind: CometKind = 'ice', init: Partial<Comet> = {}): Comet {
  const comet: Comet = { id: id++, kind, size, x, y, vx: 0, vy: 0, hits: kind === 'hollow' ? 2 : 1, age: 5, calm: 0, entering: false, ...init };
  game.comets.push(comet);
  return comet;
}
const crystal = (game: Game, x: number, y: number) => game.crystals.push({ id: id++, x, y, vx: 0, vy: 0, life: 20, wait: 0 });
const hangCrystals = (game: Game, count: number) => {
  for (let i = 0; i < count; i++) game.line.push({ id: id++, what: 'crystal', kind: 'ice', hits: 3, x: game.ship.x, y: game.ship.y + 0.9 + i * 0.6, vx: 0, vy: 0 });
};
const quiet = (): Helm => ({ ...createHelm(), hammer: 'hand' });
/** Runs, and returns everything that happened. */
function run(game: Game, seconds: number, helm: Helm = quiet(), each?: () => void): GameEvent[] {
  const told: GameEvent[] = [];
  for (let i = 0; i < Math.round(seconds / STEP) && !isOver(game); i++) {
    stepGame(game, helm, STEP);
    told.push(...game.events.splice(0));
    each?.();
  }
  return told;
}
/** Ends the sector: the next one opens. */
function nextSector(game: Game) {
  Object.assign(game, { comets: [], phase: 'clear', phaseTime: 99 });
  stepGame(game, quiet(), STEP);
}
const types = (events: GameEvent[]) => events.map(({ type }) => type);

describe('the tug', () => {
  it('waits for its launch, then drifts without a push', () => {
    const game = start();
    const before = JSON.stringify([game.comets, game.crystals]);
    run(game, 3);
    expect(game.phase).toBe('ready');
    expect(JSON.stringify([game.comets, game.crystals])).toBe(before);
    aimAt(game, 9, 13.2);
    expect(launch(game)).toBe(true);
    expect(launch(game)).toBe(false);
    game.comets.length = 0;
    const { vx } = game.ship;
    expect(vx).toBeGreaterThan(3);
    run(game, 0.5);
    expect(game.ship.vx).toBeGreaterThan(vx * 0.7);
  });

  it('keeps sliding after a turn, and never passes its top speed', () => {
    const game = empty();
    run(game, 1, { ...quiet(), thrust: true }, () => expect(Math.hypot(game.ship.vx, game.ship.vy)).toBeLessThanOrEqual(TOP_SPEED + 1e-6));
    const { vy } = game.ship;
    run(game, 0.3, { ...quiet(), turn: 1 });
    expect(game.ship.angle).toBeGreaterThan(1);
    expect(game.ship.vy).toBeLessThan(vy * 0.8);
    expect(Math.abs(game.ship.vx)).toBeLessThan(0.1);
  });

  it('goes to a place, and forgets it once there', () => {
    const game = empty();
    const helm = { ...createHelm(), goal: { x: 8, y: 6 } };
    run(game, 3, helm);
    expect(helm.goal).toBeNull();
    expect(distance(game.ship, { x: 8, y: 6 })).toBeLessThan(2);
  });

  it('starts along steps of five degrees: a finger a little beside gives the same round', () => {
    const angles = [9, 9.05, 8.95].map((x) => {
      const game = start();
      aimAt(game, x, 9);
      return game.ship.angle;
    });
    expect(new Set(angles).size).toBe(1);
    expect((angles[0] * 36) / Math.PI).toBeCloseTo(9, 6);
  });

  it('goes through an edge to a place beyond it, and comes out on the other side', () => {
    const game = empty();
    game.ship.x = 9;
    const helm = { ...createHelm(), goal: { x: 11.5, y: 12 }, held: true };
    const crossed = run(game, 2, helm).filter((event) => event.type === 'crossed');
    expect(crossed).toMatchObject([{ side: 'left' }]);
    expect(game.ship.x).toBeCloseTo(1.5, 0);
    expect(helm.goal!.x).toBeCloseTo(1.5, 5);
  });

  it('feels the recoil of each blow', () => {
    const game = empty();
    run(game, 0.1, { ...quiet(), fire: true });
    expect(game.ship.vy).toBeGreaterThan(0.2);
  });
});

describe('the hammer', () => {
  it('finds the nearest danger by itself, all around, but only strikes ahead with the bar', () => {
    for (const [hammer, struck] of [['around', true], ['ahead', false], ['hand', false]] as const) {
      const game = empty();
      put(game, 5, 15);
      expect(types(run(game, 0.6, { ...createHelm(), hammer })).includes('cracked')).toBe(struck);
    }
    const game = empty();
    put(game, 5, 8);
    expect(types(run(game, 0.6, { ...createHelm(), hammer: 'ahead' }))).toContain('cracked');
  });

  it('cracks a comet into two smaller ones, down to a crystal', () => {
    const game = empty();
    put(game, 5, 8, 3);
    const helm = { ...createHelm() };
    const seen: number[] = [];
    for (let i = 0; i < 6000 && game.comets.length > 0; i++) {
      Object.assign(game.ship, { x: 5, y: 12, vx: 0, vy: 0, calm: 1 });
      game.line.length = 0;
      stepGame(game, helm, STEP);
      for (const event of game.events.splice(0)) if (event.type === 'cracked') seen.push(event.size);
    }
    expect(seen.filter((size) => size === 3)).toHaveLength(1);
    expect(seen.filter((size) => size === 2)).toHaveLength(2);
    expect(seen.filter((size) => size === 1)).toHaveLength(4);
  });

  it('reaches over an edge', () => {
    const game = empty();
    game.ship.y = 1;
    put(game, 5, 14);
    expect(types(run(game, 0.6, createHelm()))).toContain('cracked');
  });

  it('pieces hurt nobody at once', () => {
    const game = empty();
    put(game, 5, 10.2, 2);
    run(game, 0.12, createHelm());
    for (const { calm } of game.comets) expect(calm).toBeGreaterThan(0);
  });
});

describe('the three kinds', () => {
  it('ice flies away faster than clay', () => {
    const fastest = (kind: CometKind) => {
      const game = empty();
      put(game, 5, 9, 2, kind);
      run(game, 0.4, { ...quiet(), fire: true });
      expect(game.comets).toHaveLength(2);
      return Math.max(...game.comets.map(({ vx, vy }) => Math.hypot(vx, vy)));
    };
    expect(fastest('ice')).toBeGreaterThan(fastest('clay') * 1.4);
  });

  it('two pieces of clay stick together, never on the tug', () => {
    const game = empty();
    put(game, 3, 4, 1, 'clay');
    put(game, 4.4, 4, 1, 'clay');
    expect(types(run(game, 3))).toContain('merged');
    expect(game.comets.map(({ size }) => size)).toEqual([2]);
    const near = empty();
    near.ship.calm = 99;
    put(near, 4.7, 12, 1, 'clay');
    put(near, 5.3, 12, 1, 'clay');
    expect(types(run(near, 0.5))).not.toContain('merged');
  });

  it('a hollow one takes two blows, and always holds something good', () => {
    const found = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const game = { ...empty(), random: createRandom(seed) };
      game.ship.shield = seed % 2 === 0;
      game.ship.recharge = 99;
      put(game, 5, 9, 2, 'hollow');
      const events = run(game, 1.6, createHelm());
      expect(types(events).filter((type) => type === 'dented')).toHaveLength(1);
      const opened = events.find((event) => event.type === 'opened')!;
      found.add(opened.surprise);
      expect(game.crystals.length + game.line.length).toBeGreaterThan(0);
    }
    expect([...found].sort()).toEqual(['crystals', 'pulse', 'shield', 'traveller']);
  });
});

describe('the line', () => {
  it('catches crystals, which follow, and never stretches', () => {
    const game = empty();
    for (let i = 0; i < 4; i++) crystal(game, 5, 10.5 - i * 1.2);
    run(game, 1.6, { ...quiet(), thrust: true });
    expect(game.line).toHaveLength(4);
    let widest = 0;
    run(game, 3, { ...quiet(), thrust: true, turn: 0.6 }, () => {
      game.line.forEach((link, i) => {
        widest = Math.max(widest, distance(i ? game.line[i - 1] : game.ship, link));
      });
    });
    expect(widest).toBeLessThan(1.1);
    expect(game.line.length).toBeLessThanOrEqual(LONGEST);
  });

  it('a longer line is worth more than the same crystals one by one', () => {
    const worth = (count: number) => {
      const game = empty();
      Object.assign(game.lighthouse, { x: 5, y: 12 });
      hangCrystals(game, count);
      run(game, 1.5);
      expect(game.brought).toBe(count);
      return game.score;
    };
    expect(worth(1)).toBe(10);
    expect(worth(5)).toBe(150);
  });

  it('is cut where a comet crosses it, and the crystals can be caught again', () => {
    const game = empty();
    hangCrystals(game, 5);
    put(game, 5, 14.4, 1);
    const events = run(game, 0.05);
    expect(events.find((event) => event.type === 'cut')).toMatchObject({ count: 3 });
    expect(game.line).toHaveLength(2);
    expect(game.crystals).toHaveLength(3);
    expect(game.crystals.every(({ wait }) => wait > 0)).toBe(true);
  });

  it('resists small comets at the easy level', () => {
    const game = empty('facile');
    hangCrystals(game, 5);
    put(game, 5, 14.7, 1);
    expect(types(run(game, 0.05))).not.toContain('cut');
  });

  it('catches a small comet, swings it, throws it: every piece of the target breaks', () => {
    const game = empty();
    expect(lineUse(game)).toBe('none');
    put(game, 6.6, 12.6, 1);
    expect(useLine(game)).toBe('grab');
    expect(game.comets).toHaveLength(0);
    expect(game.line.at(-1)!.what).toBe('comet');
    put(game, 5, 7, 3);
    expect(useLine(game)).toBe('throw');
    const events = run(game, 1);
    expect(events.filter((event) => event.type === 'cracked').map((event) => event.size)).toEqual([3, 2, 2]);
    expect(game.comets.every(({ size }) => size === 1)).toBe(true);
  });

  it('offers a throw only at something in reach of the end of the line', () => {
    const game = empty();
    hangCrystals(game, 1);
    const [{ x, y }] = game.line;
    expect(lineUse(game)).toBe('none');
    // Too far from the end of the line, whatever the tug itself could reach. A throw flies 7.5 m at most.
    put(game, x, y - 7.9);
    expect(lineUse(game)).toBe('none');
    game.comets[0].y = y - 6.6;
    expect(lineUse(game)).toBe('throw');
    // It would be gone before the throw arrives.
    game.comets[0].vy = -3;
    expect(lineUse(game)).toBe('none');
    // Still outside the field.
    game.comets.length = 0;
    put(game, -1.2, y, 2, 'ice', { entering: true });
    expect(lineUse(game)).toBe('none');
    game.comets[0].vx = 3;
    expect(lineUse(game)).toBe('throw');
  });

  it('offers the smuggler only when she is in reach, on the field, and has something to drop', () => {
    const game = empty();
    hangCrystals(game, 1);
    const [{ y }] = game.line;
    const smuggler = { id: 5, x: 5, y: y - 5, vx: 0, vy: 0, mode: 'come', time: 0, loot: 0, way: 1 } as NonNullable<Game['smuggler']>;
    const use = (init: Partial<typeof smuggler>) => {
      game.smuggler = { ...smuggler, ...init };
      return lineUse(game);
    };
    expect(use({})).toBe('throw');
    expect(use({ y: y - 9 })).toBe('none');
    // She flees off the field, as in the review: nothing is thrown away after her.
    expect(use({ x: 10.8, mode: 'flee', loot: 1, vx: 4 })).toBe('none');
    expect(use({ x: 9.6, mode: 'flee', loot: 1, vx: 4 })).toBe('none');
    expect(use({ mode: 'flee', loot: 1, vx: 4 })).toBe('throw');
    expect(use({ mode: 'flee', loot: 0 })).toBe('none');
    // Beyond an edge, she is not the one that the throw would meet on the other side.
    game.ship.x = game.line[0].x = 0.5;
    expect(use({ x: 9.5, y })).toBe('none');
    useLine(game);
    expect(game.line).toHaveLength(1);
    expect(types(game.events)).toEqual(['nothing']);
  });

  it('a throw that is offered goes there: it always meets a comet, on every sector', () => {
    let offered = 0;
    let refused = 0;
    for (const trip of ['proche', 'anneaux', 'large'] as const) for (let index = 0; index < 5; index++) for (let seed = 1; seed <= 30; seed++) {
      const game = start(seed, 'difficile', trip);
      for (let i = 0; i < index; i++) nextSector(game);
      Object.assign(game, { nextSmuggler: Infinity });
      launch(game);
      game.ship.calm = 99;
      run(game, 0.5 + (seed % 7) * 0.4);
      const what = seed % 2 ? 'crystal' : 'comet';
      game.line = [{ id: id++, what, kind: 'ice', hits: 3, x: game.ship.x, y: game.ship.y, vx: 0, vy: 0 }];
      if (lineUse(game) !== 'throw') {
        refused++;
        continue;
      }
      offered++;
      useLine(game);
      const met = run(game, 0.8).some((event) => (event.type === 'cracked' && event.by === 'throw') || event.type === 'dented' || event.type === 'opened');
      expect(met, `${trip} ${index + 1}, seed ${seed}`).toBe(true);
    }
    expect(offered).toBeGreaterThan(300);
    expect(refused).toBeGreaterThan(20);
  });

  it('a thrown comet strikes a hollow one once, and nothing else', () => {
    const game = empty();
    const hollow = put(game, 5, 8, 2, 'hollow');
    // One step before it touches both of them: one blow is for one of them.
    game.thrown.push({ id: 1, what: 'comet', kind: 'ice', x: 5, y: 9.4, vx: 0, vy: -10, life: 0.5 });
    game.smuggler = { id: 6, x: 5, y: 8.4, vx: 0, vy: 0, mode: 'come', time: 0, loot: 0, way: 1 };
    const told = types(run(game, 0.3));
    expect(game.thrown).toHaveLength(0);
    expect(told.filter((type) => type === 'dented')).toHaveLength(1);
    expect(told).not.toContain('opened');
    expect(told).not.toContain('caught');
    expect(game.comets).toEqual([hollow]);
    expect(hollow.hits).toBe(1);
  });

  it('a comet on the line cracks what it touches', () => {
    const game = empty();
    game.line.push({ id: 1, what: 'comet', kind: 'ice', hits: 3, x: 5, y: 12.9, vx: 0, vy: 0 });
    put(game, 5, 14, 2);
    expect(run(game, 0.05).find((event) => event.type === 'cracked')).toMatchObject({ by: 'swing', size: 2 });
    expect(game.line[0].hits).toBe(2);
  });

  it('says that there is nothing to catch, and throws a crystal without losing it', () => {
    const game = empty();
    useLine(game);
    expect(types(game.events)).toEqual(['nothing']);
    hangCrystals(game, 1);
    put(game, 5, 8, 1);
    expect(useLine(game)).toBe('throw');
    run(game, 1);
    expect(game.crystals.length + game.line.length).toBe(2);
  });
});

describe('blows', () => {
  it('the shield takes the first one, the hull the next, and the last sends the tug home', () => {
    const game = empty();
    const { hull } = game.ship;
    const blow = () => {
      game.ship.calm = 0;
      put(game, game.ship.x, game.ship.y - 0.7, 1, 'ice', { vy: 1 });
      return run(game, 0.05).filter((event) => event.type === 'hit');
    };
    expect(blow()).toMatchObject([{ shield: true }]);
    expect(game.ship).toMatchObject({ shield: false, hull });
    for (let left = hull - 1; left >= 0; left--) {
      expect(blow()).toMatchObject([{ shield: false }]);
      expect(game.ship.hull).toBe(left);
    }
    expect(game.phase).toBe('losing');
    run(game, 3);
    expect(game.phase).toBe('lost');
  });

  it('leaves time to get away, and the shield comes back', () => {
    const game = empty();
    put(game, 5, 11.4);
    run(game, 0.05);
    put(game, game.ship.x, game.ship.y, 2);
    expect(types(run(game, 0.5))).not.toContain('hit');
    game.comets.length = 0;
    expect(types(run(game, game.rules.recharge + 0.1))).toContain('shield');
    expect(game.ship.shield).toBe(true);
  });
});

describe('the smuggler', () => {
  const visited = () => {
    const game = empty();
    game.nextSmuggler = 0;
    hangCrystals(game, 3);
    game.ship.calm = 99;
    return game;
  };

  it('steals the end of the line, then flees', () => {
    const game = visited();
    const told = types(run(game, 14));
    expect(told).toContain('smuggler');
    expect(told).toContain('stolen');
    expect(game.line).toHaveLength(2);
  });

  it('dodges the hammer, except when she is busy with her hook', () => {
    const game = visited();
    let mode = '';
    const caught: string[] = [];
    for (let i = 0; i < 14 / STEP && caught.length === 0; i++) {
      mode = game.smuggler?.mode ?? '';
      stepGame(game, createHelm(), STEP);
      if (game.events.splice(0).some(({ type }) => type === 'caught')) caught.push(mode);
    }
    expect(caught).toEqual(['work']);
    expect(game.crystals.length).toBeGreaterThan(0);
  });
});

describe('sectors', () => {
  it('fifteen lessons, all different, in three trips, then an endless one that gets harder', () => {
    expect(new Set(SECTORS.map(({ id: name }) => name)).size).toBe(15);
    expect(Object.values(TRIPS).map(({ count }) => count)).toEqual([5, 5, 5, null]);
    const order = Array.from({ length: 15 }, (_, i) => sectorOf('sansfin', i).id);
    expect(new Set(order).size).toBe(15);
    expect(sectorOf('sansfin', 15).keep).toBeGreaterThan(sectorOf('sansfin', 0).keep);
  });

  it('the start of every sector is safe, for 2,000 seeds', () => {
    const levels = ['facile', 'moyen', 'difficile'] as const;
    let nearest = Infinity;
    for (let seed = 1; seed <= 2000; seed++) {
      for (const trip of ['proche', 'anneaux', 'large'] as const) {
        const game = start(seed, levels[seed % 3], trip);
        for (let index = 0; index < 5; index++) {
          if (index > 0) nextSector(game);
          if (game.index !== index || game.phase !== 'ready') throw new Error(`${trip}: sector ${index + 1} did not open`);
          for (const comet of game.comets) nearest = Math.min(nearest, distance(game.ship, comet) - radiusOf(comet));
          for (const loose of game.crystals) nearest = Math.min(nearest, distance(game.ship, loose));
        }
      }
    }
    expect(nearest).toBeGreaterThanOrEqual(SAFE_START);
  });

  it('nothing appears on the tug, at the start or later', () => {
    for (const trip of ['proche', 'anneaux', 'large'] as const) {
      for (let seed = 1; seed <= 12; seed++) {
        const game = start(seed, 'difficile', trip);
        for (const comet of game.comets) expect(distance(game.ship, comet)).toBeGreaterThan(3);
        launch(game);
        const known = new Set(game.comets.map((comet) => comet.id));
        run(game, 12, createHelm(), () => {
          for (const comet of game.comets) {
            if (known.has(comet.id)) continue;
            known.add(comet.id);
            // The others are pieces, calm at first, or clay.
            if (comet.entering) expect(distance(game.ship, comet, true)).toBeGreaterThan(radiusOf(comet) + SHIP_RADIUS + 1);
          }
        });
      }
    }
  });

  it('every arrival is announced, and comes in from outside', () => {
    const game = start(3, 'difficile', 'large');
    launch(game);
    let waiting = new Set<string>();
    run(game, 20, createHelm(), () => {
      for (const { x, y, entering, age, size } of game.comets) {
        if (!entering || age > STEP * 1.5) continue;
        expect(waiting.size).toBeGreaterThan(0);
        expect(x < 0 || x > WIDTH || y < 0 || y > DEPTH).toBe(true);
        expect(RADII[size]).toBeGreaterThan(0);
      }
      waiting = new Set(game.arrivals.map(({ side }) => side));
    });
  });

  it('the goal brings the next sector, which mends the hull', () => {
    const game = empty('facile');
    Object.assign(game.lighthouse, { x: 5, y: 12 });
    game.ship.hull = 1;
    hangCrystals(game, game.sector.goal);
    expect(types(run(game, 5))).toEqual(expect.arrayContaining(['delivered', 'clear', 'ready']));
    expect(game).toMatchObject({ phase: 'ready', index: 1, brought: 0 });
    expect(game.ship.hull).toBe(1 + game.rules.repair);
  });

  it('the goal is enough: a tug that leaves the light with crystals on its line does not have to come back', () => {
    const game = empty('facile');
    Object.assign(game.lighthouse, { x: 5, y: 12 });
    hangCrystals(game, 9);
    game.brought = game.sector.goal - 1;
    const told = run(game, 5, quiet(), () => {
      if (game.phase === 'play' && game.brought >= game.sector.goal) game.lighthouse.y = 3;
    });
    expect(types(told).filter((type) => type === 'delivered').length).toBeLessThan(9);
    expect(game).toMatchObject({ phase: 'ready', index: 1 });
  });

  it('comets keep coming: a sector can always be finished', () => {
    const game = empty();
    game.sector = { ...game.sector, keep: 4 };
    run(game, 6);
    expect(game.comets.length).toBeGreaterThan(0);
  });
});

it('the same seed and the same moves give the same round, and numbers stay finite', () => {
  const story = () => {
    const game = start(9, 'difficile', 'large');
    launch(game);
    const helm = { ...createHelm(), held: true };
    const lines: string[] = [];
    for (let i = 0; i < 1800 && !isOver(game); i++) {
      helm.goal = { x: 5 + Math.sin(i / 40) * 6, y: 8 + Math.cos(i / 55) * 9 };
      if (game.phase === 'ready') launch(game);
      if (i % 90 === 0) useLine(game);
      stepGame(game, helm, STEP);
      if (i % 60 === 0) lines.push(JSON.stringify([game.ship, game.comets, game.line, game.score]));
    }
    return lines;
  };
  const first = story();
  expect(first.join()).not.toMatch(/null|NaN/);
  expect(story()).toEqual(first);
});
