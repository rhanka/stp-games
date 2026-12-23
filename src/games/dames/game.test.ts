import { effect } from '@preact/signals';
import { describe, expect, it } from 'vitest';
import { randomInt } from '../../core/random';
import { STEP, advance, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import { type Level, NODES_PER_STEP, Search } from './ai';
import { DamesGame } from './game';
import module from './index';
import { type Move, type State, BLACK, KING, MAN, WHITE, applyMove, createState, initialState, legalMoves, notation, resultOf } from './rules';
import { BACK_BUTTON, CELL, VIEW, centreOf, squareAt } from './view';
import { toCard } from '../../shell/build/card';
import { energyOf } from '../../shell/catalogue/organise';

const context = (options: Record<string, string>, seed = 1) => createTestContext({ seed, meta: module.meta, options: { vue: '2d', ...options } });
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
const cursorOf = (game: DamesGame) => Number(/[Cc]ase (\d+)/.exec(game.status.value)?.[1]) - 1;

/** Collects every status shown, even for a single frame. */
function recordStatus(game: DamesGame): Set<string> {
  const shown = new Set<string>();
  effect(() => { shown.add(game.status.value); });
  return shown;
}

/** One line at 360 px wide. */
const tooLong = (shown: Set<string>) => [...shown].filter((text) => text.length === 0 || text.length > 38);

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
    const shown = recordStatus(game);
    let moves = 0;
    while (!game.outcome.value && moves < 1000) {
      const legal = legalMoves(game.state);
      const before = game.state;
      const move = legal[randomInt(ctx.random, legal.length)];
      tapSquare(game, randomInt(ctx.random, 50)); // often a mistake, which has its own message
      press(game, 'secondary');
      playByTouch(game, move);
      expect(game.state).toEqual(applyMove(before, move));
      moves++;
      if (resultOf(game.state)) {
        expect(game.outcome.value).toBeNull(); // the last position stays visible for a moment
        advance(game, 1);
      }
    }
    expect(tooLong(shown)).toEqual([]);
    expect(game.outcome.value).not.toBeNull();
    expect(['finished', 'draw']).toContain(game.outcome.value!.result);
    expect(game.outcome.value!.message).not.toBe('');
  });

  it('guides a capture square by square and allows going back', () => {
    const state = createState(board([32, MAN], [28, -MAN], [19, -MAN], [40, MAN], [1, -MAN]), WHITE);
    const game = new DamesGame(context(DUO), state);
    expect(game.status.value).toBe('Aux blancs : prends 2 pièces.');
    expect(game.sources()).toEqual([31]);

    tapSquare(game, 39);
    expect(game.status.value).toContain('Joue une pièce encadrée.');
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

  it('counts a tap that drifts, and a slide that ends on a marked square', () => {
    const slide = (game: DamesGame, from: { x: number; y: number }, to: { x: number; y: number }) => {
      game.input({ type: 'pointer', phase: 'down', ...from });
      game.input({ type: 'pointer', phase: 'move', ...to });
      game.input({ type: 'pointer', phase: 'up', ...to });
      game.input({ type: 'swipe', direction: 'right' }); // the core reports it after the release
      advance(game, 0.5);
    };
    const target = centreOf(27, false);
    const drifted = new DamesGame(context(DUO));
    tapSquare(drifted, 31);
    slide(drifted, { x: target.x - 6, y: target.y }, { x: target.x + 7, y: target.y });
    expect(drifted.state.board[27]).toBe(MAN);
    expect(drifted.state.turn).toBe(BLACK);

    const corrected = new DamesGame(context(DUO));
    tapSquare(corrected, 31);
    slide(corrected, centreOf(22, false), centreOf(21, false)); // neither square is marked
    expect(corrected.state.turn).toBe(WHITE);
    slide(corrected, centreOf(22, false), target);
    expect(corrected.state.board[27]).toBe(MAN);
  });

  it('does nothing for a hovering mouse or a swipe alone', () => {
    const game = new DamesGame(context(DUO));
    tapSquare(game, 31);
    const targets = game.targets();
    game.input({ type: 'pointer', phase: 'move', ...centreOf(31, false) });
    game.input({ type: 'pointer', phase: 'move', ...centreOf(27, false) });
    game.input({ type: 'swipe', direction: 'up' });
    advance(game, 0.5);
    expect(game.targets()).toEqual(targets);
    expect(game.state.turn).toBe(WHITE);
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

describe('touch where nothing can be done', () => {
  const draw = (game: DamesGame, reducedMotion = false) => {
    const r = createRecordingRenderer({ ...VIEW, reducedMotion });
    game.render(r);
    return r;
  };
  const down = (game: DamesGame, square: number) => game.input({ type: 'pointer', phase: 'down', ...game.centre(square) });

  it.each([
    ['an empty square', {}, 22, 'Joue une de tes pièces blanches.'],
    ['a piece of the computer', {}, 17, 'Joue une de tes pièces blanches.'],
    ['a blocked piece', {}, 42, 'Cette pièce est bloquée.'],
    ['an empty square, two players', DUO, 22, 'Joue une pièce blanche.'],
  ])('answers on press: %s', (_, options, square, status) => {
    const game = new DamesGame(context(options));
    expect(draw(game).texts()).not.toContain('?');
    down(game, square);
    expect(game.status.value).toBe(status);
    expect(draw(game).texts()).toContain('?'); // not only a colour
    game.input({ type: 'pointer', phase: 'up', ...game.centre(square) });
    advance(game, 5);
    expect(game.status.value).toBe(status);
    expect(draw(game).texts()).toContain('?'); // as long as the sentence
    expect([game.targets(), game.state.turn, game.outcome.value]).toEqual([[], WHITE, null]);
    tapSquare(game, 31);
    expect(game.status.value).toBe('Choisis la case.');
    expect(draw(game).texts()).not.toContain('?');
  });

  it('answers when a blocked piece is dragged', () => {
    const game = new DamesGame(context({}));
    down(game, 42);
    game.input({ type: 'pointer', phase: 'move', ...game.centre(22) });
    game.input({ type: 'pointer', phase: 'up', ...game.centre(22) });
    expect(game.status.value).toBe('Cette pièce est bloquée.');
    expect(draw(game).texts()).toContain('?');
  });

  it('points to the framed pieces when a capture is due', () => {
    const game = new DamesGame(context(DUO), createState(board([32, MAN], [28, -MAN], [1, -MAN]), WHITE));
    tapSquare(game, 0);
    expect(game.status.value).toBe('Joue une pièce encadrée.');
  });

  it('marks a forbidden square, answers to the keyboard, and stays still with reduced motion', () => {
    const game = new DamesGame(context({}));
    tapSquare(game, 31);
    tapSquare(game, 22);
    expect(game.status.value).toBe('Cette case n’est pas permise.');
    expect(draw(game).texts()).toContain('?');
    const [moving, still] = [draw(game).calls, draw(game, true).calls];
    advance(game, 0.5);
    expect(draw(game).calls).not.toEqual(moving);
    expect(draw(game, true).calls).toEqual(still);

    const keyboard = new DamesGame(context({}));
    for (const action of ['up', 'up', 'primary'] as const) press(keyboard, action); // from square 33 to square 23
    expect(keyboard.status.value).toBe('Joue une de tes pièces blanches.');
    press(keyboard, 'left');
    expect(keyboard.status.value).toBe('Case 22 : vide.');
    expect(draw(keyboard).texts()).not.toContain('?');
  });
});

describe('end of a round', () => {
  // White takes the last black man, in one jump.
  const last = () => createState(board([32, MAN], [28, -MAN]), WHITE);

  it.each([
    [DUO, 'finished', 'Les blancs gagnent.', 'Les blancs gagnent : les noirs n’ont plus de pièce.'],
    [{}, 'won', 'Tu gagnes.', 'Tu gagnes : l’ordinateur n’a plus de pièce.'],
    [{ side: 'noirs' }, 'lost', 'L’ordinateur gagne.', 'L’ordinateur gagne : tu n’as plus de pièce.'],
  ])('sets the outcome after the slide, the capture and a pause: %o', (options, result, status, message) => {
    const game = new DamesGame(context(options), last());
    if (game.ready()) {
      tapSquare(game, 31);
      tapSquare(game, 22);
    }
    while (!resultOf(game.state)) {
      expect(game.outcome.value).toBeNull();
      game.update(STEP);
    }
    expect(game.status.value).toBe(status);
    advance(game, 0.7);
    expect(game.outcome.value).toBeNull();
    advance(game, 0.2);
    expect(game.outcome.value).toEqual({ result, message });
  });

  it('says why the round is drawn, the status staying short', () => {
    const game = new DamesGame(context(DUO), { ...createState(board([48, KING], [47, KING], [46, KING], [5, -KING], [4, -KING]), WHITE), kingRun: 50 });
    expect(game.status.value).toBe('Partie nulle.');
    advance(game, 1);
    expect(game.outcome.value).toEqual({ result: 'draw', message: 'Partie nulle : 25 coups chacun sans prise ni pion avancé.' });
  });
});

describe('against the computer', () => {
  it('asks for a level and a colour only against the computer', () => {
    const [opponent, level, side] = module.meta.options!;
    expect(opponent.choices.map((choice) => choice.value)).toEqual(['ordinateur', 'duo']);
    expect(level.choices.map((choice) => choice.label)).toEqual(['Facile', 'Moyen', 'Difficile']);
    for (const option of [level, side]) expect(option.when).toEqual({ option: 'opponent', value: 'ordinateur' });
  });

  it.each(['blancs', 'noirs'])('plays a full round with the keyboard only (%s)', (side) => {
    const ctx = context({ level: 'facile', side }, 11);
    const game = module.create(ctx) as DamesGame;
    const shown = recordStatus(game);
    const flipped = side === 'noirs';
    untilReady(game);
    press(game, 'primary'); // shows the cursor
    for (let turns = 0; !game.outcome.value && turns < 1000; turns++) {
      const legal = legalMoves(game.state);
      const move = legal[randomInt(ctx.random, legal.length)];
      for (const square of [move.from, ...move.path]) {
        press(game, 'left'); // any arrow makes the status name the square
        moveCursor(game, cursorOf(game), square, flipped);
        expect(cursorOf(game)).toBe(square);
        press(game, 'primary');
        if (square !== move.from || game.targets().length === 0) untilReady(game);
      }
    }
    expect(['won', 'lost', 'draw']).toContain(game.outcome.value?.result);
    expect(tooLong(shown)).toEqual([]);
    expect([...shown].some((text) => /^Ordinateur : \d+×\d+\. /.test(text))).toBe(true);
  });

  it.each(['facile', 'moyen', 'difficile'])('starts within 300 ms and says what it played (%s)', (level) => {
    const game = module.create(context({ level })) as DamesGame;
    const [move] = legalMoves(game.state);
    tapSquare(game, move.from);
    tapSquare(game, move.path[0]);
    while (game.state.turn === WHITE) game.update(STEP);
    const draw = () => {
      const r = createRecordingRenderer(VIEW);
      game.render(r);
      return JSON.stringify(r.calls);
    };
    const still = draw();
    let steps = 0;
    while (draw() === still) {
      game.update(STEP);
      steps++;
    }
    expect(steps * STEP).toBeLessThan(0.3);
    untilReady(game);
    expect(game.status.value).toMatch(/^Ordinateur : \d+-\d+\. À toi de jouer\.$/);
  });

  it('spreads the longest search over many steps', () => {
    const search = new Search(initialState(), 'difficile', createTestContext().random);
    let steps = 1;
    while (!search.run(NODES_PER_STEP)) steps++;
    expect(steps).toBeGreaterThan(10);
  });

  it('ignores the player while it thinks', () => {
    const game = module.create(context({ level: 'difficile', side: 'noirs' })) as DamesGame;
    expect(game.status.value).toContain('réfléchit');
    tapSquare(game, 31);
    press(game, 'primary');
    expect(game.targets()).toEqual([]);
    untilReady(game);
    expect(game.state.turn).toBe(BLACK);
  });

  type Player = (state: State, random: () => number) => Move;

  const computer = (level: Level): Player => (state, random) => {
    const search = new Search(state, level, random);
    while (!search.run(NODES_PER_STEP));
    return search.choice;
  };
  const choose = (state: State, level: Level, seed = 1) => computer(level)(state, createTestContext({ seed }).random);

  it('gives one man to take two', () => {
    // After 28-23, whichever man takes, 32 or 34 takes two in return.
    const state = createState(board(
      [28, MAN], [32, MAN], [34, MAN], [37, MAN], [40, MAN], [18, -MAN], [19, -MAN], [1, -MAN], [2, -MAN], [6, -MAN],
    ), WHITE);
    for (const seed of [1, 2, 3]) expect(notation(choose(state, 'difficile', seed))).toBe('28-23');
  });

  it('gives the same choice for the same seed', () => {
    expect(choose(initialState(), 'facile', 4)).toEqual(choose(initialState(), 'facile', 4));
    expect(choose(initialState(), 'difficile', 4)).toEqual(choose(initialState(), 'difficile', 4));
  });

  /** A beginner who only checks that the move does not offer a piece at once, and otherwise plays at random. */
  const beginner: Player = (state, random) => {
    const moves = legalMoves(state);
    const risks = moves.map((move) => legalMoves(applyMove(state, move))[0]?.captured.length ?? 0);
    const safe = moves.filter((_, i) => risks[i] === Math.min(...risks));
    return safe[randomInt(random, safe.length)];
  };

  it.each([
    ['moyen beats facile', computer('moyen'), computer('facile')],
    ['difficile beats moyen', computer('difficile'), computer('moyen')],
    ['a careful beginner beats facile', beginner, computer('facile')],
  ])('%s in a series of 12 games', (_, first, second) => {
    let wins = 0;
    for (let round = 0; round < 12; round++) {
      const { random } = createTestContext({ seed: round + 1 });
      const colour = round % 2 === 0 ? WHITE : BLACK;
      let state = initialState();
      let result = resultOf(state);
      while (!result) {
        state = applyMove(state, (state.turn === colour ? first : second)(state, random));
        result = resultOf(state);
      }
      if (result.winner === colour) wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(8);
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
    expect(idle.texts()).toEqual(expect.arrayContaining(['Annuler', 'Prises : 17', '50']));
    expect(idle.texts().join()).not.toMatch(/Blancs|Noirs/); // the page shows the players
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
        const left = options?.align === 'left' ? x : options?.align === 'right' ? x - width : x - width / 2;
        expect(left >= 0 && left + width <= VIEW.width).toBe(true);
      }
    }
    // The text at the bottom must not reach the button.
    expect(30 + r.measureText('Prises : 20', 14)).toBeLessThan(BACK_BUTTON.x);
  });
});

it('is calm for the time limits', () => {
  expect(energyOf(toCard(module).meta)).toBe('calm');
});

it('tells the shell who plays, and which one is the computer', () => {
  const duo = new DamesGame(context(DUO));
  expect([duo.turn.value, duo.robot]).toEqual([0, undefined]);
  playByTouch(duo, legalMoves(duo.state)[0]);
  untilReady(duo);
  expect(duo.turn.value).toBe(1);
  expect([new DamesGame(context({})).robot, new DamesGame(context({ side: 'noirs' })).robot]).toEqual([1, 0]);
});

describe('a finger that was down before the turn has changed', () => {
  it.each(['2d', '3d'])('chooses nothing for the other player, until it is down again: %s', (vue) => {
    // An empty square, then a piece of the other side.
    for (const square of [22, 16]) {
      const game = new DamesGame(context({ ...DUO, vue }));
      if (vue === '3d') advance(game, 1);
      tapSquare(game, 31);
      tapSquare(game, 27);
      advance(game, 0.1); // the piece still moves
      expect(game.state.turn).toBe(WHITE);
      const at = game.centre(square);
      // In 3D, a touch that may turn the view answers when it is lifted.
      game.input({ type: 'pointer', phase: 'down', ...at });
      if (vue === '2d') expect(game.state.turn).toBe(WHITE);
      if (game.state.turn === BLACK) continue; // this touch has ended the move itself: it is one of the other player
      untilReady(game);
      expect(game.state.turn).toBe(BLACK);
      const { value } = game.status;
      game.input({ type: 'pointer', phase: 'up', ...at });
      expect([game.status.value, game.targets()]).toEqual([value, []]);
      tapSquare(game, 16);
      expect(game.targets().length).toBeGreaterThan(0);
    }
  });
});
