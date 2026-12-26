import { expect, it } from 'vitest';
import {
  advance,
  checkTutorial,
  createRecordingRenderer,
  createTestContext,
  frenchFaults,
  freshObjects,
  press,
  testTheme,
} from '../../core/testing';
import type { Color, Renderer } from '../../gl/types';
import type { Renderer3D } from '../../gl3d/types';
import game from './index';
import { layoutOf, upright, VIEW } from './layout';
import {
  CEILING_Y,
  type Controls,
  type CraftState,
  createLandableSector,
  daySeedOf,
  decodeProgress,
  decodeSave,
  DIFF_IDS,
  DT,
  encodeSave,
  FOOT_SPAN,
  initCraft,
  LEG_H,
  LIVES_MAX,
  MAX_TILT,
  padCenterAt,
  padVxAt,
  pilotControls,
  quickCheckSector,
  recordBest,
  SECTOR_COUNT,
  stepSector,
  terrainYAt,
  WORLD_W,
} from './rules';
import { en, fr, texts } from './texts';
import { createDustPool, type DrawState, PAL, panelContrast, terrainKeyOf } from './view2d';
import { createLunarCamera, drawMoon3D, staticBakeKeyOf } from './view3d';

it('proves the PD autopilot lands 40 seeds per level cleanly while naive bots crash', () => {
  const start = Date.now();
  const ctrl: Controls = { turn: 0, thrust: 0 };
  const craft: CraftState = { x: 0, y: 0, vx: 0, vy: 0, theta: 0, fuel: 100, time: 0, pickupTaken: false };
  for (const diff of DIFF_IDS) {
    let landed = 0;
    let naiveCrashes = 0;
    let minSpareFuel = 100;
    for (let seed = 1; seed <= 40; seed++) {
      const sector = createLandableSector(seed * 97 + 13, diff, seed % SECTOR_COUNT);
      expect(quickCheckSector(sector)).toBe(true);
      initCraft(craft, sector);
      let res: ReturnType<typeof stepSector> = { kind: 'fly', pickedUp: false };
      for (let step = 0; step < 3600 && res.kind === 'fly'; step++) {
        pilotControls(craft, sector, ctrl);
        res = stepSector(craft, sector, ctrl, DT);
      }
      if (res.kind === 'landed') {
        landed++;
        minSpareFuel = Math.min(minSpareFuel, craft.fuel);
      }

      initCraft(craft, sector);
      let naiveRes: ReturnType<typeof stepSector> = { kind: 'fly', pickedUp: false };
      for (let step = 0; step < 1800 && naiveRes.kind === 'fly'; step++) {
        naiveRes = stepSector(craft, sector, { turn: 0, thrust: 1 }, DT);
      }
      if (naiveRes.kind === 'crash') naiveCrashes++;
    }
    expect(landed, `${diff}: all 40 seeds must land (min spare fuel ${minSpareFuel.toFixed(1)})`).toBe(40);
    expect(minSpareFuel, `${diff}: spare fuel`).toBeGreaterThanOrEqual(20);
    expect(naiveCrashes, `${diff}: naive bot crashes`).toBe(40);
  }
  expect(Date.now() - start).toBeLessThan(5000);
});

