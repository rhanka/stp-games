import { describe, expect, it } from 'vitest';
import { showsScene } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext, press, STEP, tap, testTheme } from '../../core/testing';
import { createRandom, randomInt } from '../../core/random';
import { columnX, createBoardCamera, createSeatedCamera, projectBadge, pushPiece, rowZ } from '../../gl3d/board/board';
import { type BoardPieces, findOpenSpot } from '../../gl3d/board/touch';
import type { BoardEvent } from '../../gl3d/board/events';
import { createPlayback } from '../../gl3d/board/playback';
import { VERTEX_FLOATS } from '../../gl3d/geometry';
import { pickCell, project } from '../../gl3d/picking';
import { INSTANCE_FLOATS, Scene as Scene3D, trianglesOf } from '../../gl3d/scene';
import { solidWork } from '../../gl3d/solid';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { ALARM } from '../../gl3d/places/table';
import type { Orbit } from '../../gl3d/orbit';
import type { MutableVec3 } from '../../gl3d/types';
import { ChessGame } from './game';
import module from './index';
import { SCENE_AREA, SEATED_AREA, SQUARE, TAKE_BACK_BUTTON, promotionTile, squarePosition, type Box } from './layout';
import { FOOT_RADIUS, HEIGHTS, drawPiece3D, solidOf } from './pieces3d';
import { BLACK, KING, ROOK, WHITE, isCastle, kindOf, moveFrom, moveTo, squareFrom, squareName, type Kind, type Side } from './rules';
import { HELP_TIME } from '../../gl3d/board/seat';
import { CHOSEN_LIFT, createView3D } from './view3d';

const { meta } = module;
const SIZE = { columns: 8, rows: 8 };
/** CSS px in one logical unit on a phone 360 px wide. */
const PIXELS = 336 / meta.view.width;

const create = (options: Record<string, string> = {}, fen?: string, seed = 1) =>
  new ChessGame(createTestContext({ seed, meta, options: { vue: '3d', mode: 'duo', ...options } }), fen);
/** The same once the player sits at the table. */
const start = (options?: Record<string, string>, fen?: string, seed?: number) => {
  const game = create(options, fen, seed);
  advance(game, 1);
  return game;
};
const scene = (game: ChessGame, reducedMotion = false) => createRecordingRenderer3D({ ...meta.view, reducedMotion }).record(game);
const picture = (game: ChessGame, reducedMotion = false) => JSON.stringify(scene(game, reducedMotion).shapes());
const overlay = (game: ChessGame, reducedMotion = false) => {
  const r = createRecordingRenderer({ ...meta.view, reducedMotion });
  game.render(r);
  return r;
};

const seatedCamera = (back = false) => createSeatedCamera(meta.view, SIZE, { fit: SEATED_AREA, back });
/** Where a square is drawn when nothing turns, in either view; at a height above it, in squares, in 3D. */
const centre = (name: string, bottom: Side, vue = '3d', height = 0): [number, number] => {
  const square = squareFrom(name);
  if (vue === '2d') {
    const { x, y } = squarePosition(square, bottom);
    return [x + SQUARE / 2, y + SQUARE / 2];
  }
  const out: MutableVec3 = [0, 0, 0];
  project(seatedCamera(bottom === BLACK), columnX(SIZE, square & 7), height, rowZ(SIZE, square >> 3), out);
  return [out[0], out[1]];
};
/** Where a player aims: at the middle of the head of a piece, which nothing hides, or at the open part of an empty square. */
const headAt = (game: ChessGame, square: number) => 0.75 * heightAt(game, square);
const heightAt = (game: ChessGame, square: number) => {
  const piece = game.match.position.board[square];
  return piece ? HEIGHTS[kindOf(piece)] : 0;
};
const piecesOf = (game: ChessGame): BoardPieces => ({
  solidAt(square) {
    const piece = game.match.position.board[square];
    return piece ? solidOf(piece) : null;
  },
  liftAt: (square) => (square === game.selected ? CHOSEN_LIFT : 0),
});
const aim = (game: ChessGame, name: string, vue?: string, bottom = game.bottom): [number, number] => {
  const square = squareFrom(name);
  if (vue === '2d' || heightAt(game, square)) return centre(name, bottom, vue, headAt(game, square));
  const out: MutableVec3 = [0, 0, 0];
  const camera = seatedCamera(bottom === BLACK);
  expect(findOpenSpot(camera, SIZE, square, piecesOf(game), out)).toBe(true);
  project(camera, out[0], 0, out[2], out);
  return [out[0], out[1]];
};
/** The same, as the board is shown now, also while it turns. A `height` gives that point above the middle of the square instead. */
const shownCentre = (game: ChessGame, name: string, height?: number): [number, number] => {
  const square = squareFrom(name);
  const out: MutableVec3 = [0, 0, 0];
  const camera = scene(game).camera!;
  if (height !== undefined || heightAt(game, square)) [out[0], out[2]] = [columnX(SIZE, square & 7), rowZ(SIZE, square >> 3)];
  else findOpenSpot(camera, SIZE, square, piecesOf(game), out);
  expect(project(camera, out[0], height ?? headAt(game, square), out[2], out)).toBe(true);
  return [out[0], out[1]];
};
const tapSquare = (game: ChessGame, name: string, vue?: string) => tap(game, ...aim(game, name, vue));
const tapMove = (game: ChessGame, move: string, seconds = 1.5) => {
  tapSquare(game, move.slice(0, 2));
  tapSquare(game, move.slice(2));
  advance(game, seconds);
};
const tapBox = (game: ChessGame, box: Box) => tap(game, box.x + box.width / 2, box.y + box.height / 2);
const record = (game: ChessGame) => {
  const events: BoardEvent[] = [];
  game.listeners.add((some) => events.push(...some));
  return events;
};
/** What the 3D view reads of a game, to change a part of it. */
const sceneOf = (game: ChessGame) => {
  const { match, bottom, selected, targets, focus, hover, drag, held, animation, mark, promotion, canTakeBack, showsHelp } = game;
  return { match, bottom, selected, targets, focus, hover, drag, held, animation, mark, promotion, canTakeBack, showsHelp };
};
/** The view of a player who already sits at the table. */
const seatedView = (scene: Parameters<typeof createView3D>[0]) => {
  const view = createView3D(scene);
  view.update(1, false);
  return view;
};
/** As two fingers do, in degrees from the view as it is. The rest of a gesture stops dead. */
const turnBy = (camera: Pick<Orbit, 'turn'>, yaw: number, pitch = 0) => {
  camera.turn({ phase: 'down', x: 164, y: 420 });
  camera.turn({ phase: 'move', x: 164 - yaw / 0.5, y: 420 + pitch / 0.25 });
  camera.turn({ phase: 'cancel', x: 0, y: 0 });
};
/** The square that the game finds under a touch, with its own idea of the useful ones. */
const touched = (game: ChessGame, x: number, y: number): string => {
  game.input({ type: 'pointer', phase: 'down', x, y });
  const { hover } = game;
  game.input({ type: 'pointer', phase: 'cancel', x, y });
  press(game, 'secondary');
  return hover < 0 ? '' : squareName(hover);
};
/** Points on the edge of every solid of a scene, in the world. */
const outlinePoints = (r3: Scene3D): MutableVec3[] => r3.batches.flatMap((batch) => {
  const { shape, data, count } = batch;
  if (shape === 'shadow') return [];
  if (shape === 'mesh') {
    const { vertices } = trianglesOf(batch);
    return Array.from({ length: count }, (_, index) => data.subarray(index * INSTANCE_FLOATS, (index + 1) * INSTANCE_FLOATS)).flatMap((m) =>
      Array.from({ length: vertices.length / VERTEX_FLOATS }, (_, i): MutableVec3 => {
        const [x, y, z] = [0, 1, 2].map((axis) => vertices[i * VERTEX_FLOATS + axis] * m[12 + axis]);
        return [0, 4, 8].map((row) => m[row] * x + m[row + 1] * y + m[row + 2] * z + m[row + 3]) as MutableVec3;
      }));
  }
  const round = Array.from({ length: 24 }, (_, i) => [Math.cos((i * Math.PI) / 12) / 2, Math.sin((i * Math.PI) / 12) / 2]);
  const around = shape === 'cylinder' || shape === 'cone' ? round : [[-0.5, -0.5], [-0.5, 0.5], [0.5, -0.5], [0.5, 0.5]];
  return Array.from({ length: count }, (_, index) => data.subarray(index * INSTANCE_FLOATS, (index + 1) * INSTANCE_FLOATS)).flatMap((m) =>
    [-0.5, 0.5].flatMap((end) => around.map(([across, along]): MutableVec3 => {
      const tip = shape === 'cone' && end > 0 ? 0 : 1;
      const [x, y, z] = [across * tip * m[12], end * m[13], along * tip * m[14]];
      return [0, 4, 8].map((row) => m[row] * x + m[row + 1] * y + m[row + 2] * z + m[row + 3]) as MutableVec3;
    })));
});
const names = Array.from({ length: 64 }, (_, square) => squareName(square));
const types = (events: readonly BoardEvent[]) => events.map((event) => (event.type === 'noted' ? event.what : event.type));

