import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createRecordingRenderer } from '../../../core/testing';
import { createRecordingRenderer3D } from '../../../gl3d/testing';
import { createPerspectiveCamera } from '../../../gl3d/camera';
import { VIEW } from '../../../gl3d/testContext';
import { placeWide } from '../../../shell/placeBoard';
import alpineLater from '../later';
import createCombe from '../parts/combe';
import { createHand } from './hand';
import { drawAlpineHud } from './hud';
import { stepPark } from './parkRules';
import { drawSacha } from './rider';
import { DT, REST, start, step, type Craft, type Input, type Ride } from './rules';
import { setAlpineLater } from './run';
import { drawTrickBadge, evaluateTrick, formatTrickName, type GrabKind } from './tricks';
import type { Course, RailPad } from './track';
import { fr as combeTexts } from '../stories/combe';

beforeAll(() => setAlpineLater(alpineLater));
afterAll(() => setAlpineLater(undefined));

function flatCourse(rails: readonly RailPad[] = [], flipAllowed = true): Course {
  return {
    kind: 'park',
    length: 600,
    halfWidth: 25,
    strip: 32,
    powderEdge: 22,
    snowBands: [],
    jumps: [
      { id: 'test-small', kind: 'kicker-s', s: 40, xOffset: 0, halfWidth: 6, approach: 12, table: 4, landing: 20, height: 1.4, boost: 2.0, flipAllowed: false },
      { id: 'test-big', kind: 'kicker-l', s: 120, xOffset: 0, halfWidth: 6, approach: 18, table: 8, landing: 32, height: 2.6, boost: 3.4, flipAllowed },
    ],
    rails,
    centre: () => 0,
    ground: (_x, s) => -0.34 * s,
    grade: (_x, _s, _span, across) => (across ? 0 : -0.34),
    snow: () => 'groomed',
    featuresAt: () => [],
  };
}

function airborne(craft: Craft, vy: number, flipAllowed: boolean, course = flatCourse()): Ride {
  const base = start(craft, course);
  return { ...base, s: 50, y: course.ground(0, 50) + 0.1, vy, speed: 18, air: true, flipAllowed };
}

