import { describe, expect, it } from 'vitest';
import { showsScene } from '../../core/contract';
import { createRandom, randomInt } from '../../core/random';
import { STEP, advance, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import type { BoardEvent } from '../../gl3d/board/events';
import { createPlayback } from '../../gl3d/board/playback';
import { project } from '../../gl3d/picking';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import type { MutableVec3 } from '../../gl3d/types';
import { DamesGame } from './game';
import module from './index';
import { DISC_RADIUS, KING_HEIGHT, MAN_HEIGHT, drawPiece3D, heightOf } from './pieces3d';
import { BLACK, KING, MAN, WHITE, type Move, type State, columnOf, createState, destination, isCapture, legalMoves, rowOf } from './rules';
import { BACK_BUTTON, BOARD, CELL, VIEW, centreOf, squareAt } from './view';
import { cellOf } from './view3d';

const { meta } = module;
const DUO = { opponent: 'duo' };
const HELP = 'Glisse la table pour tourner autour du plateau.';

const create = (options: Record<string, string> = {}, state?: State, seed = 1) =>
  new DamesGame(createTestContext({ seed, meta, options: { ...DUO, ...options } }), state);
/** The same once the player sits at the table. */
const start = (options?: Record<string, string>, state?: State, seed?: number) => {
  const game = create(options, state, seed);
  advance(game, 1);
  return game;
};
const board = (...cells: [number, number][]) => {
  const result = Array<number>(50).fill(0);
  for (const [square, content] of cells) result[square - 1] = content;
  return result;
};
const scene = (game: DamesGame, reducedMotion = false) => createRecordingRenderer3D({ ...VIEW, reducedMotion }).record(game);
const picture = (game: DamesGame, reducedMotion = false) => JSON.stringify(scene(game, reducedMotion).shapes());
const overlay = (game: DamesGame, reducedMotion = false) => {
  const r = createRecordingRenderer({ ...VIEW, reducedMotion });
  game.render(r);
  return r;
};
const eye = (game: DamesGame) => scene(game).camera!.views[0].view.join();
const record = (game: DamesGame) => {
  const events: BoardEvent[] = [];
  game.listeners.add((some) => events.push(...some));
  return events;
};
type Phase = 'down' | 'move' | 'up' | 'cancel';
const finger = (game: DamesGame, phase: Phase, { x, y }: { x: number; y: number }) => game.input({ type: 'pointer', phase, x, y });
const tapSquare = (game: DamesGame, square: number) => {
  const { x, y } = game.centre(square);
  tap(game, x, y);
};
const play = (game: DamesGame, move: Move, seconds = 1.2) => {
  tapSquare(game, move.from);
  for (const square of move.path) {
    tapSquare(game, square);
    advance(game, seconds);
  }
};
const drag = (game: DamesGame, from: { x: number; y: number }, to: { x: number; y: number }) => {
  finger(game, 'down', from);
  for (let i = 1; i <= 6; i++) {
    finger(game, 'move', { x: from.x + ((to.x - from.x) * i) / 6, y: from.y + ((to.y - from.y) * i) / 6 });
    game.update(STEP);
  }
  finger(game, 'up', to);
};
/** As two fingers do, in degrees from the view as it is. The rest of a gesture stops dead. */
const turnBy = (game: DamesGame, yaw: number, pitch = 0) => {
  game.view.turn({ phase: 'down', x: 168, y: 420 });
  game.view.turn({ phase: 'move', x: 168 - yaw / 0.5, y: 420 + pitch / 0.25 });
  game.view.turn({ phase: 'cancel', x: 0, y: 0 });
};
const change = (game: DamesGame) => game.view.turn({ key: 'switch', phase: 'down' });
const TABLE = { x: 60, y: 358 };
/** White takes two in a row, and becomes a king with the second one. */
const chain = () => createState(board([22, MAN], [18, -MAN], [9, -MAN], [50, MAN], [1, -MAN]), WHITE);

describe('one round, two views', () => {
  it('opens in 3D, and gives way to the choice of the player', () => {
    const opened = (options: Record<string, string>) => showsScene(module.create(createTestContext({ meta, options })));
    expect([opened({}), opened({ vue: '2d' })]).toEqual([true, false]);
  });

  it('gives the same sentences, positions, events and outcome for the same touches', () => {
    for (const plateau of ['fixe', 'tourne']) {
      for (let seed = 1; seed <= 3; seed++) {
        const rounds = ['2d', '3d'].map((vue) => {
          const game = start({ vue, plateau }, undefined, seed);
          const events = record(game);
          const random = createRandom(seed);
          const story: string[] = [];
          for (let turn = 0; turn < 160 && !game.outcome.value; turn++) {
            const legal = legalMoves(game.state);
            if (legal.length === 0) break;
            tapSquare(game, randomInt(random, 50));
            story.push(game.status.value);
            press(game, 'secondary');
            play(game, legal[randomInt(random, legal.length)]);
            story.push(game.status.value, game.state.board.join());
          }
          advance(game, 2);
          return { story, events, outcome: game.outcome.value };
        });
        expect(rounds[1]).toEqual(rounds[0]);
      }
    }
  });

  it('tells everything in the events: another listener follows the board without the rules', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 4; seed++) {
      const game = start({}, undefined, seed);
      const cells = Array<number>(100).fill(0);
      game.state.board.forEach((piece, square) => { cells[cellOf(square)] = piece; });
      const follower = createPlayback(cells, 10);
      game.listeners.add((events) => {
        for (const { type } of events) seen.add(type);
        follower.push(events);
      });
      const random = createRandom(seed + 20);
      for (let turn = 0; turn < 200 && !game.outcome.value; turn++) {
        const legal = legalMoves(game.state);
        if (legal.length === 0) break;
        const move = legal[randomInt(random, legal.length)];
        if (move.path.length > 1) {
          // One jump, back, then the whole capture.
          tapSquare(game, move.from);
          tapSquare(game, move.path[0]);
          advance(game, 0.6);
          press(game, 'secondary');
          press(game, 'secondary');
          advance(game, 0.8);
        }
        play(game, move);
        const shown = Array<number>(50).fill(0);
        for (const { square, piece } of follower.settled) shown[Math.floor(square / 10) * 5 + Math.floor((square % 10) / 2)] = piece;
        expect(shown).toEqual([...game.state.board]);
      }
    }
    expect([...seen]).toEqual(expect.arrayContaining(['moved', 'captured', 'promoted', 'undone', 'ended']));
  });
});

