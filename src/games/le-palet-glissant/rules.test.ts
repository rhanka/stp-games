import { expect, it } from 'vitest';
import {
  checkTutorial, createRecordingRenderer, createTestContext, darkTestTheme, frenchFaults, freshObjects, testTheme,
} from '../../core/testing';
import type { Renderer } from '../../gl/types';
import game from './index';
import { layoutOf, outerBounds, screenToTable, tableToScreen, VIEW } from './layout';
import {
  advanceMatch, BASE_MAX_PUCK_SPEED, clampMallet, createMatch, decodeMatch, decodeProgress, encodeMatch,
  GOAL_HALF_W, HL, HW, type LevelId, MALLET_R, maxPuckSpeedOf, PHYS_DT, PUCK_R, type StepEvents, stepPhysics,
  type TableId, WIN_SCORE,
} from './rules';
import { texts } from './texts';
import { contrast, paletteOf } from './view2d';

const ev: StepEvents = { hitForce: 0, railForce: 0, railX: 0, railZ: 0, goal: -1, hotUp: false };

function simulateMatch(level: LevelId, seed: number): { won: boolean; maxPinch: number; maxCorner: number; out: boolean } {
  const s = createMatch(1, level, 'glace', seed);
  let out = false;
  for (let frame = 0; frame < 60 * 120 && s.score0 < WIN_SCORE && s.score1 < WIN_SCORE; frame++) {
    if (frame % 5 === 0) {
      const attack = s.pz > -0.05 && s.pz < 0.85;
      if (attack) {
        const aim = s.m[1].x >= 0 ? -0.11 : 0.11;
        const dx = aim - s.px, dz = -HL - s.pz;
        const len = Math.hypot(dx, dz) || 1;
        const [tx, tz] = clampMallet(0, s.px - (dx / len) * 0.04, s.pz - (dz / len) * 0.04);
        s.t[0].active = true; s.t[0].x = tx; s.t[0].z = tz;
      } else {
        s.t[0].active = true; s.t[0].x = Math.max(-0.34, Math.min(0.34, s.px * 0.72)); s.t[0].z = 0.70;
      }
    }
    advanceMatch(s, 1 / 60, ev);
    if (s.goalPause === 0 && (Math.abs(s.px) > HW + 0.001 || Math.abs(s.pz) > HL + PUCK_R)) out = true;
  }
  return { won: s.score0 >= WIN_SCORE, maxPinch: s.maxPinch, maxCorner: s.maxCorner, out };
}

it('finishes 200 matches per level with no escape, no long pinch, and distinct AI strength', () => {
  const wins: Record<LevelId, number> = { facile: 0, moyen: 0, difficile: 0 };
  for (const level of ['facile', 'moyen', 'difficile'] as LevelId[]) {
    for (let i = 1; i <= 200; i++) {
      const r = simulateMatch(level, i * 131 + 7);
      expect(r.out).toBe(false);
      expect(r.maxPinch).toBeLessThan(2);
      expect(r.maxCorner).toBeLessThan(2);
      if (r.won) wins[level]++;
    }
  }
  expect(wins.facile).toBeGreaterThanOrEqual(140);
  expect(wins.moyen).toBeGreaterThan(wins.difficile);
  expect(wins.facile).toBeGreaterThan(wins.moyen);
  expect(200 - wins.difficile).toBeGreaterThanOrEqual(90);
});

it('never tunnels through a rail or mallet across 10000 random top-speed shots', () => {
  const top = maxPuckSpeedOf(6);
  let r = 1234567;
  const rand = () => { r = (Math.imul(r, 1664525) + 1013904223) >>> 0; return r / 4294967296; };
  for (let i = 0; i < 10000; i++) {
    const s = createMatch(2, 'difficile', 'neon', i + 1);
    const a = rand() * Math.PI * 2;
    s.px = (rand() * 2 - 1) * (HW - PUCK_R - 0.01);
    s.pz = (rand() * 2 - 1) * (HL - PUCK_R - 0.01);
    s.pvx = Math.cos(a) * top; s.pvz = Math.sin(a) * top;
    s.m[0].x = (rand() * 2 - 1) * 0.35; s.m[0].z = 0.25 + rand() * 0.45;
    s.m[1].x = (rand() * 2 - 1) * 0.35; s.m[1].z = -0.25 - rand() * 0.45;
    for (let k = 0; k < 8; k++) {
      ev.goal = -1;
      stepPhysics(s, PHYS_DT, ev);
      if (ev.goal !== -1) { expect(Math.abs(s.px)).toBeLessThanOrEqual(GOAL_HALF_W); break; }
      expect(Math.abs(s.px)).toBeLessThanOrEqual(HW - PUCK_R + 0.002);
      expect(Math.abs(s.pz)).toBeLessThanOrEqual(HL + PUCK_R);
      expect(Math.hypot(s.pvx, s.pvz)).toBeLessThanOrEqual(top + 0.01);
    }
  }
  expect(BASE_MAX_PUCK_SPEED).toBeLessThan(top);
});

