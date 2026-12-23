import { describe, expect, it } from 'vitest';
import { createRecordingRenderer, createTestContext, STEP, testTheme } from '../../core/testing';
import type { Color, Renderer } from '../../gl/types';
import { project } from '../../gl3d/picking';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import type { MutableVec3, Renderer3D } from '../../gl3d/types';
import { createRandom } from '../../core/random';
import { createEffects, type Effects } from './effects';
import { createEye, sceneX, sceneZ } from './eye';
import { BUTTON, FLAT, GAUGE, VIEW } from './layout';
import { createPalette } from './palette';
import { copyX, copyY, createPassages, findCopies, findPassages, NOTICE, type Passage } from './passage';
import module from './index';
import { playByFinger, playRobot } from './robot';
import { createGame, createHelm, DEPTH, type Game, type Side, WIDTH } from './rules';
import type { Level, Trip } from './sectors';
import { createView, type View } from './view';
import { createView3D, type View3D } from './view3d';

const dark = { ...testTheme, dark: true, background: testTheme.inverse, surface: testTheme.inverse, inverse: testTheme.background };
/** Limits of the brief for the scene. */
const TRIANGLES = 50_000;
const DRAWS = 60;

/** A round played by the robot, looked at every so often. */
function watch(trip: Trip, level: Level, seed: number, limit: number, every: number, look: (stage: { game: Game; fx: Effects; solid: View3D; flat: View }) => void) {
  let stage: { game: Game; fx: Effects; solid: View3D; flat: View } | null = null;
  let steps = 0;
  playRobot({
    seed, level, trip, limit, throws: true,
    each(game) {
      if (!stage) {
        const fx = createEffects(game);
        stage = { game, fx, solid: createView3D(game, fx), flat: createView(game, fx) };
      }
      for (const event of game.events) stage.fx.hear(event);
      stage.fx.update(STEP);
      stage.solid.update(STEP);
      if (steps++ % every === 0) look(stage);
    },
  });
}

describe('3D view', () => {
  it.each<[Trip, Level]>([['proche', 'facile'], ['anneaux', 'difficile'], ['large', 'difficile'], ['sansfin', 'moyen']])('stays within the budget on %s, %s', (trip, level) => {
    let triangles = 0;
    let draws = 0;
    const [lively, calm] = [false, true].map((reducedMotion) => createRecordingRenderer3D({ ...VIEW, reducedMotion }));
    const helm = createHelm();
    for (const seed of [1, 2, 3]) {
      watch(trip, level, seed, 70, 23, ({ game, solid }) => {
        helm.goal = { x: game.ship.x + 3, y: game.ship.y - 3 };
        for (const r3 of [lively, calm]) {
          const stats = r3.record({ render3d: (r) => solid.draw(r, helm) }).stats();
          triangles = Math.max(triangles, stats.triangles);
          draws = Math.max(draws, stats.drawCalls);
        }
      });
    }
    expect(triangles).toBeGreaterThan(10_000);
    expect(triangles).toBeLessThanOrEqual(TRIANGLES);
    expect(draws).toBeLessThanOrEqual(DRAWS);
  });

  it('sees the whole field in real perspective, clear of the panels, and most of the button stays off it', () => {
    const eye = createEye();
    const corner = (x: number, y: number) => {
      const point: MutableVec3 = [0, 0, 0];
      expect(project(eye, sceneX(x), 0, sceneZ(y), point)).toBe(true);
      return point;
    };
    const [a, b, c, d] = [corner(0, 0), corner(WIDTH, 0), corner(0, DEPTH), corner(WIDTH, DEPTH)];
    for (const [x, y] of [a, b, c, d]) {
      expect(x).toBeGreaterThan(8);
      expect(x).toBeLessThan(VIEW.width - 8);
      expect(y).toBeGreaterThan(36);
      expect(y).toBeLessThan(BUTTON.y);
    }
    const convergence = (b[0] - a[0]) / (d[0] - c[0]);
    expect(convergence).toBeGreaterThan(0.55);
    expect(convergence).toBeLessThan(0.8);
  });

  it('stands still with reduced motion', () => {
    const calm = createRecordingRenderer3D({ ...VIEW, reducedMotion: true });
    const game = createGame({ random: createRandom(1), level: 'moyen', trip: 'large' });
    const fx = createEffects(game);
    const view = createView3D(game, fx);
    const frame = () => {
      calm.record({ render3d: (r) => view.draw(r, createHelm()) });
      return JSON.stringify([calm.shapes(), [...calm.camera!.views[0].view]]);
    };
    const before = frame();
    fx.hear({ type: 'hit', x: 5, y: 9, shield: true } as Parameters<Effects['hear']>[0]);
    for (let i = 0; i < 30; i++) {
      fx.update(STEP);
      view.update(STEP);
    }
    expect(frame()).toBe(before);
  });
});