describe('pieces', () => {
  const colors = { body: [1, 1, 1, 1], trim: [0, 0, 0, 1] } as const;
  const draw = (cell: number) => {
    const r3 = createRecordingRenderer3D(VIEW);
    r3.record({ render3d() { r3.begin(scene(create()).camera!); drawPiece3D(r3, cell, colors); } });
    return r3.shapes();
  };

  it('differ by their shape between sides, and a king is twice as high as a man, with a crown', () => {
    const outlines = [MAN, -MAN, KING, -KING].map((cell) => JSON.stringify(draw(cell).map(({ shape, position, size }) => [shape, position, size])));
    expect(new Set(outlines).size).toBe(4);
    expect(KING_HEIGHT).toBeGreaterThan(2 * MAN_HEIGHT);
    for (const cell of [MAN, -MAN, KING, -KING]) {
      const shapes = draw(cell);
      expect(shapes.filter(({ shape }) => shape === 'cone')).toHaveLength(Math.abs(cell) === KING ? 5 : 0);
      const top = Math.max(...shapes.map(({ position, size }) => position[1] + size[1] / 2));
      expect(Math.abs(top - heightOf(cell))).toBeLessThan(0.02);
      for (const { position, size } of shapes) expect(Math.hypot(position[0], position[2]) + size[0] / 2).toBeLessThanOrEqual(DISC_RADIUS + 1e-6);
    }
  });

  it('show their thickness from the chair: 6 CSS px or more, even on the last row', () => {
    const { camera } = scene(start());
    for (const row of [-4.5, 4.5]) {
      const [low, high]: MutableVec3[] = [[0, 0, 0], [0, 0, 0]];
      project(camera!, 0, 0, row, low);
      project(camera!, 0, MAN_HEIGHT, row, high);
      expect(low[1] - high[1]).toBeGreaterThan(6);
    }
  });
});

