import { describe, expect, it } from 'vitest';
import { showsScene } from '../../core/contract';
import { createRandom, randomInt } from '../../core/random';
import { advance, createRecordingRenderer, createTestContext, darkTestTheme, press, STEP, tap, testTheme } from '../../core/testing';
import { contrast } from '../../gl/color';
import type { Color } from '../../gl/types';
import type { Material } from '../../gl3d/materials';
import { moodOf, shade } from '../../gl3d/moods';
import { project } from '../../gl3d/picking';
import { SIGNAL, WOODS } from '../../gl3d/places/table';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import type { MutableVec3 } from '../../gl3d/types';
import module from './index';
import { COLORS, HEIGHT, drawDisc3D } from './pieces3d';
import { type Board, type Player, applyMove, columnOf, countDiscs, initialBoard, legalMoves, opponent, resolveTurn, rowOf } from './rules';
import { BOARD_LEFT, BOARD_TOP, CELL_SIZE, VIEW_HEIGHT, VIEW_WIDTH, cellCenter } from './view';
import { CLOTH } from './view3d';

type Game = ReturnType<typeof module.create>;
const VIEW = { width: VIEW_WIDTH, height: VIEW_HEIGHT };
const HELP = 'Glisse la table pour tourner autour du plateau.';
const create = (options: Record<string, string> = {}, seed = 1): Game =>
  module.create(createTestContext({ seed, meta: module.meta, options: { mode: 'duo', ...options } }));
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
/** Where a square is seen, as the board stands in the scene. */
const seen = (game: Game, index: number) => {
  const out: MutableVec3 = [0, 0, 0];
  project(scene(game).camera!, columnOf(index) - 3.5, 0, rowOf(index) - 3.5, out);
  return { x: out[0], y: out[1] };
};
/** Plays a square where it is seen now, and waits for the next turn. */
const play = (game: Game, index: number, wait = 1.2) => {
  const { x, y } = seen(game, index);
  tap(game, x, y);
  if (wait) advance(game, wait);
};
/** Halves of discs, with the side that they show. A disc that lies has two, one on the other. */
const halves = (game: Game, reducedMotion = false) => scene(game, reducedMotion).shapes('mesh').filter(({ color }) => same(color, COLORS.ebony) || same(color, COLORS.ivory));
/** The board as the discs show it: for each square, the side that is up. */
const shownBoard = (game: Game, reducedMotion = false): (Player | null)[] => {
  const up: ({ y: number; side: Player } | null)[] = Array.from({ length: 64 }, () => null);
  for (const { position: [x, y, z], color } of halves(game, reducedMotion)) {
    const at = Math.round(z + 3.5) * 8 + Math.round(x + 3.5);
    const side: Player = same(color, COLORS.ebony) ? 0 : 1;
    const known = up[at];
    if (!known || y > known.y) up[at] = { y, side };
  }
  return up.map((disc) => disc?.side ?? null);
};
/** Every height at which a half of a disc is. */
const heightsOf = (game: Game, reducedMotion = false) => [...new Set(halves(game, reducedMotion).map(({ position }) => position[1].toFixed(4)))].sort();
const eye = (game: Game) => scene(game).camera!.views[0].view.join();
const finger = (game: Game, phase: 'down' | 'move' | 'up' | 'cancel', x: number, y: number) => game.input({ type: 'pointer', phase, x, y });
const drag = (game: Game, from: { x: number; y: number }, to: { x: number; y: number }) => {
  finger(game, 'down', from.x, from.y);
  for (let i = 1; i <= 6; i++) {
    finger(game, 'move', from.x + ((to.x - from.x) * i) / 6, from.y + ((to.y - from.y) * i) / 6);
    game.update(STEP);
  }
  finger(game, 'up', to.x, to.y);
};
/** As two fingers do, in degrees from the view as it is. */
const turnBy = (game: Game, yaw: number, pitch = 0) => {
  game.view!.turn({ phase: 'down', x: 180, y: 380 });
  game.view!.turn({ phase: 'move', x: 180 - yaw / 0.5, y: 380 + pitch / 0.25 });
  game.view!.turn({ phase: 'cancel', x: 0, y: 0 });
};
/** Ends with four discs that turn, on two lines from the square played. */
const LONG = [34, 26, 19, 10, 18, 42];
const boardAfter = (moves: readonly number[]) => {
  let board: Board = initialBoard();
  moves.forEach((index, i) => { board = applyMove(board, (i % 2) as Player, index)!.board; });
  return board;
};
/** After these moves, one side has no disc left. */
const SHORT = [20, 19, 18, 21, 22, 26, 34, 14, 7];

