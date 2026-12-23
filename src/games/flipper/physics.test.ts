import { describe, expect, it } from 'vitest';
import { AXIS, BALL, compile, createSim, FLIPPER, LANE, LEVELS, PIVOT, TOP_SPEED, type Ball, type LevelName, type Sim, type SimEvent } from './physics';
import { TABLE_NAMES, TABLES } from './tables';
import type { PartDef, Table } from './tables/types';

/** A table with nothing but these parts above the lower third. At quick, a second of the simulation is a second. */
function small(parts: Record<string, PartDef>, more: Partial<Table> = {}, level: LevelName = 'quick', seed = 1): Sim {
  return createSim(compile({ id: 'small', sides: { left: 'left', right: 'right' }, story: [], ...more, parts }, level), seed);
}
/** Runs so many updates, or until `done`, and copies what happened. */
function run(sim: Sim, updates: number, done?: (e: SimEvent) => boolean) {
  const seen: (Omit<SimEvent, 'ball'> & { t: number })[] = [];
  for (let t = 1; t <= updates; t++) {
    sim.step();
    for (const { type, id, x, z, speed } of sim.events) seen.push({ type, id, x, z, speed, t });
    if (done && sim.events.some(done)) break;
  }
  return seen;
}
const about = (seen: ReturnType<typeof run>, id: string) => seen.filter((e) => e.id === id).map((e) => e.type);