it('replays deterministically for the same seed and clamps both mallets at midline', () => {
  const a = createMatch(1, 'moyen', 'laiton', 99);
  const b = createMatch(1, 'moyen', 'laiton', 99);
  a.pvx = b.pvx = 0.8; a.pvz = b.pvz = -1.1;
  for (let i = 0; i < 90; i++) { advanceMatch(a, 1 / 60, ev); advanceMatch(b, 1 / 60, ev); }
  expect([a.px, a.pz, a.m[1].x, a.m[1].z]).toEqual([b.px, b.pz, b.m[1].x, b.m[1].z]);
  expect(clampMallet(0, 0, -0.5)[1]).toBeGreaterThanOrEqual(MALLET_R);
  expect(clampMallet(1, 0, 0.5)[1]).toBeLessThanOrEqual(-MALLET_R);
});

it('accepts two simultaneous fingers on opposite halves and rejects damaged saves', () => {
  const g = game.create(createTestContext({ seed: 2, meta: game.meta, options: { joueurs: '2', vue: '2d' } }));
  const l = layoutOf({ width: VIEW.width, height: VIEW.height, wide: false, over: { left: 0, right: 0 } });
  const p0 = tableToScreen(l, -0.2, 0.6, false), p1 = tableToScreen(l, 0.2, -0.6, false);
  g.input({ type: 'pointer', phase: 'down', x: p0[0], y: p0[1], finger: 0 });
  g.input({ type: 'pointer', phase: 'down', x: p1[0], y: p1[1], finger: 1 });
  g.input({ type: 'pointer', phase: 'move', x: p0[0] + 40, y: p0[1] - 30, finger: 0 });
  g.input({ type: 'pointer', phase: 'move', x: p1[0] - 40, y: p1[1] + 30, finger: 1 });
  g.update(1 / 60);
  expect(g.outcome.value).toBeNull();
  const s = createMatch(1, 'moyen', 'laiton', 42);
  s.score0 = 3; s.score1 = 2; s.server = 1; s.longestRally = 9;
  const saved = encodeMatch(s);
  expect(decodeMatch(saved)?.score0).toBe(3);
  for (const bad of ['', '1|1|__proto__|g|0|0|0|0|1', '1|1|constructor|g|0|0|0|0|1', '1|1|f|x|0|0|0|0|1', '1|1|f|g|7|0|0|0|1']) {
    expect(decodeMatch(bad)).toBeNull();
  }
  expect(decodeProgress('1|constructor|0|0')).toEqual({ wins: 0, losses: 0, bestRally: 0 });
});

