import { describe, expect, it } from 'vitest';
import { showsScene } from '../../core/contract';
import { createRandom, randomInt } from '../../core/random';
import { advance, createRecordingRenderer, createTestContext, darkTestTheme, press, STEP, tap, testTheme } from '../../core/testing';
import { contrast } from '../../gl/color';
import type { Color } from '../../gl/types';
import type { Material } from '../../gl3d/materials';
import { moodOf, shade } from '../../gl3d/moods';
import { project } from '../../gl3d/picking';
import { SIGNAL } from '../../gl3d/places/table';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import type { MutableVec3 } from '../../gl3d/types';
import { bounceAt, landingSpeed } from './fall';
import module from './index';
import { DISCS, drawDisc3D } from './pieces3d';
import { COLUMNS, ROWS } from './rules';
import { tutorial } from './tutorial';
import { CELL, FOOT, VIEW } from './view';
import { FRAME, SLIT } from './view3d';

type Game = ReturnType<typeof module.create>;
const HELP = 'Glisse la table pour tourner autour de la grille.';
const create = (options: Record<string, string> = {}, prepared?: string, seed = 1): Game =>
  module.create(createTestContext({ seed, meta: module.meta, prepared, options: { mode: 'duo', ...options } }));
/** The same once the eye has sat down. */
const start = (...init: Parameters<typeof create>) => {
  const game = create(...init);
  advance(game, 1);
  return game;
};
const scene = (game: Game, reducedMotion = false) => createRecordingRenderer3D({ ...VIEW, reducedMotion }).record(game);
const overlay = (game: Game) => {
  const r = createRecordingRenderer({ ...VIEW });
  game.render(r);
  return r;
};
const same = (a: readonly number[], b: readonly number[]) => a.every((value, i) => Math.abs(value - b[i]) < 1e-6);
/** Bodies of the discs of a side, from the left then from the foot. */
const discs = (game: Game, side: 1 | 2, reducedMotion = false) =>
  scene(game, reducedMotion).shapes('mesh').filter(({ color }) => same(color, DISCS[side].body)).map(({ position }) => position);
const LEAN = (10 * Math.PI) / 180;
/** Where a place of the grid is seen, as it stands in the scene. */
const seen = (game: Game, column: number, height: number) => {
  const out: MutableVec3 = [0, 0, 0];
  project(scene(game).camera!, column - 3, height * Math.cos(LEAN), -height * Math.sin(LEAN), out);
  return { x: out[0], y: out[1] };
};
const eye = (game: Game) => scene(game).camera!.views[0].view.join();
type Phase = 'down' | 'move' | 'up' | 'cancel';
const finger = (game: Game, phase: Phase, x: number, y: number) => game.input({ type: 'pointer', phase, x, y });
const drag = (game: Game, from: readonly [number, number], to: readonly [number, number]) => {
  finger(game, 'down', ...from);
  for (let i = 1; i <= 6; i++) {
    finger(game, 'move', from[0] + ((to[0] - from[0]) * i) / 6, from[1] + ((to[1] - from[1]) * i) / 6);
    game.update(STEP);
  }
  finger(game, 'up', ...to);
};
/** As two fingers do, in degrees from the view as it is. */
const turnBy = (game: Game, yaw: number, pitch = 0) => {
  game.view!.turn({ phase: 'down', x: 168, y: 380 });
  game.view!.turn({ phase: 'move', x: 168 - yaw / 0.5, y: 380 + pitch / 0.25 });
  game.view!.turn({ phase: 'cancel', x: 0, y: 0 });
};
/** On the table, under the foot of the grid. */
const TABLE = [60, 384] as const;