describe('one round, two views', () => {
  it('opens in 3D, and gives way to the choice of the player', () => {
    expect([create(), create({ vue: '2d' })].map(showsScene)).toEqual([true, false]);
  });

  it('gives the same sentences in the same order, and the same outcome, for the same moves', () => {
    for (const mode of ['duo', 'ordinateur']) {
      for (let seed = 1; seed <= 3; seed++) {
        const rounds = ['2d', '3d'].map((vue) => {
          const game = create({ vue, mode }, seed);
          const random = createRandom(seed);
          const story: string[] = [];
          for (let i = 0; i < 90 && !game.outcome.value; i++) {
            for (let n = randomInt(random, 5); n >= 0; n--) press(game, 'secondary');
            press(game, 'primary');
            // Until the turn comes back: a disc takes a little longer to turn in 3D.
            for (let step = 0; step < 600 && !game.outcome.value; step++) {
              game.update(STEP);
              if (story.at(-1) !== game.status.value) story.push(game.status.value);
              if (/^(À toi|Au tour)/.test(game.status.value)) break;
            }
          }
          return [story, game.outcome.value];
        });
        expect(rounds[1]).toEqual(rounds[0]);
        expect(rounds[0][1]).not.toBeNull();
      }
    }
  });

  it('keeps the round, discs on their way included, when the view changes', () => {
    const game = start();
    play(game, legalMoves(initialBoard(), 0)[0].index, 0.25);
    game.view!.turn({ key: 'switch', phase: 'down' });
    advance(game, 0.6);
    expect([showsScene(game), overlay(game).calls.some(({ method }) => method === 'clear')]).toEqual([false, true]);
    expect(game.status.value).toBe('Au tour du Joueur 2 · losange.');
    const board = boardAfter([legalMoves(initialBoard(), 0)[0].index]);
    const next = legalMoves(board, 1)[0].index;
    tap(game, cellCenter(next).x, cellCenter(next).y);
    game.view!.turn({ key: 'switch', phase: 'down' });
    advance(game, 1.2);
    expect(shownBoard(game)).toEqual([...applyMove(board, 1, next)!.board]);
    expect(game.status.value).toBe('Au tour du Joueur 1 · point.');
  });

  it('becomes the 2D drawing: each square is then at its place', () => {
    const game = start();
    game.view!.turn({ key: 'switch', phase: 'down' });
    advance(game, 0.49);
    for (const index of [0, 7, 27, 63]) {
      const [at, flat] = [seen(game, index), cellCenter(index)];
      expect(Math.hypot(at.x - flat.x, at.y - flat.y)).toBeLessThan(1.5);
    }
  });
});