it('rejects unsafe touchdown envelopes and validates saved rounds strictly', () => {
  const sector = createLandableSector(42, 'facile', 0);
  // The test was wrong (not the rule): at y = padY + 2.45 (0.05 m above LEG_H = 2.4),
  // one DT = 1/60 s step at vy = -0.5 m/s only drops 0.0087 m, so returning 'fly' was right.
  const craft: CraftState = {
    x: sector.padBaseX,
    y: sector.padY + LEG_H,
    vx: 0,
    vy: -(sector.maxVy + 0.8),
    theta: 0,
    fuel: 50,
    time: 0,
    pickupTaken: false,
  };
  expect(stepSector(craft, sector, { turn: 0, thrust: 0 }, DT).kind).toBe('crash');

  craft.y = sector.padY + LEG_H;
  craft.vy = -0.5;
  craft.vx = sector.maxVx + 0.9;
  expect(stepSector(craft, sector, { turn: 0, thrust: 0 }, DT).kind).toBe('crash');

  craft.y = sector.padY + LEG_H;
  craft.vy = -0.5;
  craft.vx = 0;
  craft.theta = MAX_TILT * 0.5;
  expect(stepSector(craft, sector, { turn: 0, thrust: 0 }, DT).kind).toBe('crash');

  const saved = {
    mode: 'jour' as const,
    diff: 'moyen' as const,
    sectorIndex: 1,
    lives: 2,
    hullsLost: 1,
    score: 1450,
    seed: daySeedOf(Date.UTC(2026, 11, 25)),
    x: 54.2,
    y: 42.8,
    vx: -1.3,
    vy: -2.1,
    theta: 0.08,
    fuel: 63.5,
    time: 9.4,
    pickupTaken: false,
  };
  expect(decodeSave(encodeSave(saved))).toEqual(saved);
  expect(decodeProgress(recordBest('', 'moyen', 3920)).moyen).toBe(3920);
  for (const bad of ['', 'bad', '1|constructor|f|0|3|0|0|1|50|50|0|0|0|50|1|0', '1|l|__proto__|0|3|0|0|1|50|50|0|0|0|50|1|0', '1|l|f|3|3|0|0|1|50|50|0|0|0|50|1|0']) {
    expect(decodeSave(bad)).toBeNull();
  }
});

it('keeps 64 CSS px touch buttons, >= 12 CSS px text, zero frame allocations, contrast and valid tutorial', () => {
  const sizes = [
    { width: 360, height: 560, wide: false, pixels: 1 },
    { width: 740, height: 360, wide: true, pixels: 336 / 360 },
    { width: 662, height: 360, wide: true, pixels: 296 / 360 },
    { width: 650, height: 360, wide: true, pixels: 696 / 360 },
    { width: 582, height: 360, wide: true, pixels: 776 / 360 },
    { width: 483, height: 360, wide: true, pixels: 744 / 360 },
  ];
  for (const c of sizes) {
    const l = layoutOf({ width: c.width, height: c.height, wide: c.wide, over: { left: 0, right: 0 } });
    for (const btn of Object.values(l.buttons)) {
      expect(btn.width * c.pixels, `width at ${c.width}`).toBeGreaterThanOrEqual(64);
      expect(btn.height * c.pixels, `height at ${c.width}`).toBeGreaterThanOrEqual(64);
    }
    const inst = game.create(createTestContext({ seed: 3, meta: game.meta, options: { vue: '2d' } }));
    inst.fit?.({ width: c.width, height: c.height, wide: c.wide, over: { left: 0, right: 0 } });
    const rec = createRecordingRenderer({ width: c.width, height: c.height });
    inst.render({ ...rec, pixels: c.pixels } as Renderer);
    for (const call of rec.calls) {
      if (call.method === 'text') expect(call.args[3] * c.pixels).toBeGreaterThanOrEqual(12);
    }
    inst.dispose();
  }

  const g = game.create(createTestContext({ seed: 5, meta: game.meta, options: { vue: '2d' } }));
  const rec = createRecordingRenderer(VIEW);
  expect(freshObjects(rec, (ren) => g.render(ren))).toEqual([]);
  g.input({ type: 'pointer', phase: 'down', x: upright.buttons.left.x + 10, y: upright.buttons.left.y + 10, finger: 0 });
  g.input({ type: 'pointer', phase: 'down', x: upright.buttons.thrust.x + 10, y: upright.buttons.thrust.y + 10, finger: 1 });
  advance(g, 0.2);
  expect(freshObjects(rec, (ren) => g.render(ren))).toEqual([]);
  g.input({ type: 'pointer', phase: 'cancel', x: 0, y: 0, finger: 0 });
  g.input({ type: 'pointer', phase: 'cancel', x: 0, y: 0, finger: 1 });
  press(g, 'right');
  g.dispose();

  expect(testTheme.dark).toBe(false);
  expect(panelContrast.day).toBeGreaterThanOrEqual(4.5);
  expect(panelContrast.daySub).toBeGreaterThanOrEqual(4.5);
  expect(panelContrast.night).toBeGreaterThanOrEqual(4.5);
  expect(panelContrast.nightSub).toBeGreaterThanOrEqual(4.5);
  expect(checkTutorial(game)).toEqual([]);
  expect(frenchFaults(texts)).toEqual([]);
  expect(en.title).toBe('Moon Landing');
});