describe('a capture in several jumps', () => {
  it('stays readable: the way made, the next piece, the pieces already jumped, and they all leave at the end', () => {
    const game = start({}, chain());
    const [move] = legalMoves(game.state);
    expect(move.path).toHaveLength(2);
    const reds = () => scene(game).shapes('box').filter(({ color }) => color[0] > 0.6 && color[1] < 0.35).length;
    const crosses = () => overlay(game).calls.filter((call) => call.method === 'line' && call.args[4] === 3).length;
    const discs = () => new Set(scene(game).shapes('mesh').filter(({ size }) => Math.abs(size[0] - 2 * DISC_RADIUS) < 1e-3).map(({ position }) => position.map((v) => v.toFixed(1)).join())).size;
    const before = discs();
    tapSquare(game, move.from);
    expect([reds(), crosses()]).toEqual([16, 0]); // a ring around the first victim
    tapSquare(game, move.path[0]);
    advance(game, 0.8);
    expect([reds(), crosses()]).toEqual([16, 2]);
    expect(discs()).toBe(before); // it stays on the board
    tapSquare(game, move.path[1]);
    advance(game, 2.5);
    expect([reds(), crosses()]).toEqual([0, 0]);
    expect(game.state.board[destination(move)]).toBe(KING);
    expect(scene(game).shapes('cone')).toHaveLength(5);
  });

  it('is played jump after jump by the computer, each piece seen in the air', () => {
    const game = create({ opponent: 'ordinateur', side: 'noirs' }, chain());
    const heights: number[] = [];
    for (let i = 0; i < 240; i++) {
      game.update(STEP);
      const tops = scene(game).shapes('cylinder').map(({ position }) => position[1]);
      heights.push(Math.max(...tops));
    }
    const jumps = heights.filter((height, i) => height > 0.9 && height >= heights[i - 1] && height > heights[i + 1]).length;
    expect(jumps).toBeGreaterThanOrEqual(2);
    expect(game.state.turn).toBe(BLACK);
    expect(game.ready()).toBe(true);
  });
});

