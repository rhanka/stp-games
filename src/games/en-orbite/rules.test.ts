import { expect, it } from 'vitest';
import {
  advance,
  checkTutorial,
  createRecordingRenderer,
  createTestContext,
  darkTestTheme,
  frenchFaults,
  freshObjects,
  press,
  tap,
  testTheme,
} from '../../core/testing';
import type { Renderer } from '../../gl/types';
import game from './index';
import { layoutOf, MAP_H, MAP_W, mapScale, mapToScreen, screenToMap, upright, VIEW } from './layout';
import { countNeighbours, findAnswer, LEVELS } from './levels';
import {
  ANGLE_STEP,
  createFlightState,
  decodeProgress,
  decodeSave,
  DIFF_IDS,
  encodeSave,
  flight,
  FORCE_STEPS,
  HINTS_PER_ROUND,
  LEVELS_PER_CHAPTER,
  MAX_STEPS,
  MIN_FORCE,
  PREVIEW_TIME,
  recordBest,
  RING_RADIUS,
  roundAngle,
  roundForce,
  roundLaunch,
  type SavedRound,
  starsFor,
  stepFlight,
} from './rules';
import { en, fr, texts } from './texts';
import { contrast, PAL } from './view2d';

it('has 36 levels in 4 chapters of 9 with new ideas introduced alone', () => {
  expect(LEVELS.length).toBe(36);
  for (let c = 1; c <= 4; c++) {
    const ch = LEVELS.filter((l) => l.chapter === c);
    expect(ch.length).toBe(LEVELS_PER_CHAPTER);
  }
  for (const l of LEVELS) {
    expect(l.beacons.length).toBeGreaterThanOrEqual(1);
    expect(l.beacons.length).toBeLessThanOrEqual(3);
    expect(l.par).toBeGreaterThanOrEqual(1);
  }
  // Level 5: ringed planet alone; Level 11: moon alone; Level 19: dark star alone; Level 25: dust cloud alone.
  expect(LEVELS[4].bodies.map((b) => b.kind)).toEqual(['ringed']);
  expect(LEVELS[10].bodies.map((b) => b.kind)).toEqual(['moon']);
  expect(LEVELS[18].bodies.map((b) => b.kind)).toEqual(['dark']);
  expect(LEVELS[24].bodies.map((b) => b.kind)).toEqual(['dust']);
});

it('proves every level answer reaches the ring with all beacons and has at least 3 winning neighbours', () => {
  const missing: number[] = [];
  for (const level of LEVELS) {
    const q = roundLaunch(level.answer);
    const res = flight(level, q, { ringRadius: RING_RADIUS.facile });
    const neighbours = countNeighbours(level, q, RING_RADIUS.facile);
    if (res.status !== 'won' || res.collectedCount !== level.beacons.length || neighbours < 3) {
      missing.push(level.id);
    }
  }
  expect(missing, `levels needing findAnswer adjustment: ${missing.join(', ')}`).toEqual([]);
});

it('exports a deterministic findAnswer search and pure flight function', () => {
  const l1 = LEVELS[0];
  const l25 = LEVELS[24];
  const found25 = findAnswer(l25, RING_RADIUS.facile);
  expect(found25).not.toBeNull();
  expect(flight(l25, found25!, { ringRadius: RING_RADIUS.facile }).status).toBe('won');
  expect(flight(l1, l1.answer)).toEqual(flight(l1, l1.answer));
  expect(PREVIEW_TIME.facile).toBe(1.6);
  expect(PREVIEW_TIME.moyen).toBe(0.9);
  expect(PREVIEW_TIME.difficile).toBe(0.4);
  expect(RING_RADIUS.facile).toBe(0.7);
  expect(RING_RADIUS.moyen).toBe(0.55);
  expect(RING_RADIUS.difficile).toBe(0.42);
  expect(starsFor(true, true, 2, 2)).toBe(3);
  expect(starsFor(true, true, 3, 2)).toBe(2);
  expect(starsFor(true, false, 1, 2)).toBe(1);
  expect(starsFor(false, false, 1, 2)).toBe(0);
});

