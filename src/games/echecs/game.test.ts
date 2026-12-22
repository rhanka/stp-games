import { describe, expect, it } from 'vitest';
import { advance, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import { createRandom, randomInt } from '../../core/random';
import { ChessGame, MAX_THINKING_STEPS } from './game';
import module from './index';
import { SQUARE, TAKE_BACK_BUTTON, promotionTile, squareAt, squarePosition, type Box } from './layout';
import { BLACK, KNIGHT, WHITE, moveFrom, moveTo, squareFrom, squareName, type Side } from './rules';

const { meta } = module;
const start = (options: Record<string, string> = {}, fen?: string, seed = 1) =>
  new ChessGame(createTestContext({ seed, meta, options }), fen);

const centre = (name: string, bottom: Side = WHITE) => {
  const { x, y } = squarePosition(squareFrom(name), bottom);
  return [x + SQUARE / 2, y + SQUARE / 2] as const;
};
const tapSquare = (game: ChessGame, name: string) => tap(game, ...centre(name, game.bottom));
const tapMove = (game: ChessGame, move: string) => {
  tapSquare(game, move.slice(0, 2));
  tapSquare(game, move.slice(2));
  advance(game, 0.25);
};
const tapBox = (game: ChessGame, box: Box) => tap(game, box.x + box.width / 2, box.y + box.height / 2);
const pieceAt = (game: ChessGame, name: string) => game.match.position.board[squareFrom(name)];

describe('full rounds', () => {
  it('plays a two-player round by touch until the outcome', () => {
    const game = module.create(createTestContext({ meta, options: { mode: 'duo' } }));
    for (const move of ['f2f3', 'e7e5', 'g2g4', 'd8h4']) {
      expect(game.outcome.value).toBeNull();
      tap(game, ...centre(move.slice(0, 2)));
      tap(game, ...centre(move.slice(2)));
      advance(game, 0.25);
    }
    expect(game.status.value).toContain('Échec et mat');
    expect(game.outcome.value).toBeNull(); // the final position stays visible for a moment
    advance(game, 2);
    expect(game.outcome.value).toEqual({ result: 'finished', message: 'Échec et mat : les Noirs gagnent la partie.' });
    game.dispose();
  });

  it('plays a two-player round with the keyboard only', () => {
    const game = start({ mode: 'duo' });
    press(game, 'up'); // shows the cursor
    const go = (name: string) => {
      const target = squareFrom(name);
      for (let guard = 0; game.focus!.square !== target && guard < 20; guard++) {
        const from = game.focus!.square;
        if (from >> 3 !== target >> 3) press(game, from > target ? 'up' : 'down');
        else press(game, from > target ? 'left' : 'right');
      }
      expect(squareName(game.focus!.square)).toBe(name);
      press(game, 'primary');
    };
    for (const move of ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7']) {
      go(move.slice(0, 2));
      go(move.slice(2));
      advance(game, 0.25);
    }
    advance(game, 2);
    expect(game.outcome.value?.message).toBe('Échec et mat : les Blancs gagnent la partie.');
  });

  it('loses against the computer when moving at random', () => {
    const game = start({ niveau: 'difficile', camp: 'noirs' });
    const random = createRandom(4);
    for (let turn = 0; turn < 150 && !game.outcome.value; turn++) {
      const steps = advance(game, 0.3);
      expect(steps).toBeGreaterThan(0);
      if (game.match.ending) {
        advance(game, 2);
        break;
      }
      expect(game.match.turn).toBe(BLACK); // answered within 300 ms
      const move = game.match.legal[randomInt(random, game.match.legal.length)];
      tapSquare(game, squareName(moveFrom(move)));
      tapSquare(game, squareName(moveTo(move)));
      if (game.promotion) tapBox(game, promotionTile(0));
    }
    expect(game.outcome.value).toEqual({ result: 'lost', message: 'Échec et mat : l’ordinateur gagne cette partie.' });
  });

  it('wins against the computer', () => {
    const game = start({}, '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1');
    tapMove(game, 'a1a8');
    advance(game, 2);
    expect(game.outcome.value?.result).toBe('won');
  });

  it('reports a draw', () => {
    const game = start({ mode: 'duo' }, '7k/8/6K1/8/8/8/8/5Q2 w - - 0 1');
    tapMove(game, 'f1f7');
    advance(game, 2);
    expect(game.outcome.value?.result).toBe('draw');
    expect(game.outcome.value?.message).toContain('Pat');
  });
});

describe('touch', () => {
  it('drags a piece and puts it back when released elsewhere', () => {
    const game = start({ mode: 'duo' });
    const [x, y] = centre('g1');
    const [toX, toY] = centre('f3');
    const drag = (endX: number, endY: number) => {
      game.input({ type: 'pointer', phase: 'down', x, y });
      game.input({ type: 'pointer', phase: 'move', x: (x + endX) / 2, y: (y + endY) / 2 });
      game.input({ type: 'pointer', phase: 'move', x: endX, y: endY });
      expect(game.drag).not.toBeNull();
      game.input({ type: 'pointer', phase: 'up', x: endX, y: endY });
      expect(game.drag).toBeNull();
    };
    drag(...centre('g5'));
    expect(pieceAt(game, 'g1')).toBe(KNIGHT);
    drag(toX, toY);
    expect(pieceAt(game, 'f3')).toBe(KNIGHT);
  });

  it('selects, changes and clears the selection', () => {
    const game = start({ mode: 'duo' });
    tapSquare(game, 'g1');
    expect(game.status.value).toBe('Cavalier en g1 : 2 cases possibles.');
    expect(game.targets).toHaveLength(2);
    tapSquare(game, 'b1');
    expect(squareName(game.selected)).toBe('b1');
    tapSquare(game, 'b1');
    expect(game.selected).toBe(-1);
    tapSquare(game, 'b1');
    tapSquare(game, 'e5');
    expect(game.selected).toBe(-1);
    tapSquare(game, 'e7'); // not White's piece
    expect(game.selected).toBe(-1);
  });

  it('widens the useful squares to 44 units', () => {
    const only = (name: string) => (square: number) => square === squareFrom(name);
    const [x, y] = centre('e4');
    for (const [dx, dy] of [[21.9, 0], [-21.9, 0], [0, 21.9], [0, -21.9]]) {
      expect(squareName(squareAt(x + dx, y + dy, WHITE, only('e4')))).toBe('e4');
    }
    expect(squareName(squareAt(x + 21.9, y, WHITE, () => true))).toBe('f4');
    expect(squareAt(-10, -10, WHITE, () => true)).toBe(-1);
    const boxes = [TAKE_BACK_BUTTON, ...[0, 1, 2, 3].map(promotionTile)];
    for (const box of boxes) expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    for (const box of boxes) expect(box.x + box.width).toBeLessThanOrEqual(meta.view.width);
  });

  it('ignores the player while the computer thinks', () => {
    const game = start();
    tapSquare(game, 'e2');
    tapSquare(game, 'e4');
    tapSquare(game, 'd2');
    expect(game.selected).toBe(-1);
    expect(game.match.history).toHaveLength(1);
    advance(game, MAX_THINKING_STEPS / 60);
    expect(game.match.history).toHaveLength(2);
    expect(game.status.value).toMatch(/^Ordinateur : .+ À toi de jouer\.$/);
  });
});

describe('promotion', () => {
  const fen = '8/P6k/8/8/8/8/8/K7 w - - 0 1';

  it('asks for the piece by touch, and can be cancelled', () => {
    const game = start({ mode: 'duo' }, fen);
    tapMove(game, 'a7a8');
    expect(game.promotion).not.toBeNull();
    tap(game, 160, 60);
    expect([game.promotion, game.match.history.length]).toEqual([null, 0]);
    tapMove(game, 'a7a8');
    tapBox(game, promotionTile(3));
    expect(pieceAt(game, 'a8')).toBe(KNIGHT);
  });

  it('asks for the piece with the keyboard', () => {
    const game = start({ mode: 'duo' }, fen);
    tapMove(game, 'a7a8');
    press(game, 'left'); // shows the cursor
    press(game, 'left');
    expect(game.status.value).toBe('Promotion : Cavalier.');
    press(game, 'primary');
    expect(pieceAt(game, 'a8')).toBe(KNIGHT);
  });
});

describe('options', () => {
  it('takes back the last move of the player and the answer', () => {
    const game = start();
    expect(game.canTakeBack).toBe(false);
    tapMove(game, 'e2e4');
    advance(game, 1);
    expect(game.match.history).toHaveLength(2);
    tapBox(game, TAKE_BACK_BUTTON);
    expect(game.match.history).toHaveLength(0);
    tapMove(game, 'd2d4'); // taken back before the answer, from the keyboard
    press(game, 'down');
    for (let i = 0; i < 8; i++) press(game, 'down');
    press(game, 'primary');
    expect(game.match.history).toHaveLength(0);
    advance(game, 1);
    expect(game.match.history).toHaveLength(0);
  });

  it('keeps the first move of the computer when the player has Black', () => {
    const game = start({ camp: 'noirs' });
    advance(game, 1);
    expect([game.match.history.length, game.bottom, game.canTakeBack]).toEqual([1, BLACK, false]);
  });

  it('draws the side at random from the seed', () => {
    const sides = Array.from({ length: 20 }, (_, seed) => start({ camp: 'hasard' }, undefined, seed).bottom);
    expect(new Set(sides).size).toBe(2);
  });

  it('turns the board once the move has been shown', () => {
    const game = start({ mode: 'duo', plateau: 'tourne' });
    tapSquare(game, 'e2');
    tapSquare(game, 'e4');
    expect(game.bottom).toBe(WHITE);
    tapSquare(game, 'e7');
    expect(game.selected).toBe(-1);
    advance(game, 0.25);
    expect(game.bottom).toBe(BLACK);
    tapMove(game, 'e7e5');
    expect([pieceAt(game, 'e5'), game.bottom]).toEqual([-1, WHITE]);
  });
});

describe('render', () => {
  const render = (game: ChessGame, reducedMotion = false) => {
    const r = createRecordingRenderer({ ...meta.view, reducedMotion });
    game.render(r);
    return r;
  };

  it('draws the board, the players and the button without changing the game', () => {
    const game = start({ mode: 'duo' });
    const before = game.match.position.toFen();
    const r = render(game);
    expect(r.texts()).toEqual(expect.arrayContaining(['a', 'h', '1', '8', 'Blancs', 'Noirs', 'Reprendre']));
    expect(r.calls[0].method).toBe('clear');
    expect(game.match.position.toFen()).toBe(before);
  });

  it('draws every state: selection, drag, animation, check, promotion, cursor', () => {
    const game = start({ mode: 'duo' });
    const idle = render(game).calls.length;
    tapSquare(game, 'g1');
    expect(render(game).calls.length).toBeGreaterThan(idle);
    const [x, y] = centre('g1');
    game.input({ type: 'pointer', phase: 'down', x, y });
    game.input({ type: 'pointer', phase: 'move', x: x - 30, y: y - 60 });
    render(game);
    game.input({ type: 'pointer', phase: 'cancel', x, y });
    tapSquare(game, 'f3');
    advance(game, 0.05);
    expect(game.animation).not.toBeNull();
    expect(render(game).calls).not.toEqual(render(game, true).calls);

    const castling = start({ mode: 'duo' }, 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    tapSquare(castling, 'e1');
    tapSquare(castling, 'c1');
    advance(castling, 0.05);
    render(castling);

    const promotion = start({ mode: 'duo' }, '7k/P7/8/8/8/8/8/K7 w - - 0 1');
    tapMove(promotion, 'a7a8');
    press(promotion, 'left');
    expect(render(promotion).texts()).toEqual(expect.arrayContaining(['Dame', 'Tour', 'Fou', 'Cavalier']));
    press(promotion, 'primary');
    advance(promotion, 0.3);
    expect(promotion.status.value).toContain('Échec !');
    render(promotion);
  });

  it('uses only convex polygons, as the renderer requires', () => {
    for (const call of render(start({ mode: 'duo' })).calls) {
      if (call.method !== 'poly') continue;
      const [points] = call.args;
      const at = (i: number) => points[i % points.length];
      const turns = Array.from({ length: points.length / 2 }, (_, k) => {
        const i = k * 2;
        return (at(i + 2) - at(i)) * (at(i + 5) - at(i + 3)) - (at(i + 3) - at(i + 1)) * (at(i + 4) - at(i + 2));
      });
      expect(Math.min(...turns) >= -1e-9 || Math.max(...turns) <= 1e-9).toBe(true);
    }
  });

  it('keeps every text inside the view', () => {
    const game = start({ niveau: 'difficile' });
    for (const call of render(game).calls) {
      if (call.method !== 'text') continue;
      const [value, x, , size, , options] = call.args;
      if (options?.align === 'left') expect(x + value.length * size * 0.6).toBeLessThanOrEqual(meta.view.width);
    }
  });
});

describe('module', () => {
  it('describes itself', () => {
    expect(meta.id).toBe('echecs');
    expect(meta.view.height / meta.view.width).toBeLessThan(1.4);
  });
});