it('keeps the post-landing and post-crash checkpoint when quitting during pause', () => {
  const sec = createLandableSector(97, 'facile', 0);
  const startLand = encodeSave({
    mode: 'libre',
    diff: 'facile',
    sectorIndex: 0,
    lives: LIVES_MAX,
    hullsLost: 0,
    score: 0,
    seed: 97,
    x: sec.padBaseX,
    y: sec.padY + LEG_H + 0.1,
    vx: 0,
    vy: -0.5,
    theta: 0,
    fuel: 80,
    time: 0,
    pickupTaken: false,
  });
  const gLand = game.create(createTestContext({ seed: 1, meta: game.meta, prepared: startLand, options: { vue: '2d' } }));
  for (let i = 0; i < 60 && (gLand.score.value ?? 0) === 0; i++) gLand.update(DT);
  const earned = gLand.score.value ?? 0;
  expect(earned).toBeGreaterThan(0);
  const savedAfterLand = gLand.saves!.value;
  gLand.dispose();
  expect(gLand.saves!.value).toBe(savedAfterLand);
  const decLand = decodeSave(savedAfterLand);
  expect(decLand?.sectorIndex).toBe(1);
  expect(decLand?.score).toBe(earned);
  expect(decLand?.lives).toBe(LIVES_MAX);
  const gNext = game.create(createTestContext({ seed: 1, meta: game.meta, prepared: savedAfterLand, options: { vue: '2d' } }));
  expect(gNext.score.value).toBe(earned);
  expect(decodeSave(gNext.saves!.value)?.sectorIndex).toBe(1);
  gNext.dispose();

  const startCrash = encodeSave({
    mode: 'libre',
    diff: 'facile',
    sectorIndex: 0,
    lives: LIVES_MAX,
    hullsLost: 0,
    score: 0,
    seed: 97,
    x: sec.padBaseX,
    y: sec.padY + LEG_H + 0.1,
    vx: 0,
    vy: -(sec.maxVy + 1.5),
    theta: 0,
    fuel: 80,
    time: 0,
    pickupTaken: false,
  });
  const gCrash = game.create(createTestContext({ seed: 1, meta: game.meta, prepared: startCrash, options: { vue: '2d' } }));
  for (let i = 0; i < 30 && gCrash.status.value !== texts.crash.hard; i++) gCrash.update(DT);
  expect(gCrash.status.value).toBe(texts.crash.hard);
  const savedAfterCrash = gCrash.saves!.value;
  gCrash.dispose();
  expect(gCrash.saves!.value).toBe(savedAfterCrash);
  const decCrash = decodeSave(savedAfterCrash);
  expect(decCrash?.sectorIndex).toBe(0);
  expect(decCrash?.lives).toBe(LIVES_MAX - 1);
  expect(decCrash?.hullsLost).toBe(1);
  const gRetry = game.create(createTestContext({ seed: 1, meta: game.meta, prepared: savedAfterCrash, options: { vue: '2d' } }));
  expect(decodeSave(gRetry.saves!.value)?.lives).toBe(LIVES_MAX - 1);
  expect(decodeSave(gRetry.saves!.value)?.hullsLost).toBe(1);
  gRetry.dispose();
});