it('round-trips upright/wide coordinates and saves while rejecting damaged data', () => {
  const wideLayout = layoutOf({ width: 740, height: 360, wide: true, over: { left: 0, right: 0 } });
  for (const l of [upright, wideLayout]) {
    const scr = mapToScreen(l, 4.5, 12.2);
    const back = screenToMap(l, scr.x, scr.y);
    expect(back.x).toBeCloseTo(4.5, 5);
    expect(back.y).toBeCloseTo(12.2, 5);
  }
  expect(upright.info.y).toBe(6);
  expect(upright.info.y + upright.info.height).toBe(32);
  expect(upright.board.y).toBeGreaterThanOrEqual(38);
  expect(upright.board.y + upright.board.height).toBeLessThanOrEqual(490);
  expect(upright.board.width / upright.board.height).toBeCloseTo(MAP_W / MAP_H, 4);
  expect(upright.buttons.hint.y).toBe(500);
  expect(upright.buttons.reset.y).toBe(500);

  expect(wideLayout.board.x).toBeGreaterThanOrEqual(225);
  expect(wideLayout.info.y).toBeGreaterThanOrEqual(185);
  expect(MAP_W).toBe(9);
  expect(MAP_H).toBe(14);

  // Nothing of the board lies under the page message band at 1280x720, 1280x800 and 740x360;
  // desktop boards keep at least 45% of the stage area.
  const bandChecks = [
    { width: 740, height: 360, bandW: 225, bandH: 185, minShare: 0 },
    { width: 640, height: 360, bandW: 296 / 2, bandH: 165 / 2, minShare: 0.45 },
    { width: 576, height: 360, bandW: 296 / (800 / 360), bandH: 165 / (800 / 360), minShare: 0.45 },
  ];
  for (const bc of bandChecks) {
    const l = layoutOf({ width: bc.width, height: bc.height, wide: true, over: { left: 0, right: 0 } });
    const clearRight = l.board.x >= bc.bandW;
    const clearBelow = l.board.y >= bc.bandH;
    expect(clearRight || clearBelow, `board under message band at ${bc.width}x${bc.height}`).toBe(true);
    if (bc.minShare > 0) {
      const share = (l.board.width * l.board.height) / (bc.width * bc.height);
      expect(share).toBeGreaterThanOrEqual(bc.minShare);
    }
  }

  const saved = {
    chapter: 2 as const,
    levelIndex: 3,
    diff: 'moyen' as const,
    tries: 4,
    stars: [3, 2, 1, 0, 0, 0, 0, 0, 0],
    hintsLeft: 2,
    lastLaunch: { angle: -5.5, force: 0.6 },
    live: { launch: { angle: 3.5, force: 0.55 }, steps: 120 },
  };
  const enc = encodeSave(saved);
  expect(decodeSave(enc)).toEqual(saved);
  expect(decodeProgress(recordBest('', 2, 'moyen', 18))[2]?.moyen).toBe(18);

  for (const bad of ['', 'bad', '1|constructor|0|f|0|000000000|3|-|-', `1|1|0|f|0|000000000|3|-|0:0.5:${MAX_STEPS + 1}`]) {
    expect(decodeSave(bad)).toBeNull();
    const g = game.create(createTestContext({ seed: 1, meta: game.meta, prepared: bad }));
    expect(g.outcome.value).toBeNull();
  }
});

it('allocates no fresh objects in 2D render and keeps contrasts, 12 px words and tutorial valid', () => {
  const g = game.create(createTestContext({ seed: 1, meta: game.meta, options: { vue: '2d' } }));
  const rec = createRecordingRenderer(VIEW);
  expect(freshObjects(rec, (ren) => g.render(ren))).toEqual([]);
  press(g, 'right');
  tap(g, upright.buttons.hint.x + 20, upright.buttons.hint.y + 20);
  advance(g, 0.2);
  expect(freshObjects(rec, (ren) => g.render(ren))).toEqual([]);

  const cases = [
    { width: 360, height: 556, wide: false, pixels: 1 },
    { width: 740, height: 360, wide: true, pixels: 1 },
    { width: 639, height: 360, wide: true, pixels: 320 / 360 },
    { width: 576, height: 360, wide: true, pixels: 800 / 360 },
  ];
  for (const c of cases) {
    const l = layoutOf({ width: c.width, height: c.height, wide: c.wide, over: { left: 0, right: 0 } });
    for (const btn of Object.values(l.buttons)) {
      expect(btn.height * c.pixels).toBeGreaterThanOrEqual(44);
    }
    const inst = game.create(createTestContext({ seed: 2, meta: game.meta, options: { vue: '2d' } }));
    inst.fit?.({ width: c.width, height: c.height, wide: c.wide, over: { left: 0, right: 0 } });
    const r2 = createRecordingRenderer({ width: c.width, height: c.height });
    inst.render({ ...r2, pixels: c.pixels } as Renderer);
    for (const call of r2.calls) {
      if (call.method === 'text') expect(call.args[3] * c.pixels).toBeGreaterThanOrEqual(12);
    }
  }
  expect(testTheme.dark).toBe(false);
  expect(darkTestTheme.dark).toBe(true);
  expect(contrast(PAL.panelInkDay, PAL.panelDay)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(PAL.panelInkNight, PAL.panelNight)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(PAL.panelSubDay, PAL.panelDay)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(PAL.panelSubNight, PAL.panelNight)).toBeGreaterThanOrEqual(4.5);
  expect(checkTutorial(game)).toEqual([]);
  expect(frenchFaults(texts)).toEqual([]);
  expect(en.title).toBe('In Orbit');
});

