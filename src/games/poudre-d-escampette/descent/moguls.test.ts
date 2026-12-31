import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createRecordingRenderer } from '../../../core/testing';
import { createRecordingRenderer3D } from '../../../gl3d/testing';
import { VIEW } from '../../../gl3d/testContext';
import alpineLater from '../later';
import createBosses from './bossesPart';
import { MOGUL_FIELD, MOGULS_COURSE, MOGULS_JUMPS, MOGULS_STRIP, mogulsCentre, mogulsFeaturesAt, mogulsGround, wornLineDistance } from './mogulsCourse';
import { stepMoguls } from './mogulsRules';
import { DT, start, type Craft, type Ride } from './rules';
import { setAlpineLater } from './run';
import { jumpZone } from './track';

beforeAll(() => setAlpineLater(alpineLater));
afterAll(() => setAlpineLater(undefined));

describe('Les Bosses — moguls run (B3)', () => {
  it('has asymmetric moguls, worn lines between them, two cleared jumps, and clear takeoff/landing zones', () => {
    expect(MOGULS_JUMPS).toHaveLength(2);
    // Asymmetric bump profile: crest occurs past midpoint of each 7.4 m cycle (longer uphill, steeper downhill drop).
    const baseS = 222; // 30 * 7.4
    const x = mogulsCentre(baseS) + 1.9;
    const uphill = MOGUL_FIELD.sample(x, baseS + 1.8).height;
    const peak = MOGUL_FIELD.sample(x, baseS + 4.7).height;
    const downhill = MOGUL_FIELD.sample(x, baseS + 6.6).height;
    expect(peak).toBeGreaterThan(0.35);
    expect(uphill).toBeGreaterThan(downhill);

    // Worn line sits lower and has higher trough reading than adjacent bump crests.
    const onLine = MOGUL_FIELD.sample(mogulsCentre(250), 250);
    const offLine = MOGUL_FIELD.sample(mogulsCentre(250) + 1.9, 250);
    expect(wornLineDistance(0, 250).dist).toBeLessThan(1);
    expect(onLine.trough).toBeGreaterThan(offLine.trough * 0.5);

    // No collidable obstacle inside either jump's takeoff or landing corridor.
    for (const pad of MOGULS_JUMPS) {
      const z = jumpZone(pad);
      const lo = Math.floor(z.sMin / MOGULS_STRIP) - 1;
      const hi = Math.ceil(z.sMax / MOGULS_STRIP) + 1;
      for (let k = lo; k <= hi; k++) {
        for (const f of mogulsFeaturesAt(k)) {
          const across = f.x - mogulsCentre(f.s);
          const inside = f.s >= z.sMin && f.s <= z.sMax && Math.abs(across - pad.xOffset) < pad.halfWidth;
          expect(inside, `${f.kind} at s=${f.s} inside ${pad.id}`).toBe(false);
        }
      }
    }
  });

  it.each<Craft>(['skis', 'board'])('absorbs bumps cleanly when pressing and throws the rider off line when not absorbing on %s', (craft) => {
    const runSegment = (absorb: boolean) => {
      let r: Ride = { ...start(craft, MOGULS_COURSE), s: 200, x: mogulsCentre(200) + 1.8, y: mogulsGround(mogulsCentre(200) + 1.8, 200), speed: 16 };
      let maxDrift = 0;
      for (let i = 0; i < 60 * 14 && !r.finished; i++) {
        const sample = MOGUL_FIELD.sample(r.x, r.s);
        const crouch = absorb && sample.crest > 0.2;
        const steer = (mogulsCentre(r.s + 8) + 1.8 - r.x) * 0.10 - r.direction * 0.6;
        r = stepMoguls(r, { steer, crouch, pop: false }, MOGULS_COURSE);
        maxDrift = Math.max(maxDrift, Math.abs(r.x - (mogulsCentre(r.s) + 1.8)));
      }
      return { absorbed: r.mogulsAbsorbed ?? 0, bucked: r.mogulsBucked ?? 0, maxDrift, distance: r.s - 200 };
    };

    const smooth = runSegment(true);
    const rough = runSegment(false);
    expect(smooth.absorbed).toBeGreaterThanOrEqual(8);
    expect(smooth.bucked).toBe(0);
    expect(rough.bucked).toBeGreaterThanOrEqual(6);
    expect(rough.maxDrift).toBeGreaterThan(smooth.maxDrift + 1.2);
  });

  it.each<Craft>(['skis', 'board'])('clears and lands both mogul jumps with a trick at three speeds on %s', (craft) => {
    for (const speed of [12, 16, 20]) {
      for (const pad of MOGULS_JUMPS) {
        const startS = pad.s - pad.approach - 6;
        const startX = mogulsCentre(startS);
        let r: Ride = { ...start(craft, MOGULS_COURSE), s: startS, x: startX, y: mogulsGround(startX, startS), speed };
        let jumped = false;
        let landed = false;
        let popped = false;
        for (let i = 0; i < 280; i++) {
          const steer = (mogulsCentre(r.s + 6) - r.x) * 0.14 - r.direction * 0.75;
          const shouldPop = !popped && r.s >= pad.s - 0.8 && !r.air;
          const crouch = !popped && r.s >= pad.s - 10 && !r.air;
          if (shouldPop) popped = true;
          const grab = r.air && r.airTime > 0.08 && r.airTime < 0.45 ? 'nose' as const : null;
          r = stepMoguls(r, { steer, crouch: crouch && !shouldPop, pop: shouldPop, grab }, MOGULS_COURSE);
          if (r.event === 'jump' && r.s >= pad.s - 2) jumped = true;
          if (jumped && (r.event === 'land' || r.event === 'trick')) { landed = true; break; }
          expect(r.falls, `${craft} v=${speed} on ${pad.id}`).toBe(0);
        }
        expect(jumped, `${craft} v=${speed} jumped ${pad.id}`).toBe(true);
        expect(landed, `${craft} v=${speed} landed ${pad.id}`).toBe(true);
        expect(r.trickScore, `${craft} v=${speed} scored trick on ${pad.id}`).toBeGreaterThan(0);
      }
    }
  });

  it.each<Craft>(['skis', 'board'])('finishes in 40 to 60 s on a careful absorbed run without tricks on %s', (craft) => {
    let r = start(craft, MOGULS_COURSE);
    let firstJumpTime = Infinity;
    while (!r.finished && r.tick < 60 * 120) {
      const steer = (mogulsCentre(r.s + 10) - r.x) * 0.10 - r.direction * 0.7;
      const sample = MOGUL_FIELD.sample(r.x, r.s);
      r = stepMoguls(r, { steer, crouch: sample.crest > 0.18, pop: false }, MOGULS_COURSE);
      if (r.event === 'jump' && firstJumpTime === Infinity) firstJumpTime = r.tick * DT;
    }
    const seconds = r.tick * DT;
    expect(r.finished).toBe(true);
    expect(r.falls).toBe(0);
    expect(seconds).toBeGreaterThanOrEqual(40);
    expect(seconds).toBeLessThanOrEqual(60);
    expect(firstJumpTime).toBeLessThan(8);
  });

  it('renders Les Bosses cleanly in both 2D and 3D within budgets', () => {
    const game2d = createBosses({ options: { vue: '2d', materiel: 'skis' }, random: () => 0 });
    const r2 = createRecordingRenderer(VIEW);
    game2d.render(r2);
    expect(r2.calls.length).toBeGreaterThan(20);
    game2d.dispose();

    const game3d = createBosses({ options: { vue: '3d', materiel: 'skis' }, random: () => 0 });
    const r3 = createRecordingRenderer3D(VIEW);
    game3d.render3d!(r3);
    expect(r3.stats().drawCalls).toBeLessThanOrEqual(40);
    expect(r3.stats().triangles).toBeLessThanOrEqual(100_000);
    game3d.dispose();
  });
});
