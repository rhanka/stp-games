// From the finger to the square, through everything between them: the box on the page, the canvas on the whole screen, the matrices that
// the graphics card gets, and the game. A square is touched where it is really drawn.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InputEvent, ViewEvent } from '../core/contract';
import { attachInput } from '../core/input';
import { advance, createTestContext, darkTestTheme } from '../core/testing';
import dames from '../games/dames';
import { heightOf } from '../games/dames/pieces3d';
import type { DamesGame } from '../games/dames/game';
import { centreOf } from '../games/dames/view';
import { cellOf } from '../games/dames/view3d';
import echecs from '../games/echecs';
import type { ChessGame } from '../games/echecs/game';
import { HEIGHTS } from '../games/echecs/pieces3d';
import { squarePosition, SQUARE } from '../games/echecs/layout';
import { kindOf, squareFrom } from '../games/echecs/rules';
import { GLRenderer } from '../gl/renderer';
import { columnX, rowZ } from '../gl3d/board/board';
import { multiply, transformPoint } from '../gl3d/matrix';
import { SceneRenderer } from '../gl3d/renderer';
import type { MutableVec3 } from '../gl3d/types';
import { placeBoard } from './placeBoard';

afterEach(() => vi.unstubAllGlobals());

type Point = [x: number, y: number];
type Game = ChessGame | DamesGame;

/** One game of the two: what to touch, and what that must do. */
interface Board {
  name: string;
  view: { width: number; height: number };
  create(): Game;
  /** A piece, then the square where it goes. */
  touches: readonly [number, number];
  /** Middle of a square on the board, and the height of the head of its piece. */
  place(game: Game, square: number): readonly [number, number, number];
  /** Middle of a square in the 2D view, in logical units. */
  flat(square: number): Point;
  chosen(game: Game): number | null;
  has(game: Game, square: number): boolean;
}

const BOARDS: Board[] = [
  {
    name: 'echecs',
    view: echecs.meta.view,
    create: () => echecs.create(createTestContext({ meta: echecs.meta, options: { vue: '3d', mode: 'duo', plateau: 'fixe' } })) as ChessGame,
    touches: [squareFrom('g1'), squareFrom('f3')],
    place(game, square) {
      const piece = (game as ChessGame).match.position.board[square];
      const size = { columns: 8, rows: 8 };
      return [columnX(size, square & 7), piece ? 0.75 * HEIGHTS[kindOf(piece)] : 0, rowZ(size, square >> 3)];
    },
    flat(square) {
      const { x, y } = squarePosition(square, 1);
      return [x + SQUARE / 2, y + SQUARE / 2];
    },
    chosen: (game) => (game as ChessGame).selected,
    has: (game, square) => (game as ChessGame).match.position.board[square] !== 0,
  },
  {
    name: 'dames',
    view: dames.meta.view,
    create: () => dames.create(createTestContext({ meta: dames.meta, options: { vue: '3d', opponent: 'duo', plateau: 'fixe' } })) as DamesGame,
    touches: [31, 27],
    place(game, square) {
      const cell = cellOf(square);
      const size = { columns: 10, rows: 10 };
      const content = (game as DamesGame).state.board[square];
      return [columnX(size, cell % 10), content ? heightOf(content) : 0, rowZ(size, Math.floor(cell / 10))];
    },
    flat(square) {
      const { x, y } = centreOf(square, false);
      return [x, y];
    },
    chosen: (game) => (game as unknown as { selected: number | null }).selected,
    has: (game, square) => (game as DamesGame).state.board[square] !== 0,
  },
];

/** Phones, on their side as well, and a window: the size of the page, then its stage. */
const PAGES = [
  { page: [360, 640], stage: { left: 12, top: 142, width: 336, height: 486 } },
  { page: [412, 915], stage: { left: 12, top: 142, width: 388, height: 761 } },
  { page: [640, 360], stage: { left: 12, top: 118, width: 616, height: 230 } },
] as const;