describe('one round, two views', () => {
  it('opens in 3D, and gives way to the choice of the player', () => {
    expect([create(), create({ vue: '2d' })].map(showsScene)).toEqual([true, false]);
  });

  it('gives the same sentences, step by step, and the same outcome for the same touches', () => {
    for (const mode of ['duo', 'ordinateur']) {
      for (let seed = 1; seed <= 6; seed++) {
        const rounds = ['2d', '3d'].map((vue) => {
          const game = start({ vue, mode }, undefined, seed);
          const random = createRandom(seed);
          const story: unknown[] = [];
          for (let i = 0; i < 60 && !game.outcome.value; i++) {
            tap(game, randomInt(random, COLUMNS) * CELL + CELL / 2, 60 + randomInt(random, 260));
            for (let step = 0; step < 70; step++) {
              game.update(STEP);
              story.push(game.status.value);
            }
          }
          return [story, game.outcome.value];
        });
        expect(rounds[1]).toEqual(rounds[0]);
        expect(rounds[0][1]).not.toBeNull();
      }
    }
  });

  it.each([['2d', false], ['3d', false], ['2d', true], ['3d', true]])('is heard in %s, reduced motion %s: one sound for each disc, when it is seen in its cell, without a picture too', (vue, reducedMotion) => {
    const heard: unknown[] = [];
    const game = module.create(createTestContext({ meta: module.meta, options: { mode: 'duo', vue }, prepared: '162635', sound: (...sound) => heard.push(sound) }));
    if (reducedMotion) game.render(createRecordingRenderer({ ...VIEW, reducedMotion }));
    advance(game, 1);
    expect(heard).toEqual([]);
    tap(game, 6.5 * CELL, 200);
    expect(heard).toHaveLength(reducedMotion ? 1 : 0);
    // The rules give the turn in the step where the disc lands: nothing is drawn here.
    while (game.status.value === 'Au tour des Ronds.') {
      expect(heard).toHaveLength(reducedMotion ? 1 : 0);
      game.update(STEP);
    }
    expect(heard).toEqual([['move', 0]]);
    game.view!.turn({ key: 'switch', phase: 'down' });
    advance(game, 1);
    tap(game, 6.5 * CELL, 200);
    advance(game, 1);
    expect(heard).toEqual([['move', 0], ['move', 0]]);
    // The disc that wins is a disc as the others. The end is heard from the page: src/shell/sound/round.ts.
    tap(game, 4.5 * CELL, 200);
    advance(game, 3);
    expect(game.outcome.value?.result).toBe('won');
    expect(heard).toEqual([['move', 0], ['move', 0], ['move', 0]]);
  });

  it('keeps the round, a disc in the air included, when the view changes', () => {
    const game = start();
    tap(game, 3.5 * CELL, 200);
    advance(game, 0.2);
    game.view!.turn({ key: 'switch', phase: 'down' });
    advance(game, 0.6);
    expect([showsScene(game), overlay(game).calls.some(({ method }) => method === 'clear')]).toEqual([false, true]);
    tap(game, 3.5 * CELL, 200);
    game.view!.turn({ key: 'switch', phase: 'down' });
    advance(game, 1);
    expect(game.status.value).toBe('Au tour des Ronds.');
    expect([discs(game, 1).length, discs(game, 2).length]).toEqual([2, 1]); // one of them waits over the grid
  });

  it('becomes the 2D drawing: each hole is then at its place', () => {
    const game = start();
    game.view!.turn({ key: 'switch', phase: 'down' });
    advance(game, 0.49);
    const out: MutableVec3 = [0, 0, 0];
    const { camera } = scene(game);
    for (const [column, height] of [[0, 0.5], [6, 5.5], [3, 2.5]]) {
      project(camera!, column - 3, height, 0, out);
      expect(Math.abs(out[0] - (column + 0.5) * CELL)).toBeLessThan(1.5);
      expect(Math.abs(out[1] - (FOOT - height * CELL))).toBeLessThan(1.5);
    }
  });
});