describe('touch', () => {
  it('finds each piece and each empty square, from any side, high or low', () => {
    const game = start();
    for (const pitch of [28, 46, 62, 78]) {
      for (let yaw = 0; yaw < 360; yaw += 15) {
        turnBy(game, 15, pitch - (Math.asin(scene(game).camera!.views[0].view[6]) * 180) / Math.PI);
        const wrong: unknown[] = [];
        for (let square = 0; square < 50; square++) {
          const { x, y } = game.centre(square);
          const found = game['solid'].squareAt(x, y, () => true, false);
          // From very low, a disc hides the foot of the square behind it.
          if (found !== square && !(pitch === 28 && game.state.board[square] === 0)) wrong.push([pitch, yaw, square, found]);
        }
        expect(wrong).toEqual([]);
      }
    }
  });

  it('takes a light square for the nearest dark one, as in 2D, from any side', () => {
    const game = start({}, createState(board([1, MAN], [50, -MAN]), WHITE)); // nothing stands in front of the squares
    const random = createRandom(9);
    const out: MutableVec3 = [0, 0, 0];
    for (let yaw = 0; yaw < 360; yaw += 45) {
      turnBy(game, 45);
      const { camera } = scene(game);
      let light = 0;
      for (let i = 0; i < 300; i++) {
        // Never at the same distance from two squares.
        const [column, row] = [(randomInt(random, 999) + 0.3) / 100, (randomInt(random, 999) + 0.6) / 100];
        if ((Math.floor(column) + Math.floor(row)) % 2 === 1) continue;
        light++;
        project(camera!, column - 5, 0, row - 5, out);
        const found = game['solid'].squareAt(out[0], out[1], () => false, true);
        expect([yaw, column, row, found]).toEqual([yaw, column, row, squareAt(BOARD.x + column * CELL, BOARD.y + row * CELL, false)]);
      }
      expect(light).toBeGreaterThan(100);
    }
  });

  it('answers a tap on a light square with the same words as in 2D', () => {
    const said = ['2d', '3d'].map((vue) => {
      const game = start({ vue });
      const [a, b] = [game.centre(22), game.centre(23)];
      tap(game, (a.x + b.x) / 2 - 1, (a.y + b.y) / 2);
      return [game.status.value, game.targets().length, overlay(game).texts().includes('?')];
    });
    expect(said[1]).toEqual(said[0]);
    expect(said[1]).toEqual(['Joue une pièce blanche.', 0, true]);
  });

  it('plays a round from other sides, each touch on what is seen', () => {
    const game = start({ plateau: 'tourne' }, undefined, 2);
    const random = createRandom(5);
    for (let turn = 0; turn < 40; turn++) {
      const legal = legalMoves(game.state);
      if (legal.length === 0) break;
      turnBy(game, randomInt(random, 360), randomInt(random, 50) - 15);
      const { state } = game;
      const move = legal[randomInt(random, legal.length)];
      play(game, move, 1.6);
      expect([turn, game.state === state]).toEqual([turn, false]);
      expect(game.state.board[destination(move)]).not.toBe(0);
    }
  });

  it('turns from the table and never from a piece, a marked square or the button', () => {
    const game = start();
    const before = eye(game);
    const own = game.centre(31);
    drag(game, own, TABLE); // dropped on the table: it stays chosen
    expect(game.targets()).toHaveLength(2);
    drag(game, game.centre(26), TABLE); // where it can go
    drag(game, game.centre(16), TABLE); // a piece of the other side
    drag(game, { x: BACK_BUTTON.x + 20, y: BACK_BUTTON.y + 20 }, TABLE);
    expect([eye(game), game.view.moved.value, game.state.turn]).toEqual([before, false, WHITE]);
    const events = record(game);
    drag(game, TABLE, { x: 160, y: 356 });
    expect(eye(game)).not.toBe(before);
    expect([game.view.moved.value, game.state.turn, events]).toEqual([true, WHITE, []]);
    game.view.turn({ key: 'base', phase: 'down' });
    advance(game, 0.5);
    expect(eye(game)).toBe(before);
  });

  it('drags a disc to its square, above the finger', () => {
    const game = start();
    const events = record(game);
    drag(game, game.centre(31), game.centre(27));
    advance(game, 0.3);
    expect(game.state.board[27]).toBe(MAN);
    expect(events[0]).toMatchObject({ type: 'moved', to: cellOf(27), dropped: cellOf(27) });
  });

  it('never makes the next player wait: a touch ends what is still moving', () => {
    const game = start();
    play(game, { from: 31, path: [27], captured: [] }, 0.05);
    expect(game.ready()).toBe(false);
    tapSquare(game, 16);
    expect([game.state.turn, game.targets().length > 0]).toEqual([BLACK, true]);
    const still = picture(game);
    advance(game, 0.2);
    expect(picture(game)).toBe(still);
  });

  it('answers a tap on an empty square, and forgets a touch that two fingers replace', () => {
    const game = start();
    tapSquare(game, 22);
    expect(game.status.value).toBe('Joue une pièce blanche.');
    expect(overlay(game).texts()).toContain('?');
    finger(game, 'down', game.centre(31));
    finger(game, 'move', game.centre(22));
    finger(game, 'cancel', game.centre(22));
    turnBy(game, 60);
    expect([game.held, game.state.turn, game.targets().length]).toEqual([false, WHITE, 2]);
    tapSquare(game, 27);
    advance(game, 1);
    expect(game.state.turn).toBe(BLACK);
  });
});

