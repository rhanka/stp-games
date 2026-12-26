import { describe, expect, it } from 'vitest';
import { createRecordingRenderer, createTestContext, darkTestTheme, freshObjects } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import game from './index';
import { makeLayout } from './layout';
import { BELL_DISC_OUTLINE, DIAMOND_BRIDGE_OUTLINE } from './view3d';

function checkSimpleOutline(pts: readonly (readonly [number, number])[]): void {
  expect(pts.length).toBeGreaterThanOrEqual(4);
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThan(1e-5);
  }
}

describe('tape-en-rythme 3D & 2D views', () => {
  it('outlines are non-degenerate and round disc has >= 72 points', () => {
    expect(BELL_DISC_OUTLINE.length).toBeGreaterThanOrEqual(72);
    checkSimpleOutline(BELL_DISC_OUTLINE);
    checkSimpleOutline(DIAMOND_BRIDGE_OUTLINE);
  });

  it('stays within 3D draw-call and triangle budgets in day and evening', () => {
    for (const theme of [undefined, darkTestTheme]) {
      const inst = game.create(createTestContext({ meta: game.meta, options: { vue: '3d', morceau: 'atelier', niveau: 'difficile' } }));
      const r3 = createRecordingRenderer3D({ ...game.meta.view, theme }).record(inst);
      const stats = r3.stats();
      expect(stats.drawCalls).toBeLessThanOrEqual(40);
      expect(stats.triangles).toBeLessThanOrEqual(52_000);
      expect(r3.shapes().length).toBeGreaterThan(15);
      inst.dispose();
    }
  });

  it('allocates zero fresh objects across repeated 2D frames', () => {
    const inst = game.create(createTestContext({ meta: game.meta, options: { vue: '2d', morceau: 'atelier', niveau: 'facile' } }));
    const r = createRecordingRenderer(game.meta.view);
    const fresh = freshObjects(r, (rr) => inst.render(rr));
    expect(fresh).toEqual([]);
    inst.dispose();
  });

  it('wide field covers >= 47% on 1280x800, 1280x720, and 1024x768 and keeps upright targets >= 44 CSS px on 336x344', () => {
    const screens: readonly [number, number][] = [[1280, 800], [1280, 720], [1024, 768]];
    for (const [w, h] of screens) {
      const sw = w - 24;
      const sh = h - 24;
      const shape = { width: (sw * 540) / sh, height: 540, wide: true, over: { left: 100, right: 100 } };
      const layout = makeLayout(shape);
      let area2 = 0;
      for (let i = 0; i < layout.field.length; i += 2) {
        const j = (i + 2) % layout.field.length;
        area2 += layout.field[i] * layout.field[j + 1] - layout.field[j] * layout.field[i + 1];
      }
      expect(Math.abs(area2) / 2 / (shape.width * shape.height)).toBeGreaterThanOrEqual(0.47);
    }

    const upright = makeLayout();
    const scale336 = 344 / 540;
    const tightScale336 = 208 / 540;
    expect(upright.buttons.guide.height * scale336).toBeGreaterThanOrEqual(44);
    expect(upright.buttons.calibrate.height * scale336).toBeGreaterThanOrEqual(44);
    expect(upright.buttons.guide.height * tightScale336).toBeGreaterThanOrEqual(44);
    expect(upright.buttons.calibrate.height * tightScale336).toBeGreaterThanOrEqual(44);
    expect(upright.buttons.guide.width * tightScale336).toBeGreaterThanOrEqual(44);
    expect(upright.buttons.calibrate.width * tightScale336).toBeGreaterThanOrEqual(44);
    expect(upright.left.radius * 2 * scale336).toBeGreaterThanOrEqual(44);
  });

  it('audio pulse follows the same compensated beat phase as visuals and judgement', () => {
    const inst = game.create(createTestContext({ meta: game.meta, options: { vue: '2d', morceau: 'atelier', niveau: 'facile', decalage: '240' } }));
    for (let i = 0; i < 60; i++) inst.update(1 / 60);
    const expected = (1 - 0.24) * (100 / 60);
    expect(inst.pulse?.now()).toBeCloseTo(expected, 5);
    inst.dispose();
  });

  it('preserves active holds across cancel for re-grip and clears released holds during calibration', () => {
    const upright = makeLayout();
    const leftX = upright.left.cx;
    const leftY = upright.left.cy;
    const calX = upright.buttons.calibrate.x + 10;
    const calY = upright.buttons.calibrate.y + 10;

    // Cancel preserves hold; re-grip avoids mash penalty and completes the hold bonus.
    const instA = game.create(createTestContext({ meta: game.meta, options: { vue: '2d', morceau: 'atelier', niveau: 'moyen' } }));
    for (let i = 0; i < 432; i++) instA.update(1 / 60);
    instA.input({ type: 'pointer', phase: 'down', x: leftX, y: leftY, finger: 0 });
    expect(instA.score.value).toBe(100);
    instA.input({ type: 'pointer', phase: 'cancel', x: leftX, y: leftY, finger: 0 });
    for (let i = 0; i < 10; i++) instA.update(1 / 60);
    instA.input({ type: 'pointer', phase: 'down', x: leftX, y: leftY, finger: 0 });
    for (let i = 0; i < 50; i++) instA.update(1 / 60);
    expect(instA.score.value).toBe(150);
    instA.dispose();

    // Releasing a finger during calibration clears the hold without awarding the bonus.
    const instB = game.create(createTestContext({ meta: game.meta, options: { vue: '2d', morceau: 'atelier', niveau: 'moyen' } }));
    for (let i = 0; i < 432; i++) instB.update(1 / 60);
    instB.input({ type: 'pointer', phase: 'down', x: leftX, y: leftY, finger: 0 });
    expect(instB.score.value).toBe(100);
    instB.input({ type: 'pointer', phase: 'down', x: calX, y: calY, finger: 1 });
    instB.input({ type: 'pointer', phase: 'up', x: calX, y: calY, finger: 1 });
    instB.input({ type: 'pointer', phase: 'up', x: leftX, y: leftY, finger: 0 });
    instB.input({ type: 'pointer', phase: 'down', x: calX, y: calY, finger: 1 });
    instB.input({ type: 'pointer', phase: 'up', x: calX, y: calY, finger: 1 });
    for (let i = 0; i < 60; i++) instB.update(1 / 60);
    expect(instB.score.value).toBe(100);
    instB.dispose();
  });

  it('keeps drawing the remaining hold ribbon after a successful press with zero allocations', () => {
    const upright = makeLayout();
    const inst = game.create(createTestContext({ meta: game.meta, options: { vue: '2d', morceau: 'atelier', niveau: 'moyen' } }));
    for (let i = 0; i < 432; i++) inst.update(1 / 60);
    inst.input({ type: 'pointer', phase: 'down', x: upright.left.cx, y: upright.left.cy, finger: 0 });
    for (let i = 0; i < 10; i++) inst.update(1 / 60);

    const countDraw = (): { circles: number; lines: number } => {
      const rec = createRecordingRenderer(game.meta.view);
      let circles = 0;
      let lines = 0;
      freshObjects(rec, (rr) => {
        circles = 0;
        lines = 0;
        const p = new Proxy(rr, {
          get(target, prop, receiver) {
            const value: unknown = Reflect.get(target, prop, receiver);
            if (prop === 'circle' && typeof value === 'function') {
              return (...args: unknown[]) => {
                circles++;
                return Reflect.apply(value, target, args);
              };
            }
            if (prop === 'line' && typeof value === 'function') {
              return (...args: unknown[]) => {
                lines++;
                return Reflect.apply(value, target, args);
              };
            }
            return value;
          },
        });
        inst.render(p);
      });
      return { circles, lines };
    };

    expect(freshObjects(createRecordingRenderer(game.meta.view), (rr) => inst.render(rr))).toEqual([]);
    const duringHold = countDraw();
    inst.input({ type: 'pointer', phase: 'up', x: upright.left.cx, y: upright.left.cy, finger: 0 });
    const afterRelease = countDraw();
    expect(duringHold.circles).toBe(afterRelease.circles + 3);
    expect(duringHold.lines).toBe(afterRelease.lines + 1);
    inst.dispose();
  });
});