describe('touch', () => {
  it('gives each column 44 CSS px or more on a phone of 360, where the 2D view has it', () => {
    const game = start();
    const css = 360 / VIEW.width;
    for (const height of [0.5, 3, 5.5]) {
      const middles = Array.from({ length: COLUMNS }, (_, column) => seen(game, column, height).x);
      for (let i = 1; i < COLUMNS; i++) expect((middles[i] - middles[i - 1]) * css).toBeGreaterThanOrEqual(44);
      middles.forEach((x, column) => expect(Math.abs(x - (column + 0.5) * CELL)).toBeLessThan(CELL / 3));
    }
  });

  it('plays the column that is seen under the finger, from any side, high or low', () => {
    for (const pitch of [-2, 15, 40]) {
      for (let yaw = 0; yaw < 360; yaw += 30) {
        if (yaw % 180 === 90) continue; // on edge, all the columns are one
        const random = createRandom(yaw + pitch);
        const game = start();
        turnBy(game, yaw, pitch);
        const column = randomInt(random, COLUMNS);
        const { x, y } = seen(game, column, 0.5 + randomInt(random, ROWS));
        tap(game, x, y);
        advance(game, 1);
        const [at] = discs(game, 1);
        expect([yaw, pitch, Math.round(at[0]) + 3]).toEqual([yaw, pitch, column]);
      }
    }
  });

  it('has the marked columns of the tutorial under the same finger', () => {
    for (const { start: first, target, action } of tutorial) {
      for (const height of [0.1, 0.5, 0.9]) {
        const did: string[] = [];
        const game = module.create(createTestContext({ meta: module.meta, prepared: first!.prepared, options: { ...first!.options }, did: (what) => did.push(what) }));
        expect(showsScene(game)).toBe(true);
        advance(game, 1);
        tap(game, target!.x + target!.width / 2, target!.y + target!.height * height);
        advance(game, 1);
        expect(did).toContain(action);
      }
    }
  });

  it('turns from the table, and never from the grid: there, the finger chooses a column', () => {
    const game = start();
    const before = eye(game);
    drag(game, [60, 200], [250, 220]);
    expect([eye(game), game.view!.moved.value]).toEqual([before, false]);
    advance(game, 1);
    expect(discs(game, 1).map(([x]) => Math.round(x) + 3)).toEqual([5]);
    const said = game.status.value;
    drag(game, TABLE, [180, 384]);
    expect(eye(game)).not.toBe(before);
    expect([game.view!.moved.value, game.status.value]).toEqual([true, said]);
    game.view!.turn({ key: 'base', phase: 'down' });
    advance(game, 1);
    expect(eye(game)).toBe(before);
  });

  it('forgets a touch that two fingers replace, and plays nothing on the table', () => {
    const game = start();
    finger(game, 'down', 168, 200);
    turnBy(game, 40);
    finger(game, 'up', 168, 200);
    tap(game, ...TABLE);
    advance(game, 1);
    expect([game.status.value, discs(game, 2)]).toEqual(['Au tour des Ronds.', []]);
  });
});

describe('the arrows', () => {
  /** The column of the disc that waits. */
  const aimed = (game: Game) => {
    advance(game, 0.5);
    return Math.round(discs(game, 1)[0][0]) + 3;
  };

  it('go to the column seen on that side of the screen, from the front and from behind', () => {
    for (let yaw = 0; yaw < 360; yaw += 15) {
      if (yaw % 180 === 90) continue; // on edge: below
      const game = start();
      turnBy(game, yaw);
      const places = [aimed(game)];
      for (const action of ['right', 'left', 'left'] as const) {
        press(game, action);
        places.push(aimed(game));
      }
      const [before, right, back, left] = places.map((column) => seen(game, column, 3).x);
      expect([yaw, right > before, back === before, left < before]).toEqual([yaw, true, true, true]);
    }
  });

  it('are those of the front from exactly the side, where the columns are one behind the other', () => {
    for (const yaw of [90, -90, 270, -270]) {
      const game = start();
      turnBy(game, yaw);
      press(game, 'right');
      expect([yaw, aimed(game)]).toEqual([yaw, 4]);
      press(game, 'left');
      press(game, 'left');
      expect([yaw, aimed(game)]).toEqual([yaw, 2]);
    }
  });

  it('stop at the last column, and play it, from behind too', () => {
    const game = start();
    turnBy(game, 180);
    for (let i = 0; i < 9; i++) press(game, 'right');
    expect(aimed(game)).toBe(0);
    press(game, 'primary');
    advance(game, 1);
    expect(discs(game, 1).map(([x]) => Math.round(x) + 3)).toEqual([0]);
  });

  it('are those of the drawing in 2D, and of the turned grid again after it', () => {
    const game = start();
    turnBy(game, 180);
    game.view!.show('2d');
    press(game, 'right');
    game.view!.show('3d');
    expect(aimed(game)).toBe(4);
    press(game, 'right');
    expect(aimed(game)).toBe(3);
  });
});