describe('one-thumb trick gestures (D)', () => {
  it('separates hold-still nose grab (< 12 px for 6 ticks), 12-35 px dead buffer, and >= 36 px spin/flip slides', () => {
    const hand = createHand();
    const ptr = (phase: 'down' | 'move' | 'up', x: number, y: number) =>
      hand.input({ type: 'pointer', phase, x, y }, 1);

    // Sideways right slide (>= 36 px, >= 1.25x cross-axis) -> spin +1
    ptr('down', 100, 200);
    ptr('move', 136, 228); // ax=36, ay=28 (36 >= 35)
    expect(hand.read(true)).toMatchObject({ spin: 1, flip: 0, grab: null });
    ptr('up', 136, 228);

    // Sideways left slide -> spin -1
    ptr('down', 100, 200);
    ptr('move', 64, 198);
    expect(hand.read(true)).toMatchObject({ spin: -1, flip: 0, grab: null });
    ptr('up', 64, 198);

    // Up slide -> frontflip (-1); down slide -> backflip (+1)
    ptr('down', 100, 200);
    ptr('move', 102, 164);
    expect(hand.read(true)).toMatchObject({ spin: 0, flip: -1, grab: null });
    ptr('up', 102, 164);

    ptr('down', 100, 200);
    ptr('move', 98, 236);
    expect(hand.read(true)).toMatchObject({ spin: 0, flip: 1, grab: null });
    ptr('up', 98, 236);

    // Hold still (< 12 px) needs 6 ticks (0.10 s) and triggers only nose grab
    for (const [dx, dy] of [[0, 0], [8, 8]] as const) {
      ptr('down', 100, 200);
      if (dx || dy) ptr('move', 100 + dx, 200 + dy);
      for (let i = 0; i < 5; i++) expect(hand.read(true).grab, `tick ${i + 1}`).toBeNull();
      expect(hand.read(true), `dx=${dx} dy=${dy}`).toMatchObject({ spin: 0, flip: 0, grab: 'nose' });
      ptr('up', 100 + dx, 200 + dy);
    }

    // Neutral dead buffer (12-35 px) and ambiguous diagonals trigger nothing even when held
    for (const [dx, dy] of [[12, 0], [0, -16], [0, 16], [-24, 0], [35, 0], [0, -35], [36, 36], [36, 30]] as const) {
      ptr('down', 100, 200);
      ptr('move', 100 + dx, 200 + dy);
      for (let i = 0; i < 10; i++) {
        expect(hand.read(true), `dx=${dx} dy=${dy} tick=${i}`).toMatchObject({ spin: 0, flip: 0, grab: null });
      }
      ptr('up', 100 + dx, 200 + dy);
    }

    // Keyboard grab triggers nose only regardless of direction keys
    hand.input({ type: 'action', action: 'primary', phase: 'down' }, 1);
    hand.input({ type: 'action', action: 'down', phase: 'down' }, 1);
    expect(hand.read(true)).toMatchObject({ spin: 0, flip: 0, grab: 'nose' });
    hand.release();
  });

  it('measures thumb travel in CSS pixels at pixels = 2.4 (flat tablet scale)', () => {
    const px = 2.4;
    const hand = createHand();
    const ptr = (phase: 'down' | 'move' | 'up', x: number, y: number) =>
      hand.input({ type: 'pointer', phase, x, y }, px);

    // Steering on snow: 6 CSS px deadzone (2.5 u) and 69 CSS px full lock (28.75 u).
    ptr('down', 100, 200);
    ptr('move', 102.5, 200);
    expect(hand.read(false).steer).toBe(0);
    ptr('move', 128.75, 200);
    expect(hand.read(false).steer).toBeCloseTo(1, 5);
    ptr('up', 128.75, 200);

    // Air spin at 36 CSS px = 15 logical units (not 36 logical units).
    ptr('down', 100, 200);
    ptr('move', 115, 200);
    expect(hand.read(true)).toMatchObject({ spin: 1, flip: 0, grab: null });
    ptr('move', 85, 200);
    expect(hand.read(true)).toMatchObject({ spin: -1, flip: 0, grab: null });
    ptr('up', 85, 200);

    // Air flips at +/- 15 logical units (36 CSS px).
    ptr('down', 100, 200);
    ptr('move', 100, 185);
    expect(hand.read(true)).toMatchObject({ spin: 0, flip: -1, grab: null });
    ptr('move', 100, 215);
    expect(hand.read(true)).toMatchObject({ spin: 0, flip: 1, grab: null });
    ptr('up', 100, 215);

    // Hold-still grab under 12 CSS px (< 5 u): 4 u = 9.6 CSS px triggers nose grab after 6 ticks.
    ptr('down', 100, 200);
    ptr('move', 104, 200);
    for (let i = 0; i < 5; i++) expect(hand.read(true).grab).toBeNull();
    expect(hand.read(true)).toMatchObject({ spin: 0, flip: 0, grab: 'nose' });
    ptr('up', 104, 200);

    // Neutral dead buffer (12–35 CSS px = 5..14.5 u): triggers neither grab nor spin/flip.
    for (const [dx, dy] of [[5, 0], [10, 0], [14.5, 0], [0, -14.5]] as const) {
      ptr('down', 100, 200);
      ptr('move', 100 + dx, 200 + dy);
      for (let i = 0; i < 8; i++) {
        expect(hand.read(true), `dx=${dx} dy=${dy}`).toMatchObject({ spin: 0, flip: 0, grab: null });
      }
      ptr('up', 100 + dx, 200 + dy);
    }

    // Flat-screen Bowl round (placeWide bar=true) and flat lesson (bar=false) both receive scale = 2.4 directly in shape.pixels before render().
    for (const bar of [true, false]) {
      const { shape, scale } = placeWide({ width: 1256, height: 816 }, 340, null, bar);
      expect(scale).toBeCloseTo(px, 9);
      expect(shape.pixels).toBeCloseTo(px, 9);
      const did: string[] = [];
      const round = createCombe({ options: { vue: '2d', materiel: 'board' }, prepared: 'lesson:trick', random: () => 0, did: (a) => did.push(a) });
      round.fit!(shape);
      round.input({ type: 'pointer', phase: 'down', x: 100, y: 170 });
      round.input({ type: 'pointer', phase: 'move', x: 115, y: 170 }); // 15 u * 2.4 = 36 CSS px
      for (let i = 0; i < 15; i++) round.update(DT);
      expect(did, `bar=${bar}`).toContain('tricked');
      round.dispose();
    }
  });

  it.each<Craft>(['skis', 'board'])('banks either a nose grab or a 180 spin inside a 0.75 s flat-snow pop after a 0.18 s retouch delay on %s', (craft) => {
    const level: Course = {
      ...flatCourse(),
      ground: () => 0,
      grade: () => 0,
      jumps: [],
    };
    const popFromFlat = () => {
      let r = start(craft, level);
      for (let i = 0; i < 20; i++) r = step(r, { steer: 0, crouch: true, pop: false }, level);
      return step(r, { steer: 0, crouch: false, pop: true }, level);
    };

    // Hold-still nose grab via touch after 0.18 s (11 ticks) retouch delay
    const grabHand = createHand();
    let rGrab = popFromFlat();
    let tick = 0;
    while (rGrab.air && tick < 90) {
      if (tick === 11) grabHand.input({ type: 'pointer', phase: 'down', x: 100, y: 200 }, 1);
      rGrab = step(rGrab, grabHand.read(rGrab.air), level);
      tick++;
    }
    expect(rGrab.falls).toBe(0);
    expect(rGrab.event).toBe('trick');
    expect(rGrab.lastTrick?.grab).toBe('nose');

    // Clean 180 spin via touch swipe after 0.18 s (11 ticks) retouch delay
    const spinHand = createHand();
    let rSpin = popFromFlat();
    tick = 0;
    while (rSpin.air && tick < 90) {
      if (tick === 11) {
        spinHand.input({ type: 'pointer', phase: 'down', x: 100, y: 200 }, 1);
        spinHand.input({ type: 'pointer', phase: 'move', x: 142, y: 200 }, 1);
      }
      if (tick === 36) spinHand.input({ type: 'pointer', phase: 'up', x: 142, y: 200 }, 1);
      rSpin = step(rSpin, spinHand.read(rSpin.air), level);
      tick++;
    }
    expect(rSpin.falls).toBe(0);
    expect(rSpin.event).toBe('trick');
    expect(rSpin.lastTrick?.spinDeg).toBe(180);
  });
});