describe('the arrows on a board that the player has turned', () => {
  const ARROWS = { right: [1, 0], down: [0, 1], left: [-1, 0], up: [0, -1] } as const;
  const cursorOf = (game: DamesGame) => Number(/^Case (\d+)/.exec(game.status.value)![1]) - 1;

  it('go where the player sees them go, from every side, and reach every row', () => {
    for (const vue of ['2d', '3d']) for (let side = 0; side < 360; side += 90) for (const away of [-40, 0, 40]) {
      const game = start({ vue });
      turnBy(game, side + away);
      press(game, 'primary');
      const seen = new Set<string>();
      for (const key of ['up', 'right', 'down', 'left'] as const) {
        const { x, y } = game.centre(cursorOf(game));
        // To the next row, the step is on a slant: over two of them, the slants cancel out.
        press(game, key);
        press(game, key);
        const next = game.centre(cursorOf(game));
        const [across, down] = ARROWS[key];
        expect([vue, side + away, key, (next.x - x) * across + (next.y - y) * down > 0]).toEqual([vue, side + away, key, true]);
        seen.add(key);
      }
      expect([vue, side + away, seen.size]).toEqual([vue, side + away, 4]);
    }
  });
});

describe('the board of the next player', () => {
  it('turns after the move when it is asked for, in both views', () => {
    for (const vue of ['2d', '3d']) {
      const game = start({ plateau: 'tourne', vue });
      const at = game.centre(31);
      play(game, { from: 31, path: [27], captured: [] }, 2);
      const mirrored = game.centre(18); // the same place, for Black
      expect(Math.hypot(mirrored.x - at.x, mirrored.y - at.y)).toBeLessThan(0.01);
      const fixed = start({ vue });
      play(fixed, { from: 31, path: [27], captured: [] }, 2);
      const same = fixed.centre(30);
      expect(Math.hypot(same.x - at.x + (vue === '2d' ? 66 : 0), same.y - at.y)).toBeLessThan(vue === '2d' ? 0.01 : 80);
    }
    const option = meta.options!.find(({ id }) => id === 'plateau')!;
    expect(option).toMatchObject({ default: 'fixe', when: { option: 'opponent', value: 'duo' } });
  });
});

describe('from 3D to 2D and back, in the round', () => {
  it('falls on the 2D board, for both sides', () => {
    for (const side of ['blancs', 'noirs']) {
      const game = start({ opponent: 'ordinateur', side });
      turnBy(game, 130, 12);
      change(game);
      advance(game, 0.6);
      const { camera } = scene(game);
      for (let square = 0; square < 50; square++) {
        const { x, y } = centreOf(square, side === 'noirs');
        const out: MutableVec3 = [0, 0, 0];
        for (const [dx, dz] of [[0, 0], [-0.5, -0.5], [0.5, 0.5]]) {
          const way = side === 'noirs' ? -1 : 1;
          project(camera!, columnOf(square) - 4.5 + way * dx, 0, rowOf(square) - 4.5 + way * dz, out);
          expect(Math.hypot(out[0] - x - dx * CELL, out[1] - y - dz * CELL)).toBeLessThan(0.5);
        }
      }
    }
  });

  it('keeps a capture that has begun, the chosen piece and the numbers of chance', () => {
    const game = start({}, chain());
    const [move] = legalMoves(game.state);
    tapSquare(game, move.from);
    tapSquare(game, move.path[0]);
    advance(game, 0.1); // in the middle of the jump
    change(game);
    advance(game, 0.8);
    expect(game.view.shown.value).toBe('2d');
    expect(game.targets()).toEqual([{ square: move.path[1], victim: move.captured[1] }]);
    expect(game.status.value).toContain('Prise 2 sur 2');
    change(game);
    advance(game, 0.8);
    tapSquare(game, move.path[1]);
    advance(game, 2);
    expect(game.state.board[destination(move)]).toBe(KING);

    const story = (changes: boolean) => {
      const round = start({ opponent: 'ordinateur', side: 'blancs', level: 'moyen' }, undefined, 4);
      for (let turn = 0; turn < 5; turn++) {
        if (changes) change(round);
        advance(round, 0.6);
        play(round, legalMoves(round.state)[0], 0.5);
        if (changes) change(round);
        for (let i = 0; i < 600 && !round.ready(); i++) round.update(STEP);
        if (!round.ready()) break;
      }
      return round.state;
    };
    expect(story(true)).toEqual(story(false));
  });

  it('draws the button once, and says how to turn only in 3D, before the first move', () => {
    const game = start();
    expect(overlay(game).texts()).toContain(HELP);
    change(game);
    advance(game, 0.45);
    expect(game.view.shown.value).toBe('both');
    expect(overlay(game).texts().filter((text) => text === 'Annuler')).toHaveLength(1);
    advance(game, 0.3);
    expect(overlay(game).texts()).not.toContain(HELP);
    const played = start();
    play(played, { from: 31, path: [27], captured: [] });
    expect(overlay(played).texts()).not.toContain(HELP);
  });
});

