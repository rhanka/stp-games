import { describe, expect, it } from 'vitest';
import { randomInt } from '../../core/random';
import { STEP, advance, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import { LEVELS, NODES_PER_STEP, Search } from './ai';
import { DamesGame } from './game';
import module from './index';
import { type Move, type Side, BLACK, KING, MAN, WHITE, applyMove, createState, initialState, legalMoves, notation, resultOf } from './rules';
import { BACK_BUTTON, CELL, VIEW, centreOf, squareAt } from './view';

const context = (options: Record<string, string>, seed = 1) => createTestContext({ seed, meta: module.meta, options });
const DUO = { opponent: 'duo' };

/** Cells given as [square 1 to 50, content]. */
function board(...cells: [number, number][]): number[] {
  const result = Array<number>(50).fill(0);
  for (const [square, content] of cells) result[square - 1] = content;
  return result;
}

const tapSquare = (game: DamesGame, square: number) => {
  const { x, y } = game.centre(square);
  tap(game, x, y);
};

function untilReady(game: DamesGame): void {
  for (let i = 0; i < 60 * 20 && !game.ready() && !game.outcome.value; i++) game.update(STEP);
}

function playByTouch(game: DamesGame, move: Move): void {
  tapSquare(game, move.from);
  for (const square of move.path) {
    tapSquare(game, square);
    advance(game, 0.7);
  }
}

function moveCursor(game: DamesGame, from: number, to: number, flipped: boolean): void {
  const rows = Math.floor(to / 5) - Math.floor(from / 5);
  const columns = (to % 5) - (from % 5);
  for (let i = 0; i < Math.abs(rows); i++) press(game, rows > 0 !== flipped ? 'down' : 'up');
  for (let i = 0; i < Math.abs(columns); i++) press(game, columns > 0 !== flipped ? 'right' : 'left');
}

/** The status is the only cursor feedback a screen reader gets, so the test reads it too. */
const cursorOf = (game: DamesGame) => Number(/Case (\d+)/.exec(game.status.value)?.[1]) - 1;

describe('layout', () => {
  it('finds each square at its centre, in both orientations', () => {
    for (const flipped of [false, true]) {
      for (let square = 0; square < 50; square++) {
        const { x, y } = centreOf(square, flipped);
        expect(squareAt(x, y, flipped)).toBe(square);
      }
    }
    expect(squareAt(VIEW.width / 2, 10, false)).toBeNull();
  });

  it('gives touch targets of at least 44 CSS px at 360 px wide', () => {
    const scale = 328 / VIEW.width;
    expect(CELL * Math.SQRT2 * scale).toBeGreaterThanOrEqual(44); // side of the diamond around a dark square
    expect(Math.min(BACK_BUTTON.width, BACK_BUTTON.height) * scale).toBeGreaterThanOrEqual(44);
    const { x, y } = centreOf(27, false);
    for (const [dx, dy] of [[CELL * 0.95, 0], [0, CELL * 0.95], [-CELL * 0.95, 0], [0, -CELL * 0.95]]) {
      expect(squareAt(x + dx, y + dy, false)).toBe(27);
    }
  });
});

describe('two players', () => {
  it('plays a full round by touch', () => {
    const ctx = context(DUO, 5);
    const game = module.create(ctx) as DamesGame;
    let moves = 0;
    while (!game.outcome.value && moves < 1000) {
      const legal = legalMoves(game.state);
      const before = game.state;
      const move = legal[randomInt(ctx.random, legal.length)];
      playByTouch(game, move);
      expect(game.state).toEqual(applyMove(before, move));
      moves++;
      if (resultOf(game.state)) advance(game, 2);
    }
    expect(game.outcome.value).not.toBeNull();
    expect(['finished', 'draw']).toContain(game.outcome.value!.result);
    expect(game.outcome.value!.message).not.toBe('');
  });

  it('guides a capture square by square and allows going back', () => {
    const state = createState(board([32, MAN], [28, -MAN], [19, -MAN], [40, MAN], [1, -MAN]), WHITE);
    const game = new DamesGame(context(DUO), state);
    expect(game.status.value).toBe('Aux blancs de jouer. Prise obligatoire : 2 pièces.');
    expect(game.sources()).toEqual([31]);

    tapSquare(game, 39);
    expect(game.status.value).toContain('Jouez une pièce encadrée.');
    tapSquare(game, 31);
    expect(game.targets()).toEqual([{ square: 22, victim: 27 }]);
    expect(game.status.value).toContain('Prise 1 sur 2');
    tapSquare(game, 22);
    advance(game, 0.5);
    expect(game.targets()).toEqual([{ square: 13, victim: 18 }]);
    expect(game.status.value).toContain('Prise 2 sur 2');
    expect(game.state).toBe(state); // nothing is removed before the end

    tap(game, BACK_BUTTON.x + 20, BACK_BUTTON.y + 20);
    expect(game.targets()).toEqual([{ square: 22, victim: 27 }]);
    press(game, 'secondary');
    expect(game.targets()).toEqual([]);

    playByTouch(game, legalMoves(state)[0]);
    expect(game.state.board[13]).toBe(MAN);
    expect(game.state.board[27]).toBe(0);
    expect(game.state.board[18]).toBe(0);
    expect(game.state.turn).toBe(BLACK);
  });

  it('accepts a drag and ignores a drop on a forbidden square', () => {
    const game = new DamesGame(context(DUO));
    const drag = (from: number, to: number) => {
      const a = game.centre(from);
      const b = game.centre(to);
      game.input({ type: 'pointer', phase: 'down', ...a });
      game.input({ type: 'pointer', phase: 'move', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      game.render(createRecordingRenderer(VIEW));
      game.input({ type: 'pointer', phase: 'move', ...b });
      game.input({ type: 'pointer', phase: 'up', ...b });
      advance(game, 0.1);
    };
    drag(31, 17);
    expect(game.state.turn).toBe(WHITE);
    drag(31, 27);
    expect(game.state.board[27]).toBe(MAN);
    expect(game.state.turn).toBe(BLACK);
  });

  it('selects and deselects with a tap, and ignores a cancelled gesture', () => {
    const game = new DamesGame(context(DUO));
    tapSquare(game, 31);
    expect(game.targets()).toHaveLength(2);
    tapSquare(game, 32);
    expect(game.targets().map((target) => target.square)).toEqual([27, 28]);
    tapSquare(game, 32);
    expect(game.targets()).toEqual([]);
    game.input({ type: 'pointer', phase: 'down', ...game.centre(31) });
    game.input({ type: 'pointer', phase: 'cancel', x: 0, y: 0 });
    game.input({ type: 'pointer', phase: 'up', ...game.centre(27) });
    advance(game, 0.5);
    expect(game.state.turn).toBe(WHITE);
  });
});

describe('against the computer', () => {
  it.each(['blancs', 'noirs'])('plays a full round with the keyboard only (%s)', (side) => {
    const ctx = context({ opponent: 'facile', side }, 11);
    const game = module.create(ctx) as DamesGame;
    const flipped = side === 'noirs';
    untilReady(game);
    press(game, 'primary'); // shows the cursor
    for (let turns = 0; !game.outcome.value && turns < 1000; turns++) {
      const legal = legalMoves(game.state);
      const move = legal[randomInt(ctx.random, legal.length)];
      for (const square of [move.from, ...move.path]) {
        moveCursor(game, cursorOf(game), square, flipped);
        expect(cursorOf(game)).toBe(square);
        press(game, 'primary');
        if (square !== move.from || game.targets().length === 0) untilReady(game);
      }
    }
    expect(['won', 'lost', 'draw']).toContain(game.outcome.value?.result);
  });

  it('starts within 300 ms and says what it played', () => {
    const game = module.create(context({ opponent: 'confirme' })) as DamesGame;
    playByTouch(game, legalMoves(game.state)[0]);
    untilReady(game);
    expect(game.state.turn).toBe(WHITE);
    expect(game.status.value).toMatch(/^L’ordinateur a joué \d+-\d+\. À vous de jouer\.$/);
    for (const { maxNodes } of Object.values(LEVELS)) expect((maxNodes / NODES_PER_STEP) * STEP).toBeLessThan(0.3);
  });

  it('ignores the player while it thinks', () => {
    const game = module.create(context({ opponent: 'confirme', side: 'noirs' })) as DamesGame;
    expect(game.status.value).toContain('réfléchit');
    tapSquare(game, 31);
    press(game, 'primary');
    expect(game.targets()).toEqual([]);
    untilReady(game);
    expect(game.state.turn).toBe(BLACK);
  });

  const choose = (state: ReturnType<typeof createState>, level: 'facile' | 'confirme', seed = 1) => {
    const search = new Search(state, level, createTestContext({ seed }).random);
    while (!search.run(NODES_PER_STEP));
    return search.choice;
  };

  it('gives one man to take two', () => {
    // After 28-23, whichever man takes, 32 or 34 takes two in return.
    const state = createState(board(
      [28, MAN], [32, MAN], [34, MAN], [37, MAN], [40, MAN], [18, -MAN], [19, -MAN], [1, -MAN], [2, -MAN], [6, -MAN],
    ), WHITE);
    for (const seed of [1, 2, 3]) expect(notation(choose(state, 'confirme', seed))).toBe('28-23');
  });

  it('gives the same choice for the same seed', () => {
    expect(choose(initialState(), 'facile', 4)).toEqual(choose(initialState(), 'facile', 4));
    expect(choose(initialState(), 'confirme', 4)).toEqual(choose(initialState(), 'confirme', 4));
  });

  it('is stronger at the higher level', () => {
    let points = 0;
    for (let round = 0; round < 4; round++) {
      const strong: Side = round % 2 === 0 ? WHITE : BLACK;
      let state = initialState();
      let result = resultOf(state);
      for (let ply = 0; !result; ply++) {
        state = applyMove(state, choose(state, state.turn === strong ? 'confirme' : 'facile', round * 1000 + ply));
        result = resultOf(state);
      }
      points += result.winner === null ? 0.5 : result.winner === strong ? 1 : 0;
    }
    expect(points).toBeGreaterThanOrEqual(3);
  }, 60_000);
});

describe('render', () => {
  it('draws the board, the pieces and the markers without changing the state', () => {
    const state = createState(board([32, MAN], [28, -MAN], [19, -MAN], [40, KING], [1, -KING]), WHITE);
    const game = new DamesGame(context(DUO), state);
    const draw = (reducedMotion = false) => {
      const r = createRecordingRenderer({ ...module.meta.view, reducedMotion });
      const status = game.status.value;
      game.render(r);
      expect(game.status.value).toBe(status);
      expect(game.state).toBe(state);
      return r;
    };
    const idle = draw();
    expect(idle.calls[0].method).toBe('clear');
    expect(idle.texts()).toEqual(expect.arrayContaining(['Blancs', 'Noirs', 'Revenir', 'Prises : 17', '50']));
    press(game, 'primary');
    tapSquare(game, 31);
    expect(draw().calls.length).toBeGreaterThan(100);
    tapSquare(game, 22);
    game.update(STEP);
    expect(draw().calls).not.toEqual(draw(true).calls);
    advance(game, 0.5);
    draw();
  });

  it('stays inside the view', () => {
    const r = createRecordingRenderer(VIEW);
    module.create(context({ side: 'noirs' })).render(r);
    for (const call of r.calls) {
      if (call.method === 'circle') {
        const [x, y, radius] = call.args;
        expect(x - radius >= 0 && x + radius <= VIEW.width && y - radius >= 0 && y + radius <= VIEW.height).toBe(true);
      } else if (call.method === 'rect') {
        const [x, y, width, height] = call.args;
        expect(x >= 0 && y >= 0 && x + width <= VIEW.width && y + height <= VIEW.height).toBe(true);
      } else if (call.method === 'text') {
        const [value, x, , size, , options] = call.args;
        const width = r.measureText(value, size, options);
        expect(options?.align === 'right' ? x - width >= 0 : x + width <= VIEW.width).toBe(true);
      }
    }
    // The name of the player at the bottom must not reach the button.
    expect(52 + r.measureText('Vous (blancs)', 15, { weight: 'bold' })).toBeLessThan(BACK_BUTTON.x);
  });
});