it('round-trips 300 random saved rounds and rejects malformed launch values', () => {
  let seed = 0x12345678;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 300; i++) {
    const pickLaunch = () => ({
      angle: roundAngle(-180 + Math.floor(rnd() * 720) * ANGLE_STEP),
      force: roundForce(MIN_FORCE + Math.floor(rnd() * 35) / FORCE_STEPS),
    });
    const round: SavedRound = {
      chapter: (1 + Math.floor(rnd() * 4)) as 1 | 2 | 3 | 4,
      levelIndex: Math.floor(rnd() * LEVELS_PER_CHAPTER),
      diff: DIFF_IDS[Math.floor(rnd() * DIFF_IDS.length)],
      tries: Math.floor(rnd() * 1000),
      stars: Array.from({ length: LEVELS_PER_CHAPTER }, () => Math.floor(rnd() * 4)),
      hintsLeft: Math.floor(rnd() * (HINTS_PER_ROUND + 1)),
      lastLaunch: rnd() < 0.2 ? null : pickLaunch(),
      live: rnd() < 0.3 ? null : { launch: pickLaunch(), steps: Math.floor(rnd() * (MAX_STEPS + 1)) },
      ...(rnd() < 0.5 ? { hintShown: true } : {}),
      ...(rnd() < 0.5 ? { chapterTries: Math.floor(rnd() * 10000) } : {}),
    };
    expect(decodeSave(encodeSave(round))).toEqual(round);
  }
  const legacy = decodeSave('1|1|0|f|0|000000000|3|-|-');
  expect(legacy).not.toBeNull();
  expect(legacy?.hintShown).toBeFalsy();
  for (const bad of [
    '1|1|0|f|0|000000000|3|0:0.51|-|0|-',
    '1|1|0|f|0|000000000|3|-0:0.5|-|0|-',
    '1|1|0|f|0|000000000|3|180:0.5|-|0|-',
    '1|1|0|f|0|000000000|3|0:0.550|-|0|-',
    '1|1|0|f|0|000000000|3|0:1.0|-|0|-',
    '1|1|0|f|0|000000000|3|0.2:0.5|-|0|-',
    '1|1|0|f|0|000000000|3|-|-|2|-',
    '1|1|0|f|0|000000000|3|-|-|0|10000',
    '1|1|0|f|0|000000000|3|-|-|0|-|extra',
  ]) {
    expect(decodeSave(bad)).toBeNull();
  }
});

it('writes a won stage as advancing immediately and survives reload in the win pause', () => {
  const g = game.create(createTestContext({ seed: 1, meta: game.meta, options: { vue: '2d' } }));
  for (let i = 0; i < 31; i++) {
    press(g, 'left');
    advance(g, 0.5);
  }
  for (let i = 0; i < 8; i++) {
    press(g, 'down');
    advance(g, 0.5);
  }
  press(g, 'primary');
  for (let i = 0; i < 240 && (g.score.value ?? 0) === 0; i++) advance(g, 0.05);
  const wonScore = g.score.value ?? 0;
  expect(wonScore).toBeGreaterThan(0);
  const enc = g.saves!.value;
  g.dispose();
  expect(g.saves!.value).toBe(enc);
  const dec = decodeSave(enc);
  expect(dec?.levelIndex).toBe(1);
  expect(dec?.tries).toBe(0);
  expect(dec?.stars[0]).toBe(wonScore);
  expect(dec?.live).toBeNull();
  expect(dec?.lastLaunch).toBeNull();
  expect(dec?.hintShown).toBeFalsy();
  const g2 = game.create(createTestContext({ seed: 1, meta: game.meta, prepared: enc, options: { vue: '2d' } }));
  expect(g2.score.value).toBe(wonScore);
  expect(decodeSave(g2.saves!.value)?.levelIndex).toBe(1);
  expect(decodeSave(g2.saves!.value)?.tries).toBe(0);
});