describe('one game, two views', () => {
  it('opens in 3D, and gives way to the choice of the player', () => {
    const opened = (options: Record<string, string>) => showsScene(module.create(createTestContext({ meta, options })));
    expect(opened({})).toBe(true);
    expect(opened({ vue: '2d' })).toBe(false);
  });

  it('gives the same events, sentences and outcome for the same touches', () => {
    const seen = new Set<string>();
    const opponents: Record<string, string>[] = [{ mode: 'duo' }, { mode: 'duo', plateau: 'tourne' }, { mode: 'ordinateur', camp: 'hasard' }];
    for (const options of opponents) {
      for (let seed = 1; seed <= 4; seed++) {
        const rounds = ['2d', '3d'].map((vue) => {
          const game = start({ ...options, vue }, undefined, seed);
          const events = record(game);
          const story: string[] = [];
          const random = createRandom(seed);
          const touch = (square: number) => {
            tapSquare(game, squareName(square), vue);
            story.push(game.status.value);
          };
          for (let turn = 0; turn < 90 && !game.outcome.value; turn++) {
            advance(game, 2);
            if (game.outcome.value) break;
            const { legal } = game.match;
            // Anywhere: a choice, a mark or nothing. Not close to a piece in its column: only in 3D, that piece answers.
            const { board } = game.match.position;
            const anywhere = randomInt(random, 64);
            if (board[anywhere] * game.match.turn > 0 || (!board[anywhere - 8] && !board[anywhere + 8])) touch(anywhere);
            press(game, 'secondary');
            const move = legal[randomInt(random, legal.length)];
            touch(moveFrom(move));
            touch(moveTo(move));
            if (game.promotion) tapBox(game, promotionTile(randomInt(random, 4)));
            if (turn % 11 === 10) tapBox(game, TAKE_BACK_BUTTON);
            story.push(game.match.position.toFen());
          }
          return { events, story, outcome: game.outcome.value };
        });
        expect(rounds[1]).toEqual(rounds[0]);
        for (const type of types(rounds[1].events)) seen.add(type);
      }
    }
    expect([...seen]).toEqual(expect.arrayContaining(['moved', 'captured', 'checked', 'refused', 'undone', 'placed']));
  });

  it('tells everything in the events: another listener follows the board without the rules', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const game = start({}, undefined, seed);
      const follower = createPlayback(game.match.position.board, 8);
      game.listeners.add(follower.push);
      const random = createRandom(seed + 50);
      for (let turn = 0; turn < 200 && !game.match.ending; turn++) {
        const { legal } = game.match;
        const move = legal[randomInt(random, legal.length)];
        tapMove(game, squareName(moveFrom(move)) + squareName(moveTo(move)), 1.3);
        if (game.promotion) tapBox(game, promotionTile(randomInt(random, 4)));
        if (turn % 9 === 8) tapBox(game, TAKE_BACK_BUTTON);
        if (turn % 2) follower.settle();
        const board = new Array<number>(64).fill(0);
        for (const { square, piece } of follower.settled) board[square] = piece;
        expect(board).toEqual([...game.match.position.board]);
        if (!follower.busy) expect(follower.pieces).toHaveLength(follower.settled.length);
      }
    }
  });

  it('names what happened', () => {
    const story = (fen: string, move: string, more: (game: ChessGame) => void = () => {}) => {
      const game = start({}, fen);
      const events = record(game);
      tapMove(game, move);
      more(game);
      return events;
    };
    expect(types(story('4k2r/8/8/8/8/8/8/R3K2R w KQk - 0 1', 'e1g1'))).toEqual(['moved', 'moved', 'castled']);
    expect(story('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'e5d6')[0]).toEqual({ type: 'captured', piece: -1, at: squareFrom('d5') });
    const promotion = story('7k/P7/8/8/8/8/8/K7 w - - 0 1', 'a7a8', (game) => {
      tapBox(game, promotionTile(1));
      tapBox(game, TAKE_BACK_BUTTON);
    });
    expect(types(promotion)).toEqual(['moved', 'promoted', 'checked', 'undone', 'promoted', 'moved']);
    expect(promotion[1]).toMatchObject({ piece: 1, into: ROOK });
    expect(story('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 'a1a8').slice(1)).toEqual([
      { type: 'noted', what: 'checked', at: squareFrom('g8'), hops: true }, { type: 'ended', reason: 'checkmate', fallen: squareFrom('g8') },
    ]);
    expect(story('7k/8/6K1/8/8/8/8/5Q2 w - - 0 1', 'f1f7').at(-1)).toEqual({ type: 'ended', reason: 'stalemate', fallen: -1 });
  });
});

describe('touch at 360 x 640', () => {
  const all = () => true;
  const SIDES = [WHITE, BLACK].map((side) => ({ side, letter: side === WHITE ? 'w' : 'b' }));
  /** Puts a king of the side to play on every square: the tallest piece in front of each. The rules never see this board. */
  const crowd = (game: ChessGame) => game.match.position.board.fill(KING * game.match.turn);

  it.each(SIDES)('picks the 64 squares behind the tallest pieces: $letter', ({ letter, side }) => {
    const game = start({ plateau: 'tourne' }, `4k3/p7/8/8/8/8/P7/4K3 ${letter} - - 0 1`);
    crowd(game);
    for (const name of names) {
      const [x, y] = centre(name, side, '3d', headAt(game, squareFrom(name)));
      // Around the head too: a finger is not exact.
      for (const [dx, dy] of [[0, 0], [0, 4], [0, -5], [4, 0], [-4, 0]]) expect([name, dx, dy, touched(game, x + dx / PIXELS, y + dy / PIXELS)]).toEqual([name, dx, dy, name]);
    }
  });

  it.each(SIDES)('picks the 64 squares of the first position, useful or not: $letter', ({ letter, side }) => {
    const game = start({ plateau: 'tourne' }, `rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR ${letter} KQkq - 0 1`);
    expect(game.bottom).toBe(side);
    for (const name of names) expect([name, touched(game, ...aim(game, name))]).toEqual([name, name]);
  });

  const FENS = [
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 7',
    'r2q1rk1/1b2bppp/p1n1pn2/1pp5/3P4/P1NBPN2/1P2QPPP/R1BR2K1 b - - 0 12', '8/2k5/3q4/3P4/2K1Q3/3R4/8/8 w - - 0 1',
    'QKQ1QRQN/PPPPPPPP/QBQRQNQ1/PPPPPPPP/8/k7/8/8 w - - 0 1',
  ];
  const positions = FENS.flatMap((fen) => [false, true].map((back) => ({ fen, back })));
  it.each(positions)('picks back every square and every piece, and leaves room for a finger on each: $fen, back $back', ({ fen, back }) => {
    const game = start({}, fen);
    const view = seatedView({ ...sceneOf(game), bottom: back ? BLACK : WHITE });
    const seen = new Map<number, number>();
    for (let y = 60; y < 380; y += 2) {
      for (let x = 1; x < meta.view.width; x += 2) {
        const square = view.squareAt(x, y, all, false);
        seen.set(square, (seen.get(square) ?? 0) + 4 * PIXELS * PIXELS);
      }
    }
    for (const name of names) {
      const square = squareFrom(name);
      const [x, y] = aim(game, name, '3d', back ? BLACK : WHITE);
      expect([fen, name, squareName(view.squareAt(x, y, all, false))]).toEqual([fen, name, name]);
      const room = seen.get(square) ?? 0;
      expect(room, `${name} in ${fen}`).toBeGreaterThan(400); // 20 x 20 CSS px; the most hidden one, d7 behind a queen, has 466
    }
  });

  it('shows and plays every move of a piece, whatever stands in front, from both sides', () => {
    let shifted = 0;
    for (const fen of ['4k3/8/8/2QQQ3/2QKQ3/2QQQ3/8/8 w - - 0 1', '3qk3/7p/8/8/8/8/P7/3QK3 w - - 0 1', 'r3k2r/pp1n1ppp/3q4/8/3Q4/8/PP1N1PPP/R3K2R b KQkq - 0 1']) {
      for (const bottom of [WHITE, BLACK]) {
        const count = start({}, fen).match.legal.length;
        for (let index = 0; index < count; index++) {
          const game = start({}, fen);
          game.bottom = bottom;
          advance(game, 2); // the board turns
          const move = game.match.legal[index];
          const to = squareName(moveTo(move));
          tap(game, ...aim(game, squareName(moveFrom(move))));
          expect(game.selected).toBe(moveFrom(move)); // a single tap never plays, whatever shows up under it
          const [x, y] = aim(game, to);
          if (!isCastle(move) && !heightAt(game, moveTo(move)) && Math.hypot(x - centre(to, bottom)[0], y - centre(to, bottom)[1]) > 1) shifted++;
          tap(game, x, y);
          expect([fen, bottom, to, game.match.history.length]).toEqual([fen, bottom, to, 1]);
        }
      }
    }
    expect(shifted).toBeGreaterThan(5);
  });

  it('never plays with the tap that chooses a piece, even from the edge of the next square', () => {
    const game = start({}, '4k3/3p4/8/8/8/8/8/4K3 b - - 0 1');
    const [x, middle] = centre('d6', WHITE);
    const y = middle - 5; // the far part of d6
    tap(game, x, y); // the pawn, close above, is the nearest choice
    expect([squareName(game.selected), game.match.history.length]).toEqual(['d7', 0]);
    tap(game, x, y);
    expect(game.match.history).toHaveLength(1);
  });

  it('picks the 64 squares at every moment of a turn, behind tall pieces', () => {
    const game = start({ plateau: 'tourne' });
    tapMove(game, 'e2e4', 0.25);
    let turning = 0;
    for (let frame = 0; frame < 60; frame++) {
      const eye = scene(game).camera!.views[0].view[0]; // the cosine of the turn
      if (Math.abs(eye) < 0.999) {
        turning++;
        const board = game.match.position.board.slice();
        crowd(game);
        for (const name of names) expect([frame, touched(game, ...shownCentre(game, name))]).toEqual([frame, name]);
        game.match.position.board.set(board);
      }
      game.update(STEP);
    }
    expect(turning).toBeGreaterThan(15);
  });

  it('means the king wherever its cross is touched, tips included', () => {
    for (const { letter, side } of SIDES) {
      // Behind the king, a square where the bishop can go: it would win if the cross did not hide it.
      const fen = side === WHITE ? '4k3/7p/8/8/8/3B4/8/4K3 w - - 0 1' : '4k3/8/3b4/8/8/8/7P/4K3 b - - 0 1';
      const game = start({ plateau: 'tourne' }, fen);
      const [king, bishop] = side === WHITE ? ['e1', 'd3'] : ['e8', 'd6'];
      const { camera } = scene(game);
      const square = squareFrom(king);
      const out: MutableVec3 = [0, 0, 0];
      // The corners of the two bars of the cross. The back edge is seen too, from above.
      for (const [across, height] of [[0.13, 1.33], [0.13, 1.25], [0.045, 1.41], [0, 1.41], [0, 1.29]]) {
        for (const [way, depth] of [[-1, 0.04], [1, 0.04], [-1, -0.04], [1, -0.04]]) {
          project(camera!, columnX(SIZE, square & 7) + way * across, height, rowZ(SIZE, square >> 3) + side * depth, out);
          tapSquare(game, bishop);
          expect(squareName(game.selected)).toBe(bishop);
          expect([letter, across, height, touched(game, out[0], out[1])]).toEqual([letter, across, height, king]);
        }
      }
    }
  });

  it.each([['d1', 38, 33], ['d4', 33, 26], ['d8', 29, 20]])('gives %s %i x %i px, and 44 x 44 when it is the only useful one', (name, width, height) => {
    const view = seatedView(start({}, '7k/8/8/8/8/8/8/K7 w - - 0 1'));
    const [x, y] = centre(name, WHITE);
    const span = (isUseful: (square: number) => boolean, dx: number, dy: number) => {
      let size = 0;
      for (let i = -40; i <= 40; i += 0.5) if (view.squareAt(x + (dx * i) / PIXELS, y + (dy * i) / PIXELS, isUseful, false) === squareFrom(name)) size += 0.5;
      return size;
    };
    expect(span(all, 1, 0)).toBeGreaterThanOrEqual(width);
    expect(span(all, 0, 1)).toBeGreaterThanOrEqual(height);
    const only = (square: number) => square === squareFrom(name);
    expect(span(only, 1, 0)).toBeGreaterThanOrEqual(44);
    expect(span(only, 0, 1)).toBeGreaterThanOrEqual(44);
  });

  it('knows from the game which squares are useful: behind an idle piece, and up to 21 units around', () => {
    for (const { side, letter } of SIDES) {
      const [rook, king, behind] = side === WHITE ? ['h5', 'e4', 'e5'] : ['h4', 'e5', 'e4'];
      const fen = side === WHITE ? '8/8/8/7R/4k3/8/8/K7' : '7k/8/8/4K3/7r/8/8/8';
      const game = start({ plateau: 'tourne' }, `${fen} ${letter} - - 0 1`);
      const [x, y] = centre(king, side);
      const head = y - 0.6 * (centre('b1', WHITE)[0] - centre('a1', WHITE)[0]);
      expect(touched(game, x, head)).toBe(king); // nothing is chosen: the other king is seen, and means itself
      const [toX, toY] = centre(behind, side);
      for (const [px, py] of [[x, head], [toX, toY - 21]]) {
        tapSquare(game, rook);
        expect([letter, touched(game, px, py)]).toEqual([letter, behind]);
      }
    }
  });

  it('never plays to the square behind a piece whose head is touched', () => {
    // The head of the king covers the near edge of e2, where the bishop can go.
    const game = start({}, '4k3/7p/8/8/8/3B4/8/4K3 w - - 0 1');
    tapSquare(game, 'd3');
    const [x, y] = centre('e1', WHITE);
    const top = y - 0.63 * (centre('b1', WHITE)[0] - centre('a1', WHITE)[0]);
    const flat = seatedView(game).squareAt(x, top, all, true);
    expect(squareName(flat)).toBe('e2');
    tap(game, x, top);
    expect([game.match.history.length, squareName(game.selected)]).toEqual([0, 'e1']);
  });

  it('drags a piece to a square, whatever stands in front of it', () => {
    const game = start({}, '4k3/7p/8/8/8/3B4/8/4K3 w - - 0 1');
    const events = record(game);
    const [from, to] = [centre('d3', WHITE), centre('e2', WHITE)];
    const at = (phase: 'down' | 'move' | 'up', [x, y]: [number, number]) => game.input({ type: 'pointer', phase, x, y });
    const shadows = scene(game).shapes('shadow').length;
    at('down', from);
    at('move', to);
    expect(scene(game).shapes('shadow')).toHaveLength(shadows);
    at('move', [400, 500]); // outside the scene: the piece stays in view
    expect(scene(game).shapes('shadow')).toHaveLength(shadows);
    at('move', [to[0], to[1] + 10]);
    at('up', [to[0], to[1] + 10]);
    expect(events).toEqual([expect.objectContaining({ type: 'moved', to: squareFrom('e2'), dropped: squareFrom('e2') })]);
  });
});