describe('spin, flip, grab, rail and landing rules (D)', () => {
  it.each<Craft>(['skis', 'board'])('lands 180, 360, 540, 720 spins cleanly and falls if landing sideways on %s', (craft) => {
    const course = flatCourse();
    for (const [targetDeg, vy, spinTicks] of [[180, -1.2, 26], [360, 0.2, 52], [540, 1.5, 78], [720, 2.8, 102]] as const) {
      let r = airborne(craft, vy, true, course);
      for (let i = 0; i < 240 && r.air; i++) {
        const input: Input = i < spinTicks ? { ...REST, spin: 1 } : REST;
        r = step(r, input, course);
      }
      expect(r.falls, `${craft} ${targetDeg}`).toBe(0);
      expect(r.event, `${craft} ${targetDeg}`).toBe('trick');
      expect(r.lastTrick?.spinDeg, `${craft} ${targetDeg}`).toBe(targetDeg);
      expect(r.trickScore).toBeGreaterThan(0);
    }

    // Landing 90 deg sideways mid-spin -> fall and lose combo
    let bad: Ride = { ...airborne(craft, -9, true, course), comboMult: 3, comboKeys: ['spin-180', 'grab-nose'], spinAngle: Math.PI * 0.5, y: course.ground(0, 50) + 0.02 };
    bad = step(bad, REST, course);
    expect(bad.event).toBe('fall');
    expect(bad.comboMult).toBe(1);
    expect(bad.trickScore).toBe(0);
  });

  it('allows flips only on medium/large kickers, caps at a single flip, and falls when landing mid-flip', () => {
    const course = flatCourse();
    // Blocked on small kicker / flat snow (flipAllowed = false)
    let small = airborne('skis', 5.2, false, course);
    for (let i = 0; i < 40; i++) small = step(small, { ...REST, flip: 1 }, course);
    expect(small.flipAngle).toBe(0);

    // Allowed on medium/large kicker (flipAllowed = true)
    let big = airborne('board', 1.4, true, course);
    for (let i = 0; i < 240 && big.air; i++) {
      big = step(big, i < 61 ? { ...REST, flip: 1 } : REST, course);
    }
    expect(big.falls).toBe(0);
    expect(big.event).toBe('trick');
    expect(big.lastTrick?.flips).toBe(1);
    expect(big.trickScore).toBeGreaterThan(0);

    // Holding flip continuously through huge air (~2 s) caps cleanly at 1 full somersault (both front and back)
    for (const dir of [-1, 1] as const) {
      let capped = airborne('skis', 3.5, true, course);
      let ticks = 0;
      for (let i = 0; i < 300 && capped.air; i++) {
        capped = step(capped, { ...REST, flip: dir }, course);
        expect(Math.abs(capped.flipAngle)).toBeLessThanOrEqual(2 * Math.PI + 1e-6);
        ticks++;
      }
      expect(ticks).toBeGreaterThan(100); // > 1.6 s air time (would have over-rotated without the 1-flip cap)
      expect(capped.falls, `dir=${dir}`).toBe(0);
      expect(capped.event, `dir=${dir}`).toBe('trick');
      expect(capped.lastTrick?.flips, `dir=${dir}`).toBe(1);
      expect(capped.lastTrick?.flipDir, `dir=${dir}`).toBe(dir);
    }

    // Landing upside down mid-flip -> fall
    let upsideDown: Ride = { ...airborne('skis', -9, true, course), flipAngle: Math.PI, y: course.ground(0, 50) + 0.02, comboMult: 4 };
    upsideDown = step(upsideDown, REST, course);
    expect(upsideDown.event).toBe('fall');
    expect(upsideDown.comboMult).toBe(1);
  });

  it('scores all four grabs and rewards variety while penalising repetition', () => {
    const course = flatCourse();
    const grabs: GrabKind[] = ['nose', 'tail', 'edge', 'cross'];
    let r = start('board', course);
    const awarded: number[] = [];
    for (const grab of grabs) {
      r = { ...r, s: 50, x: 0, y: course.ground(0, 50) + 0.1, vy: -1.0, speed: 18, air: true, flipAllowed: true };
      for (let i = 0; i < 180 && r.air; i++) {
        r = step(r, i < 24 ? { ...REST, grab } : REST, course);
      }
      expect(r.falls).toBe(0);
      expect(r.lastTrick?.grab).toBe(grab);
      awarded.push(r.lastTrick!.points);
    }
    // Multiplier climbs across the 4 different grabs (1 -> 2 -> 3 -> 4)
    expect(r.comboMult).toBe(4);
    expect(awarded[3]).toBeGreaterThan(awarded[0] * 3);

    // Direct repetition check on fresh multiplier: 1st > 2nd > 3rd
    const first = evaluateTrick({ spinDeg: 360, flips: 0, flipDir: 0, grab: null, grabHold: 0 }, {}, [], 1)!;
    const second = evaluateTrick({ spinDeg: 360, flips: 0, flipDir: 0, grab: null, grabHold: 0 }, first.nextCounts, [], 1)!;
    const third = evaluateTrick({ spinDeg: 360, flips: 0, flipDir: 0, grab: null, grabHold: 0 }, second.nextCounts, [], 1)!;
    expect(first.award.points).toBeGreaterThan(second.award.points);
    expect(second.award.points).toBeGreaterThan(third.award.points);
    expect(second.award.repeated).toBe(true);
  });

  it('slides on flat, kinked rails and boxes with balance keeping and slips off if unbalanced', () => {
    const kinkRail: RailPad = {
      id: 'test-kink', kind: 'rail-kink', sStart: 60, sEnd: 88, xOffset: 0, halfWidth: 0.75, height: 0.75, kinkAt: 0.45, kinkDrop: 0.45, tier: 'hard',
    };
    const course = flatCourse([kinkRail]);

    // Balanced ride across the entire kinked rail
    let balanced: Ride = { ...start('board', course), s: 61, x: 0, y: course.ground(0, 61) + 1.1, vy: -0.5, speed: 16, air: true };
    let entered = false;
    let exitedWithTrick = false;
    for (let i = 0; i < 200; i++) {
      const steer = balanced.railId ? -Math.sign(balanced.railBalance ?? 0) * Math.min(1, Math.abs(balanced.railBalance ?? 0) * 2.5) : 0;
      balanced = stepPark(balanced, { ...REST, steer }, course);
      if (balanced.railId) entered = true;
      if (entered && balanced.event === 'trick') { exitedWithTrick = true; break; }
    }
    expect(entered).toBe(true);
    expect(exitedWithTrick).toBe(true);
    expect(balanced.lastTrick?.railKind).toBe('rail-kink');
    expect(balanced.trickScore).toBeGreaterThan(400);

    // Unbalanced ride (steering hard into the lean) slips off without banking and resets combo
    let slipped: Ride = { ...start('skis', course), s: 61, x: 0, y: course.ground(0, 61) + 1.1, vy: -0.5, speed: 16, air: true, comboMult: 3, comboKeys: ['spin-360', 'grab-nose'] };
    let fellOff = false;
    for (let i = 0; i < 120; i++) {
      slipped = stepPark(slipped, { ...REST, steer: 1 }, course);
      if ((slipped.railCooldown ?? 0) > 0 && slipped.trickScore === 0) { fellOff = true; break; }
    }
    expect(fellOff).toBe(true);
    expect(slipped.comboMult).toBe(1);
    expect(slipped.trickScore).toBe(0);
  });

  it('draws trick poses cleanly on skis and board and places trick callouts along the bottom edge, never over the slope ahead', () => {
    const r3 = createRecordingRenderer3D();
    const cam = createPerspectiveCamera(VIEW, { distance: 6, area: { x: 0, y: 0, width: 336, height: 480 } });
    r3.begin(cam);
    for (const craft of ['skis', 'board'] as const) {
      for (const grab of [null, 'nose', 'tail', 'edge', 'cross'] as const) {
        drawSacha(r3, {
          craft, position: [0, 2, -10], heading: 0, pitch: -0.1, edge: 0, crouch: 0.4,
          air: true, landing: 0, fall: 0, spinAngle: Math.PI, flipAngle: 0.5, grab, grabAmount: grab ? 1 : 0,
        });
      }
      drawSacha(r3, {
        craft, position: [0, 1, -12], heading: 0, pitch: 0, edge: 0, crouch: 0.3,
        air: false, landing: 0, fall: 0, railAngle: craft === 'board' ? Math.PI * 0.5 : 1.12, railBalance: 0.3,
      });
    }
    expect(r3.shapes().length).toBeGreaterThan(20);

    // HUD check: trick name & points stay in bottom 25% of screen (never over slope ahead)
    const r2 = createRecordingRenderer({ width: 390, height: 844 });
    const ride: Ride = {
      ...start('board'),
      trickAge: 0.3,
      lastTrick: {
        key: 'spin-360+grab-nose', spinDeg: 360, flips: 0, flipDir: 0, grab: 'nose', railKind: null,
        basePoints: 670, points: 1340, multiplier: 2, repeated: false,
      },
    };
    drawAlpineHud(r2, ride, 390, 844, 1920, combeTexts.tricks, formatTrickName, undefined, drawTrickBadge);
    const texts = r2.calls.filter((c) => c.method === 'text');
    expect(texts.some((c) => String(c.args[0]).includes('360°'))).toBe(true);
    expect(texts.some((c) => String(c.args[0]).includes('×2'))).toBe(true);
    for (const call of texts) {
      const y = call.args[2] as number;
      expect(y).toBeGreaterThan(844 * 0.85);
    }
  });
});
