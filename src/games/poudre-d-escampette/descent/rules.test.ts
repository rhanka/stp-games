import { describe, expect, it } from 'vitest';
import { centre, COMBE_COURSE, COMBE_JUMPS, featuresAt, ground, LENGTH, LIPS, snow, STRIP, treesAt } from './course';
import { RIDERS, riderOf, SACHA } from './riders';
import { DT, POST_LIP, PRE_LIP, REST, speedOf, start, step, type Craft, type Input, type Ride } from './rules';
import { jumpZone, type Course } from './track';

function drive(craft: Craft, skill: number) {
  let r = start(craft);
  let fastest = 0;
  const jumps: number[] = [];
  const surfaces = new Set<string>();
  while (!r.finished && r.tick < 60 * 240) {
    const time = r.tick * DT;
    const [look, gain, drift] = [[4, 0.068, 0.59], [13, 0.073, 0.16], [22, 0.056, 0.06]][skill];
    const steer = (centre(r.s + look) - r.x) * gain - r.direction * 0.65 + Math.sin(time * 1.65) * drift;
    const crouch = skill === 2 || skill === 1 && (r.s > 310 && r.s < 1570);
    r = step(r, { steer, crouch, pop: false });
    if (r.event === 'jump') jumps.push(r.s);
    surfaces.add(snow(r.x, r.s));
    fastest = Math.max(fastest, speedOf(r) * 3.6);
  }
  return { r, seconds: r.tick * DT, fastest, jumps, surfaces: [...surfaces] };
}

const FLAT_COURSE: Course = {
  kind: 'combe',
  length: 500,
  halfWidth: 30,
  strip: 32,
  powderEdge: 25,
  snowBands: [],
  jumps: [],
  rails: [],
  centre: () => 0,
  ground: () => 0,
  grade: () => 0,
  snow: () => 'groomed',
  featuresAt: () => [],
};