/** Draws the game on a canvas of the size of the page, and tells where things are on the page. */
function look({ view }: Board, game: Game, [width, height]: readonly [number, number], box: { x: number; y: number; width: number }) {
  const uniforms = new Map<string, number[]>();
  let viewport: number[] = [];
  let seen: { eye: Float64Array; viewport: number[] } | null = null;
  let flat: number[] = [];
  const gl = new Proxy({}, {
    get: (_, key) => {
      const name = String(key);
      if (/^[A-Z0-9_]+$/.test(name)) return name === 'COLOR_BUFFER_BIT' ? 1 : name === 'DEPTH_BUFFER_BIT' ? 2 : name;
      return (...args: unknown[]) => {
        if (name === 'isContextLost') return false;
        if (name === 'getExtension') return null;
        if (name === 'checkFramebufferStatus') return 'FRAMEBUFFER_COMPLETE';
        if (name === 'getUniformLocation') return args[1];
        if (name === 'viewport') viewport = args as number[];
        if (name === 'uniformMatrix4fv') uniforms.set(args[0] as string, [...(args[2] as Float32Array)]);
        if (name === 'uniform4f' && args[0] === 'view') flat = args.slice(1) as number[];
        if (name === 'drawElementsInstanced' && uniforms.has('projection')) {
          const eye = new Float64Array(16);
          multiply(eye, new Float32Array(uniforms.get('projection')!), new Float32Array(uniforms.get('view')!));
          seen = { eye, viewport };
        }
        return name.startsWith('create') ? {} : true;
      };
    },
  });
  const context2d = new Proxy({}, { get: () => () => ({}), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context2d }) });
  const canvas = Object.assign(new EventTarget(), { width: 0, height: 0, getContext: () => gl });
  const renderer = new GLRenderer(canvas as unknown as HTMLCanvasElement, {
    view, theme: darkTestTheme, reducedMotion: false, scene: SceneRenderer, onLost: () => {}, onRestore: () => {},
  });
  renderer.resize(width, height, 2, box);
  renderer.frame((r) => game.render(r), game.view.shown.peek() === '2d' ? undefined : (r3) => game.render3d(r3));
  const dots = canvas.width / width;
  const out: MutableVec3 = [0, 0, 0];
  return {
    inScene(point: readonly [number, number, number]): Point {
      const { eye, viewport: [left, bottom, wide, high] } = seen!;
      transformPoint(out, eye, ...point);
      return [(left + ((out[0] + 1) / 2) * wide) / dots, (canvas.height - bottom - ((out[1] + 1) / 2) * high) / dots];
    },
    onSheet: ([x, y]: Point): Point => [((x - flat[0]) / flat[2]) * width, ((y - flat[1]) / flat[3]) * height],
  };
}

const ROW = { width: 312, height: 44 };
const COLUMN = { width: 128, height: 200 };

function sit(board: Board, { page: size, stage }: (typeof PAGES)[number]) {
  const game = board.create();
  advance(game, 1);
  const { left, top, scale } = placeBoard(stage, board.view, ROW, COLUMN);
  const box = { x: stage.left + left, y: stage.top + top, width: board.view.width * scale };
  const target = new EventTarget();
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('Element', class {});
  attachInput({
    canvas: Object.assign(target, { setPointerCapture() {} }) as unknown as HTMLCanvasElement,
    box: { getBoundingClientRect: () => ({ left: box.x, top: box.y, width: box.width, height: board.view.height * scale }) } as unknown as Element,
    view: board.view,
    isActive: () => true,
    send: (event: InputEvent) => game.input(event),
    view3d: { isActive: () => true, send: (event: ViewEvent) => game.view.turn(event) },
  });
  const send = (type: string, id: number, [clientX, clientY]: Point) =>
    target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { clientX, clientY, pointerId: id, pointerType: 'touch', button: 0 }));
  return {
    game,
    /** Two fingers on the table, as on a phone. */
    turn(yaw: number, pitch: number) {
      const middle: Point = [box.x + box.width / 2, box.y + box.width];
      const at = (side: number, dx = 0, dy = 0): Point => [middle[0] + side * 30 + dx * scale, middle[1] + dy * scale];
      const [dx, dy] = [-yaw / 0.5, pitch / 0.25];
      send('pointerdown', 1, at(-1));
      send('pointerdown', 2, at(1));
      for (const [id, side] of [[1, -1], [2, 1]] as const) send('pointermove', id, at(side, dx, dy));
      send('pointercancel', 1, at(-1, dx, dy));
      send('pointercancel', 2, at(1, dx, dy));
    },
    tap(at: Point) {
      send('pointerdown', 1, at);
      send('pointerup', 1, at);
      advance(game, 0.05);
    },
    look: () => look(board, game, size, box),
  };
}

