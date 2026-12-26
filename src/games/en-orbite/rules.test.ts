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
import { layoutOf, MAP_H, MAP_W, mapToScreen, screenToMap, upright, VIEW } from './layout';
import { countNeighbours, findAnswer, LEVELS } from './levels';
import {
  decodeProgress,
  decodeSave,
  encodeSave,
  flight,
  LEVELS_PER_CHAPTER,
  MAX_STEPS,
  PREVIEW_TIME,
  recordBest,
  RING_RADIUS,
  roundLaunch,
  starsFor,
} from './rules';
import { en, texts } from './texts';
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