describe('a change of view', () => {
  const change = (game: Game) => game.view!.turn({ key: 'switch', phase: 'down' });
  /** The sentence of each step, with a change of view at some of them. */
  const story = (changes: readonly number[], prepared?: string, reducedMotion = false) => {
    const game = start({}, prepared);
    scene(game, reducedMotion);
    tap(game, 4.5 * CELL, 200);
    const told: string[] = [];
    for (let step = 0; step < 240 && !game.outcome.value; step++) {
      if (changes.includes(step)) change(game);
      game.update(STEP);
      told.push(game.status.value);
    }
    return { game, told };
  };

  it.each([['with movements', false], ['with reduced motion', true]])('changes nothing to the time of a disc that falls, %s', (_, reducedMotion) => {
    const { told } = story([], undefined, reducedMotion);
    expect(new Set(told).size).toBe(2);
    for (const changes of [[0], [14], [5, 12], [5, 40], [26]]) expect(story(changes, undefined, reducedMotion).told).toEqual(told);
  });

  it('is at its end when the round ends, and so is the last disc', () => {
    const WINS = '162635';
    const usual = story([], WINS).told.length;
    // While the last disc falls, while it bounces, at the very end, and twice.
    for (const changes of [[0], [20], [40], [70], [usual - 2], [60, 75], [usual - 12, usual - 2]]) {
      const { game, told } = story(changes, WINS);
      expect([changes, game.outcome.value?.result]).toEqual([changes, 'won']);
      expect([changes, game.view!.shown.value]).toEqual([changes, changes.length === 2 ? '3d' : '2d']);
      expect(told.length).toBeGreaterThanOrEqual(usual);
      expect(told.length).toBeLessThanOrEqual(usual + 32);
      game.view!.show('3d');
      const lowest = discs(game, 1).map(([, y]) => y / Math.cos(LEAN));
      expect(Math.min(...lowest)).toBeCloseTo(0.5, 5);
      expect(lowest).toHaveLength(4);
    }
    expect(story([usual - 2], WINS, true).game.view!.shown.value).toBe('2d');
  });

  it('lets a camera that comes back arrive before the round ends, but does not wait for a finger that stays', () => {
    const game = start({}, '162635');
    turnBy(game, 120);
    const { x, y } = seen(game, 4, 3);
    tap(game, x, y);
    while (game.status.value.startsWith('Au tour')) game.update(STEP);
    advance(game, 0.8);
    game.view!.turn({ key: 'base', phase: 'down' });
    advance(game, 2);
    expect(game.outcome.value?.result).toBe('won');
    expect(eye(game)).toBe(eye(start()));

    const held = start({}, '162635');
    tap(held, 4.5 * CELL, 200);
    held.view!.turn({ phase: 'down', x: 168, y: 380 });
    advance(held, 4);
    expect(held.outcome.value?.result).toBe('won');
  });
});

describe('a disc', () => {
  it('has a relief of its own for each side, on both faces', () => {
    const shapes = ([1, 2] as const).map((player) => {
      const r3 = createRecordingRenderer3D(VIEW);
      r3.record({ render3d() { r3.begin(scene(create()).camera!); drawDisc3D(r3, player, { body: [1, 1, 1, 1], mark: [1, 1, 1, 1] }); } });
      return r3.shapes().map(({ shape, position, size }) => ({ shape, size, middle: position }));
    });
    expect(shapes[0].map(({ shape }) => shape)).toEqual(['mesh', 'mesh']);
    expect(shapes[1].map(({ shape }) => shape).sort()).toEqual(['mesh', 'roundedBox', 'roundedBox']);
    // As thick as the disc and in its middle: the same from the front and from behind.
    for (const { middle } of shapes.flat()) expect(Math.abs(middle[2])).toBeLessThan(1e-6);
  });

  it.each([['by day', testTheme], ['in the evening', darkTestTheme]])('stands out in the lights of the room, %s, and so does its sign', (_, theme) => {
    const mood = moodOf(createRecordingRenderer3D({ ...VIEW, theme }).record(create()).look);
    for (const lit of [1, 0]) {
      const lights = (color: Color, material: Material = 'enamel') => shade(mood, [0, Math.sin(LEAN), Math.cos(LEAN)], color, { lit, air: lit ? 1 : 0.8, material });
      for (const { body, mark } of Object.values(DISCS)) {
        // In a shadow, the body or its sign: they are seen together.
        expect(Math.max(contrast(lights(body), lights(SLIT)), lit ? 0 : contrast(lights(mark), lights(SLIT)))).toBeGreaterThan(3);
        expect(contrast(lights(mark), lights(body))).toBeGreaterThan(lit ? 3 : 2.4);
      }
      expect(contrast(lights(FRAME), lights(SLIT))).toBeGreaterThan(lit ? 3 : 1.2);
    }
  });

  it('falls faster and faster in its column, bounces softly, then lies still', () => {
    const game = start();
    tap(game, 0.5 * CELL, 200);
    const heights: number[] = [];
    for (let i = 0; i < 60; i++) {
      game.update(STEP);
      const lowest = discs(game, 1).sort((a, b) => a[1] - b[1])[0];
      heights.push(lowest[1] / Math.cos(LEAN));
    }
    const landing = heights.findIndex((height) => height < 0.55);
    expect(landing).toBeGreaterThan(20);
    expect(landing).toBeLessThan(32);
    for (let i = 2; i < landing - 1; i++) expect(heights[i - 1] - heights[i]).toBeGreaterThan(heights[i - 2] - heights[i - 1] - 1e-9);
    const top = Math.max(...heights.slice(landing));
    expect(top).toBeGreaterThan(0.6);
    expect(top).toBeLessThan(0.85);
    expect(heights.at(-1)).toBeCloseTo(0.5, 5);
  });

  it('bounces less after a short fall, never under its cell, and for less than 0.4 s', () => {
    const highest = (fall: number) => Math.max(...Array.from({ length: 60 }, (_, i) => bounceAt(i / 100, landingSpeed(fall))));
    expect(highest(6)).toBeGreaterThan(3 * highest(1));
    for (const fall of [0, 1, 3, 6]) {
      for (let i = 0; i < 60; i++) expect(bounceAt(i / 100, landingSpeed(fall))).toBeGreaterThanOrEqual(0);
      expect(bounceAt(0.4, landingSpeed(fall))).toBe(0);
    }
  });

  it('is at its place at once with reduced motion, and so is the one that waits', () => {
    const game = start();
    scene(game, true);
    tap(game, 6.5 * CELL, 200);
    expect(discs(game, 1, true).map((at) => at.map((value) => Number(value.toFixed(2))))).toEqual([[3, 0.49, -0.09]]);
    advance(game, 1);
    press(game, 'left');
    expect(discs(game, 2, true)[0][0]).toBeCloseTo(2);
  });

  it('shows the four that win with a ring, and the others darker', () => {
    const game = start({}, '162635');
    tap(game, 4.5 * CELL, 200);
    advance(game, 0.8);
    const blue = scene(game).shapes('box').filter(({ color }) => same(color, SIGNAL));
    expect(blue).toHaveLength(4 * 2 * 16);
    expect([discs(game, 1).length, discs(game, 2).length]).toEqual([4, 0]);
    advance(game, 1);
    expect(game.outcome.value?.result).toBe('won');
  });
});