describe('2D view', () => {
  it('keeps the field between the panels, and draws in both themes without a text', () => {
    expect(FLAT.y).toBeGreaterThan(36);
    expect(FLAT.y + DEPTH * FLAT.unit).toBeLessThan(BUTTON.y);
    expect(FLAT.y + DEPTH * FLAT.unit).toBeLessThan(GAUGE.y);
    for (const theme of [testTheme, dark]) {
      const r = Object.assign(createRecordingRenderer(VIEW), { theme });
      watch('large', 'difficile', 4, 25, 40, ({ flat }) => {
        r.reset();
        flat.draw(r, createHelm());
        expect(r.calls.length).toBeGreaterThan(100);
        expect(r.calls.length).toBeLessThan(1200);
        expect(r.calls[0].method).toBe('clear');
        expect(r.calls.some(({ method }) => method === 'text')).toBe(false);
      });
    }
  });
});

describe.each(['2d', '3d'])('a frame in %s', (vue) => {
  it('gives no new object to the renderers: colours, styles and points are used again', () => {
    const known = new Set<object>();
    let fresh = 0;
    let calls = 0;
    const look = (...args: unknown[]) => {
      calls++;
      for (const arg of args) {
        if (typeof arg !== 'object' || arg === null || known.has(arg)) continue;
        known.add(arg);
        fresh++;
      }
    };
    const names = ['clear', 'rect', 'circle', 'line', 'poly', 'text', 'begin', 'push', 'pop', 'translate', 'rotateX', 'rotateY', 'rotateZ', 'scale', 'glow', 'box', 'cylinder', 'cone', 'sphere', 'shadow'];
    const r = { theme: testTheme, ...VIEW, reducedMotion: false, ...Object.fromEntries(names.map((name) => [name, look])), measureText: (...args: unknown[]) => (look(...args), 40) } as unknown as Renderer & Renderer3D;
    /** The whole trip, with every kind of comet, the smuggler and throws. */
    const play = (seed: number) => {
      const game = module.create(createTestContext({ meta: module.meta, seed, options: { vue, niveau: 'facile', voyage: 'large', pilotage: 'doigt' } }));
      let step = 0;
      playByFinger({
        seed, level: 'facile', trip: 'large', vue: vue as '2d' | '3d',
        real: {
          input: (event) => game.input(event),
          tick() {
            if (!game.outcome.value) game.update(STEP);
            if (step++ % 20 !== 0) return;
            game.render3d?.(r);
            game.render(r);
          },
        },
      });
      expect(game.outcome.value?.result).toBe('won');
    };
    play(1);
    const [first, drawn] = [fresh, calls];
    play(2);
    expect(calls).toBeGreaterThan(drawn * 1.3);
    // A round has its own palette and overlay. Nothing depends on the number of frames, thousands of them here.
    expect(fresh - first).toBeLessThan(90);
    expect(known.size).toBe(fresh);
  }, 60_000);
});