it('charges at most one hint per stage including after reload', () => {
  const g = game.create(createTestContext({ seed: 1, meta: game.meta, options: { vue: '2d' } }));
  const hx = upright.buttons.hint.x + 20;
  const hy = upright.buttons.hint.y + 20;
  tap(g, hx, hy);
  tap(g, hx, hy);
  tap(g, hx, hy);
  const dec = decodeSave(g.saves!.value);
  expect(dec?.hintsLeft).toBe(HINTS_PER_ROUND - 1);
  expect(dec?.hintShown).toBe(true);
  const g2 = game.create(createTestContext({ seed: 1, meta: game.meta, prepared: g.saves!.value, options: { vue: '2d' } }));
  expect(decodeSave(g2.saves!.value)?.hintShown).toBe(true);
  tap(g2, hx, hy);
  expect(decodeSave(g2.saves!.value)?.hintsLeft).toBe(HINTS_PER_ROUND - 1);
  const gLast = game.create(createTestContext({ seed: 1, meta: game.meta, prepared: '1|1|0|f|0|000000000|0|-|-|1|0', options: { vue: '2d' } }));
  tap(gLast, hx, hy);
  expect(gLast.status.value).toBe(texts.hintShown(0));
  expect(decodeSave(gLast.saves!.value)?.hintsLeft).toBe(0);
});

it('aims in 0.5 degree / 0.025 steps with repeat acceleration and reaches all 36 answers', () => {
  const g = game.create(createTestContext({ seed: 1, meta: game.meta, options: { vue: '2d' } }));
  // Single press then 3 rapid repeats: 0.5 + 0.5 + 0.5 + 2.5 = 4.0 degrees.
  press(g, 'right');
  advance(g, 0.1);
  press(g, 'right');
  advance(g, 0.1);
  press(g, 'right');
  advance(g, 0.1);
  press(g, 'right');
  press(g, 'primary');
  expect(decodeSave(g.saves!.value)?.live?.launch).toEqual({ angle: 4, force: 0.55 });

  // Stage 8 answer (33 deg, 0.625) is reachable with single keyboard steps.
  const g8 = game.create(createTestContext({ seed: 1, meta: game.meta, prepared: '1|1|7|f|0|000000000|3|-|-|0|0', options: { vue: '2d' } }));
  for (let i = 0; i < 66; i++) {
    press(g8, 'right');
    advance(g8, 0.5);
  }
  for (let i = 0; i < 3; i++) {
    press(g8, 'up');
    advance(g8, 0.5);
  }
  press(g8, 'primary');
  expect(decodeSave(g8.saves!.value)?.live?.launch).toEqual({ angle: 33, force: 0.625 });

  for (const diff of DIFF_IDS) {
    for (const level of LEVELS) {
      const q = roundLaunch(level.answer);
      expect(q.angle).toBe(level.answer.angle);
      expect(q.force).toBe(level.answer.force);
      expect(Math.abs(q.angle / ANGLE_STEP - Math.round(q.angle / ANGLE_STEP))).toBeLessThan(1e-9);
      expect(Math.abs(q.force * FORCE_STEPS - Math.round(q.force * FORCE_STEPS))).toBeLessThan(1e-9);
      const res = flight(level, q, { ringRadius: RING_RADIUS[diff] });
      expect(res.status, `level ${level.id} at ${diff}`).toBe('won');
      expect(res.collectedCount, `beacons on level ${level.id} at ${diff}`).toBe(level.beacons.length);
    }
  }
});