it('allocates no fresh objects per frame and keeps table placement and word sizes valid', () => {
  const g = game.create(createTestContext({ seed: 5, meta: game.meta, options: { vue: '2d' } }));
  const rec = createRecordingRenderer(VIEW);
  expect(freshObjects(rec, (r) => g.render(r))).toEqual([]);
  const sizes = [
    { width: 360, height: 640, wide: false, pixels: 1, minX: 30 },
    { width: 360, height: 360 * (844 / 390), wide: false, pixels: 390 / 360, minX: 30 },
    { width: 740, height: 360, wide: true, pixels: 1, minX: 135 },
    { width: 639, height: 360, wide: true, pixels: 320 / 360, minX: 135 },
    { width: 576, height: 360, wide: true, pixels: 800 / 360, minX: 50 },
  ];
  for (const sz of sizes) {
    const l = layoutOf({ width: sz.width, height: sz.height, wide: sz.wide, over: { left: 0, right: 0 } });
    expect(l.board.x).toBeGreaterThanOrEqual(sz.minX);
    if (!sz.wide && sz.height <= 640) expect(l.board.height / (sz.height - 126)).toBeGreaterThanOrEqual(0.9);
    for (const is3D of [false, true]) {
      const [sx, sy] = tableToScreen(l, 0.23, -0.41, is3D);
      const [wx, wz] = screenToTable(l, sx, sy, is3D);
      expect(wx).toBeCloseTo(0.23, 6);
      expect(wz).toBeCloseTo(-0.41, 6);
    }
    g.fit?.({ width: sz.width, height: sz.height, wide: sz.wide, over: { left: 0, right: 0 } });
    const rr = createRecordingRenderer({ width: sz.width, height: sz.height });
    const r: Renderer = { ...rr, pixels: sz.pixels };
    g.render(r);
    for (const c of rr.calls) if (c.method === 'text') expect(c.args[3] * sz.pixels).toBeGreaterThanOrEqual(12);
  }
  // Upright 360 x 640: outer rails at least 340 px wide, inside [8..352, 126..630].
  const u360 = outerBounds(layoutOf({ width: 360, height: 640, wide: false, over: { left: 0, right: 0 } }), true);
  expect(u360.width).toBeGreaterThanOrEqual(340);
  expect(u360.x).toBeGreaterThanOrEqual(7.5);
  expect(u360.x + u360.width).toBeLessThanOrEqual(352.5);
  expect(u360.y).toBeGreaterThanOrEqual(125.5);
  expect(u360.y + u360.height).toBeLessThanOrEqual(630.5);
  // Upright 390 x 844 (scaled to width 360): same side margins and full width.
  const u390 = outerBounds(layoutOf({ width: 360, height: 360 * (844 / 390), wide: false, over: { left: 0, right: 0 } }), true);
  expect(u390.width).toBeGreaterThanOrEqual(340);
  expect(u390.x).toBeGreaterThanOrEqual(7.5);
  expect(u390.y).toBeGreaterThanOrEqual(125.5);
  expect(u390.y + u390.height).toBeLessThanOrEqual(360 * (844 / 390) - 9.5);
  // Flat phone 740 x 360: fills height from 10 to 350 to the right of the left column.
  const w740 = outerBounds(layoutOf({ width: 740, height: 360, wide: true, over: { left: 135, right: 0 } }), true);
  expect(w740.x).toBeGreaterThanOrEqual(142.5);
  expect(w740.x + w740.width).toBeLessThanOrEqual(730.5);
  expect(w740.y).toBeLessThanOrEqual(11);
  expect(w740.y + w740.height).toBeGreaterThanOrEqual(349);
  // Small flat phone 568 x 320 (scaled to height 360 -> W = 639).
  const w568 = outerBounds(layoutOf({ width: 639, height: 360, wide: true, over: { left: 0, right: 0 } }), true);
  expect(w568.x).toBeGreaterThanOrEqual(134.5);
  expect(w568.x + w568.width).toBeLessThanOrEqual(629.5);
  expect(w568.y).toBeGreaterThanOrEqual(9.5);
  expect(w568.y + w568.height).toBeLessThanOrEqual(350.5);
  // Tablet 1280 x 800 (scaled to height 360 -> W = 576): at least 1,000 CSS px wide and centred.
  const w1280 = outerBounds(layoutOf({ width: 576, height: 360, wide: true, over: { left: 0, right: 0 } }), true);
  expect(w1280.width * (800 / 360)).toBeGreaterThanOrEqual(1000);
  expect(w1280.y).toBeGreaterThanOrEqual(83.5);
  expect(w1280.y + w1280.height).toBeLessThanOrEqual(350.5);
  expect(Math.abs(w1280.x + w1280.width / 2 - 576 / 2)).toBeLessThanOrEqual(1);
});

it('meets 3:1 contrast for puck and mallets on every table day and evening', () => {
  expect(testTheme.dark).toBe(false); expect(darkTestTheme.dark).toBe(true);
  for (const t of ['glace', 'laiton', 'neon'] as TableId[]) {
    for (const dark of [false, true]) {
      const p = paletteOf(t, dark);
      expect(contrast(p.puck, p.surface)).toBeGreaterThanOrEqual(3);
      expect(contrast(p.m0, p.surface)).toBeGreaterThanOrEqual(3);
      expect(contrast(p.m1, p.surface)).toBeGreaterThanOrEqual(3);
    }
  }
});

it('passes tutorial and French wording checks', () => {
  expect(checkTutorial(game)).toEqual([]);
  expect(frenchFaults(texts)).toEqual([]);
});