describe('work of the touch', () => {
  /** Solids met by a ray, then planes compared with it, while something runs. */
  const workOf = (run: () => void) => {
    const { solids, planes } = solidWork;
    run();
    return { solids: solidWork.solids - solids, planes: solidWork.planes - planes };
  };
  const FEN = 'r2q1rk1/1b2bppp/p1n1pn2/1pp5/3P4/P1NBPN2/1P2QPPP/R1BR2K1 w - - 0 12';

  it('looks for the open places once for a position, a selection and a camera, not at each frame', () => {
    const game = start({ plateau: 'tourne' }, FEN);
    const frame = () => workOf(() => scene(game));
    expect(frame()).toEqual({ solids: 0, planes: 0 }); // nothing is chosen
    tapSquare(game, 'e2');
    const first = frame();
    expect(first.solids).toBeGreaterThan(0);
    expect(frame()).toEqual({ solids: 0, planes: 0 });
    game.update(STEP);
    expect(frame()).toEqual({ solids: 0, planes: 0 });
    tapSquare(game, 'd3'); // another piece
    expect(frame().solids).toBeGreaterThan(0);
    expect(frame().solids).toBe(0);
    game.match.position.board[squareFrom('h2')] = 0; // another position
    expect(frame().solids).toBeGreaterThan(0);
    expect(frame().solids).toBe(0);
    game.bottom = BLACK; // another camera: once, when it rests, however many frames the turn takes
    const afresh = workOf(() => {
      for (let i = 0; i < 90; i++) {
        game.update(STEP);
        scene(game);
      }
    });
    expect(afresh.solids).toBeGreaterThan(0);
    expect(afresh.solids).toBeLessThan(first.solids * 3);
    expect(frame().solids).toBe(0);
  });

  it('puts each dot where a new search puts it, after every change', () => {
    const game = start({}, FEN);
    tapSquare(game, 'e2');
    const view = seatedView(sceneOf(game));
    /** The edges of the dots only: the two views do not show the same pieces, since one never heard of the change. */
    const dots = (shown: typeof view) => {
      const r3 = createRecordingRenderer3D(meta.view);
      r3.record({ render3d: (into) => shown.draw(into) });
      return r3.shapes('cylinder').filter(({ position, size }) => Math.abs(position[1] - 0.015) < 1e-4 && Math.abs(size[1] - 0.03) < 1e-4).map(({ position }) => position);
    };
    expect(dots(view).length).toBeGreaterThan(3);
    for (const name of ['h2', 'f2', 'e3']) {
      game.match.position.board[squareFrom(name)] = 0;
      const [remembers, afresh] = [view, seatedView(sceneOf(game))];
      for (const shown of [remembers, afresh]) shown.settle();
      expect(dots(remembers)).toEqual(dots(afresh));
    }
  });

  it('compares a tap with few planes', () => {
    const view = seatedView(sceneOf(start({}, FEN)));
    let taps = 0;
    let most = 0;
    const { planes } = workOf(() => {
      for (let y = 60; y < 380; y += 4) {
        for (let x = 1; x < meta.view.width; x += 4) {
          taps++;
          most = Math.max(most, workOf(() => view.squareAt(x, y, () => true, false)).planes);
        }
      }
    });
    expect(planes / taps).toBeLessThan(20);
    expect(most).toBeLessThan(400);
  });
});

describe('touch follows the drawing', () => {
  /** Of a sample, in logical units, and how far from the drawn outline the touch may differ from it. */
  const GRID = 0.5;
  const TOLERANCE = 0.5;
  /** Between two touches. */
  const EVERY = 1;
  const KINDS = [1, 2, 3, 4, 5, 6] as Kind[];

  /** The view of a chosen piece, alone or absent. Every square can be reached: more than any piece can. */
  const viewOf = (piece: number, square: number, bottom: Side, seated: boolean, yaw = 0, pitch = 0) => {
    const game = create();
    game.match.position.board.fill(0);
    game.match.position.board[square] = piece;
    const view = createView3D({ ...sceneOf(game), bottom, selected: square }, seated);
    view.update(1, false);
    turnBy(view.camera, yaw, pitch);
    const r3 = createRecordingRenderer3D(meta.view);
    r3.record({ render3d: (into) => view.draw(into) });
    return { view, r3 };
  };

  /** The triangles of the solids that only the first scene has, on the screen: what the graphics card fills. */
  const drawnTriangles = (r3: Scene3D, without: Scene3D): number[][] => {
    const solids = (scene: Scene3D) => scene.batches.flatMap((batch) => (batch.shape === 'shadow' ? [] : Array.from({ length: batch.count }, (_, i) => ({
      batch, m: [...batch.data.subarray(i * INSTANCE_FLOATS, (i + 1) * INSTANCE_FLOATS)],
    }))));
    const nameOf = ({ batch, m }: ReturnType<typeof solids>[number]) => JSON.stringify([batch.shape, m]);
    const others = new Set(solids(without).map(nameOf));
    const out: MutableVec3 = [0, 0, 0];
    return solids(r3).filter((solid) => !others.has(nameOf(solid))).flatMap(({ batch, m }) => {
      const { vertices, indices, first, count } = trianglesOf(batch);
      const points = Array.from(indices.subarray(first, first + count), (index) => {
        const [x, y, z] = [0, 1, 2].map((i) => vertices[index * VERTEX_FLOATS + i] * (m[12 + i] - 2 * m[15]) + vertices[index * VERTEX_FLOATS + 3 + i] * m[15]);
        const [px, py, pz] = [0, 4, 8].map((row) => m[row] * x + m[row + 1] * y + m[row + 2] * z + m[row + 3]);
        project(r3.camera!, px, py, pz, out);
        return [out[0], out[1]];
      });
      return Array.from({ length: count / 3 }, (_, i) => points.slice(3 * i, 3 * i + 3).flat());
    });
  };

  /** Fills triangles on a grid. Tells if a point of the grid is covered. */
  const fill = (shapes: number[][]) => {
    const wide = meta.view.width / GRID + 1;
    const mask = new Uint8Array(wide * (meta.view.height / GRID + 1));
    for (const [ax, ay, bx, by, cx, cy] of shapes) {
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 1e-9) continue;
      for (let j = Math.ceil(Math.min(ay, by, cy) / GRID); j * GRID <= Math.max(ay, by, cy); j++) {
        for (let i = Math.ceil(Math.min(ax, bx, cx) / GRID); i * GRID <= Math.max(ax, bx, cx); i++) {
          const [x, y] = [i * GRID, j * GRID];
          const u = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / area;
          const v = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / area;
          if (u >= 0 && v >= 0 && u + v <= 1) mask[j * wide + i] = 1;
        }
      }
    }
    return (x: number, y: number) => mask[Math.round(y / GRID) * wide + Math.round(x / GRID)] === 1;
  };

  const AROUND = [[0, 0], [TOLERANCE, 0], [-TOLERANCE, 0], [0, TOLERANCE], [0, -TOLERANCE]];
  /** The base view of each player, then a sample of the views that a finger can reach, from the lowest to the highest. */
  const ANGLES = [
    ...[WHITE, BLACK].map((bottom) => ({ bottom, yaw: 0, pitch: 0, squares: ['e4', 'a1', 'h8', 'b6'] })),
    { bottom: WHITE, yaw: 45, pitch: -26, squares: ['e4', 'h1'] },
    { bottom: WHITE, yaw: 100, pitch: 8, squares: ['e4', 'a8'] },
    { bottom: WHITE, yaw: -150, pitch: 23, squares: ['e4', 'b6'] },
    { bottom: BLACK, yaw: -35, pitch: -12, squares: ['d5', 'a1'] },
  ];
  const cases = KINDS.flatMap((kind) => [WHITE, BLACK].map((side) => ({ kind, side })));
  it.each(cases)('kind $kind of side $side: its outline means the piece, the board beside it its own square', ({ kind, side }) => {
    for (const seated of [true, false]) {
      for (const { bottom, yaw, pitch, squares } of ANGLES) {
        for (const name of squares) {
          const square = squareFrom(name);
          const { view, r3 } = viewOf(kind * side, square, bottom, seated, yaw, pitch);
          const shapes = drawnTriangles(r3, viewOf(0, square, bottom, seated, yaw, pitch).r3);
          const covered = fill(shapes);
          const xs = shapes.flatMap(([ax, , bx, , cx]) => [ax, bx, cx]);
          const ys = shapes.flatMap(([, ay, , by, , cy]) => [ay, by, cy]);
          // Once for all the touches: a queen has thousands of triangles.
          const [left, right] = [Math.max(1, Math.floor(Math.min(...xs)) - 12), Math.min(meta.view.width - 1, Math.max(...xs) + 12)];
          const [top, bottomEdge] = [Math.max(1, Math.floor(Math.min(...ys)) - 6), Math.max(...ys) + 6];
          const wrong: unknown[] = [];
          let [inside, outside] = [0, 0];
          for (let y = top; y <= bottomEdge; y += EVERY) {
            for (let x = left; x <= right; x += EVERY) {
              const hits = AROUND.filter(([dx, dy]) => covered(x + dx, y + dy)).length;
              if (hits > 0 && hits < AROUND.length) continue; // on the outline, within the tolerance
              const ground = pickCell(r3.camera!, x, y, SIZE);
              if (!hits && ground < 0) continue; // beside the board
              const picked = view.squareAt(x, y, () => true, false);
              if (hits) inside++;
              else outside++;
              if (picked !== (hits ? square : ground)) wrong.push([x, y, hits > 0, picked]);
            }
          }
          expect({ seated, bottom, yaw, pitch, name, wrong }).toEqual({ seated, bottom, yaw, pitch, name, wrong: [] });
          expect(inside).toBeGreaterThan(yaw ? 140 : 200); // turned by a corner, a square is smaller
          expect(outside).toBeGreaterThan(yaw ? 140 : 200);
        }
      }
    }
  });

  it('takes the queen by a point of her crown, and plays beside her stem', () => {
    for (const camera of ['assis', 'haut']) {
      for (const side of [WHITE, BLACK]) {
        const fen = side === WHITE ? '7k/8/8/8/4Q3/8/8/K7 w - - 0 1' : 'k7/8/8/4q3/8/8/8/7K b - - 0 1';
        const [queen, behind] = side === WHITE ? ['e4', 'e5'] : ['e5', 'e4'];
        const square = squareFrom(queen);
        const at = (game: ChessGame, across: number, height: number, away = 0): [number, number] => {
          const out: MutableVec3 = [0, 0, 0];
          project(scene(game).camera!, columnX(SIZE, square & 7) + side * across, height, rowZ(SIZE, square >> 3) - side * away, out);
          return [out[0], out[1]];
        };
        for (const way of [-1, 1]) {
          const game = start({ plateau: 'tourne', camera }, fen);
          tap(game, ...at(game, 0, 0.9));
          expect(squareName(game.selected)).toBe(queen);
          tap(game, ...at(game, way * 0.25, 1.17 + CHOSEN_LIFT, 0.1)); // near the tip of a point
          expect([camera, side, way, game.match.history.length, game.selected]).toEqual([camera, side, way, 0, -1]);
          tap(game, ...at(game, 0, 0.9));
          tap(game, ...at(game, way * 0.42, 0, 0.62)); // the near corner of the square behind
          expect(squareName(moveTo(game.match.last!.move))).toBe(behind);
        }
      }
    }
  });
});

