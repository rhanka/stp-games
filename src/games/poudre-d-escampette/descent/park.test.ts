import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createRecordingRenderer } from '../../../core/testing';
import { createRecordingRenderer3D } from '../../../gl3d/testing';
import { VIEW } from '../../../gl3d/testContext';
import alpineLater from '../later';
import createPark from './parkPart';
import { HALF_PIPE, PARK_COURSE, PARK_JUMPS, PARK_LENGTH, PARK_RAILS, PARK_STRIP, parkCentre, parkFeaturesAt, parkGround, railZone } from './parkCourse';
import { stepPark } from './parkRules';
import { DT, REST, start, type Craft, type Ride } from './rules';
import { setAlpineLater } from './run';
import { jumpZone } from './track';

beforeAll(() => setAlpineLater(alpineLater));
afterAll(() => setAlpineLater(undefined));

describe('Le Snowpark at night under floodlights (B2)', () => {
  it('has three kicker sizes, flat & kinked rails, box, quarter pipe, half pipe, night lighting, and easy/hard pairs', () => {
    expect(PARK_COURSE.night).toBe(true);
    const jumpKinds = new Set(PARK_JUMPS.map((j) => j.kind));
    expect(jumpKinds).toEqual(new Set(['kicker-s', 'kicker-m', 'kicker-l', 'quarter', 'halfpipe-wall']));
    const railKinds = new Set(PARK_RAILS.map((r) => r.kind));
    expect(railKinds).toEqual(new Set(['box', 'rail-flat', 'rail-kink']));
    expect(HALF_PIPE.sEnd).toBeGreaterThan(HALF_PIPE.sStart + 150);

    // Every zone along the line pairs an easy (left) and a hard (right) module side by side.
    const modules = [
      ...PARK_JUMPS.map((j) => ({ s: j.s, tier: j.tier, x: j.xOffset })),
      ...PARK_RAILS.map((r) => ({ s: (r.sStart + r.sEnd) * 0.5, tier: r.tier, x: r.xOffset })),
    ];
    for (const m of modules) {
      const partner = modules.find((other) => other !== m && Math.abs(other.s - m.s) < 25 && other.tier !== m.tier && Math.sign(other.x) !== Math.sign(m.x));
      expect(partner, `module at s=${m.s} tier=${m.tier} has side-by-side partner`).toBeDefined();
    }

    // Kickers have a table and a landing that falls away below the table height.
    for (const pad of PARK_JUMPS.filter((j) => j.kind.startsWith('kicker-'))) {
      expect(pad.table).toBeGreaterThanOrEqual(4);
      const x = parkCentre(pad.s) + pad.xOffset;
      const lipY = parkGround(x, pad.s);
      const tableMidY = parkGround(parkCentre(pad.s + pad.table * 0.5) + pad.xOffset, pad.s + pad.table * 0.5);
      const landingMidY = parkGround(parkCentre(pad.s + pad.table + pad.landing * 0.5) + pad.xOffset, pad.s + pad.table + pad.landing * 0.5);
      const baseSlope = -0.215;
      // Landing mid drops significantly steeper than base slope compared to the table.
      const tableDrop = lipY - tableMidY;
      const landingDrop = tableMidY - landingMidY;
      expect(landingDrop / (pad.table * 0.5 + pad.landing * 0.5)).toBeGreaterThan(-baseSlope + 0.04);
      expect(tableDrop).toBeGreaterThan(0);
    }

    // Floodlights line the park throughout the run.
    let lights = 0;
    for (let k = 0; k < Math.ceil(PARK_LENGTH / PARK_STRIP); k++) {
      lights += parkFeaturesAt(k).filter((f) => f.kind === 'light').length;
    }
    expect(lights).toBeGreaterThanOrEqual(40);
  });

  it('keeps take-off, landing and rail zones clear of obstacles', () => {
    const checkZone = (z: { sMin: number; sMax: number; xMin: number; xMax: number }, label: string) => {
      const lo = Math.floor(z.sMin / PARK_STRIP) - 1;
      const hi = Math.ceil(z.sMax / PARK_STRIP) + 1;
      for (let k = lo; k <= hi; k++) {
        for (const f of parkFeaturesAt(k)) {
          const across = f.x - parkCentre(f.s);
          const inside = f.s >= z.sMin && f.s <= z.sMax && across > z.xMin + 2.2 && across < z.xMax - 2.2;
          expect(inside, `${f.kind} at s=${f.s} across=${across.toFixed(1)} inside ${label}`).toBe(false);
        }
      }
    };
    for (const pad of PARK_JUMPS) checkZone(jumpZone(pad), pad.id);
    for (const rail of PARK_RAILS) checkZone(railZone(rail), rail.id);
  });

  it.each<Craft>(['skis', 'board'])('clears and lands every kicker, quarter pipe and halfpipe wall at three speeds on %s', (craft) => {
    for (const speed of [14, 18, 23]) {
      for (const pad of PARK_JUMPS) {
        const startS = Math.max(0, pad.s - pad.approach - 6);
        const startX = parkCentre(startS) + pad.xOffset;
        let r: Ride = { ...start(craft, PARK_COURSE), s: startS, x: startX, y: parkGround(startX, startS), speed };
        let jumped = false;
        let landed = false;
        let popped = false;
        for (let i = 0; i < 320; i++) {
          const steer = (parkCentre(r.s + 6) + pad.xOffset - r.x) * 0.14 - r.direction * 0.75;
          const shouldPop = !popped && r.s >= pad.s - 0.8 && !r.air;
          const crouch = !popped && r.s >= pad.s - 10 && !r.air;
          if (shouldPop) popped = true;
          r = stepPark(r, { steer, crouch: crouch && !shouldPop, pop: shouldPop }, PARK_COURSE);
          if (r.event === 'jump' && r.s >= pad.s - 2) jumped = true;
          if (jumped && r.event === 'land') { landed = true; break; }
          expect(r.falls, `${craft} v=${speed} on ${pad.id}`).toBe(0);
        }
        expect(jumped, `${craft} v=${speed} jumped ${pad.id}`).toBe(true);
        expect(landed, `${craft} v=${speed} landed ${pad.id}`).toBe(true);
      }
    }
  });

  it.each<Craft>(['skis', 'board'])('rides every box, flat rail and kinked rail cleanly at three speeds on %s', (craft) => {
    for (const speed of [13, 17, 21]) {
      for (const rail of PARK_RAILS) {
        const startS = rail.sStart - 4;
        const startX = parkCentre(startS) + rail.xOffset;
        let r: Ride = { ...start(craft, PARK_COURSE), s: startS, x: startX, y: parkGround(startX, startS) + 0.5, vy: 1.5, speed, air: true };
        let slid = false;
        let banked = false;
        for (let i = 0; i < 240; i++) {
          const steer = r.railId
            ? -Math.sign(r.railBalance ?? 0) * Math.min(1, Math.abs(r.railBalance ?? 0) * 2.8)
            : (parkCentre(r.s + 4) + rail.xOffset - r.x) * 0.12;
          r = stepPark(r, { ...REST, steer }, PARK_COURSE);
          if (r.railId === rail.id) slid = true;
          if (slid && r.event === 'trick') { banked = true; break; }
          expect(r.falls, `${craft} v=${speed} on ${rail.id}`).toBe(0);
        }
        expect(slid, `${craft} v=${speed} slid ${rail.id}`).toBe(true);
        expect(banked, `${craft} v=${speed} banked ${rail.id}`).toBe(true);
      }
    }
  });

  it.each<Craft>(['skis', 'board'])('reaches the finish in 60 to 90 s on a careful run without tricks on %s', (craft) => {
    let r = start(craft, PARK_COURSE);
    while (!r.finished && r.tick < 60 * 150) {
      const steer = (parkCentre(r.s + 12) - r.x) * 0.08 - r.direction * 0.7;
      r = stepPark(r, { steer, crouch: false, pop: false }, PARK_COURSE);
    }
    const seconds = r.tick * DT;
    expect(r.finished).toBe(true);
    expect(r.falls).toBe(0);
    expect(seconds).toBeGreaterThanOrEqual(60);
    expect(seconds).toBeLessThanOrEqual(90);

    // First small jump is reachable within 8 s of start on the easy line!
    let firstJump = start(craft, PARK_COURSE);
    let jumpTime = Infinity;
    while (firstJump.tick < 60 * 12) {
      const steer = (parkCentre(firstJump.s + 8) - 5.5 - firstJump.x) * 0.12 - firstJump.direction * 0.7;
      firstJump = stepPark(firstJump, { steer, crouch: false, pop: false }, PARK_COURSE);
      if (firstJump.event === 'jump') { jumpTime = firstJump.tick * DT; break; }
    }
    expect(jumpTime, craft).toBeLessThan(8);
  });

  it('renders the night snowpark cleanly in both 2D and 3D within triangle/draw budgets', () => {
    const game2d = createPark({ options: { vue: '2d', materiel: 'board' }, random: () => 0 });
    const r2 = createRecordingRenderer(VIEW);
    game2d.render(r2);
    expect(r2.calls.length).toBeGreaterThan(20);
    game2d.dispose();

    const game3d = createPark({ options: { vue: '3d', materiel: 'board' }, random: () => 0 });
    const r3 = createRecordingRenderer3D(VIEW);
    game3d.render3d!(r3);
    const stats = r3.stats();
    expect(stats.drawCalls).toBeLessThanOrEqual(40);
    expect(stats.triangles).toBeLessThanOrEqual(100_000);
    game3d.dispose();
  });
});