it('rotates feet for ground and pad checks, hits bell/body/boulders, and strictly enforces both feet on pad', () => {
  const sec = createLandableSector(42, 'facile', 0);
  const px1 = sec.padBaseX + sec.padW * 0.5;

  // Tilted foot touches the pad while the upright center foot stays above padY.
  const tilted: CraftState = {
    x: sec.padBaseX,
    y: sec.padY + LEG_H + 0.12,
    vx: 0,
    vy: -0.5,
    theta: 0.5,
    fuel: 50,
    time: 0,
    pickupTaken: false,
  };
  expect(stepSector(tilted, sec, { turn: 0, thrust: 0 }, DT)).toEqual({ kind: 'crash', reason: 'tilt' });

  // Upright foot hanging 0.2 m past the pad edge fails instead of landing.
  const overhang: CraftState = {
    x: px1 - FOOT_SPAN + 0.2,
    y: sec.padY + LEG_H,
    vx: 0,
    vy: -0.5,
    theta: 0,
    fuel: 50,
    time: 0,
    pickupTaken: false,
  };
  expect(stepSector(overhang, sec, { turn: 0, thrust: 0 }, DT)).toEqual({ kind: 'crash', reason: 'edge' });

  // Tilted craft whose left foot touches the pad while the right foot swings off the edge.
  const tiltedOverhang: CraftState = {
    x: px1 - 1.75,
    y: sec.padY + 2.55,
    vx: 0,
    vy: -0.5,
    theta: 0.1,
    fuel: 50,
    time: 0,
    pickupTaken: false,
  };
  expect(stepSector(tiltedOverhang, sec, { turn: 0, thrust: 0 }, DT)).toEqual({ kind: 'crash', reason: 'edge' });

  // Drawn boulder shares collision data: bell descending onto rock peak triggers rock crash.
  expect(sec.rocks.length).toBeGreaterThan(0);
  const rk = sec.rocks[0];
  expect(rk.y + rk.ry - 0.01).toBeGreaterThan(terrainYAt(sec, rk.x));
  const bellHit: CraftState = {
    x: rk.x,
    y: rk.y + rk.ry + 1.27,
    vx: 0,
    vy: -0.5,
    theta: 0,
    fuel: 50,
    time: 0,
    pickupTaken: false,
  };
  expect(stepSector(bellHit, sec, { turn: 0, thrust: 0 }, DT)).toEqual({ kind: 'crash', reason: 'rock' });

  // Tilted body corner hits a ledge while feet and bell remain clear in the air.
  const ledgeSec = {
    ...sec,
    points: [
      { x: 0, y: 40 },
      { x: 59, y: 40 },
      { x: 60, y: 14 },
      { x: WORLD_W, y: 14 },
    ],
    rocks: [],
  };
  const bodyHit: CraftState = {
    x: 59.3,
    y: 41.3,
    vx: 0,
    vy: -0.5,
    theta: 1.2,
    fuel: 50,
    time: 0,
    pickupTaken: false,
  };
  expect(stepSector(bodyHit, ledgeSec, { turn: 0, thrust: 0 }, DT)).toEqual({ kind: 'crash', reason: 'rock' });
});

it('includes seed, crater, level, theme, size and quality in baked terrain keys', () => {
  const easy = createLandableSector(77, 'facile', 0);
  const hard = createLandableSector(77, 'difficile', 0);
  expect(terrainKeyOf(easy)).not.toBe(terrainKeyOf(hard));

  const base = staticBakeKeyOf(easy, true, '360x560', 'high');
  expect(staticBakeKeyOf(createLandableSector(78, 'facile', 0), true, '360x560', 'high')).not.toBe(base);
  expect(staticBakeKeyOf(createLandableSector(77, 'facile', 1), true, '360x560', 'high')).not.toBe(base);
  expect(staticBakeKeyOf(hard, true, '360x560', 'high')).not.toBe(base);
  expect(staticBakeKeyOf(easy, false, '360x560', 'high')).not.toBe(base);
  expect(staticBakeKeyOf(easy, true, '740x360', 'high')).not.toBe(base);
  expect(staticBakeKeyOf(easy, true, '360x560', 'low')).not.toBe(base);

  const terrainLines = (diff: 'facile' | 'difficile') => {
    const s = createLandableSector(77, diff, 0);
    const prep = encodeSave({
      mode: 'jour',
      diff,
      sectorIndex: 0,
      lives: LIVES_MAX,
      hullsLost: 0,
      score: 0,
      seed: 77,
      x: s.entryX,
      y: s.entryY,
      vx: s.entryVx,
      vy: s.entryVy,
      theta: 0,
      fuel: s.fuelMax,
      time: 0,
      pickupTaken: false,
    });
    const inst = game.create(createTestContext({ seed: 1, meta: game.meta, prepared: prep, options: { vue: '2d' } }));
    const rec = createRecordingRenderer(VIEW);
    inst.render(rec);
    inst.dispose();
    return rec.calls.filter((c) => c.method === 'line').map((c) => c.args.slice(0, 4));
  };
  expect(terrainLines('difficile')).not.toEqual(terrainLines('facile'));
});