it('cancels a pull brought back inside the dead zone and counts tries across the whole chapter', () => {
  const g = game.create(createTestContext({ seed: 1, meta: game.meta, options: { vue: '2d' } }));
  const start = mapToScreen(upright, LEVELS[0].launch.x, LEVELS[0].launch.y);
  g.input({ type: 'pointer', phase: 'down', x: start.x, y: start.y } as Parameters<typeof g.input>[0]);
  g.input({ type: 'pointer', phase: 'move', x: start.x, y: start.y + 40 } as Parameters<typeof g.input>[0]);
  g.input({ type: 'pointer', phase: 'move', x: start.x, y: start.y + 2 } as Parameters<typeof g.input>[0]);
  g.input({ type: 'pointer', phase: 'up', x: start.x, y: start.y + 2 } as Parameters<typeof g.input>[0]);
  expect(decodeSave(g.saves!.value)?.tries ?? 0).toBe(0);
  expect(decodeSave(g.saves!.value)?.lastLaunch ?? null).toBeNull();
  expect(g.status.value).toBe(texts.pullCancelled);

  const gLast = game.create(createTestContext({ seed: 1, meta: game.meta, prepared: '1|1|8|f|0|333333330|3|-|-|0|12', options: { vue: '2d' } }));
  for (let i = 0; i < 80; i++) {
    press(gLast, 'right');
    advance(gLast, 0.5);
  }
  for (let i = 0; i < 16; i++) {
    press(gLast, 'up');
    advance(gLast, 0.5);
  }
  press(gLast, 'primary');
  for (let i = 0; i < 240 && !gLast.outcome.value; i++) advance(gLast, 0.05);
  expect(gLast.outcome.value?.message).toContain('13');
  expect(fr.won(1, 27, 27, 13, true)).toContain('13');
  expect(en.won(1, 27, 27, 13, true)).toContain('13');
});

it('keeps the flat phone frame at x >= 244 and matches incremental live steps with zero frame allocations', () => {
  for (const W of [680, 740]) {
    const l = layoutOf({ width: W, height: 360, wide: true, over: { left: 0, right: 0 } });
    const frameW = Math.max(5.5, Math.min(8, mapScale(l) * 0.21));
    expect(l.board.x - frameW - 3).toBeGreaterThanOrEqual(244);
  }

  const lvl = LEVELS[24];
  const res = flight(lvl, lvl.answer, { maxSteps: 123, ringRadius: RING_RADIUS.facile });
  const sim = createFlightState(lvl, lvl.answer, RING_RADIUS.facile);
  for (let i = 0; i < 123 && sim.status === 'partial'; i++) stepFlight(lvl, sim);
  expect(sim.steps).toBe(res.steps);
  expect(sim.x).toBe(res.x);
  expect(sim.y).toBe(res.y);
  expect(sim.vx).toBe(res.vx);
  expect(sim.vy).toBe(res.vy);
  expect(sim.status).toBe(res.status);
  expect(sim.collectedMask).toBe(res.collectedMask);

  const g = game.create(createTestContext({ seed: 1, meta: game.meta, options: { vue: '2d' } }));
  press(g, 'primary');
  advance(g, 0.25);
  const rec = createRecordingRenderer(VIEW);
  expect(freshObjects(rec, (ren) => g.render(ren))).toEqual([]);
});

it('ignores Reset and the secondary key during the win pause', () => {
  const g = game.create(createTestContext({ seed: 1, meta: game.meta, options: { vue: '2d' } }));
  for (let i = 0; i < 31; i++) {
    press(g, 'left');
    advance(g, 0.5);
  }
  for (let i = 0; i < 8; i++) {
    press(g, 'down');
    advance(g, 0.5);
  }
  press(g, 'primary');
  for (let i = 0; i < 240 && (g.score.value ?? 0) === 0; i++) advance(g, 0.05);
  expect(g.score.value ?? 0).toBeGreaterThan(0);
  const enc = g.saves!.value;
  const wonStatus = g.status.value;
  expect(decodeSave(enc)?.levelIndex).toBe(1);

  tap(g, upright.buttons.reset.x + 20, upright.buttons.reset.y + 20);
  expect(g.saves!.value).toBe(enc);
  expect(decodeSave(g.saves!.value)?.levelIndex).toBe(1);
  expect(g.status.value).toBe(wonStatus);

  press(g, 'secondary');
  expect(g.saves!.value).toBe(enc);
  expect(decodeSave(g.saves!.value)?.levelIndex).toBe(1);
  expect(g.status.value).toBe(wonStatus);
});

