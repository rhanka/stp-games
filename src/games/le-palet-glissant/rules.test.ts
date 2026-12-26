import { expect, it } from 'vitest';
import {
  checkTutorial, createRecordingRenderer, createTestContext, darkTestTheme, frenchFaults, freshObjects, testTheme,
} from '../../core/testing';
import type { Renderer } from '../../gl/types';
import game from './index';
import { boardOutline, layoutOf, outerBounds, screenToTable, tableToScreen, VIEW } from './layout';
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
  const l = layoutOf({ width: VIEW.width, height: VIEW.height, wide: false });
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
    { ...VIEW, wide: false, pixels: 1, minX: 20 },
    { width: 740, height: 360, wide: true, pixels: 1, minX: 135 },
    { width: 639, height: 360, wide: true, pixels: 320 / 360, minX: 135 },
    { width: 576, height: 360, wide: true, pixels: 800 / 360, minX: 50 },
  ];
  for (const sz of sizes) {
    const l = layoutOf({ width: sz.width, height: sz.height, wide: sz.wide });
    expect(l.board.x).toBeGreaterThanOrEqual(sz.minX);
    if (!sz.wide) expect(l.board.height / sz.height).toBeGreaterThanOrEqual(0.85);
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
  // Upright: the outer rails take the whole width of the box, or its whole height.
  const up = outerBounds(layoutOf({ ...VIEW, wide: false }), true);
  expect(Math.max(up.width / VIEW.width, up.height / VIEW.height)).toBeGreaterThanOrEqual(0.98);
  expect(up.width / VIEW.width).toBeGreaterThanOrEqual(0.95);
  expect(Math.min(up.x, up.y)).toBeGreaterThanOrEqual(0);
  expect(up.y + up.height).toBeLessThanOrEqual(VIEW.height);
  // Flat phone 740 x 360: fills height from 10 to 350 between the column and the button of the page.
  const w740 = outerBounds(layoutOf({ width: 740, height: 360, wide: true }), true);
  expect(w740.x).toBeGreaterThanOrEqual(134.5);
  expect(w740.x + w740.width).toBeLessThanOrEqual(688.5);
  expect(w740.height).toBeGreaterThanOrEqual(315);
  // Small flat phone 568 x 320 (scaled to height 360 -> W = 639).
  const w568 = outerBounds(layoutOf({ width: 639, height: 360, wide: true }), true);
  expect(w568.x).toBeGreaterThanOrEqual(134.5);
  expect(w568.x + w568.width).toBeLessThanOrEqual(587.5);
  expect(w568.y).toBeGreaterThanOrEqual(9.5);
  expect(w568.y + w568.height).toBeLessThanOrEqual(350.5);
  // Tablet 1280 x 800 (scaled to height 360 -> W = 576): at least 1,000 CSS px wide and centred.
  const w1280 = outerBounds(layoutOf({ width: 576, height: 360, wide: true }), true);
  expect(w1280.width * (800 / 360)).toBeGreaterThanOrEqual(1000);
  expect(w1280.y).toBeGreaterThanOrEqual(78.5);
  expect(w1280.y + w1280.height).toBeLessThanOrEqual(353.5);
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

it('saves and restores live physics state, falls back to a serve on old or damaged live fields, and clears controls', () => {
  const s = createMatch(1, 'moyen', 'laiton', 42);
  s.score0 = 2; s.score1 = 1; s.server = 1; s.longestRally = 15;
  s.px = 0.123456; s.pz = -0.345678; s.pvx = -1.234567; s.pvz = 0.876543;
  s.m[0].x = -0.15; s.m[0].z = 0.55; s.m[0].vx = 0.45; s.m[0].vz = -0.65;
  s.m[1].x = 0.18; s.m[1].z = -0.62; s.m[1].vx = -0.32; s.m[1].vz = 0.21;
  s.goalPause = 0.6; s.heat = 2; s.rallyHits = 15;
  const saved = encodeMatch(s);
  expect(saved.length).toBeLessThan(200);
  const d = decodeMatch(saved);
  expect(d).toBeTruthy();
  expect(d?.score0).toBe(2);
  expect(d?.score1).toBe(1);
  expect(d?.server).toBe(1);
  expect(d?.live?.px).toBeCloseTo(0.123, 3);
  expect(d?.live?.pz).toBeCloseTo(-0.345, 3);
  expect(d?.live?.pvx).toBeCloseTo(-1.234, 3);
  expect(d?.live?.pvz).toBeCloseTo(0.876, 3);
  expect(d?.live?.m0x).toBeCloseTo(-0.15, 3);
  expect(d?.live?.m0z).toBeCloseTo(0.55, 3);
  expect(d?.live?.m1x).toBeCloseTo(0.18, 3);
  expect(d?.live?.m1z).toBeCloseTo(-0.62, 3);
  expect(d?.live?.goalPause).toBeCloseTo(0.6, 3);
  expect(d?.live?.heat).toBe(2);
  expect(d?.live?.rallyHits).toBe(15);
  expect(decodeMatch('1|1|m|l|2|1|1|6|16')?.live).toBeNull();
  const parts = saved.split('|');
  expect(decodeMatch(parts.slice(0, 23).join('|'))?.live?.rallyHits).toBe(0);
  const withField = (i: number, v: string) => { const c = parts.slice(); c[i] = v; return c.join('|'); };
  expect(decodeMatch(withField(9, 'NaN'))?.live).toBeNull();
  expect(decodeMatch(withField(9, '0.9'))?.live).toBeNull();
  expect(decodeMatch(withField(10, '1.5'))?.live).toBeNull();
  expect(decodeMatch(withField(11, '9.0'))?.live).toBeNull();
  expect(decodeMatch(withField(14, '-0.1'))?.live).toBeNull();
  expect(decodeMatch(withField(15, '5.0'))?.live).toBeNull();
  expect(decodeMatch(withField(21, '3.0'))?.live).toBeNull();
  expect(decodeMatch(withField(23, '-1'))?.live).toBeNull();

  const g = game.create(createTestContext({ seed: 7, meta: game.meta, options: { vue: '2d' }, prepared: saved }));
  expect(g.score.value).toBe(2);
  expect((g.saves?.value ?? '').length).toBeGreaterThan(0);
  for (let i = 0; i < 32; i++) g.update(1 / 60);
  expect(decodeMatch(g.saves?.value)?.live?.goalPause).toBeLessThan(0.5);

  const sLive = createMatch(2, 'facile', 'glace', 11);
  sLive.px = 0.05; sLive.pz = 0.1; sLive.pvx = 0.9; sLive.pvz = -0.8;
  sLive.m[0].x = -0.2; sLive.m[0].z = 0.5; sLive.m[0].vx = 0; sLive.m[0].vz = 0;
  sLive.m[1].x = 0.2; sLive.m[1].z = -0.5; sLive.m[1].vx = 0; sLive.m[1].vz = 0;
  const g2 = game.create(createTestContext({ seed: 11, meta: game.meta, options: { joueurs: '2', vue: '2d' }, prepared: encodeMatch(sLive) }));
  for (let i = 0; i < 36; i++) g2.update(1 / 60);
  const d2 = decodeMatch(g2.saves?.value);
  expect(d2?.live?.px).toBeGreaterThan(0.15);
  expect(d2?.live?.m0x).toBeCloseTo(-0.2, 2);
  expect(d2?.live?.m1x).toBeCloseTo(0.2, 2);
});

it('forgets a held finger on a goal and ignores a second finger on the same half', () => {
  const s = createMatch(2, 'facile', 'glace', 5);
  s.px = 0; s.pz = 0.65; s.pvx = 0; s.pvz = 1.8;
  s.m[0].x = -0.35; s.m[0].z = 0.70;
  s.m[1].x = 0; s.m[1].z = -0.70;
  const g = game.create(createTestContext({ seed: 5, meta: game.meta, options: { joueurs: '2', vue: '2d' }, prepared: encodeMatch(s) }));
  const l = layoutOf({ width: VIEW.width, height: VIEW.height, wide: false });
  const f0 = tableToScreen(l, 0.25, -0.45, false);
  const f1 = tableToScreen(l, -0.25, -0.35, false);
  const f1m = tableToScreen(l, -0.35, -0.30, false);
  g.input({ type: 'pointer', phase: 'down', x: f0[0], y: f0[1], finger: 0 });
  g.input({ type: 'pointer', phase: 'down', x: f1[0], y: f1[1], finger: 1 });
  g.input({ type: 'pointer', phase: 'move', x: f1m[0], y: f1m[1], finger: 1 });
  g.input({ type: 'pointer', phase: 'up', x: f1m[0], y: f1m[1], finger: 1 });
  for (let i = 0; i < 108; i++) g.update(1 / 60);
  g.dispose();
  const d = decodeMatch(g.saves?.value);
  expect(d?.score1).toBe(1);
  expect(d?.live?.m1x).toBeCloseTo(0, 3);
  expect(d?.live?.m1z).toBeCloseTo(-0.7, 3);

  const s2 = createMatch(2, 'facile', 'glace', 6);
  const g2 = game.create(createTestContext({ seed: 6, meta: game.meta, options: { joueurs: '2', vue: '2d' }, prepared: encodeMatch(s2) }));
  g2.input({ type: 'pointer', phase: 'down', x: f0[0], y: f0[1], finger: 0 });
  g2.input({ type: 'pointer', phase: 'down', x: f1[0], y: f1[1], finger: 1 });
  g2.input({ type: 'pointer', phase: 'up', x: f1[0], y: f1[1], finger: 1 });
  for (let i = 0; i < 36; i++) g2.update(1 / 60);
  g2.dispose();
  expect(decodeMatch(g2.saves?.value)?.live?.m1x).toBeGreaterThan(0.2);
});

it('maps keyboard arrows through the layout when the table is turned on its side', () => {
  const s = createMatch(2, 'facile', 'glace', 3);
  s.px = 0; s.pz = -0.3; s.pvx = 0; s.pvz = 0;
  const g = game.create(createTestContext({ seed: 3, meta: game.meta, options: { joueurs: '2', vue: '2d' }, prepared: encodeMatch(s) }));
  g.fit?.({ width: 740, height: 360, wide: true, over: { left: 0, right: 0 } });
  g.input({ type: 'action', action: 'right', phase: 'down' });
  for (let i = 0; i < 18; i++) g.update(1 / 60);
  g.input({ type: 'action', action: 'right', phase: 'up' });
  for (let i = 0; i < 18; i++) g.update(1 / 60);
  g.dispose();
  const d = decodeMatch(g.saves?.value);
  expect(d?.live?.m0z).toBeLessThan(0.55);
  expect(d?.live?.m0x).toBeCloseTo(0, 2);
});

it('ignores new presses outside the playing surface and tracks drags that started inside', () => {
  const s = createMatch(2, 'facile', 'glace', 4);
  const g = game.create(createTestContext({ seed: 4, meta: game.meta, options: { joueurs: '2', vue: '2d' }, prepared: encodeMatch(s) }));
  const l = layoutOf({ width: VIEW.width, height: VIEW.height, wide: false });
  const rail = tableToScreen(l, 0.55, 0.60, false);
  g.input({ type: 'pointer', phase: 'down', x: rail[0], y: rail[1], finger: 0 });
  g.input({ type: 'pointer', phase: 'move', x: rail[0], y: rail[1] - 40, finger: 0 });
  for (let i = 0; i < 36; i++) g.update(1 / 60);
  g.input({ type: 'pointer', phase: 'up', x: rail[0], y: rail[1] - 40, finger: 0 });
  g.dispose();
  const afterRail = decodeMatch(g.saves?.value);
  expect(afterRail?.live?.m0x).toBeCloseTo(0, 3);
  expect(afterRail?.live?.m0z).toBeCloseTo(0.7, 3);

  const g2 = game.create(createTestContext({ seed: 4, meta: game.meta, options: { joueurs: '2', vue: '2d' }, prepared: encodeMatch(s) }));
  const inside = tableToScreen(l, 0.1, 0.65, false);
  const outside = tableToScreen(l, 0.62, 0.60, false);
  g2.input({ type: 'pointer', phase: 'down', x: inside[0], y: inside[1], finger: 0 });
  g2.input({ type: 'pointer', phase: 'move', x: outside[0], y: outside[1], finger: 0 });
  for (let i = 0; i < 36; i++) g2.update(1 / 60);
  g2.dispose();
  expect(decodeMatch(g2.saves?.value)?.live?.m0x).toBeGreaterThan(0.35);
});

it('completes the last tutorial step only when side 0 scores', () => {
  const did: string[] = [];
  const g = game.create(createTestContext({
    seed: 1, meta: game.meta, options: { vue: '2d' }, prepared: 'tut-goal', did: (a) => did.push(a),
  }));
  const l = layoutOf({ width: VIEW.width, height: VIEW.height, wide: false });
  const sideStart = tableToScreen(l, 0.25, 0.70, false);
  const sideTop = tableToScreen(l, 0.25, 0.20, false);
  const behind = tableToScreen(l, 0, 0.20, false);
  const ownPush = tableToScreen(l, 0, 0.80, false);
  g.input({ type: 'pointer', phase: 'down', x: sideStart[0], y: sideStart[1], finger: 0 });
  for (let i = 0; i < 15; i++) g.update(1 / 60);
  g.input({ type: 'pointer', phase: 'move', x: sideTop[0], y: sideTop[1], finger: 0 });
  for (let i = 0; i < 20; i++) g.update(1 / 60);
  g.input({ type: 'pointer', phase: 'move', x: behind[0], y: behind[1], finger: 0 });
  for (let i = 0; i < 15; i++) g.update(1 / 60);
  g.input({ type: 'pointer', phase: 'move', x: ownPush[0], y: ownPush[1], finger: 0 });
  for (let i = 0; i < 40; i++) g.update(1 / 60);
  expect(did.includes('hit')).toBe(true);
  expect(did.includes('goal')).toBe(false);

  const did2: string[] = [];
  const g2 = game.create(createTestContext({
    seed: 1, meta: game.meta, options: { vue: '2d' }, prepared: 'tut-goal', did: (a) => did2.push(a),
  }));
  const start = tableToScreen(l, 0, 0.70, false);
  const push = tableToScreen(l, 0, 0.15, false);
  g2.input({ type: 'pointer', phase: 'down', x: start[0], y: start[1], finger: 0 });
  g2.input({ type: 'pointer', phase: 'move', x: push[0], y: push[1], finger: 0 });
  for (let i = 0; i < 90; i++) g2.update(1 / 60);
  expect(did2.includes('goal')).toBe(true);
});

it('keeps the live puck position in saves after 0.6 s of play and writes nothing on dispose', () => {
  const s = createMatch(2, 'facile', 'glace', 17);
  s.px = 0; s.pz = 0; s.pvx = 0.4; s.pvz = -0.3;
  const g = game.create(createTestContext({ seed: 17, meta: game.meta, options: { joueurs: '2', vue: '2d' }, prepared: encodeMatch(s) }));
  const initial = g.saves?.value;
  for (let i = 0; i < 36; i++) g.update(1 / 60);
  const kept = g.saves?.value;
  const d = decodeMatch(kept);
  const ref = createMatch(2, 'facile', 'glace', 17);
  ref.px = 0; ref.pz = 0; ref.pvx = 0.4; ref.pvz = -0.3;
  for (let i = 0; i < 36; i++) advanceMatch(ref, 1 / 60, ev);
  expect(kept).not.toBe(initial);
  expect(d?.live).toBeTruthy();
  const dist = Math.hypot((d?.live?.px ?? 0) - ref.px, (d?.live?.pz ?? 0) - ref.pz);
  expect(dist).toBeLessThanOrEqual(Math.hypot(0.4, -0.3) * 0.6);
  expect(d?.live?.px).toBeGreaterThan(0.15);
  for (let i = 0; i < 12; i++) g.update(1 / 60);
  const beforeDispose = g.saves?.value;
  g.dispose();
  expect(g.saves?.value).toBe(beforeDispose);
});

it('places the 1280x720 table past the opening message without cutting the right edge or buttons', () => {
  const px = 720 / 360;
  const l = layoutOf({ width: 1280 / px, height: 360, wide: true });
  expect(l.board.x * px).toBeGreaterThan(300);
  expect(l.scale2d).toBeCloseTo(496 / 1.954, 1);
  expect(l.scale3d).toBeCloseTo(496 / 1.954, 1);
  for (const is3D of [false, true]) {
    const o = outerBounds(l, is3D);
    expect(o.x * px).toBeGreaterThanOrEqual(0);
    expect((o.x + o.width) * px).toBeLessThanOrEqual(1280);
    expect(o.y * px).toBeGreaterThanOrEqual(104);
    expect((o.y + o.height) * px).toBeLessThanOrEqual(720);
  }
  const f3 = boardOutline(l, true);
  expect(Math.min(f3[0], f3[2], f3[4], f3[6]) * px).toBeGreaterThan(300);
});

it('forgets a finger held down while a goal is counted, the puck is put back, or the round ends', () => {
  for (const vue of ['2d', '3d']) {
    const is3D = vue === '3d';
    const s = createMatch(2, 'facile', 'glace', 5);
    s.px = 0; s.pz = 0.65; s.pvx = 0; s.pvz = 1.8;
    s.m[0].x = -0.35; s.m[0].z = 0.70;
    const l = layoutOf({ width: VIEW.width, height: VIEW.height, wide: false });
    const hold = tableToScreen(l, 0.28, -0.45, is3D);
    const drag = tableToScreen(l, -0.28, -0.35, is3D);

    const g = game.create(createTestContext({ seed: 5, meta: game.meta, options: { joueurs: '2', vue }, prepared: encodeMatch(s) }));
    g.input({ type: 'pointer', phase: 'down', x: hold[0], y: hold[1], finger: 0 });
    for (let i = 0; i < 90; i++) g.update(1 / 60);
    g.input({ type: 'pointer', phase: 'move', x: drag[0], y: drag[1], finger: 0 });
    for (let i = 0; i < 36; i++) g.update(1 / 60);
    g.input({ type: 'pointer', phase: 'up', x: drag[0], y: drag[1], finger: 0 });
    for (let i = 0; i < 36; i++) g.update(1 / 60);
    const still = decodeMatch(g.saves?.value);
    expect(still?.score1).toBe(1);
    expect(still?.live?.goalPause).toBe(0);
    expect(still?.live?.m1x).toBeCloseTo(0, 3);
    expect(still?.live?.m1z).toBeCloseTo(-0.7, 3);
    g.input({ type: 'pointer', phase: 'down', x: hold[0], y: hold[1], finger: 0 });
    for (let i = 0; i < 36; i++) g.update(1 / 60);
    expect(decodeMatch(g.saves?.value)?.live?.m1x).toBeGreaterThan(0.2);
    g.dispose();

    const gPause = game.create(createTestContext({ seed: 5, meta: game.meta, options: { joueurs: '2', vue }, prepared: encodeMatch(s) }));
    for (let i = 0; i < 20; i++) gPause.update(1 / 60);
    expect(decodeMatch(gPause.saves?.value)?.live?.goalPause).toBeGreaterThan(0);
    gPause.input({ type: 'pointer', phase: 'down', x: hold[0], y: hold[1], finger: 0 });
    for (let i = 0; i < 90; i++) gPause.update(1 / 60);
    gPause.input({ type: 'pointer', phase: 'move', x: drag[0], y: drag[1], finger: 0 });
    for (let i = 0; i < 36; i++) gPause.update(1 / 60);
    expect(decodeMatch(gPause.saves?.value)?.live?.m1x).toBeCloseTo(0, 3);
    gPause.dispose();

    const sEnd = createMatch(2, 'facile', 'glace', 5);
    sEnd.score1 = WIN_SCORE - 1;
    sEnd.px = 0; sEnd.pz = 0.65; sEnd.pvx = 0; sEnd.pvz = 1.8;
    sEnd.m[0].x = -0.35; sEnd.m[0].z = 0.70;
    const gEnd = game.create(createTestContext({ seed: 5, meta: game.meta, options: { joueurs: '2', vue }, prepared: encodeMatch(sEnd) }));
    gEnd.input({ type: 'pointer', phase: 'down', x: hold[0], y: hold[1], finger: 0 });
    for (let i = 0; i < 30; i++) gEnd.update(1 / 60);
    expect(gEnd.outcome.value).not.toBeNull();
    const endOutcome = gEnd.outcome.value;
    const endStatus = gEnd.status.value;
    gEnd.input({ type: 'pointer', phase: 'move', x: drag[0], y: drag[1], finger: 0 });
    gEnd.input({ type: 'pointer', phase: 'up', x: drag[0], y: drag[1], finger: 0 });
    gEnd.input({ type: 'pointer', phase: 'down', x: hold[0], y: hold[1], finger: 0 });
    for (let i = 0; i < 30; i++) gEnd.update(1 / 60);
    expect(gEnd.outcome.value).toBe(endOutcome);
    expect(gEnd.status.value).toBe(endStatus);
    gEnd.dispose();
  }
});
