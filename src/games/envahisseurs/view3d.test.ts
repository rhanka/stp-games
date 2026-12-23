import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { createRecordingRenderer, createTestContext, STEP, testTheme } from '../../core/testing';
import type { Color, Theme } from '../../gl/types';
import { project } from '../../gl3d/picking';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import type { MutableVec3, Renderer3D } from '../../gl3d/types';
import { tapFor } from './fullRound';
import module from './index';
import { flatX, VIEW } from './layout';
import { createPalette } from './palette';
import { playRobot } from './robot';
import { addShip, createGame, FRONT, type Game, GOLDEN_D, HALF, LANES, laneX, POWERS, QUAY, ROW, SHELTER_D, stepGame, steerTo } from './rules';
import { createShow } from './show';
import { createFlatView } from './view';
import { createBayCamera, createView3D, heightAt, QUAY_TOP } from './view3d';
import type { Kind, Level } from './waves';

const { meta } = module;
const CSS = Math.min(336 / VIEW.width, 494 / VIEW.height);
const darkTheme: Theme = { ...testTheme, dark: true, background: testTheme.inverse, raised: testTheme.inverse, text: testTheme.background };
const camera = createBayCamera();
const shown = (x: number, y: number, z: number): MutableVec3 => {
  const out: MutableVec3 = [0, 0, 0];
  expect(project(camera, x, y, z, out), `${x}, ${y}, ${z}`).toBe(true);
  return out;
};
/** Where a ship is seen. */
const ship = (lane: number, d: number) => shown(laneX(lane), heightAt(d), -d);

function createBench(level: Level = 'difficile', prepared?: string) {
  const game = createGame({ random: createRandom(2), level, night: 'fete', prepared });
  const show = createShow(game);
  const solid = createView3D(game, show);
  const step = (seconds: number, each = () => {}) => {
    for (let i = 0; i < seconds / STEP; i++) {
      each();
      stepGame(game, STEP);
      show.update(STEP);
      game.events.length = 0;
    }
  };
  const record = (reducedMotion = false, theme = testTheme) =>
    createRecordingRenderer3D({ ...VIEW, reducedMotion, theme }).record({ render3d: solid.draw });
  return { game, show, solid, step, record };
}
const openWave = (bench: ReturnType<typeof createBench>, index: number) => {
  bench.game.waveIndex = index - 1;
  bench.game.phase = 'clear';
  bench.game.timer = 0;
  bench.step(2.6);
};

describe('camera', () => {
  it('converges: the far lanes are 0.55 to 0.8 of the near ones', () => {
    const width = (d: number) => ship(LANES - 1, d)[0] - ship(0, d)[0];
    const ratio = width(FRONT + 3 * ROW) / width(0);
    expect(ratio).toBeGreaterThan(0.55);
    expect(ratio).toBeLessThan(0.8);
  });

  it('fills the width, and keeps the cart on the canvas at both ends', () => {
    // The seven lanes, side by side, take 85 % of the width.
    const width = shown(7, heightAt(0), 0)[0] - shown(-7, heightAt(0), 0)[0];
    expect(width).toBeGreaterThan(VIEW.width * 0.85);
    for (const side of [-1, 1]) shown(side * 7.6, QUAY_TOP + 1, 0);
  });

  it('keeps the rows apart, and every ship under the texts and over the quay', () => {
    let last = Infinity;
    for (let d = QUAY; d <= FRONT + 3 * ROW + 0.01; d += ROW) {
      const [, y] = ship(3, d);
      // A row is a third of a ship higher at least, and most often a whole one.
      expect(last - y).toBeGreaterThan(d > FRONT ? 28 : 14);
      expect(y).toBeGreaterThan(60);
      expect(y).toBeLessThan(400);
      last = y;
    }
    expect(ship(3, GOLDEN_D)[1]).toBeGreaterThan(45);
  });

  it('tells the lane at a glance: 24 CSS px between two lanes in the last row, more than half a ship', () => {
    const d = FRONT + 3 * ROW;
    const lane = (ship(4, d)[0] - ship(3, d)[0]) * CSS;
    expect(lane).toBeGreaterThan(24);
    expect(HALF.plain * 2).toBeLessThan(2);
    // The light of a ship lies on the water straight under it on the screen, within a fifth of a lane.
    for (const at of [0, 1, 5, 6]) expect(Math.abs(shown(laneX(at), 0, -d)[0] - ship(at, d)[0]) * CSS).toBeLessThan(lane / 5);
  });
});