it('announces direction, distance and advice at most every 3 seconds in French and English', () => {
  expect(fr.guidance('fast', 4.2, 'left', 30)).toBe('Trop vite : 4,2. Plateforme à gauche, 30 m.');
  expect(en.guidance('fast', 4.2, 'left', 30)).toBe('Too fast: 4.2. Pad left, 30 m.');
  expect(en.guidance('safe', 0, 'over', 5)).toBe('Safe approach. Over the pad, 5 m.');

  const sec = createLandableSector(42, 'facile', 0);
  const startX = sec.padBaseX < WORLD_W * 0.5 ? sec.padBaseX + 20 : sec.padBaseX - 20;
  const prep = encodeSave({
    mode: 'libre',
    diff: 'facile',
    sectorIndex: 0,
    lives: LIVES_MAX,
    hullsLost: 0,
    score: 0,
    seed: 42,
    x: startX,
    y: 72,
    vx: 0,
    vy: -3.0,
    theta: 0,
    fuel: 100,
    time: 0,
    pickupTaken: false,
  });
  const g = game.create(createTestContext({ seed: 1, meta: game.meta, prepared: prep, options: { vue: '2d' } }));
  let last = g.status.value;
  let changes = 0;
  for (let i = 0; i < 600; i++) {
    g.input({ type: 'action', action: 'up', phase: i % 3 === 0 ? 'down' : 'up' });
    g.update(DT);
    if (g.status.value !== last) {
      changes++;
      last = g.status.value;
    }
    if (i === 185) {
      expect(g.status.value).toMatch(/^Trop vite : /);
      expect(g.status.value).toMatch(/Plateforme à (gauche|droite), \d+ m\./);
      expect(changes).toBe(1);
    }
  }
  expect(changes).toBeGreaterThanOrEqual(2);
  expect(changes).toBeLessThanOrEqual(4);
  g.dispose();
});

it('keeps a button held until the last finger on it lifts', () => {
  const sec = createLandableSector(42, 'facile', 0);
  const prep = encodeSave({
    mode: 'libre',
    diff: 'facile',
    sectorIndex: 0,
    lives: LIVES_MAX,
    hullsLost: 0,
    score: 0,
    seed: 42,
    x: sec.padBaseX,
    y: 50,
    vx: 0,
    vy: 0,
    theta: 0,
    fuel: 100,
    time: 0,
    pickupTaken: false,
  });
  const g = game.create(createTestContext({ seed: 1, meta: game.meta, prepared: prep, options: { vue: '2d' } }));
  const tx = upright.buttons.thrust.x + 20;
  const ty = upright.buttons.thrust.y + 20;
  g.input({ type: 'pointer', phase: 'down', x: tx, y: ty, finger: 3 });
  g.input({ type: 'pointer', phase: 'down', x: tx, y: ty, finger: 7 });
  g.input({ type: 'pointer', phase: 'up', x: tx, y: ty, finger: 3 });
  for (let i = 0; i < 120; i++) g.update(DT);
  const afterOneUp = decodeSave(g.saves!.value);
  expect(afterOneUp).not.toBeNull();
  expect(afterOneUp!.fuel).toBeLessThan(95);

  g.input({ type: 'pointer', phase: 'up', x: tx, y: ty, finger: 7 });
  for (let i = 0; i < 120; i++) g.update(DT);
  const afterBothUp = decodeSave(g.saves!.value);
  expect(afterBothUp).not.toBeNull();
  expect(afterBothUp!.fuel).toBeCloseTo(afterOneUp!.fuel, 2);
  g.dispose();
});

it('refuses contradictory hulls, underground crafts, and crafts outside the crater', () => {
  const sec = createLandableSector(42, 'facile', 0);
  const base = {
    mode: 'libre' as const,
    diff: 'facile' as const,
    sectorIndex: 0,
    lives: LIVES_MAX,
    hullsLost: 0,
    score: 0,
    seed: 42,
    x: sec.padBaseX,
    y: 50,
    vx: 0,
    vy: 0,
    theta: 0,
    fuel: 80,
    time: 0,
    pickupTaken: false,
  };
  expect(decodeSave(encodeSave(base))).not.toBeNull();
  expect(decodeSave(encodeSave({ ...base, lives: 3, hullsLost: 1 }))).toBeNull();
  expect(decodeSave(encodeSave({ ...base, lives: 1, hullsLost: 0 }))).toBeNull();
  expect(decodeSave(encodeSave({ ...base, y: sec.padY }))).toBeNull();
  expect(decodeSave(encodeSave({ ...base, y: sec.padY + LEG_H - 0.5 }))).toBeNull();
  expect(decodeSave(encodeSave({ ...base, x: 0.5 }))).toBeNull();
  expect(decodeSave(encodeSave({ ...base, x: WORLD_W - 0.5 }))).toBeNull();
  expect(decodeSave(encodeSave({ ...base, y: CEILING_Y }))).toBeNull();
  const rk = sec.rocks[0];
  expect(decodeSave(encodeSave({ ...base, x: rk.x, y: rk.y + rk.ry + 1.0 }))).toBeNull();
});