const ANGLES = [[0, 0], [35, -14], [90, 6], [155, 20], [215, -20], [320, 12]] as const;
const change = (game: Game) => game.view.turn({ key: 'switch', phase: 'down' });

describe.each(BOARDS.map((board) => [board.name, board] as const))('%s', (_, board) => {
  describe.each(PAGES.map((page) => [page.page.join(' x '), page] as const))('on %s', (_size, page) => {
    it('plays the square under the finger in 3D, from every side, with the board that turns under it', () => {
      for (const [yaw, pitch] of ANGLES) {
        const seat = sit(board, page);
        const { game } = seat;
        seat.turn(yaw, pitch);
        expect(game.view.moved.peek()).toBe(yaw !== 0);
        const [from, to] = board.touches;
        seat.tap(seat.look().inScene(board.place(game, from)));
        expect([yaw, board.chosen(game)]).toEqual([yaw, from]);
        seat.turn(25, 4); // the piece in hand stays chosen
        expect([yaw, board.chosen(game)]).toEqual([yaw, from]);
        seat.tap(seat.look().inScene(board.place(game, to)));
        advance(game, 1.5);
        expect([yaw, board.has(game, to), board.has(game, from)]).toEqual([yaw, true, false]);
      }
    });

    it('plays the square under the finger in 2D, whatever the side of the 3D board before', () => {
      for (const [yaw, pitch] of ANGLES) {
        const seat = sit(board, page);
        const { game } = seat;
        seat.turn(yaw, pitch);
        change(game);
        advance(game, 1);
        expect(game.view.shown.peek()).toBe('2d');
        for (const square of board.touches) seat.tap(seat.look().onSheet(board.flat(square)));
        advance(game, 1.5);
        expect([yaw, ...board.touches.map((square) => board.has(game, square))]).toEqual([yaw, false, true]);
      }
    });

    it('plays the square of the view that comes when it is touched during the change', () => {
      for (const [yaw, pitch] of ANGLES) {
        for (const seconds of [0.05, 0.2, 0.4]) {
          for (const coming of ['2d', '3d'] as const) {
            const wait = (until: number) => {
              const seat = sit(board, page);
              seat.turn(yaw, pitch);
              change(seat.game);
              if (coming === '3d') {
                advance(seat.game, 1);
                change(seat.game);
              }
              advance(seat.game, until);
              return seat;
            };
            // The same round, once the view is there: where the player will see the squares.
            const later = wait(1);
            const seat = wait(seconds);
            const { game } = seat;
            expect([game.view.shown.peek(), later.game.view.shown.peek()]).toEqual(['both', coming]);
            const [from] = board.touches;
            const view = later.look();
            seat.tap(coming === '2d' ? view.onSheet(board.flat(from)) : view.inScene(board.place(game, from)));
            expect([yaw, seconds, coming, board.chosen(game)]).toEqual([yaw, seconds, coming, from]);
          }
        }
      }
    });
  });
});