it('restores aim, force and preview when a pull is cancelled', () => {
  const sameCol = (a: unknown, b: readonly number[]) =>
    Array.isArray(a) && a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3];
  const g = game.create(createTestContext({ seed: 1, meta: game.meta, options: { vue: '2d' } }));
  press(g, 'right');
  advance(g, 0.5);
  press(g, 'up');
  advance(g, 0.5);
  const previewOf = () => {
    const rec = createRecordingRenderer(VIEW);
    g.render(rec);
    return rec.calls.filter(
      (c) =>
        c.method === 'circle' &&
        (sameCol(c.args[3], PAL.aimNear) || sameCol(c.args[3], PAL.aimMid) || sameCol(c.args[3], PAL.aimFar)),
    );
  };
  const before = previewOf();
  expect(before.length).toBeGreaterThan(0);

  const start = mapToScreen(upright, LEVELS[0].launch.x, LEVELS[0].launch.y);
  g.input({ type: 'pointer', phase: 'down', x: start.x, y: start.y } as Parameters<typeof g.input>[0]);
  g.input({ type: 'pointer', phase: 'move', x: start.x - 45, y: start.y + 55 } as Parameters<typeof g.input>[0]);
  expect(previewOf()).not.toEqual(before);
  g.input({ type: 'pointer', phase: 'cancel', x: start.x - 45, y: start.y + 55 } as Parameters<typeof g.input>[0]);
  expect(g.status.value).toBe(texts.pullCancelled);
  expect(previewOf()).toEqual(before);

  g.input({ type: 'pointer', phase: 'down', x: start.x, y: start.y } as Parameters<typeof g.input>[0]);
  g.input({ type: 'pointer', phase: 'move', x: start.x + 40, y: start.y + 50 } as Parameters<typeof g.input>[0]);
  expect(previewOf()).not.toEqual(before);
  g.input({ type: 'pointer', phase: 'move', x: start.x, y: start.y + 2 } as Parameters<typeof g.input>[0]);
  g.input({ type: 'pointer', phase: 'up', x: start.x, y: start.y + 2 } as Parameters<typeof g.input>[0]);
  expect(g.status.value).toBe(texts.pullCancelled);
  expect(previewOf()).toEqual(before);

  press(g, 'primary');
  expect(decodeSave(g.saves!.value)?.live?.launch).toEqual({ angle: 0.5, force: 0.575 });
});

it('keeps the previous trail during live flight and promotes the flown trail when it ends', () => {
  const circlesOf = (inst: ReturnType<typeof game.create>, col: readonly number[]) => {
    const rec = createRecordingRenderer(VIEW);
    inst.render(rec);
    return rec.calls
      .filter((c) => {
        if (c.method !== 'circle') return false;
        const cc = c.args[3];
        return Array.isArray(cc) && cc[0] === col[0] && cc[1] === col[1] && cc[2] === col[2] && cc[3] === col[3];
      })
      .map((c) => [c.args[0], c.args[1]]);
  };

  const g = game.create(createTestContext({ seed: 1, meta: game.meta, options: { vue: '2d' } }));
  for (let i = 0; i < 10; i++) press(g, 'left');
  press(g, 'primary');
  advance(g, 0.25);
  expect(g.status.value).toBe(texts.flying);
  expect(circlesOf(g, PAL.ivoryDim)).toEqual([]);
  const live1 = circlesOf(g, PAL.ivory);
  expect(live1.length).toBeGreaterThan(0);

  const gReload = game.create(createTestContext({ seed: 1, meta: game.meta, prepared: g.saves!.value, options: { vue: '2d' } }));
  expect(circlesOf(gReload, PAL.ivoryDim)).toEqual([]);
  expect(circlesOf(gReload, PAL.ivory).length).toBeGreaterThan(0);

  advance(g, 0.25);
  expect(g.status.value).toBe(texts.flying);
  const live1Later = circlesOf(g, PAL.ivory);
  expect(live1Later.length).toBeGreaterThan(live1.length);
  expect(live1Later.slice(0, live1.length - 1)).toEqual(live1.slice(0, -1));

  for (let i = 0; i < 350 && g.status.value === texts.flying; i++) advance(g, 0.05);
  expect(g.status.value).not.toBe(texts.flying);
  advance(g, 0.5);
  const prev1 = circlesOf(g, PAL.ivoryDim);
  expect(prev1.length).toBeGreaterThan(live1Later.length);
  expect(prev1.slice(0, live1Later.length - 1)).toEqual(live1Later.slice(0, -1));

  for (let i = 0; i < 4; i++) press(g, 'right');
  press(g, 'primary');
  advance(g, 0.25);
  expect(g.status.value).toBe(texts.flying);
  expect(circlesOf(g, PAL.ivoryDim)).toEqual(prev1);
  const live2 = circlesOf(g, PAL.ivory);
  expect(live2.length).toBeGreaterThan(0);
  expect(live2.length).toBeLessThan(prev1.length);
  expect(live2).not.toEqual(live1);
});