describe('parts', () => {
  it('a bumper kicks at the least touch', () => {
    const sim = small({ drum: { kind: 'bumper', at: [0, 8] } });
    const ball = sim.add({ x: 0.01, z: 6.9 });
    const [hit] = run(sim, 60, (e) => e.type === 'hit');
    expect(hit).toMatchObject({ type: 'hit', id: 'drum' });
    expect(ball.vz).toBeLessThan(-0.89 * 17);
    expect(ball.vz).toBeGreaterThan(-1.12 * 17);
  });

  it('a target throws back a part of the speed, and is not there once switched off', () => {
    const plate: PartDef = { kind: 'target', p: [[-1, 8], [1, 8]] };
    const sim = small({ plate });
    const ball = sim.add({ x: 0, z: 9, vz: -20 });
    const [hit] = run(sim, 60, (e) => e.type === 'hit');
    expect(hit).toMatchObject({ type: 'hit', id: 'plate' });
    expect(ball.vz / hit.speed).toBeCloseTo(0.45, 1);

    const open = small({ plate });
    open.set('plate', false);
    const through = open.add({ x: 0, z: 9, vz: -20 });
    expect(run(open, 6)).toEqual([]);
    expect(through.z).toBeLessThan(8);
  });

  it('a flap lets a small ball in, and any ball out', () => {
    const parts: Record<string, PartDef> = { flap: { kind: 'target', p: [[-1, 8], [1, 8]], lets: 0.3, way: [0, 1] } };
    const goes = (ball: Partial<Ball>) => {
      const sim = small(parts);
      sim.size = ball.r!;
      const b = sim.add({ x: 0, ...ball });
      run(sim, 8);
      return b.z;
    };
    expect(goes({ r: 0.25, z: 9, vz: -20 })).toBeLessThan(8);
    expect(goes({ r: 0.36, z: 9, vz: -20 })).toBeGreaterThan(8);
    expect(goes({ r: 0.44, z: 7, vz: 20 })).toBeGreaterThan(8);
  });

  it('a lane tells the way of the ball by the sign of its speed', () => {
    const lane: PartDef = { kind: 'lane', p: [[-1, 8], [1, 8]] };
    const up = small({ lane });
    up.add({ x: 0, z: 9, vz: -20 });
    const [away] = run(up, 10);
    expect(away).toMatchObject({ type: 'pass', id: 'lane' });
    expect(away.speed).toBeGreaterThan(18);
    const down = small({ lane });
    down.add({ x: 0, z: 7, vz: 20 });
    expect(run(down, 10)[0].speed).toBeLessThan(-20);
  });

  it('a spinner turns with the speed of the ball, then stops by itself', () => {
    const sim = small({ wheel: { kind: 'spinner', p: [[-1, 8], [1, 8]] } });
    sim.add({ x: 0, z: 9, vz: -30 });
    run(sim, 4);
    const { index } = sim.world.byId.wheel;
    expect(sim.spin[index]).toBeGreaterThan(3.5);
    sim.balls.length = 0;
    const turns = run(sim, 600).filter((e) => e.type === 'spin');
    expect(turns.length).toBeGreaterThan(2);
    expect(turns).toHaveLength(Math.floor(sim.turns[index]));
    expect(sim.spin[index]).toBe(0);
  });

  it('a spot is passed once for each ball that rolls over it', () => {
    const sim = small({ disc: { kind: 'spot', at: [0, 8], r: 0.6 } });
    sim.add({ x: 0, z: 6, vz: 5 });
    expect(about(run(sim, 60), 'disc')).toEqual(['pass']);
  });

  it('a hole holds the ball, then throws it out', () => {
    const sim = small({ pit: { kind: 'hole', at: [0, 8], r: 0.5, hold: 1, out: [0, -1], speed: 12 } });
    const ball = sim.add({ x: 0, z: 7, vz: 5 });
    const [caught] = run(sim, 60, (e) => e.type === 'catch');
    expect([ball.x, ball.z, ball.vz]).toEqual([0, 8, 0]);
    const [left] = run(sim, 120, (e) => e.type === 'leave');
    expect([caught.id, left.id, left.t]).toEqual(['pit', 'pit', 60]);
    expect(ball.vz).toBeLessThan(-10);
  });

  it('a hole sends the ball to a rail', () => {
    const sim = small({
      door: { kind: 'hole', at: [0, 8], r: 0.5, hold: 0.1, to: 'tunnel', speed: 6 },
      tunnel: { kind: 'rail', path: [[0, 0, 8], [2, 0, 9], [2, 0, 11]], out: 3 },
    });
    sim.add({ x: 0, z: 7, vz: 5 });
    const seen = run(sim, 240, (e) => e.type === 'arrive');
    expect(seen.map((e) => `${e.type} ${e.id}`)).toEqual(['catch door', 'leave door', 'climb tunnel', 'arrive tunnel']);
  });

  it('a zone blows, pulls or turns, only while it is on', () => {
    const after = (zone: Partial<PartDef>, on = true) => {
      const sim = small({ air: { kind: 'zone', at: [0, 8], r: 4, ...zone } as PartDef });
      sim.set('air', on);
      const b = sim.add({ x: 1, z: 8 });
      run(sim, 20);
      return b.x;
    };
    expect(after({ wind: [6, 0] })).toBeGreaterThan(1.2);
    expect(after({ pull: 30 })).toBeLessThan(0.8);
    expect(after({ wind: [6, 0] }, false)).toBe(1);
  });

  describe('a ramp', () => {
    const ramp: PartDef = { kind: 'rail', mouth: [[-0.8, 9], [0.8, 9]], wide: 1.1, solid: 0.9, out: 5, path: [[0, 0, 9], [0, 0.6, 7], [0, 1.5, 4], [1.5, 1.5, 3], [3, 0.1, 6]] };
    it('lets a strong shot climb, and a weak one roll back', () => {
      const shoot = (vz: number) => {
        const sim = small({ ramp });
        const ball = sim.add({ x: 0, z: 9.8, vz });
        const seen = run(sim, 240, (e) => e.type === 'back' || e.type === 'arrive');
        return { types: about(seen, 'ramp'), ball };
      };
      const strong = shoot(-32);
      expect(strong.types).toEqual(['climb', 'arrive']);
      expect(strong.ball.x).toBeGreaterThan(2.5);
      expect(strong.ball.y).toBe(0);
      const weak = shoot(-14);
      expect(weak.types).toEqual(['climb', 'back']);
      expect(weak.ball.vz).toBeGreaterThan(5);
    });
    it('is a wall for the ball that comes from the side', () => {
      const sim = small({ ramp });
      const ball = sim.add({ x: -3, z: 7.6, vx: 25 });
      let most = -9;
      for (let i = 0; i < 40; i++) {
        sim.step();
        if (!ball.rail) most = Math.max(most, ball.x);
      }
      expect(most).toBeLessThan(-0.5);
    });
  });

  it('a ride takes its time whatever the speed, and the flipper held chooses its end', () => {
    const end = (x: number): PartDef => ({ kind: 'rail', path: [[0, 1, 6], [x / 2, 0.6, 7], [x, 0, 8]], out: 3 });
    const parts: Record<string, PartDef> = {
      carpet: { kind: 'rail', mouth: [[-0.8, 9], [0.8, 9]], ride: 1.5, path: [[0, 0, 9], [0, 1, 7], [0, 1, 6]], fork: ['west', 'middle', 'east'] },
      west: end(-2), middle: end(0.5), east: end(2),
    };
    for (const [side, id] of [[-1, 'west'], [null, 'middle'], [0, 'middle'], [1, 'east']] as const) {
      for (const vz of [-8, -40]) {
        const sim = small(parts);
        sim.add({ x: 0, z: 9.3, vz });
        if (side !== null) sim.hold(side, true);
        const seen = run(sim, 240, (e) => e.id === id && e.type === 'arrive');
        expect(about(seen, id)).toEqual(['climb', 'arrive']);
        const at = (type: string) => seen.find((e) => e.id === 'carpet' && e.type === type)!.t;
        expect(Math.abs(at('arrive') - at('climb') - 90)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('a rail lands on the second floor, where the first one stops nothing', () => {
    const sim = small({
      flight: { kind: 'rail', mouth: [[-0.8, 9], [0.8, 9]], path: [[0, 0, 9], [0, 0.4, 7], [0, 0.4, 4]], out: 1, lands: 1 },
      below: { kind: 'target', p: [[-1, 5], [1, 5]] },
    }, { floors: [{}, { pull: 4 }] });
    const ball = sim.add({ x: 0, z: 9.3, vz: -20 });
    run(sim, 120, (e) => e.type === 'arrive');
    expect(ball.floor).toBe(1);
    expect(about(run(sim, 90), 'below')).toEqual([]);
    expect(ball.z).toBeGreaterThan(6);
  });
});

describe('the machine', () => {
  it.each([['calm', 96], ['classic', 79], ['quick', 71]] as const)('a flipper rises at %s in %i ms', (level, ms) => {
    const sim = small({}, {}, level);
    sim.hold(-1, true);
    const [left, right] = sim.flippers;
    let t = 0;
    for (let a = -1; left.a > a; t++) {
      ({ a } = left);
      sim.step();
    }
    t--; // the update that changes nothing
    expect(Math.abs((t * 1000) / 60 - ms)).toBeLessThan(17);
    expect(left.a).toBeCloseTo(((FLIPPER.rest + FLIPPER.up) * Math.PI) / 180, 10);
    expect(right.a).toBe(0);
    sim.hold(0, false);
    run(sim, 30);
    expect(left.a).toBe(0);
  });

  it('a flipper sends the ball to the far end, and helps only towards a lit goal', () => {
    const shoot = (level: LevelName, goals: Sim['goals']) => {
      const sim = small({}, {}, level);
      sim.goals = goals;
      const ball = sim.add({ x: -2.2, z: 17.6 });
      run(sim, 10);
      sim.hold(-1, true);
      const seen = run(sim, 30, (e) => e.type === 'shot');
      return { shot: seen.at(-1)!, angle: Math.atan2(ball.vx, -ball.vz), ball };
    };
    const plain = shoot('calm', []);
    expect(plain.shot).toMatchObject({ type: 'shot', id: 'left' });
    expect(plain.shot.speed).toBeGreaterThan(15);
    const far = { x: plain.ball.x + 8 * Math.tan(plain.angle + 0.1), z: plain.ball.z - 8 };
    expect(shoot('calm', [far]).angle).not.toBe(plain.angle);
    expect(shoot('calm', [far]).shot.speed).toBeCloseTo(plain.shot.speed, 9);
    expect(shoot('quick', [far]).angle).toBe(shoot('quick', []).angle);
  });

  it('a sling tires, so no ball goes from one to the other for ever', () => {
    const kicked = (more: Partial<Ball>) => {
      const sim = small({});
      const ball = sim.add({ x: AXIS - 1.2, z: 15.2, vx: -8, ...more });
      expect(run(sim, 20, (e) => e.type === 'hit')[0].id).toBe('slingL');
      return { speed: Math.sqrt(ball.vx * ball.vx + ball.vz * ball.vz), row: ball.row };
    };
    const [first, third, fifth] = [{}, { row: 2, kickedAt: 0 }, { row: 4, kickedAt: 0 }].map(kicked);
    expect([first.row, third.row, fifth.row]).toEqual([1, 3, 4]);
    expect(first.speed).toBeGreaterThan(third.speed + 2);
    expect(third.speed).toBeGreaterThanOrEqual(fifth.speed);
    expect(kicked({ row: 4, kickedAt: -9 }).row).toBe(1); // after a rest, a new row begins
  });

  it('a pull takes the ball out of its lane, and a push needs a rest', () => {
    for (const pull of [0, 0.25, 0.6, 1]) {
      const sim = small({});
      const ball = sim.add();
      run(sim, 30);
      expect(ball.x).toBeGreaterThan(LANE);
      expect(sim.launch(pull)).toBe(true);
      run(sim, 120);
      expect(ball.x, `pull ${pull}`).toBeLessThan(LANE);
    }
    const sim = small({});
    const ball = sim.add({ x: 0, z: 8 });
    expect(sim.launch(1)).toBe(false);
    expect([sim.nudge(1, 0), sim.nudge(1, 0)]).toEqual([true, false]);
    expect(ball.vx).toBe(3.2);
    run(sim, 43);
    expect(sim.nudge(-1, 0)).toBe(true);
  });

  it('loses a ball between the flippers only, and takes it away', () => {
    const sim = small({});
    sim.add({ x: AXIS, z: 17 });
    const lost = run(sim, 120).at(-1)!;
    expect(lost).toMatchObject({ type: 'lost', id: 'drain' });
    expect(Math.abs(lost.x - AXIS)).toBeLessThan(PIVOT.x);
    expect(sim.balls).toEqual([]);
  });

  it('two balls bounce on each other', () => {
    const sim = small({});
    const [a, b] = [sim.add({ x: -1, z: 8, vx: 10 }), sim.add({ x: 1, z: 8, vx: -10 })];
    run(sim, 12);
    expect(a.vx).toBeLessThan(0);
    expect(b.vx).toBeGreaterThan(0);
    expect(b.x - a.x).toBeGreaterThan(2 * BALL);
  });

  it('pushes a ball that rests for 3 s where no flipper reaches', () => {
    const sim = small({}, { walls: [{ p: [[-1, 8], [0, 9], [1, 8]] }] });
    sim.add({ x: 0, z: 8 });
    const [stuck] = run(sim, 400, (e) => e.type === 'stuck');
    expect(stuck.t).toBeGreaterThan(180);
    expect(sim.stuck).toBe(1);
  });

  it('keeps every ball inside, at the top speed and in every direction', () => {
    const world = compile(TABLES['treasure-island'], 'quick');
    for (let i = 0; i < 300; i++) {
      const sim = createSim(world, i);
      const angle = i * 2.4;
      const b = sim.add({ x: -0.4 + (i % 5) * 0.4, z: 9 + (i % 7) * 0.5, vx: TOP_SPEED * Math.cos(angle), vz: TOP_SPEED * Math.sin(angle) });
      for (let t = 0; t < 90 && b.live; t++) {
        sim.step();
        if (!b.rail) expect(Math.abs(b.x) < 5 && b.z > 0 && b.z < 21.4, `ball ${i}`).toBe(true);
      }
    }
  });
});

describe('a step', () => {
  it.each(TABLE_NAMES)('is the same again from the same seed on %s', (name) => {
    const world = compile(TABLES[name]);
    const play = (seed: number) => {
      const sim = createSim(world, seed);
      sim.add();
      const way: number[] = [];
      for (let t = 0; t < 900; t++) {
        if (t % 200 === 30) sim.launch(0.8);
        if (t % 40 < 2) sim.hold(0, t % 40 === 0);
        sim.step();
        for (const b of sim.balls) way.push(b.x, b.z, b.vx, b.vz);
      }
      return way;
    };
    expect(play(4)).toEqual(play(4));
  });

  it('makes no object: the events and the state are the same ones again', () => {
    const sim = small({ wheel: { kind: 'spinner', p: [[-5, 9], [4.2, 9]] }, drum: { kind: 'bumper', at: [-0.4, 13] } });
    const ball = sim.add({ x: -0.39, z: 6 });
    const state = [sim.events, sim.balls, sim.flippers, sim.on, sim.spin, sim.turns, sim.goals, sim.feel, ...sim.flippers];
    const events = new Set<SimEvent>();
    let said = 0;
    let most = 0;
    for (let t = 0; t < 1200; t++) {
      sim.hold(0, t % 40 < 10);
      sim.step();
      for (const e of sim.events) events.add(e);
      said += sim.events.length;
      most = Math.max(most, sim.events.length);
      if (!ball.live) sim.balls.push(Object.assign(ball, { live: true, x: -0.39, z: 6, vx: 0, vz: 0 }));
    }
    expect(said).toBeGreaterThan(30);
    expect(events.size).toBe(most);
    [sim.events, sim.balls, sim.flippers, sim.on, sim.spin, sim.turns, sim.goals, sim.feel, ...sim.flippers].forEach((v, i) => expect(v).toBe(state[i]));
  });

  it('uses only operations that give the same bits everywhere', () => {
    const code = Object.values(import.meta.glob<string>(['./physics.ts', './rules.ts'], { query: '?raw', import: 'default', eager: true }))
      .join('\n').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
    const used = new Set([...code.matchAll(/Math\.(\w+)/g)].map((m) => m[1]));
    expect([...used].sort()).toEqual(['abs', 'floor', 'max', 'min', 'round', 'sqrt']);
    expect(code).not.toMatch(/\*\*|Float32Array|Date|performance|toFixed/);
  });

  it('lasts the same share of a second in each level', () => {
    for (const level of ['calm', 'classic', 'quick'] as const) {
      const sim = small({}, {}, level);
      run(sim, 60);
      expect(sim.time).toBeCloseTo(LEVELS[level].pace, 9);
    }
  });
});