describe('castling: the king, then the rook', () => {
  const FEN = (side: Side) => `r3k2r/8/8/8/8/8/8/R3K2R ${side === WHITE ? 'w' : 'b'} KQkq - 0 1`;
  const cases = [WHITE, BLACK].flatMap((side) => {
    const row = side === WHITE ? '1' : '8';
    return [
      { side, king: `e${row}`, rook: `h${row}`, kingTo: `g${row}`, rookTo: `f${row}` },
      { side, king: `e${row}`, rook: `a${row}`, kingTo: `c${row}`, rookTo: `d${row}` },
    ];
  });
  type Play = (game: ChessGame, king: string, rook: string, vue?: string) => void;
  const gestures: Record<string, Play> = {
    'two taps': (game, king, rook, vue) => {
      tapSquare(game, king, vue);
      tapSquare(game, rook, vue);
    },
    'dragging the king': (game, king, rook, vue) => {
      const [[x, y], [toX, toY]] = [aim(game, king, vue), aim(game, rook, vue)];
      game.input({ type: 'pointer', phase: 'down', x, y });
      game.input({ type: 'pointer', phase: 'move', x: (x + toX) / 2, y: (y + toY) / 2 });
      game.input({ type: 'pointer', phase: 'move', x: toX, y: toY });
      game.input({ type: 'pointer', phase: 'up', x: toX, y: toY });
    },
    keyboard: (game, king, rook) => {
      press(game, 'up'); // shows the cursor
      for (const name of [king, rook]) {
        const shown = (square: number) => (game.bottom === WHITE ? square : 63 - square);
        const goal = shown(squareFrom(name));
        for (let at = shown(game.focus!.square); at !== goal; at = shown(game.focus!.square)) {
          if (at >> 3 !== goal >> 3) press(game, at > goal ? 'up' : 'down');
          else press(game, at > goal ? 'left' : 'right');
        }
        press(game, 'primary');
      }
    },
  };
  const plays = Object.entries(gestures).map(([gesture, play]) => ({ gesture, play }));

  describe.each(plays)('$gesture', ({ play }) => {
    it.each(cases)('$king $rook, with the events of the 2D view', ({ side, king, rook, kingTo, rookTo }) => {
      for (const plateau of ['fixe', 'tourne']) {
        const [flat, solid] = ['2d', '3d'].map((vue) => {
          const game = start({ plateau, vue }, FEN(side));
          const events = record(game);
          play(game, king, rook, vue);
          const { board } = game.match.position;
          expect([king, rook, kingTo, rookTo].map((name) => board[squareFrom(name)])).toEqual([0, 0, KING * side, ROOK * side]);
          return events;
        });
        expect(types(solid)).toEqual(['moved', 'moved', 'castled']);
        expect(solid).toEqual(flat);
      }
    });

    it('says why it is refused, then selects the rook', () => {
      for (const [fen, reason] of [
        ['5rk1/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'Pas de roque : le passage est attaqué.'],
        ['6k1/8/8/8/8/8/8/R3K1NR w KQ - 0 1', 'Pas de roque : une pièce les sépare.'],
      ]) {
        const game = start({}, fen);
        play(game, 'e1', 'h1');
        expect([game.status.value, squareName(game.selected), game.match.history.length]).toEqual([reason, 'h1', 0]);
      }
    });
  });

  it('moves both pieces, also when the king is dropped on the rook', () => {
    for (const { play } of plays) {
      const game = start({}, FEN(WHITE));
      const follower = createPlayback(game.match.position.board, 8);
      game.listeners.add(follower.push);
      play(game, 'e1', 'h1');
      const film = [];
      while (follower.busy) {
        follower.update(STEP);
        const at = (piece: number, to: string) => ({ ...follower.pieces.find((shown) => shown.piece === piece && shown.square === squareFrom(to))! });
        film.push({ king: at(KING, 'g1'), rook: at(ROOK, 'f1') });
      }
      expect(Math.min(...film.map(({ rook }) => rook.column))).toBeLessThan(5.1);
      expect(Math.max(...film.map(({ rook }) => rook.column))).toBeGreaterThan(6.5);
      expect(Math.max(...film.map(({ rook }) => rook.lift))).toBeGreaterThan(1); // over the king
      const first = film[0].king.column;
      expect(play === gestures['dragging the king'] ? first > 6.5 : first < 4.5).toBe(true);
      expect(film.at(-1)!.king).toMatchObject({ column: 6, lift: 0 });
    }
  });

  it('marks the arrival square and the rook with two opposite arrows', () => {
    /** Squares whose mark holds two flat arrow heads, one to each side; on the board, then over the scene. */
    const signs = (game: ChessGame) => {
      const ways = new Map<string, number[]>();
      const add = (name: string, way: number) => ways.set(name, [...(ways.get(name) ?? []), way]);
      for (const { position, up } of scene(game).shapes('cone')) {
        if (Math.abs(up[0]) > 0.99) add(squareName(Math.round(position[2] + 3.5) * 8 + Math.round(position[0] + 3.5)), Math.sign(up[0]));
      }
      const onBoard = [...ways].filter(([, heads]) => heads.length === 2 && heads[0] === -heads[1]).map(([name]) => name).sort();
      ways.clear();
      for (const call of overlay(game).calls) {
        if (call.method !== 'poly' || call.args[0].length !== 6 || call.args[0][2] !== call.args[0][4]) continue;
        const [x, y, back] = call.args[0];
        // The badge is in the far corner of the square: its centre is a third of a square away.
        if (y < SEATED_AREA.y || y > TAKE_BACK_BUTTON.y) continue;
        const badge: MutableVec3 = [0, 0, 0];
        const name = names.find((_, square) => {
          projectBadge(seatedCamera(game.bottom === BLACK), SIZE, square, badge);
          return Math.hypot(badge[0] + Math.sign(x - back) * 6 - x, badge[1] - y) < 5;
        });
        add(name!, Math.sign(x - back));
      }
      const over = [...ways].filter(([, heads]) => heads.includes(1) && heads.includes(-1)).map(([name]) => name).sort();
      return { onBoard, over };
    };
    for (const { side, king } of cases) {
      const row = side === WHITE ? '1' : '8';
      const game = start({ plateau: 'tourne' }, FEN(side));
      expect(signs(game)).toEqual({ onBoard: [], over: [] });
      tapSquare(game, king);
      expect(game.targets.filter(isCastle)).toHaveLength(2);
      expect(signs(game)).toEqual({ onBoard: [`c${row}`, `g${row}`], over: [`a${row}`, `h${row}`] });
    }
    const refused = start({}, '4r1k1/8/8/8/8/8/8/R3K2R w KQ - 0 1');
    tapSquare(refused, 'e1');
    expect(signs(refused)).toEqual({ onBoard: [], over: [] });
    // Under the finger, the rook is framed like any other target.
    const game = start({}, FEN(WHITE));
    tapSquare(game, 'e1');
    const { instances } = scene(game).stats();
    const [x, y] = centre('h1', WHITE);
    game.input({ type: 'pointer', phase: 'down', x, y });
    expect(scene(game).stats().instances).toBe(instances + 4);
  });
});

describe('animations', () => {
  /** Plays until nothing moves. Returns the seconds spent. */
  const untilStill = (game: ChessGame) => {
    let still = 0;
    let last = picture(game);
    for (let i = 1; i < 600; i++) {
      game.update(STEP);
      const now = picture(game);
      still = now === last ? still + 1 : 0;
      last = now;
      if (still === 10) return (i - 10) * STEP;
    }
    throw new Error('endless animation');
  };
  const cases: [string, string, string, number][] = [
    ['a move', '4k3/8/8/8/8/8/8/R3K3 w - - 0 1', 'a1a7', 0.7],
    ['a capture', '4k3/r7/8/8/8/8/8/R3K3 w - - 0 1', 'a1a7', 0.95],
    ['a castling', '4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'e1c1', 0.9],
    ['a check', '4k3/8/8/8/8/8/8/R3K3 w - - 0 1', 'a1a8', 1],
    ['a checkmate', '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 'a1a8', 1.5],
  ];

  it.each(cases)('shows %s, shortly, and at once with reduced motion', (_, fen, move, limit) => {
    const game = start({}, fen);
    tapMove(game, move, 0);
    const end = picture(game, true);
    expect(picture(game)).not.toBe(end);
    advance(game, 0.15);
    expect(picture(game, true)).toBe(end);
    const seconds = 0.15 + untilStill(game);
    expect(seconds).toBeGreaterThan(0.25);
    expect(seconds).toBeLessThan(limit);
    // Same pieces, same places; only the order of the calls may differ.
    const sorted = (shapes: string) => (JSON.parse(shapes) as unknown[]).map((shape) => JSON.stringify(shape)).sort();
    expect(sorted(picture(game))).toEqual(sorted(end));
  });

  it('shows a promotion and a take-back', () => {
    const game = start({}, '7k/P7/8/8/8/8/8/K7 w - - 0 1');
    const before = picture(game);
    tapMove(game, 'a7a8', 0);
    tapBox(game, promotionTile(0));
    const film: { position: readonly number[] }[] = [];
    for (let i = 0; i < 70; i++) {
      game.update(STEP);
      // The belt of the white foot: nothing else is as wide.
      film.push(scene(game).shapes('cylinder').find(({ size, position }) => Math.abs(size[0] - 0.55) < 1e-3 && position[2] < -3)!);
    }
    expect(Math.max(...film.slice(35).map(({ position }) => position[1]))).toBeGreaterThan(0.7); // it rises after its move
    expect(untilStill(game)).toBeLessThan(0.4);
    tapBox(game, TAKE_BACK_BUTTON);
    expect(picture(game)).not.toBe(before);
    expect(picture(game, true)).toBe(before);
    expect(untilStill(game)).toBeLessThan(1.3);
    expect(picture(game)).toBe(before);
  });

  it('shows any promotion in less than 0.9 s, and the answer of the computer no later', () => {
    const LIMIT = 0.9;
    // Plain, with a capture, with a check, with both.
    const rounds: [string, string][] = [
      ['8/P6k/8/8/8/8/7p/K7 w - - 0 1', 'a7a8'], ['1n6/P6k/8/8/8/8/7p/K7 w - - 0 1', 'a7b8'],
      ['7k/P7/8/8/8/8/7p/K7 w - - 0 1', 'a7a8'], ['1n5k/P7/8/8/8/8/7p/K7 w - - 0 1', 'a7b8'],
    ];
    for (const [fen, move] of rounds) {
      for (let choice = 0; choice < 4; choice++) {
        const alone = start({}, fen);
        const shown = createPlayback(alone.match.position.board, 8);
        alone.listeners.add(shown.push);
        tapMove(alone, move, 0);
        tapBox(alone, promotionTile(choice));
        let seconds = 0;
        for (; shown.busy; seconds += STEP) shown.update(STEP);
        expect([fen, choice, seconds < LIMIT]).toEqual([fen, choice, true]);

        const game = start({ mode: 'ordinateur', camp: 'blancs' }, fen);
        const follower = createPlayback(game.match.position.board, 8);
        game.listeners.add(follower.push);
        tapMove(game, move, 0);
        tapBox(game, promotionTile(choice));
        const answers = () => {
          const last = game.match.history.length === 2 && game.match.last!;
          return last && follower.pieces.some(({ piece, square, lift }) => piece === last.piece && square === moveTo(last.move) && lift > 0);
        };
        let wait = 0;
        for (; !answers() && wait < 3; wait += STEP) {
          game.update(STEP);
          follower.update(STEP);
        }
        expect([fen, choice, wait < LIMIT]).toEqual([fen, choice, true]);
      }
    }
  });

  it('rolls a captured piece off the board, over the pieces in its way, with dust where the other lands', () => {
    const [game, calm] = [0, 1].map(() => start({}, '4k3/8/8/8/8/8/8/R2nK3 w Q - 0 1'));
    for (const played of [game, calm]) tapMove(played, 'a1d1', 0);
    const follower = createPlayback(start({}, '4k3/8/8/8/8/8/8/R2nK3 w - - 0 1').match.position.board, 8);
    follower.push([{ type: 'captured', piece: -2, at: 59 }, { type: 'moved', piece: 4, from: 56, to: 59 }]);
    let [furthest, clouds] = [0, 0];
    while (follower.busy) {
      follower.update(STEP);
      const leaving = follower.pieces.find(({ piece }) => piece === -2);
      if (leaving) furthest = Math.max(furthest, Math.abs(columnX(SIZE, leaving.column)));
      game.update(STEP);
      const dust = scene(game).shapes('sphere').filter(({ color }) => color[3] < 1);
      if (dust.length) clouds++;
      for (const { position } of dust) expect(Math.hypot(position[0] + 0.5, position[2] - 3.5)).toBeLessThan(0.7);
      calm.update(STEP);
      expect(scene(calm, true).shapes('sphere').some(({ color }) => color[3] < 1)).toBe(false);
    }
    expect(furthest).toBeGreaterThan(4.5);
    expect(clouds).toBeGreaterThan(5);
    advance(game, 0.2);
    expect(scene(game).shapes('sphere').some(({ color }) => color[3] < 1)).toBe(false);
  });

  it('never makes the next player wait: a touch cuts what still moves', () => {
    const game = start();
    tapMove(game, 'e2e4', 0.1);
    /** How high the foot of the highest piece is: its belt. */
    const highest = () => Math.max(...scene(game).shapes('cylinder').filter(({ size }) => Math.abs(size[0] - 0.55) < 1e-3).map(({ position }) => position[1] - 0.11));
    expect(highest()).toBeGreaterThan(0.2);
    tapSquare(game, 'e7');
    expect(squareName(game.selected)).toBe('e7');
    const still = picture(game);
    advance(game, 0.1);
    expect(picture(game)).toBe(still);
  });

  it('gives the outcome only once the king lies down', () => {
    for (const reducedMotion of [false, true]) {
      const game = start({}, '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1');
      tapMove(game, 'a1a8', 0);
      let last = '';
      for (let i = 0; i < 180 && !game.outcome.value; i++) {
        last = picture(game, reducedMotion);
        game.update(STEP);
      }
      expect(game.outcome.value?.message).toContain('Échec et mat');
      if (reducedMotion) expect(picture(game, true)).toBe(last);
      const lying = scene(game).shapes('box').filter(({ size, up }) => Math.abs(size[1] - 0.32) < 1e-3 && up[1] < 0.2);
      expect(lying).toHaveLength(1);
    }
  });

  it('keeps a fallen king on its own square, from the first step of its fall', () => {
    for (const [fen, move, king] of [
      ['6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 'a1a8', 'g8'], ['r5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1', 'a8a1', 'g1'],
    ]) {
      const game = start({}, fen);
      const square = squareFrom(king);
      const [cx, cz] = [columnX(SIZE, square & 7), rowZ(SIZE, square >> 3)];
      // Alone on the board, so that every solid above it is a part of it.
      const pieces = createPlayback(game.match.position.board.map((piece, at) => (at === square ? piece : 0)), 8);
      game.listeners.add((events) => pieces.push(events.filter(({ type }) => type === 'ended')));
      tapMove(game, move, 0);
      expect(pieces.busy).toBe(true);
      const sign = Math.sign(pieces.pieces[0].piece);
      const colors = { body: [1, 1, 1, 1], trim: [0, 0, 0, 1], shade: [0, 0, 0, 1] } as const;
      while (pieces.busy) {
        pieces.update(STEP);
        const r3 = createRecordingRenderer3D(meta.view);
        r3.record({
          render3d() {
            r3.begin(seatedCamera());
            pushPiece(r3, SIZE, pieces.pieces[0], HEIGHTS[KING], FOOT_RADIUS);
            drawPiece3D(r3, KING * sign, colors);
            r3.pop();
          },
        });
        for (const [x, , z] of outlinePoints(r3)) {
          expect(Math.max(Math.abs(x - cx), Math.abs(z - cz))).toBeLessThanOrEqual(0.5);
        }
      }
      expect(pieces.pieces[0].fall).toBe(1);
    }
  });

  it('turns the board only when the 2D view does, once the move has been shown', () => {
    const eye = (game: ChessGame, reducedMotion = false) => scene(game, reducedMotion).camera!.views[0].view.join();
    const fixed = start();
    const first = eye(fixed);
    tapMove(fixed, 'e2e4', 2);
    expect(eye(fixed)).toBe(first);
    const turning = start({ plateau: 'tourne' });
    tapMove(turning, 'e2e4', 0.3);
    expect([eye(turning), turning.bottom]).toEqual([first, WHITE]);
    advance(turning, 0.45);
    expect(turning.bottom).toBe(BLACK);
    expect(eye(turning)).not.toBe(first);
    advance(turning, 1.5);
    const turned = eye(turning);
    advance(turning, 0.5);
    expect(eye(turning)).toBe(turned);
    const reduced = start({ plateau: 'tourne' });
    tapMove(reduced, 'e2e4', 0.6);
    advance(reduced, 0.2);
    expect(eye(reduced, true)).toBe(turned);
  });
});

describe('camera', () => {
  /** Sine of the height of the eye above the horizon. */
  const height = (game: ChessGame, reducedMotion = false) => scene(game, reducedMotion).camera!.views[0].view[6];
  const seat = seatedCamera().views[0].view;

  it('comes down to the table in less than a second, and at once with reduced motion', () => {
    const game = create();
    expect(height(game)).toBeGreaterThan(0.95);
    advance(game, 0.9);
    expect(scene(game).camera!.views[0].view).toEqual(seat);
    expect(scene(create(), true).camera!.views[0].view).toEqual(seat);
    // The computer opens the round: its move does not keep the camera up.
    const black = create({ mode: 'ordinateur', camp: 'noirs' });
    advance(black, 0.9);
    expect(height(black)).toBeCloseTo(height(game), 6);
  });

  it('takes a tap on what is seen at every moment of the arrival, and stays still under the finger', () => {
    for (let wait = 0; wait < 50; wait += 3) {
      const game = create();
      for (let i = 0; i < wait; i++) game.update(STEP);
      for (const name of ['e2', 'e4']) {
        const [x, y] = shownCentre(game, name);
        game.input({ type: 'pointer', phase: 'down', x, y });
        const before = height(game);
        advance(game, 0.1);
        expect(height(game)).toBe(before);
        game.input({ type: 'pointer', phase: 'up', x, y });
      }
      expect([wait, game.match.history.length]).toEqual([wait, 1]);
    }
  });

  it('is a choice of the player: from a chair, or from above as before', () => {
    const option = meta.options!.find(({ id }) => id === 'camera')!;
    expect(option).toMatchObject({ default: 'assis', when: { option: 'vue', value: '3d' } });
    expect(option.choices.map(({ label }) => label)).toEqual(['Assis', 'Haut']);
    const game = create({ camera: 'haut' });
    const above = createBoardCamera(meta.view, SIZE, { fit: SCENE_AREA });
    expect(scene(game).camera!.views[0]).toEqual(above.views[0]);
    for (const name of names) expect(touched(game, ...shownCentre(game, name))).toBe(name);
  });
});

describe('the arrows on a board that the player has turned', () => {
  const ARROWS = { right: [1, 0], down: [0, 1], left: [-1, 0], up: [0, -1] } as const;
  const at = (game: ChessGame, name: string) => { game.focus = { square: squareFrom(name), onButton: false }; };
  /** How far the square under the keyboard goes on the picture, for each arrow. */
  const seenMoves = (game: ChessGame) => Object.keys(ARROWS).map((key) => {
    at(game, 'd4');
    const [x, y] = shownCentre(game, 'd4', 0);
    press(game, key as keyof typeof ARROWS);
    const [toX, toY] = shownCentre(game, squareName(game.focus!.square), 0);
    return [toX - x, toY - y];
  });

  it('go where the player sees them go, from every side and for both players', () => {
    for (const [fen, bottom] of [[undefined, WHITE], ['4k3/8/8/8/8/8/8/4K2R b - - 0 1', BLACK]] as const) {
      for (let side = 0; side < 360; side += 90) for (const away of [-30, 0, 30]) {
        const game = start({ plateau: 'tourne' }, fen);
        expect(game.bottom).toBe(bottom);
        turnBy(game.view, side + away);
        seenMoves(game).forEach(([x, y], i) => {
          const [across, down] = Object.values(ARROWS)[i];
          expect([side + away, i, x * across + y * down > Math.abs(x * down + y * across)]).toEqual([side + away, i, true]);
        });
      }
    }
  });

  it('stay the arrows of the player in 2D, whatever the turn in 3D', () => {
    const game = start({ vue: '2d' });
    turnBy(game.view, 90);
    for (const [key, name] of [['right', 'e4'], ['down', 'd3'], ['left', 'c4'], ['up', 'd5']] as const) {
      at(game, 'd4');
      press(game, key);
      expect(squareName(game.focus!.square)).toBe(name);
    }
  });

  it('reach the button under the board by the edge that is at the bottom, and by no other', () => {
    for (const [yaw, bottom] of [[0, 'd1'], [90, 'h4'], [180, 'd8'], [270, 'a4']] as const) {
      const game = start();
      turnBy(game.view, yaw);
      for (const name of ['d1', 'h4', 'd8', 'a4']) for (const key of ['up', 'left', 'right', 'down'] as const) {
        at(game, name);
        press(game, key);
        expect([yaw, name, key, game.focus!.onButton]).toEqual([yaw, name, key, key === 'down' && name === bottom]);
      }
      press(game, 'up');
      expect(game.focus!.onButton).toBe(false);
    }
  });
});

describe('two players around a board that turns', () => {
  const steps = (game: ChessGame, count: number) => { for (let i = 0; i < count; i++) game.update(STEP); };
  /** The move, its answer, and a first position where the move gives check, which takes longer to show. */
  const openings = [['e2e4', 'e7', 'e5', undefined], ['a1a8', 'g8', 'g7', '6k1/8/8/8/8/8/8/R5K1 w - - 0 1']] as const;

  it('takes a touch as early as the 2D view, on the square that is seen', () => {
    for (const [move, from, to, fen] of openings) {
      let turning = 0;
      for (let wait = 0; wait < 110; wait += 2) {
        const [flat, solid] = ['2d', '3d'].map((vue) => {
          const game = start({ plateau: 'tourne', vue }, fen);
          tapSquare(game, move.slice(0, 2), vue);
          tapSquare(game, move.slice(2), vue);
          steps(game, wait);
          const find = (name: string) => (vue === '2d' ? centre(name, game.bottom, vue) : shownCentre(game, name));
          // A tap lasts a few frames, and the finger does not follow the board.
          for (const name of [from, to]) {
            const [x, y] = find(name);
            game.input({ type: 'pointer', phase: 'down', x, y });
            const eye = vue === '3d' && scene(game).camera!.views[0].view.join();
            steps(game, 6);
            if (eye) expect(scene(game).camera!.views[0].view.join()).toBe(eye);
            game.input({ type: 'pointer', phase: 'up', x, y });
            steps(game, 1);
            if (eye && scene(game).camera!.views[0].view.join() !== eye) turning++;
          }
          return game.match.history.length;
        });
        expect([wait, solid]).toEqual([wait, Math.max(solid, flat)]);
        if (wait >= 12) expect([wait, solid]).toEqual([wait, 2]);
      }
      expect(turning).toBeGreaterThan(20);
    }
  });

  it('takes a key as early, where the cursor is seen, and the cursor stays on the chosen piece', () => {
    const game = start({ plateau: 'tourne' });
    for (const key of ['up', 'primary', 'up', 'up', 'primary', 'up', 'up', 'up'] as const) press(game, key);
    expect([game.match.history.length, squareName(game.focus!.square)]).toEqual([1, 'e7']);
    steps(game, 13); // the 2D view has just turned
    press(game, 'primary');
    expect(squareName(game.selected)).toBe('e7');
    advance(game, 2);
    expect([game.bottom, squareName(game.focus!.square)]).toEqual([BLACK, 'e7']);
    press(game, 'up');
    press(game, 'up');
    press(game, 'primary');
    expect(game.match.history).toHaveLength(2);
  });

  it.each([0.1, 0.25, 0.6, 2])('forgets a finger that came down while the move was shown, lifted %f s later, and turns once it has left', (hold) => {
    const [seat, other] = [WHITE, BLACK].map((side) => seatedCamera(side === BLACK).views[0].view.join());
    const eye = (game: ChessGame) => scene(game).camera!.views[0].view.join();
    // A piece of the next player, one of the other, an empty square, then the button.
    for (const name of ['e7', 'd2', 'd5', null]) {
      for (const slides of [false, true]) {
        for (const wait of [0, 0.1]) {
          const game = start({ plateau: 'tourne' });
          tapMove(game, 'e2e4', wait);
          const [x, y] = name ? shownCentre(game, name) : [TAKE_BACK_BUTTON.x + TAKE_BACK_BUTTON.width / 2, TAKE_BACK_BUTTON.y + TAKE_BACK_BUTTON.height / 2];
          const { value } = game.status;
          game.input({ type: 'pointer', phase: 'down', x, y });
          advance(game, hold);
          expect(eye(game)).toBe(seat);
          if (slides) game.input({ type: 'pointer', phase: 'move', x: x + 5, y: y + 3 });
          const given = game.bottom === BLACK;
          game.input({ type: 'pointer', phase: 'up', x, y });
          // The button does not move with the board: lifted before the board is given, it takes back.
          if (!name && !given) {
            expect(game.match.history).toHaveLength(0);
            continue;
          }
          const when = [name, slides, wait];
          expect([...when, game.selected, game.mark, game.hover, game.status.value, game.match.history.length]).toEqual([...when, -1, null, -1, value, 1]);
          advance(game, 2);
          expect([game.bottom, eye(game)]).toEqual([BLACK, other]);
          tapSquare(game, 'e7');
          expect(squareName(game.selected)).toBe('e7');
        }
      }
    }
  });

  it('turns once after an early touch or take-back', () => {
    const game = start({ plateau: 'tourne' });
    tapMove(game, 'e2e4', 0.25);
    tapBox(game, TAKE_BACK_BUTTON);
    expect(game.bottom).toBe(WHITE);
    advance(game, 2);
    expect([game.bottom, scene(game).camera!.views[0].view]).toEqual([WHITE, scene(start()).camera!.views[0].view]);
  });
});

describe('time with reduced motion', () => {
  const show = (game: ChessGame, vue: string) => {
    if (vue === '3d') scene(game, true);
    overlay(game, true);
  };

  it.each(['2d', '3d'])('turns the board and ends the round at the next step, in %s', (vue) => {
    const turning = start({ plateau: 'tourne', vue });
    show(turning, vue);
    for (const name of ['e2', 'e4']) tapSquare(turning, name, vue);
    turning.update(STEP);
    show(turning, vue);
    expect(turning.bottom).toBe(BLACK);
    if (vue === '3d') {
      const goal = seatedCamera(true).views[0].view;
      expect(scene(turning, true).camera!.views[0].view).toEqual(goal);
    }
    for (const name of ['e7', 'e5']) tapSquare(turning, name, vue);
    expect(turning.match.history).toHaveLength(2);

    const mate = start({ vue }, '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1');
    show(mate, vue);
    for (const name of ['a1', 'a8']) tapSquare(mate, name, vue);
    expect(mate.outcome.value).toBeNull(); // the last position is drawn first
    mate.update(STEP);
    expect(mate.outcome.value?.message).toContain('Échec et mat');
  });

  it('does not turn the board under a finger', () => {
    const game = start({ plateau: 'tourne' });
    show(game, '3d');
    tapMove(game, 'e2e4', 0);
    const eye = () => scene(game, true).camera!.views[0].view.join();
    const before = eye();
    const [x, y] = shownCentre(game, 'e7');
    scene(game, true);
    game.input({ type: 'pointer', phase: 'down', x, y });
    game.update(STEP);
    expect(eye()).toBe(before);
    game.input({ type: 'pointer', phase: 'up', x, y });
    expect(squareName(game.selected)).toBe('e7');
    game.update(STEP);
    expect(eye()).not.toBe(before);
  });

  it('takes the usual time without it', () => {
    const game = start({}, '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1');
    tapMove(game, 'a1a8', 0.9);
    expect(game.outcome.value).toBeNull();
    advance(game, 0.6);
    expect(game.outcome.value).not.toBeNull();
  });
});

describe('scene', () => {
  it('has a mark for each mark of the 2D view', () => {
    const game = start({}, 'r2qkb1r/ppp2ppp/2n1bn2/3pp3/4P3/2NP1N2/PPP1QPPP/R1B1KB1R w KQkq - 0 1');
    const count = () => scene(game).stats().instances;
    const idle = count();
    tapSquare(game, 'f3');
    const { targets } = game;
    const captures = targets.filter((move) => game.match.position.board[moveTo(move)]).length;
    expect(captures).toBe(1);
    // A frame of 4, two rings of 16, a dot in 2 parts.
    expect(count()).toBe(idle + 4 + 32 * captures + 2 * (targets.length - captures));
    game.input({ type: 'pointer', phase: 'down', x: centre('d4', WHITE)[0], y: centre('d4', WHITE)[1] });
    expect(count()).toBe(idle + 4 + 32 + 2 * (targets.length - 1) + 4);
    game.input({ type: 'pointer', phase: 'cancel', x: 0, y: 0 });
    press(game, 'secondary');
    press(game, 'up'); // the cursor: two frames
    expect(count()).toBe(idle + 8);
    press(game, 'secondary');
    tapMove(game, 'a2a3');
    expect(count()).toBe(idle + 16); // eight corner marks of two bars
    tapSquare(game, 'a4');
    expect(count()).toBe(idle + 16 + 4);
    expect(overlay(game).texts()).toContain('?');
    const check = start({}, '4k3/8/8/8/8/8/4r3/N3K3 w - - 0 1');
    const red = scene(check).shapes('box').filter(({ color }) => ALARM.slice(0, 3).every((part, i) => Math.abs(part - color[i]) < 0.01));
    expect(red).toHaveLength(16);
    const badge = (call: { method: string }) => call.method === 'circle';
    expect(overlay(check).calls.filter(badge).length).toBeGreaterThan(overlay(start({}, '4k3/8/8/8/8/8/4b3/N3K3 w - - 0 1')).calls.filter(badge).length);
  });

  it('keeps the coordinates and the badges in view while the board turns', () => {
    // Black is in check, and the castling of White is marked: a badge that moves with each board.
    const check = start({ plateau: 'tourne' }, '6k1/8/8/8/8/8/8/R5K1 w - - 0 1');
    const castling = start({ plateau: 'tourne' }, 'r3k2r/p7/8/8/8/8/P7/R3K2R w KQkq - 0 1');
    tapMove(check, 'a1a8', 0.95);
    tapMove(castling, 'a2a3', 0.5);
    tap(castling, ...shownCentre(castling, 'e8'));
    const mark = start({ plateau: 'tourne' });
    tapMove(mark, 'e2e4', 0.4);
    tap(mark, ...shownCentre(mark, 'e4'));
    const badges = (game: ChessGame) => overlay(game).calls.flatMap((call) => (call.method === 'circle' && call.args[1] < 378 && call.args[1] > 46 ? [call.args] : []));
    for (const [game, squares] of [[check, ['g8']], [castling, ['a8', 'h8']], [mark, ['e4']]] as const) {
      let turning = 0;
      let last: number[] = [];
      for (let frame = 0; frame < 90; frame++) {
        game.update(STEP);
        const cos = scene(game).camera!.views[0].view[0];
        if (Math.abs(cos) < 0.999) turning++;
        const r = overlay(game);
        for (const label of [...'abcdefgh12345678']) {
          const at = r.calls.flatMap((call) => (call.method === 'text' && call.args[0] === label ? [call.args] : []));
          expect([frame, label, at.length]).toEqual([frame, label, 1]);
          const [, x, y] = at[0];
          expect(x > 0 && x < meta.view.width && y > 40 && y < TAKE_BACK_BUTTON.y).toBe(true);
        }
        const shown = badges(game);
        expect(shown.length).toBeGreaterThanOrEqual(2 * squares.length);
        // Each one stays over its square, and glides.
        const near = squares.map((name) => {
          const [x, y] = shownCentre(game, name, 0);
          return Math.min(...shown.map(([cx, cy]) => Math.hypot(cx - x, cy - y)));
        });
        for (const distance of near) expect(distance).toBeLessThan(22);
        const [cx, cy] = shown[0];
        if (last.length) expect(Math.hypot(cx - last[0], cy - last[1])).toBeLessThan(60);
        last = [cx, cy];
      }
      expect(turning).toBeGreaterThan(15);
    }
  });

  it('allocates no pair or list at each frame', () => {
    const game = start({ plateau: 'tourne' }, 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    const r3 = new Scene3D({ view: meta.view, theme: testTheme, reducedMotion: false }); // the real one: the recorder allocates
    tapSquare(game, 'e1');
    game.render3d!(r3);
    // Taking a list apart reads its iterator: that is how a short-lived pair shows.
    const { [Symbol.iterator]: iterator } = Array.prototype;
    let read = 0;
    Array.prototype[Symbol.iterator] = function count(this: unknown[]) {
      read++;
      return iterator.call(this);
    };
    try {
      game.render3d!(r3);
    } finally {
      Array.prototype[Symbol.iterator] = iterator;
    }
    expect([game.targets.length > 5, read]).toEqual([true, 0]);
  });

  it('writes the coordinates and the button over the scene, and leaves the players to the page', () => {
    const r = overlay(start());
    expect(r.calls.some(({ method }) => method === 'clear')).toBe(false);
    expect(r.texts()).toEqual(expect.arrayContaining(['a', 'h', '1', '8', 'Annuler']));
    expect(r.texts().join()).not.toMatch(/Blancs|Noirs|Ordinateur|Toi/);
    for (const call of r.calls) {
      if (call.method !== 'text') continue;
      expect(call.args[1]).toBeGreaterThan(0);
      expect(call.args[1]).toBeLessThan(meta.view.width);
    }
  });

  it('stays within the budget with the richest boards', () => {
    const boards = ['QQQQQQQQ/QQ5k/8/8/8/8/qqqqqqqq/qK5q w - - 0 1', undefined];
    for (const fen of boards) {
      const game = start({}, fen);
      let most = 0;
      for (const square of ['a8', 'b1', 'h1', 'e2']) {
        tapSquare(game, square);
        const { drawCalls, triangles } = scene(game).stats();
        expect(drawCalls).toBeLessThanOrEqual(26);
        most = Math.max(most, triangles);
      }
      // Eighteen queens go over the 60,000 of a usual scene, under the 100,000 of the richest one.
      expect(most).toBeLessThan(fen ? 70_000 : 50_000);
    }
  });

  it('builds six outlines that fit their square, and two feet', () => {
    const colors = { body: [1, 1, 1, 1], trim: [0, 0, 0, 1], shade: [0, 0, 0, 1] } as const;
    const draw = (piece: number) => {
      const r3 = createRecordingRenderer3D(meta.view);
      r3.record({ render3d() { r3.begin(seatedCamera()); drawPiece3D(r3, piece, colors); } });
      return r3.shapes();
    };
    const outline = (piece: number) => JSON.stringify(draw(piece).map(({ shape, position, size }) => [shape, position, size]));
    const kinds = [1, 2, 3, 4, 5, 6] as Kind[];
    expect(new Set(kinds.flatMap((kind) => [outline(kind), outline(-kind)])).size).toBe(12);
    for (const kind of kinds) {
      let top = 0;
      for (const { position, size } of draw(kind)) {
        expect(Math.hypot(position[0], position[2])).toBeLessThan(FOOT_RADIUS);
        top = Math.max(top, position[1] + size[1] / 2);
      }
      // The touch relies on this height.
      expect(Math.abs(top - HEIGHTS[kind])).toBeLessThan(0.08);
    }
  });
});

describe('turning around the board', () => {
  type Phase = 'down' | 'move' | 'up' | 'cancel';
  const finger = (game: ChessGame, phase: Phase, x: number, y: number) => game.input({ type: 'pointer', phase, x, y });
  const drag = (game: ChessGame, from: [number, number], to: [number, number], steps = 6) => {
    finger(game, 'down', ...from);
    for (let i = 1; i <= steps; i++) {
      finger(game, 'move', from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps);
      game.update(STEP);
    }
    finger(game, 'up', ...to);
  };
  const eye = (game: ChessGame) => scene(game).camera!.views[0].view.join();
  const TABLE: [number, number] = [60, 356];

  it('turns from the table and from an empty square, and never plays, selects or asks anything', () => {
    for (const from of [TABLE, centre('d5', WHITE), centre('a4', WHITE)] as [number, number][]) {
      const game = start();
      const events = record(game);
      const [before, status] = [eye(game), game.status.value];
      drag(game, from, [from[0] + 90, from[1] + 4]);
      expect(eye(game)).not.toBe(before);
      expect([game.selected, game.mark, game.held, game.status.value, events]).toEqual([-1, null, false, status, []]);
      expect(game.view.moved.value).toBe(true);
    }
  });

  it('never turns from a piece, a marked square, a button or the choice of a promotion', () => {
    const game = start();
    const before = eye(game);
    drag(game, centre('e2', WHITE, '3d', 0.4), [40, 356]); // dropped on the table: it goes home, still chosen
    expect([squareName(game.selected), game.match.history.length]).toEqual(['e2', 0]);
    drag(game, centre('e4', WHITE), [40, 356]); // where the pawn can go
    drag(game, centre('b8', WHITE, '3d', 0.4), [40, 356]); // a piece of the other player
    drag(game, [TAKE_BACK_BUTTON.x + 20, TAKE_BACK_BUTTON.y + 20], [40, 356]);
    expect([eye(game), game.match.history.length, game.view.moved.value]).toEqual([before, 0, false]);
    const promotion = start({}, '7k/P7/8/8/8/8/8/K7 w - - 0 1');
    tapMove(promotion, 'a7a8');
    drag(promotion, TABLE, [200, 356]);
    expect(promotion.view.moved.value).toBe(false);
  });

  it('takes a tap with a trembling or a slow finger for a tap: the move is played, the view stays', () => {
    const game = start();
    const before = eye(game);
    tapSquare(game, 'e2');
    const [x, y] = aim(game, 'e4');
    finger(game, 'down', x, y);
    for (let i = 0; i < 120; i++) {
      finger(game, 'move', x + 4 * Math.sin(i / 5), y + 4 * Math.cos(i / 7));
      game.update(STEP);
    }
    finger(game, 'up', x + 3, y - 2);
    advance(game, 1);
    expect([game.match.history.length, eye(game)]).toEqual([1, before]);
    // On an empty square with nothing chosen, the tap still gets its answer.
    tap(game, ...centre('d5', WHITE));
    expect(game.mark?.square).toBe(squareFrom('d5'));
  });

  it('gives a piece in hand back to its square when a second finger comes, and turns', () => {
    const game = start();
    const before = eye(game);
    const [x, y] = centre('e2', WHITE, '3d', 0.4);
    finger(game, 'down', x, y);
    finger(game, 'move', x, y - 60);
    expect(game.drag).not.toBeNull();
    // As `core/input.ts` sends it.
    finger(game, 'cancel', x, y - 60);
    turnBy(game.view, 40);
    expect([game.drag, squareName(game.selected), game.match.history.length]).toEqual([null, 'e2', 0]);
    expect(eye(game)).not.toBe(before);
    // The chosen pawn is played from the new view, on the square that is seen.
    tap(game, ...shownCentre(game, 'e4'));
    expect(game.match.history).toHaveLength(1);
  });

  it('stops where a finger leaves the canvas, and forgets the touch', () => {
    const game = start();
    finger(game, 'down', ...TABLE);
    finger(game, 'move', 200, 356);
    finger(game, 'move', 900, -300);
    finger(game, 'cancel', 900, -300);
    advance(game, 1);
    const left = eye(game);
    finger(game, 'move', 20, 20);
    advance(game, 1);
    expect([eye(game), game.held, game.match.history.length]).toEqual([left, false, 0]);
  });

  it('plays a whole round from other sides, each touch on the square that is seen', () => {
    const game = start({}, undefined, 3);
    const random = createRandom(11);
    for (let turn = 0; turn < 24 && !game.match.ending; turn++) {
      turnBy(game.view, randomInt(random, 360), randomInt(random, 50) - 25);
      const { legal } = game.match;
      const move = legal[randomInt(random, legal.length)];
      const [from, to] = [squareName(moveFrom(move)), squareName(moveTo(move))];
      const { length } = game.match.history;
      tap(game, ...shownCentre(game, from));
      expect([turn, squareName(game.selected)]).toEqual([turn, from]);
      // Its own mark, or the middle of its square where a piece hides everything: seen from low down.
      tap(game, ...shownCentre(game, to));
      if (game.promotion) tapBox(game, promotionTile(0));
      if (game.match.history.length === length) game.input({ type: 'action', action: 'secondary', phase: 'down' });
      else expect(squareName(moveTo(game.match.last!.move))).toBe(to);
      advance(game, 1.2);
    }
    expect(game.match.history.length).toBeGreaterThan(18);
  });

  it('comes back to the base view, and says how to turn until the player knows', () => {
    const game = start();
    const [before, help] = [eye(game), 'Fais glisser la table pour tourner autour du plateau.'];
    expect(overlay(game).texts()).toContain(help);
    drag(game, TABLE, [250, 356]);
    expect(overlay(game).texts()).not.toContain(help);
    game.view.turn({ key: 'base', phase: 'down' });
    advance(game, 0.5);
    expect([eye(game), game.view.moved.value]).toEqual([before, false]);
    const played = start();
    tapMove(played, 'e2e4');
    expect(overlay(played).texts()).not.toContain(help);
  });

  it('says how to turn for a few seconds only, that the 2D view does not use up', () => {
    const help = 'Fais glisser la table pour tourner autour du plateau.';
    const flat = start({ vue: '2d' });
    advance(flat, HELP_TIME + 1);
    flat.view.turn({ key: 'switch', phase: 'down' });
    advance(flat, 1);
    expect(overlay(flat).texts()).toContain(help);
    const game = start();
    expect(overlay(game).texts()).toContain(help);
    advance(game, HELP_TIME);
    expect(overlay(game).texts()).not.toContain(help);
    expect([game.view.moved.value, game.match.history.length]).toEqual([false, 0]);
  });

  it('keeps every coordinate in view, wherever the eye is', () => {
    const game = start();
    for (let i = 0; i < 24; i++) {
      turnBy(game.view, 15, i % 2 ? 24 : -26);
      game.update(STEP);
      const { calls } = overlay(game);
      for (const label of [...'abcdefgh12345678']) {
        const at = calls.flatMap((call) => (call.method === 'text' && call.args[0] === label ? [call.args] : []));
        expect(at).toHaveLength(1);
        const [, x, y, size] = at[0];
        expect(x > 3 && x < meta.view.width - 3 && y > 40 && y < TAKE_BACK_BUTTON.y && size >= 10).toBe(true);
      }
    }
  });
});

describe('from 3D to 2D and back, in the round', () => {
  const change = (game: ChessGame) => game.view.turn({ key: 'switch', phase: 'down' });

  it('falls on the 2D board, whatever the view, for both players', () => {
    for (const camera of ['assis', 'haut']) {
      for (const [side, camp] of [[WHITE, 'blancs'], [BLACK, 'noirs']] as const) {
        const game = start({ mode: 'ordinateur', camp, camera });
        turnBy(game.view, 70, 9);
        change(game);
        advance(game, 0.49);
        const eye = scene(game).camera!;
        advance(game, 0.1);
        expect(game.view.shown.value).toBe('2d');
        const last = scene(game).camera!;
        expect(eye.views[0].view[6]).toBeGreaterThan(0.99);
        const out: MutableVec3 = [0, 0, 0];
        for (let square = 0; square < 64; square++) {
          const corner = squarePosition(square, side);
          for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
            const way = side === WHITE ? 1 : -1;
            project(last, columnX(SIZE, square & 7) + way * (dx - 0.5), 0, rowZ(SIZE, square >> 3) + way * (dz - 0.5), out);
            expect(Math.hypot(out[0] - corner.x - dx * SQUARE, out[1] - corner.y - dz * SQUARE)).toBeLessThan(0.5);
          }
        }
      }
    }
  });

  it('lays each piece down inside its own square, its head away from the player', () => {
    for (const back of [false, true]) {
      const game = start({ mode: 'ordinateur', camp: back ? 'noirs' : 'blancs' });
      game.match.position.board.fill(0);
      const square = squareFrom('d4');
      game.match.position.board[square] = KING;
      const view = seatedView(sceneOf(game));
      view.camera.show('2d', true);
      const r3 = createRecordingRenderer3D(meta.view);
      r3.record({ render3d: (into) => view.draw(into) });
      const cross = r3.shapes('box').filter(({ up }) => Math.abs(up[1]) < 0.1); // its bars stand up on nothing else
      expect(cross.length).toBeGreaterThan(0);
      const { x, y } = squarePosition(square, back ? BLACK : WHITE);
      for (const { position } of cross) {
        const out: MutableVec3 = [0, 0, 0];
        project(r3.camera!, position[0], position[1], position[2], out);
        expect(Math.abs(out[0] - x - SQUARE / 2)).toBeLessThan(6);
        expect(out[1]).toBeGreaterThan(y - 1);
        expect(out[1]).toBeLessThan(y + SQUARE / 2);
      }
    }
  });

  it('leaves the position, the chosen piece, the computer, the numbers of chance and the end as they were', () => {
    const story = (changes: boolean) => {
      const game = start({ mode: 'ordinateur', camp: 'blancs', niveau: 'moyen' }, undefined, 5);
      const flip = () => {
        if (!changes) return;
        const { selected, targets } = game;
        const [fen, status] = [game.match.position.toFen(), game.status.value];
        change(game);
        expect([game.selected, game.targets, game.match.position.toFen(), game.status.value]).toEqual([selected, targets, fen, status]);
      };
      const seen: string[] = [];
      for (const [from, to] of [['e2', 'e4'], ['d2', 'd4'], ['g1', 'f3']]) {
        flip();
        const flat = () => game.view.shown.peek() === '2d';
        const touch = (name: string) => {
          const [x, y] = flat() ? centre(name, WHITE, '2d') : shownCentre(game, name);
          tap(game, x, y);
        };
        if (changes) advance(game, 0.6);
        touch(from);
        flip();
        if (changes) advance(game, 0.6);
        expect(squareName(game.selected)).toBe(from);
        touch(to);
        advance(game, 0.1); // in the middle of the move
        flip();
        advance(game, 1.5);
        seen.push(game.match.position.toFen());
      }
      return seen;
    };
    expect(story(true)).toEqual(story(false));
  });

  it('draws both while it changes, each text once, and the scene alone or the drawing alone at rest', () => {
    const game = start();
    tapSquare(game, 'e2');
    change(game);
    advance(game, 0.45);
    expect(game.view.shown.value).toBe('both');
    const { calls } = overlay(game);
    const opacities = calls.flatMap((call) => (call.method === 'opacity' ? [call.args[0]] : []));
    expect(opacities.some((value) => value > 0 && value < 1)).toBe(true);
    expect(opacities.at(-1)).toBe(1);
    expect(calls.filter((call) => call.method === 'text' && call.args[0] === 'Annuler')).toHaveLength(1);
    expect(scene(game).shapes().length).toBeGreaterThan(100);
    advance(game, 0.2);
    const flat = overlay(game);
    expect(flat.calls.some(({ method }) => method === 'opacity')).toBe(false);
    expect(flat.calls[0].method).toBe('clear');
    change(game);
    advance(game, 0.6);
    expect(overlay(game).calls.some(({ method }) => method === 'clear' || method === 'opacity')).toBe(false);
  });

  it('ends at once under a touch, which counts in the new view', () => {
    const game = start();
    change(game);
    advance(game, 0.2);
    tap(game, ...centre('e2', WHITE, '2d'));
    expect([game.view.shown.value, squareName(game.selected)]).toEqual(['2d', 'e2']);
    change(game);
    advance(game, 0.2);
    tap(game, ...aim(game, 'e4'));
    expect([game.view.shown.value, game.match.history.length]).toEqual(['3d', 1]);
  });

  it('turns nothing in 2D, and gives the board to the next player in both views', () => {
    const game = start({ plateau: 'tourne' });
    change(game);
    advance(game, 0.6);
    turnBy(game.view, 50);
    tap(game, ...centre('e2', WHITE, '2d'));
    tap(game, ...centre('e4', WHITE, '2d'));
    advance(game, 0.4);
    expect([game.bottom, game.view.moved.value]).toEqual([BLACK, false]);
    change(game);
    advance(game, 0.6);
    expect(scene(game).camera!.views[0].view).toEqual(seatedCamera(true).views[0].view);
  });

  it('is there at the next step with reduced motion', () => {
    const game = start();
    scene(game, true);
    overlay(game, true);
    for (const shown of ['2d', '3d']) {
      change(game);
      game.update(STEP);
      expect(game.view.shown.value).toBe(shown);
    }
  });
});