describe('a fixed-step descent (B1 + C + F)', () => {
  it.each<Craft>(['skis', 'board'])('finishes at ordered times on %s with all four surfaces', (craft) => {
    const [weak, average, good] = [0, 1, 2].map((skill) => drive(craft, skill));
    expect([weak, average, good].every(({ r }) => r.finished && r.s === LENGTH)).toBe(true);
    expect(weak.seconds).toBeGreaterThan(average.seconds);
    expect(average.seconds).toBeGreaterThan(good.seconds);
    expect(average.seconds).toBeGreaterThan(74);
    expect(average.seconds).toBeLessThan(112);
    expect(good.fastest).toBeCloseTo(110);
    expect(new Set(good.surfaces)).toEqual(new Set(['powder', 'groomed', 'ice', 'crust']));
    expect(good.jumps.length).toBeGreaterThanOrEqual(8);
    expect(good).toEqual(drive(craft, 2));
    expect(step(good.r, REST)).toBe(good.r);
  });

  it('keeps a shallow carve while a hard turn breaks grip and slows down', () => {
    const follow = (initial: Ride, steer: number, frames: number) => {
      for (let i = 0; i < frames; i++) initial = step(initial, { ...REST, steer });
      return initial;
    };
    const base = start('skis');
    expect(base.speed * 3.6).toBeCloseTo(40);
    const carve = follow(base, 0.14, 60);
    const skid = follow(base, 1, 28);
    expect(carve.skid).toBeLessThan(0.02);
    expect(skid.skid).toBeGreaterThan(0.25);
    expect(skid.speed).toBeLessThan(follow(base, 0.14, 28).speed);
    expect(follow(base, 1, 10).edge).toBeGreaterThan(follow(start('board'), 1, 10).edge);
    const ice = follow({ ...base, s: 1040, x: centre(1040) }, 0.33, 45);
    const groomed = follow(base, 0.33, 45);
    expect(ice.skid).toBeGreaterThan(groomed.skid);
    expect(base).toEqual(start('skis'));
  });

  it('takes its automatic lip launch from the longitudinal grade even on a carve', () => {
    const pad = COMBE_JUMPS.find((p) => p.id === 'combe-jump-2')!;
    const s = pad.s - .08;
    const x = centre(s) + 6;
    const previous = { ...start('skis'), x, s, direction: .36, heading: .42, speed: 22, y: ground(x, s) };
    const next = step(previous, { ...REST, steer: .6 });
    expect(next.event).toBe('jump');
    expect(next.x).toBeGreaterThan(previous.x);
    const horizontal = Math.hypot(next.x - x, next.s - s) / DT;
    const expectedPassive = Math.min(1.9, pad.boost * 0.68);
    expect(next.vy).toBeCloseTo(horizontal * (ground(x, s) - ground(x, s - .55)) / .55 + expectedPassive, 9);
  });

  it('charges, pops, lands, falls on contact and quickly rides again', () => {
    let r = start('board');
    const frames = (n: number, input: Input = REST) => {
      for (let i = 0; i < n; i++) r = step(r, input);
    };
    frames(24, { ...REST, crouch: true });
    frames(1, { ...REST, pop: true });
    expect(r.event).toBe('jump');
    expect(r.air).toBe(true);
    for (let i = 0; i < 100 && r.air; i++) frames(1);
    expect(r.event).toBe('land');
    const hard = step({ ...start('board'), air: true, y: ground(0, 0) + 0.02, vy: -14 }, REST);
    expect(hard.event).toBe('fall');
    const absorbed = step({ ...start('board'), air: true, y: ground(0, 0) + 0.02, vy: -11, crouch: 1 }, { ...REST, crouch: true });
    expect(absorbed.event).toBe('land');
    const tree = treesAt(Math.floor(800 / STRIP))[0];
    r = { ...start('skis'), x: tree.x, s: tree.s - 0.3 };
    frames(1);
    expect(r.event).toBe('fall');
    expect(r.falls).toBe(1);
    frames(51);
    expect(r.event).toBe('recover');
    expect(r.fall).toBe(0);
    expect(r.speed * 3.6).toBeGreaterThanOrEqual(40);
  });

  it.each<Craft>(['skis', 'board'])('achieves >= 0.7 s airtime on flat snow from a full crouch on %s', (craft) => {
    let r = start(craft, FLAT_COURSE);
    for (let i = 0; i < 20; i++) r = step(r, { steer: 0, crouch: true, pop: false }, FLAT_COURSE);
    expect(r.charge).toBeCloseTo(1, 3);
    r = step(r, { steer: 0, crouch: false, pop: true }, FLAT_COURSE);
    expect(r.event).toBe('jump');
    expect(r.air).toBe(true);
    let ticks = 0;
    while (r.air && ticks < 120) {
      r = step(r, REST, FLAT_COURSE);
      ticks++;
    }
    expect(r.event).toBe('land');
    expect(ticks * DT).toBeGreaterThanOrEqual(0.7);
  });

  it('rewards timed thumb release before and just after a lip over passive ride-off', () => {
    const pad = COMBE_JUMPS.find((p) => p.id === 'combe-jump-2')!;
    const runLip = (releaseOffsetS: number | null) => {
      const startS = pad.s - 14;
      const x = centre(startS) + pad.xOffset;
      let r: Ride = { ...start('skis'), s: startS, x, y: ground(x, startS), speed: 20 };
      let maxAir = 0;
      let popped = false;
      for (let i = 0; i < 240; i++) {
        const steer = (centre(r.s + 6) + pad.xOffset - r.x) * 0.12 - r.direction * 0.7;
        const shouldPop = releaseOffsetS !== null && !popped && r.s >= pad.s + releaseOffsetS;
        const crouch = releaseOffsetS !== null && !popped && r.s >= pad.s - 10;
        if (shouldPop) popped = true;
        r = step(r, { steer, crouch: crouch && !shouldPop, pop: shouldPop });
        maxAir = Math.max(maxAir, r.y - ground(r.x, r.s));
        if (r.event === 'land' && r.s > pad.s) break;
      }
      return { maxAir, airTime: r.lastAirTime, falls: r.falls };
    };
    const passive = runLip(null);
    const preLip = runLip(-20 * (PRE_LIP * 0.5));
    const atLip = runLip(-0.3);
    const postLip = runLip(20 * (POST_LIP * 0.5));
    expect(passive.falls).toBe(0);
    expect(preLip.falls).toBe(0);
    expect(atLip.falls).toBe(0);
    expect(postLip.falls).toBe(0);
    expect(atLip.maxAir).toBeGreaterThan(passive.maxAir + 0.8);
    expect(preLip.maxAir).toBeGreaterThan(passive.maxAir + 0.5);
    expect(postLip.maxAir).toBeGreaterThan(passive.maxAir + 0.5);
    expect(atLip.airTime).toBeGreaterThan(passive.airTime + 0.25);
  });

  it('has natural jumps, wind lips, rollers and cliffs every 6-9 s with first jump within 8 s', () => {
    const kinds = new Set(COMBE_JUMPS.map((j) => j.kind));
    expect(kinds).toEqual(new Set(['roller', 'windlip', 'jump', 'cliff']));
    expect(COMBE_JUMPS.filter((j) => j.kind === 'cliff').length).toBe(3);
    expect(LIPS.length).toBe(COMBE_JUMPS.length);

    // First small jump reached within 8 s from start on both crafts.
    for (const craft of ['skis', 'board'] as const) {
      let r = start(craft);
      let firstJumpTime = Infinity;
      while (r.tick < 60 * 12) {
        const steer = (centre(r.s + 12) - r.x) * 0.08 - r.direction * 0.7;
        r = step(r, { steer, crouch: false, pop: false });
        if (r.event === 'jump') {
          firstJumpTime = r.tick * DT;
          break;
        }
      }
      expect(firstJumpTime, craft).toBeLessThan(8);
    }

    // Average spacing between features matches 6 to 9 s at typical cruising speed (~21 m/s).
    const avgGapM = (COMBE_JUMPS.at(-1)!.s - COMBE_JUMPS[0].s) / (COMBE_JUMPS.length - 1);
    const avgGapSec = avgGapM / 21;
    expect(avgGapSec).toBeGreaterThanOrEqual(6);
    expect(avgGapSec).toBeLessThanOrEqual(9);
  });

  it('keeps take-off and landing zones clear of collidable obstacles', () => {
    for (const pad of COMBE_JUMPS) {
      const zone = jumpZone(pad);
      const lo = Math.floor(zone.sMin / STRIP) - 1;
      const hi = Math.ceil(zone.sMax / STRIP) + 1;
      for (let strip = lo; strip <= hi; strip++) {
        for (const f of featuresAt(strip)) {
          if (f.kind === 'cliff') continue;
          const across = f.x - centre(f.s);
          // Edge warning flags sit outside halfWidth; nothing may sit inside the jump corridor.
          const inside = f.s >= zone.sMin && f.s <= zone.sMax && Math.abs(across - pad.xOffset) < pad.halfWidth;
          expect(inside, `${f.kind} at s=${f.s} across=${across.toFixed(1)} inside ${pad.id}`).toBe(false);
        }
      }
    }
  });

  it('does not fell the rider on tone-2 lip warning flags while regular slalom gates still collide', () => {
    const pad = COMBE_JUMPS.find((p) => p.id === 'combe-jump-2')!;
    const strip = Math.floor(pad.s / STRIP);
    const lipFlag = featuresAt(strip).find((f) => f.kind === 'gate' && f.tone === 2 && Math.abs(f.s - pad.s) < 1)!;
    expect(lipFlag).toBeDefined();
    let r: Ride = { ...start('skis'), x: lipFlag.x, s: lipFlag.s - 0.3, y: ground(lipFlag.x, lipFlag.s - 0.3), speed: 18 };
    for (let i = 0; i < 4; i++) r = step(r, REST, COMBE_COURSE);
    expect(r.falls).toBe(0);

    // Regular slalom gate (tone 0 or 1) still collides on direct impact
    let regularGate: ReturnType<typeof featuresAt>[number] | undefined;
    for (let k = 0; k < Math.ceil(LENGTH / STRIP) && !regularGate; k++) {
      regularGate = featuresAt(k).find((f) => f.kind === 'gate' && f.tone !== 2);
    }
    expect(regularGate).toBeDefined();
    let hit: Ride = { ...start('skis'), x: regularGate!.x, s: regularGate!.s - 0.3, y: ground(regularGate!.x, regularGate!.s - 0.3), speed: 18 };
    hit = step(hit, REST, COMBE_COURSE);
    expect(hit.event).toBe('fall');
  });

  it.each<Craft>(['skis', 'board'])('clears and lands every Combe jump, wind lip, roller and cliff inside table + landing at three speeds on %s', (craft) => {
    for (const pad of COMBE_JUMPS.filter((p) => p.kind === 'windlip')) expect(pad.landing, pad.id).toBe(42);
    for (const speed of [15, 21, 27]) {
      for (const pad of COMBE_JUMPS) {
        const startS = Math.max(0, pad.s - pad.approach - 6);
        const startX = centre(startS) + pad.xOffset;
        let r: Ride = { ...start(craft), s: startS, x: startX, y: ground(startX, startS), speed };
        let jumped = false;
        let landed = false;
        let popped = false;
        for (let i = 0; i < 300; i++) {
          const steer = (centre(r.s + 6) + pad.xOffset - r.x) * 0.14 - r.direction * 0.75;
          const shouldPop = !popped && r.s >= pad.s - 0.8 && !r.air;
          const crouch = !popped && r.s >= pad.s - 10 && !r.air;
          if (shouldPop) popped = true;
          r = step(r, { steer, crouch: crouch && !shouldPop, pop: shouldPop }, COMBE_COURSE);
          if (r.event === 'jump' && r.s >= pad.s - 2) jumped = true;
          if (jumped && r.event === 'land') { landed = true; break; }
          expect(r.falls, `${craft} v=${speed} on ${pad.id}`).toBe(0);
        }
        expect(jumped, `${craft} v=${speed} jumped ${pad.id}`).toBe(true);
        expect(landed, `${craft} v=${speed} landed ${pad.id}`).toBe(true);
        expect(r.s, `${craft} v=${speed} landed inside ${pad.id}`).toBeLessThanOrEqual(pad.s + pad.table + pad.landing);
      }
    }
  });

  it('runs pure step() within 0.15 ms per step over 5,000 ticks', () => {
    let r = start('skis');
    const t0 = performance.now();
    for (let i = 0; i < 5_000; i++) {
      if (r.finished) r = start('skis');
      const steer = (centre(r.s + 12) - r.x) * 0.07 - r.direction * 0.65;
      r = step(r, { steer, crouch: i % 120 < 40, pop: i % 120 === 40 }, COMBE_COURSE);
    }
    const perStepMs = (performance.now() - t0) / 5_000;
    expect(perStepMs).toBeLessThanOrEqual(0.15);
  });

  it('registers Sacha as a file-backed rider description', () => {
    expect(RIDERS).toEqual([SACHA]);
    expect(riderOf('sacha')).toBe(SACHA);
    expect(riderOf('unknown')).toBe(SACHA);
    expect(SACHA.assets.skis.near).toBeTruthy();
    expect(SACHA.assets.board.near).toBeTruthy();
  });
});