describe('a frame', () => {
  const FULL = '0101010232323245454540606061616162323';
  it.each([['by day', testTheme], ['in the evening', darkTestTheme]])('stays light with a full grid, %s, and never clears the scene', (_, theme) => {
    const legal = [...FULL].filter((_, i, all) => all.slice(0, i).filter((other) => other === all[i]).length < ROWS).join('');
    const r3 = createRecordingRenderer3D({ ...VIEW, theme });
    const game = start({}, legal);
    const { triangles, drawCalls } = r3.record(game).stats();
    expect(triangles).toBeLessThan(60_000);
    expect(drawCalls).toBeLessThan(40);
    expect(overlay(game).calls.filter(({ method }) => method === 'clear')).toEqual([]);
  });

  it('gives no new colour to the renderer', () => {
    const game = start();
    const known = new Set<unknown>();
    let fresh = 0;
    const note = (...args: unknown[]) => {
      for (const arg of args) if (typeof arg === 'object' && arg !== null && !known.has(arg)) { known.add(arg); fresh++; }
    };
    const names = ['push', 'pop', 'translate', 'rotateX', 'rotateY', 'rotateZ', 'scale', 'glow', 'material', 'box', 'cylinder', 'cone', 'sphere', 'mesh', 'shadow'];
    const r3 = { theme: testTheme, ...VIEW, free: { x: 0, y: 0, ...VIEW }, reducedMotion: false, begin: note, ...Object.fromEntries(names.map((name) => [name, note])) };
    const draw = () => game.render3d!(r3 as unknown as Parameters<NonNullable<Game['render3d']>>[0]);
    draw();
    const first = fresh;
    for (let i = 0; i < 3; i++) {
      tap(game, 3.5 * CELL, 200);
      for (let step = 0; step < 60; step++) { game.update(STEP); draw(); }
    }
    expect(fresh - first).toBeLessThanOrEqual(4); // the parts of the second side
  });

  it('says how to turn before the first move only, and only in 3D', () => {
    const game = start();
    expect(overlay(game).texts()).toContain(HELP);
    tap(game, 168, 200);
    expect(overlay(game).texts()).not.toContain(HELP);
    expect(overlay(start({ vue: '2d' })).texts()).not.toContain(HELP);
  });
});
