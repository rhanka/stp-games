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
import type { Renderer } from '../../gl/types';
import game from './index';
import { layoutOf, upright, VIEW } from './layout';
import {
  type Controls,
  type CraftState,
  createLandableSector,
  daySeedOf,
  decodeProgress,
  decodeSave,
  DIFF_IDS,
  DT,
  encodeSave,
  initCraft,
  LEG_H,
  MAX_TILT,
  pilotControls,
  quickCheckSector,
  recordBest,
  SECTOR_COUNT,
  stepSector,
} from './rules';
import { en, texts } from './texts';
import { panelContrast } from './view2d';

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