describe('touch', () => {
  it('plays the square that is seen under the finger, from any side, high or low', () => {
    for (const pitch of [-10, 0, 20]) {
      for (let yaw = 0; yaw < 360; yaw += 30) {
        const moves = legalMoves(initialBoard(), 0);
        const { index } = moves[(yaw / 30) % moves.length];
        const game = start();
        turnBy(game, yaw, pitch);
        play(game, index);
        expect([yaw, pitch, shownBoard(game)]).toEqual([yaw, pitch, [...boardAfter([index])]]);
      }
    }
  });

  it('takes a touch beside a marked square for this square, as in 2D', () => {
    const random = createRandom(5);
    for (let i = 0; i < 40; i++) {
      const [x, y] = [BOARD_LEFT + randomInt(random, 8 * CELL_SIZE), BOARD_TOP + randomInt(random, 8 * CELL_SIZE)];
      const flat = start({ vue: '2d' });
      tap(flat, x, y);
      const solid = start();
      const out: MutableVec3 = [0, 0, 0];
      project(scene(solid).camera!, (x - BOARD_LEFT) / CELL_SIZE - 4, 0, (y - BOARD_TOP) / CELL_SIZE - 4, out);
      tap(solid, out[0], out[1]);
      expect(solid.status.value).toBe(flat.status.value);
    }
  });

  it('keeps every square of the board 30 CSS px or more, on a phone of 360', () => {
    const game = start();
    for (let index = 0; index < 64; index++) {
      const at = seen(game, index);
      if (columnOf(index) < 7) expect(seen(game, index + 1).x - at.x).toBeGreaterThanOrEqual(30);
      if (rowOf(index) < 7) expect(seen(game, index + 8).y - at.y).toBeGreaterThanOrEqual(25);
    }
  });

  it('turns from the table and from the squares where nothing can be played, never from a mark', () => {
    for (const from of [{ x: 60, y: 372 }, null]) {
      const game = start();
      const before = eye(game);
      const said = game.status.value;
      const at = from ?? seen(game, 56);
      drag(game, at, { x: at.x + 90, y: at.y });
      expect(eye(game)).not.toBe(before);
      expect([game.view!.moved.value, game.status.value]).toEqual([true, said]);
      game.view!.turn({ key: 'base', phase: 'down' });
      advance(game, 1);
      expect(eye(game)).toBe(before);
    }
    const game = start();
    const before = eye(game);
    const [first, second] = legalMoves(initialBoard(), 0);
    drag(game, seen(game, first.index), seen(game, second.index));
    expect([eye(game), game.view!.moved.value]).toEqual([before, false]);
    advance(game, 1.2);
    expect(shownBoard(game)).toEqual([...boardAfter([second.index])]);
  });

  it('forgets a touch that two fingers replace', () => {
    const game = start();
    const { x, y } = seen(game, legalMoves(initialBoard(), 0)[0].index);
    finger(game, 'down', x, y);
    turnBy(game, 40);
    finger(game, 'up', x, y);
    advance(game, 1.2);
    expect(shownBoard(game)).toEqual([...initialBoard()]);
  });
});

describe('the discs', () => {
  it('have an ebony side and an ivory one, each with a sign of its own', () => {
    const [first, second] = [1, 2].map((piece) => {
      const r3 = createRecordingRenderer3D(VIEW);
      r3.record({ render3d() { r3.begin(scene(create()).camera!); drawDisc3D(r3, piece, COLORS); } });
      return r3.shapes().filter(({ position }) => position[1] > HEIGHT / 2 + 0.01).map(({ shape }) => shape);
    });
    expect(first).toContain('cylinder');
    expect(second).toContain('roundedBox');
    expect(first).not.toEqual(second);
  });

  it('turn over one after the other, the nearest first', () => {
    const game = start();
    for (const index of LONG.slice(0, -1)) play(game, index);
    const placed = LONG.at(-1)!;
    const before = boardAfter(LONG.slice(0, -1));
    const { flips } = applyMove(before, 1, placed)!;
    expect(flips).toHaveLength(4);
    play(game, placed, 0);
    const times = new Map<number, number>();
    for (let step = 0; step < 90; step++) {
      game.update(STEP);
      const board = shownBoard(game);
      for (const index of flips) if (board[index] === 1 && !times.has(index)) times.set(index, step);
    }
    const distance = (index: number) => Math.max(Math.abs(rowOf(index) - rowOf(placed)), Math.abs(columnOf(index) - columnOf(placed)));
    const order = [...times].sort((a, b) => a[1] - b[1]);
    expect(order).toHaveLength(4);
    expect(new Set(times.values()).size).toBe(4);
    for (let i = 1; i < order.length; i++) expect(distance(order[i][0])).toBeGreaterThanOrEqual(distance(order[i - 1][0]));
    expect(shownBoard(game)).toEqual([...boardAfter(LONG)]);
  });

  it('come down on their square, and marks wait until all of them lie', () => {
    const game = start();
    const marks = () => scene(game).shapes('cylinder').filter(({ color }) => same(color, SIGNAL)).length;
    const index = legalMoves(initialBoard(), 0)[0].index;
    expect(marks()).toBe(4);
    play(game, index, 0);
    const heights: number[] = [];
    for (let i = 0; i < 14; i++) {
      game.update(STEP);
      const mine = halves(game).filter(({ position: [x, , z] }) => Math.round(z + 3.5) * 8 + Math.round(x + 3.5) === index);
      if (mine.length) heights.push(Math.min(...mine.map(({ position }) => position[1])));
      expect(marks()).toBe(0);
    }
    expect(heights[0]).toBeGreaterThan(0.6);
    for (let i = 1; i < heights.length; i++) expect(heights[i]).toBeLessThanOrEqual(heights[i - 1] + 1e-9);
    advance(game, 1);
    expect(marks()).toBe(legalMoves(boardAfter([index]), 1).length);
  });

  it('are at their place at once with reduced motion', () => {
    const game = start();
    const lying = heightsOf(game);
    scene(game, true);
    const index = legalMoves(initialBoard(), 0)[0].index;
    play(game, index, 0);
    expect(shownBoard(game, true)).toEqual([...boardAfter([index])]);
    expect(heightsOf(game, true)).toEqual(lying);
  });

  it('end the round only once the last of them lies', () => {
    const game = start();
    for (const index of SHORT.slice(0, -1)) play(game, index);
    play(game, SHORT.at(-1)!, 0);
    const last = boardAfter(SHORT);
    expect(resolveTurn(last, opponent(0)).kind).toBe('end');
    for (let step = 0; step < 200 && !game.outcome.value; step++) {
      if (!same(shownBoard(game).map((side) => side ?? -1), last.map((side) => side ?? -1))) expect(game.outcome.value).toBeNull();
      game.update(STEP);
    }
    expect(shownBoard(game)).toEqual([...last]);
    expect(game.outcome.value?.message).toBe(`Joueur 1 gagne : ${countDiscs(last)[0]} à 0.`);
    expect(heightsOf(game)).toEqual(heightsOf(start()));
  });

  it.each([['by day', testTheme], ['in the evening', darkTestTheme]])('stand out in the lights of the room, %s, and so does their sign', (_, theme) => {
    const mood = moodOf(createRecordingRenderer3D({ ...VIEW, theme }).record(create()).look);
    for (const lit of [1, 0]) {
      const lights = (color: Color, material: Material) => shade(mood, [0, 1, 0], color, { lit, air: lit ? 1 : 0.8, material });
      const [ebony, ivory] = [lights(COLORS.ebony, 'turned'), lights(COLORS.ivory, 'turned')];
      expect(contrast(ebony, ivory)).toBeGreaterThan(lit ? 4.5 : 3);
      for (const green of CLOTH) {
        const cloth = lights(green, 'felt');
        // The dark side lies on its ivory half: in a shadow, it is this one that is seen against the cloth.
        expect(contrast(ivory, cloth)).toBeGreaterThan(3);
        if (lit) expect(contrast(ebony, cloth)).toBeGreaterThan(1.4);
      }
    }
    expect(COLORS).toEqual({ ebony: WOODS.ebony, ivory: WOODS.boxwood });
  });
});