it('gives both views channels from 0 to 1: the light of the 2D view is in its colours, that of the 3D view comes from the renderer', () => {
  const channels = (palette: object): number[] => Object.values(palette).flatMap((part) => (typeof part === 'number' ? [part] : channels(part)));
  for (const theme of [testTheme, dark]) {
    const [flat, solid] = [createPalette(theme, true), createPalette(theme)];
    for (const all of [channels(flat), channels(solid)]) {
      expect(all.length).toBeGreaterThan(100);
      expect([Math.min(...all), Math.max(...all)].every((channel) => channel >= 0 && channel <= 1)).toBe(true);
    }
    const light = ([red, green, blue]: Color) => red + green + blue;
    for (const part of ['flame', 'lantern', 'sun'] as const) expect(light(flat[part]), part).toBeGreaterThan(light(solid[part]));
  }
});

it('tells the points of a whole row in one label', () => {
  const game = createGame({ random: createRandom(1), level: 'facile', trip: 'proche' });
  const fx = createEffects(game);
  const bring = (row: number) => fx.hear({ type: 'delivered', x: 5, y: 8, row, points: row * 10 });
  for (const row of [1, 2, 3]) bring(row);
  expect(fx.labels.map(({ text }) => text)).toEqual(['+60']);
  bring(1);
  expect(fx.labels.map(({ text }) => text)).toEqual(['+10']);
});

describe('passage', () => {
  const tellAll = (game: Game) => {
    const found = createPassages();
    findPassages(game, found);
    return found.items.slice(0, found.count);
  };
  const cases: [Side, Side, number, number, number, number][] = [
    ['left', 'right', 0.5, 8, -2, 0], ['right', 'left', WIDTH - 0.5, 8, 2, 0], ['top', 'bottom', 5, 0.5, 0, -2], ['bottom', 'top', 5, DEPTH - 0.5, 0, 2],
  ];
  it.each(cases)('lights the other side before the tug leaves by the %s', (_, back, x, y, vx, vy) => {
    const game = createGame({ random: createRandom(1), level: 'facile', trip: 'proche', lesson: 'cable' });
    Object.assign(game.ship, { x, y, vx, vy });
    expect(tellAll(game)).toEqual([{ side: back, at: vx ? y : x, strength: expect.any(Number), what: 'ship' }]);
    // Going away from the edge, or far from it: nothing to announce.
    Object.assign(game.ship, { vx: -vx, vy: -vy });
    expect(tellAll(game)).toEqual([]);
    Object.assign(game.ship, { x: 5, y: 8, vx, vy });
    expect(tellAll(game)).toEqual([]);
  });

  it('announces each comet that enters or passes, long before it can touch', () => {
    let entered = 0;
    let passed = 0;
    let before = new Map<number, { x: number; y: number; entering: boolean }>();
    let told: Passage[] = [];
    watch('anneaux', 'moyen', 2, 60, 1, ({ game }) => {
      for (const { id, x, y, entering } of game.comets) {
        const last = before.get(id);
        if (!last || last.entering || entering) {
          if (!last && entering && game.phase === 'play') entered++;
          continue;
        }
        const side: Side | null = x - last.x > 5 ? 'right' : last.x - x > 5 ? 'left' : y - last.y > 8 ? 'bottom' : last.y - y > 8 ? 'top' : null;
        if (!side || game.phase !== 'play') continue;
        passed++;
        expect(told.some((passage) => passage.side === side && passage.what === 'comet' && passage.strength > 0.8), `${side} ${x} ${y}`).toBe(true);
      }
      before = new Map(game.comets.map(({ id, x, y, entering }) => [id, { x, y, entering }]));
      told = tellAll(game);
    });
    expect(entered).toBeGreaterThan(3);
    expect(passed).toBeGreaterThan(5);
    expect(NOTICE).toBeGreaterThan(1);
  });

  it('shows both halves of what crosses an edge, and four of them in a corner', () => {
    const at = (x: number, y: number) => {
      const count = findCopies(x, y, 1);
      return Array.from({ length: count }, (_, i) => [copyX[i], copyY[i]]);
    };
    expect(at(5, 8)).toEqual([[5, 8]]);
    expect(at(0.5, 8)).toEqual([[0.5, 8], [10.5, 8]]);
    expect(at(9.5, 15.5)).toHaveLength(4);
  });
});