describe('touch', () => {
  it('puts the cart under the finger', () => {
    const { solid } = createBench();
    for (let lane = 0; lane < LANES; lane++) {
      const { x } = tapFor(lane);
      expect(solid.cartAt(x * VIEW.width)).toBeCloseTo(laneX(lane), 4);
      // The tutorial points at the same places in both views.
      expect(Math.abs(x * VIEW.width - flatX(laneX(lane)))).toBeLessThan(12);
    }
  });

  it('gives the same round in both views for the same places', () => {
    const play = (vue: string) => {
      const game = module.create(createTestContext({ seed: 9, meta, options: { vue, niveau: 'moyen' } }));
      const hand = createRandom(4);
      const story: unknown[] = [];
      for (let i = 0; i < 60 / STEP && !game.outcome.value; i++) {
        if (i % 40 === 0) {
          const lane = Math.floor(hand() * LANES);
          game.input({ type: 'pointer', phase: 'move', x: vue === '3d' ? tapFor(lane).x * VIEW.width : flatX(laneX(lane)), y: 300 });
        }
        if (i % 400 === 399) game.input({ type: 'action', action: 'primary', phase: 'down' });
        game.update(STEP);
        story.push(game.status.value, game.score.value);
      }
      return story;
    };
    const flat = play('2d');
    expect(play('3d')).toEqual(flat);
    expect(flat.at(-1)).toBeGreaterThan(100);
  });
});