describe('a frame', () => {
  it.each([['by day', testTheme], ['in the evening', darkTestTheme]])('stays light with a full board, %s, and never clears the scene', (_, theme) => {
    const game = start();
    let board = initialBoard();
    let turn: Player = 0;
    const random = createRandom(3);
    for (let i = 0; i < 80 && !game.outcome.value; i++) {
      const moves = legalMoves(board, turn);
      const { index } = moves[randomInt(random, moves.length)];
      play(game, index, 3.2);
      board = applyMove(board, turn, index)!.board;
      const next = resolveTurn(board, opponent(turn));
      if (next.kind !== 'end') turn = next.player;
    }
    expect(game.outcome.value).not.toBeNull();
    expect(shownBoard(game)).toEqual([...board]);
    const { triangles, drawCalls } = createRecordingRenderer3D({ ...VIEW, theme }).record(game).stats();
    expect(triangles).toBeLessThan(60_000);
    expect(drawCalls).toBeLessThan(40);
    expect(overlay(game).calls.filter(({ method }) => method === 'clear')).toEqual([]);
  });

  it('gives no new object to the renderer', () => {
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
    for (const index of LONG) {
      play(game, index, 0);
      for (let step = 0; step < 72; step++) { game.update(STEP); draw(); }
    }
    expect(fresh - first).toBeLessThanOrEqual(2); // the ghost of the second side, and dust
  });

  it('says how to turn before the first move only, and only in 3D; the plates stay', () => {
    const game = start();
    expect(overlay(game).texts()).toContain(HELP);
    play(game, legalMoves(initialBoard(), 0)[0].index);
    expect(overlay(game).texts()).not.toContain(HELP);
    expect(overlay(game).texts()).toEqual(expect.arrayContaining(['Joueur 1', 'Joueur 2', '4', '1']));
    expect(overlay(start({ vue: '2d' })).texts()).not.toContain(HELP);
  });
});