describe('time', () => {
  it('shows a plain move in less than 0.7 s, and at once with reduced motion', () => {
    const game = start();
    play(game, { from: 31, path: [27], captured: [] }, 0);
    expect(picture(game, true)).not.toBe(picture(game));
    advance(game, 0.7);
    const now = picture(game);
    advance(game, 0.5);
    expect(picture(game)).toBe(now);
    expect(picture(game, true)).toBe(now);
  });

  it('gives the outcome once the last piece has left', () => {
    const game = start({}, createState(board([32, MAN], [28, -MAN]), WHITE));
    const [move] = legalMoves(game.state);
    expect(isCapture(move)).toBe(true);
    play(game, move, 0);
    let last = '';
    for (let i = 0; i < 300 && !game.outcome.value; i++) {
      last = picture(game);
      game.update(STEP);
    }
    expect(game.outcome.value?.result).toBe('finished');
    expect(scene(game).shapes('mesh').filter(({ size }) => Math.abs(size[0] - 2 * DISC_RADIUS) < 1e-3)).toHaveLength(1);
    expect(picture(game)).toBe(last);
  });

  it('is in place at the next step with reduced motion', () => {
    const game = create();
    const first = scene(game, true).camera!.views[0].view.join();
    overlay(game, true);
    game.update(STEP);
    expect(scene(game, true).camera!.views[0].view.join()).toBe(first);
    for (const shown of ['2d', '3d']) {
      change(game);
      game.update(STEP);
      expect(game.view.shown.value).toBe(shown);
    }
  });
});

describe('scene', () => {
  it('stays within the budget with 40 kings, and draws no text outside the view', () => {
    const full = createState(Array.from({ length: 50 }, (_, square) => (square < 20 ? -KING : square >= 30 ? KING : 0)), WHITE);
    const game = start({}, full);
    const stats = scene(game).stats();
    // Twice the discs of a round: over the 60,000 of a usual scene, under the 100,000 of the richest one.
    expect(stats.triangles).toBeLessThan(70_000);
    expect(stats.drawCalls).toBeLessThanOrEqual(20);
    expect(scene(create()).stats().triangles).toBeLessThan(45_000);
    for (let yaw = 0; yaw < 360; yaw += 30) {
      turnBy(game, 30, yaw % 60 ? 30 : -30);
      game.update(STEP);
      for (const call of overlay(game).calls) {
        if (call.method !== 'text' || !/^\d+$/.test(call.args[0])) continue;
        const [, x, y, size] = call.args;
        expect(x > 5 && x < VIEW.width - 5 && y > 36 && y < BACK_BUTTON.y && size >= 10).toBe(true);
      }
    }
  });
});

it('writes what was taken beside the button, once there is something, and nothing over the table', () => {
  const written = (game: DamesGame) => {
    const r = createRecordingRenderer(VIEW);
    game.render(r);
    return r.calls.flatMap((call) => (call.method === 'text' && String(call.args[0]).startsWith('Prises') ? [call.args] : []));
  };
  expect(written(start())).toEqual([]);
  const taken = written(start({}, createState(board([32, MAN], [17, -MAN]), WHITE)));
  expect(taken.map(([text]) => text)).toEqual(['Prises : 19', 'Prises : 19']);
  for (const [, , y] of taken) expect(y).toBeGreaterThan(BACK_BUTTON.y);
});