describe('scene', () => {
  it('stays within 50,000 triangles and 60 draws in whole rounds on the hardest level', () => {
    let most = 0;
    for (const seed of [1, 2]) {
      let frame = 0;
      let solid: ReturnType<typeof createView3D>;
      let show: ReturnType<typeof createShow>;
      let known: Game | null = null;
      const r3 = createRecordingRenderer3D(VIEW);
      playRobot({
        seed, level: 'difficile', night: 'fete', reaction: 0.25,
        each(game) {
          if (game !== known) {
            known = game;
            show = createShow(game);
            solid = createView3D(game, show);
          }
          show.update(STEP);
          if (frame++ % 12 !== 0) return;
          const { drawCalls, triangles } = r3.record({ render3d: solid.draw }).stats();
          expect(drawCalls).toBeLessThanOrEqual(60);
          most = Math.max(most, triangles);
        },
      });
    }
    expect(most).toBeGreaterThan(20_000);
    expect(most).toBeLessThanOrEqual(50_000);
  });

  it('stays within the budget in the fullest sky: the parade, every breath, a big firework and all the confetti', () => {
    const bench = createBench();
    openWave(bench, 10);
    const { game } = bench;
    game.ships.filter(({ kind }) => kind === 'twin').forEach((twin) => (twin.hits = 1));
    addShip(game, 'golden', 3, 0, 'free').d = GOLDEN_D;
    for (let i = 0; i < 14; i++) game.puffs.push({ x: laneX(i % LANES), d: 3 + i });
    for (const power of POWERS) game.drops.push({ x: 0, d: 5, power, rest: 1 });
    game.bouquet = { x: 0, d: 15, timer: 0.3, touched: [] };
    game.events.push({ type: 'bouquet', x: 0, d: 15 });
    for (let i = 0; i < 10; i++) game.events.push({ type: 'hit', id: 900 + i, kind: 'plain', hits: 0, x: 0, d: 15 });
    bench.show.update(STEP);
    const { triangles, drawCalls } = bench.record().stats();
    expect(triangles).toBeLessThanOrEqual(50_000);
    expect(drawCalls).toBeLessThanOrEqual(60);
  });

  it('gives each kind of ship its own outline', () => {
    const outline = (kind: Kind) => {
      const bench = createBench('moyen', 'glisse');
      addShip(bench.game, kind, 2, 0).d = FRONT;
      // Shapes and sizes only: the colour alone would not count.
      return JSON.stringify(bench.record(true).shapes().map(({ shape, size }) => [shape, size.map((side) => Math.round(side * 100))]));
    };
    const kinds: Kind[] = ['plain', 'shield', 'diver', 'twin', 'half', 'dancer', 'big', 'golden'];
    expect(new Set(kinds.map(outline)).size).toBe(kinds.length);
  });

  it('lays the light of each ship on its lane, and marks where a breath will land', () => {
    const bench = createBench('moyen', 'glisse');
    const one = addShip(bench.game, 'plain', 4, 0);
    one.d = FRONT;
    one.x = laneX(5);
    const lights = () => bench.record(true).shapes('shadow').filter(({ position: [x, y, z] }) => y < 0.1 && Math.abs(x - laneX(5)) < 0.01 && Math.abs(z + FRONT - 1) < 0.1);
    expect(lights()).toHaveLength(1);
    const marks = () => bench.record(true).shapes('cylinder').filter(({ position, color }) => color[3] < 1 && Math.abs(position[1] - QUAY_TOP) < 0.1 && Math.abs(position[0] - laneX(5)) < 0.01);
    expect(marks()).toHaveLength(0);
    one.blow = 0.5;
    expect(marks()).toHaveLength(1);
  });

  it('shows on the cart how many lanterns are left', () => {
    const bench = createBench('moyen', 'glisse');
    const { lampPale } = createPalette(testTheme);
    const lit = () => bench.record(true).shapes('sphere').filter(({ position: [x, y, z], color }) =>
      Math.abs(x) < 1.6 && y > 1.5 && y < 3 && z > 0 && z < 2 && color.every((value, i) => Math.abs(value - lampPale[i]) < 1e-6)).length;
    expect(lit()).toBe(4);
    bench.game.lanterns = 1;
    expect(lit()).toBe(1);
  });

  it('stands a block for each one that is left in the screens', () => {
    const bench = createBench('moyen', 'glisse');
    const blocks = () => bench.record(true).shapes('box').filter(({ position, size }) => Math.abs(position[2] + SHELTER_D) < 1e-6 && Math.abs(size[1] - 0.55) < 1e-6).length;
    expect(blocks()).toBe(24);
    bench.game.shelters[0][1] = 0;
    expect(blocks()).toBe(22);
  });

  it('shows no confetti, no trail and no sway with reduced motion', () => {
    const bench = createBench();
    bench.step(6, () => steerTo(bench.game, 0));
    bench.game.events.push({ type: 'hit', id: 1, kind: 'plain', hits: 0, x: 0, d: 15 });
    bench.show.update(STEP);
    const lively = bench.record();
    const calm = bench.record(true);
    expect(calm.shapes('box').length).toBeLessThan(lively.shapes('box').length);
    const still = JSON.stringify(calm.shapes());
    bench.game.time += 0.4; // only the clock of what floats
    expect(JSON.stringify(bench.record(true).shapes())).toBe(still);
    expect(JSON.stringify(bench.record().shapes())).not.toBe(JSON.stringify(lively.shapes()));
  });

  it('mixes its colours once for a theme, and has two lights for two themes', () => {
    const bench = createBench();
    const colors = new Set<Color>();
    const r3 = createRecordingRenderer3D(VIEW);
    const at = { box: 6, cylinder: 5, cone: 5, sphere: 4 } as const;
    const spy = new Proxy<Renderer3D>(r3, {
      get(target, name) {
        const value = Reflect.get(target, name, target);
        if (typeof value !== 'function') return value;
        return (...args: unknown[]) => {
          if (name in at) colors.add(args[at[name as keyof typeof at]] as Color);
          return value.apply(target, args);
        };
      },
    });
    bench.step(20, () => {
      r3.reset();
      bench.solid.draw(spy);
    });
    expect(colors.size).toBeLessThan(140);
    expect(bench.record(false, darkTheme).look!.background).not.toEqual(bench.record().look!.background);
  });
});

describe('flat view', () => {
  it('draws every wave, every ship and every giant without a wrong number', () => {
    for (let index = 0; index < 12; index++) {
      const bench = createBench('moyen');
      if (index > 0) openWave(bench, index);
      const flat = createFlatView(bench.game, bench.show);
      const r = createRecordingRenderer(VIEW);
      bench.step(8, () => {
        r.reset();
        flat.draw(r);
      });
      expect(r.calls[0].method).toBe('clear');
      expect(r.calls.length).toBeGreaterThan(100);
    }
  });
});