it('scores perfect-landing drift before resetting vx and uses relative pad speed for the 3D beacon', () => {
  const sec = createLandableSector(42, 'facile', 0);
  const drifting: CraftState = {
    x: sec.padBaseX,
    y: sec.padY + LEG_H,
    vx: 1.0,
    vy: -0.5,
    theta: 0,
    fuel: 50,
    time: 0,
    pickupTaken: false,
  };
  const driftRes = stepSector(drifting, sec, { turn: 0, thrust: 0 }, DT);
  expect(driftRes.kind).toBe('landed');
  if (driftRes.kind === 'landed') expect(driftRes.perfect).toBe(false);

  const clean: CraftState = { ...drifting, vx: 0.3, y: sec.padY + LEG_H };
  const cleanRes = stepSector(clean, sec, { turn: 0, thrust: 0 }, DT);
  expect(cleanRes.kind).toBe('landed');
  if (cleanRes.kind === 'landed') expect(cleanRes.perfect).toBe(true);

  const moving = createLandableSector(42, 'difficile', 1);
  let bestT = 0;
  for (let i = 0; i <= 100; i++) {
    const t = i * 0.2;
    if (Math.abs(padVxAt(moving, t)) > Math.abs(padVxAt(moving, bestT))) bestT = t;
  }
  const pvx = padVxAt(moving, bestT);
  expect(Math.abs(pvx)).toBeGreaterThan(0.5);
  const craft: CraftState = {
    x: padCenterAt(moving, bestT),
    y: moving.padY + 12,
    vx: -Math.sign(pvx) * (moving.maxVx - 0.2),
    vy: -0.5,
    theta: 0,
    fuel: 80,
    time: bestT,
    pickupTaken: false,
  };
  expect(Math.abs(craft.vx)).toBeLessThanOrEqual(moving.maxVx + moving.padMoveAmp * moving.padMoveOmega);
  expect(Math.abs(craft.vx - pvx)).toBeGreaterThan(moving.maxVx);

  const ds: DrawState = {
    sector: moving,
    sectorIndex: 1,
    lives: LIVES_MAX,
    score: 0,
    craft,
    thrust: 0,
    turn: 0,
    phase: 'play',
    crashAge: 0,
    strutCompress: 0,
    heldLeft: false,
    heldRight: false,
    heldThrust: false,
    camera: { camX: craft.x, camY: craft.y, halfH: 15.5 },
    dust: createDustPool(),
    time: bestT,
  };
  const noop = () => {};
  const meshColors: Color[] = [];
  const stub3d = {
    theme: testTheme,
    width: VIEW.width,
    height: VIEW.height,
    free: { x: 0, y: 0, width: VIEW.width, height: VIEW.height },
    reducedMotion: true,
    level: 'high',
    begin: noop,
    push: noop,
    pop: noop,
    translate: noop,
    rotateX: noop,
    rotateY: noop,
    rotateZ: noop,
    scale: noop,
    material: noop,
    glow: noop,
    box: noop,
    cylinder: noop,
    cone: noop,
    sphere: noop,
    mesh: (_m: unknown, _x: number, _y: number, _z: number, color: Color) => {
      meshColors.push(color);
    },
    shadow: noop,
    halo: noop,
    still: noop,
    under: noop,
  } as unknown as Renderer3D;
  drawMoon3D(stub3d, createLunarCamera(upright), ds, '360x560');
  expect(meshColors).toContain(PAL.padRingWarn);
  expect(meshColors).not.toContain(PAL.padRingOk);
});
