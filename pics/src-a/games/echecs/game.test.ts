import { effect } from '@preact/signals';
import { describe, expect, it } from 'vitest';
import { advance, createRecordingRenderer, createTestContext, darkTestTheme, press, tap, testTheme } from '../../core/testing';
import { optionApplies, resolveOptions } from '../../core/options';
import { createRandom, randomInt } from '../../core/random';
import { contrast } from '../../gl/color';
import type { Color } from '../../gl/types';
import { ChessGame, MAX_THINKING_STEPS } from './game';
import module from './index';
import { PROMOTION_PANEL, SQUARE, TAKE_BACK_BUTTON, promotionTile, squareAt, squarePosition, type Box } from './layout';
import { BLACK, KNIGHT, ROOK, WHITE, moveFrom, moveTo, squareFrom, squareName, type Side } from './rules';
import { MAX_STATUS, describeEnding, describeHint } from './sentences';
import { toCard } from '../../shell/build/card';
import { energyOf } from '../../shell/catalogue/organise';
import sheet from '../../shell/theme/games.css?raw';
import { IVORY } from '../../gl/ivory';

const { meta } = module;
// The touches and the pictures here are those of the 2D view; view3d.test.ts covers the other one.
const start = (options: Record<string, string> = {}, fen?: string, seed = 1) =>
  new ChessGame(createTestContext({ seed, meta, options: { vue: '2d', ...options } }), fen);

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
const middle = (box: Box) => [box.x + box.width / 2, box.y + box.height / 2] as const;
type Point = readonly [number, number];
const point = (game: ChessGame, phase: 'down' | 'move' | 'up' | 'cancel', [x, y]: Point) =>
  game.input({ type: 'pointer', phase, x, y });
/** Presses at one point and releases at another, as a finger that slides. */
const slide = (game: ChessGame, from: Point, to: Point) => {
  point(game, 'down', from);
  point(game, 'move', to);
  point(game, 'up', to);
};
const pieceAt = (game: ChessGame, name: string) => game.match.position.board[squareFrom(name)];

describe('full rounds', () => {
  it('plays a two-player round by touch until the outcome', () => {
    const game = module.create(createTestContext({ meta, options: { mode: 'duo', vue: '2d' } }));
    for (const move of ['f2f3', 'e7e5', 'g2g4', 'd8h4']) {
      expect(game.outcome.value).toBeNull();
      tap(game, ...centre(move.slice(0, 2)));
      tap(game, ...centre(move.slice(2)));
      advance(game, 0.25);
    }
    expect(game.status.value).toContain('Échec et mat');
    expect(game.outcome.value).toBeNull(); // the final position stays visible for a moment
    advance(game, 2);
    expect(game.outcome.value).toEqual({ result: 'finished', message: 'Échec et mat : les Noirs gagnent.' });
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
    expect(game.outcome.value?.message).toBe('Échec et mat : les Blancs gagnent.');
  });

  it('loses against the computer when moving at random', () => {
    const game = start({ niveau: '10', camp: 'noirs' });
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
    expect(game.outcome.value).toEqual({ result: 'lost', message: 'Échec et mat : l’ordinateur gagne.' });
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
    expect(game.status.value).toMatch(/^.+ en [a-h][1-8]\. À toi !$/);
  });
});

describe('touch where nothing can start', () => {
  const draw = (game: ChessGame, reducedMotion = false) => {
    const r = createRecordingRenderer({ ...meta.view, reducedMotion });
    game.render(r);
    return r;
  };

  // The first five squares are those of the browser test, in its order.
  it.each(['e4', 'b6', 'g6', 'c3', 'f3', 'e7'])('answers on press, on %s', (name) => {
    const game = start();
    const before = draw(game);
    expect(before.texts()).not.toContain('?');
    point(game, 'down', centre(name));
    expect(game.status.value).toBe('Choisis une de tes pièces blanches.');
    expect(squareName(game.mark!.square)).toBe(name);
    expect(draw(game).texts()).toContain('?'); // not only a colour
    point(game, 'up', centre(name));
    advance(game, 5);
    expect(draw(game).texts()).toContain('?'); // as long as the sentence
    expect([game.selected, game.match.history.length, game.outcome.value]).toEqual([-1, 0, null]);
  });

  it('moves the mark with the touch, then gives way to a choice', () => {
    const game = start();
    tapSquare(game, 'e4');
    const first = draw(game).calls;
    tapSquare(game, 'd5');
    expect(draw(game).calls).not.toEqual(first);
    tapSquare(game, 'g1');
    expect([game.mark, game.status.value]).toEqual([null, 'Cavalier en g1 : 2 cases possibles.']);
    tapSquare(game, 'g1');
    tapSquare(game, 'e4');
    tapBox(game, TAKE_BACK_BUTTON);
    expect([game.mark, game.status.value]).toEqual([null, 'Rien à reprendre pour l’instant.']);
  });

  it('answers to the keyboard, until the cursor moves', () => {
    const game = start();
    for (const action of ['up', 'up', 'up', 'primary'] as const) press(game, action); // the first one shows the cursor on e2
    expect(squareName(game.mark!.square)).toBe('e4');
    expect(game.status.value).toBe('Choisis une de tes pièces blanches.');
    press(game, 'left');
    expect([game.mark, game.status.value]).toEqual([null, 'À toi de jouer avec les Blancs.']);
  });

  it('names the side to play with two players, and the check', () => {
    const game = start({ mode: 'duo' });
    tapMove(game, 'e2e4');
    tapSquare(game, 'd2');
    expect(game.status.value).toBe('Choisis une pièce noire.');
    const check = start({}, '4k3/8/8/8/8/8/4r3/N3K3 w - - 0 1');
    tapSquare(check, 'a5');
    expect(check.status.value).toBe('Protège ton roi : il est en échec.');
  });

  it('says that a blocked piece cannot move', () => {
    const game = start();
    tapSquare(game, 'e1');
    expect(game.status.value).toBe('Roi en e1 : aucun coup possible.');
  });

  it('does not move the mark with reduced motion', () => {
    const game = start();
    tapSquare(game, 'e4');
    const [moving, still] = [draw(game).calls, draw(game, true).calls];
    advance(game, 0.5);
    expect(draw(game).calls).not.toEqual(moving);
    expect(draw(game, true).calls).toEqual(still);
  });
});

describe('events in the order of the real input', () => {
  it('ignores a hovering mouse, before a press and after a cancelled one', () => {
    const game = start({ mode: 'duo' });
    point(game, 'move', centre('e2'));
    point(game, 'move', centre('e4'));
    expect([game.hover, game.selected, game.drag]).toEqual([-1, -1, null]);
    point(game, 'down', centre('e2'));
    point(game, 'move', centre('e3'));
    expect(game.drag).not.toBeNull();
    point(game, 'cancel', centre('e3')); // sent by the core before a pause
    point(game, 'move', centre('e4'));
    expect([game.hover, game.drag, game.match.history.length]).toEqual([-1, null, 0]);
  });

  it('plays a dragged piece once when a swipe follows the release', () => {
    const game = start({ mode: 'duo' });
    slide(game, centre('e2'), centre('e4'));
    game.input({ type: 'swipe', direction: 'up' });
    expect(game.match.history).toHaveLength(1);
    expect([game.selected, game.focus]).toEqual([-1, null]);
  });

  it('cancels a touch selection with the first secondary action', () => {
    const game = start({ mode: 'duo' });
    tapSquare(game, 'e2');
    press(game, 'secondary');
    expect([game.selected, game.focus]).toEqual([-1, null]);
  });

  it('gives up taking back when the finger slides off the button', () => {
    const game = start({ mode: 'duo' });
    tapMove(game, 'e2e4');
    slide(game, middle(TAKE_BACK_BUTTON), centre('e7'));
    slide(game, centre('e7'), middle(TAKE_BACK_BUTTON));
    expect(game.match.history).toHaveLength(1);
    tapBox(game, TAKE_BACK_BUTTON);
    expect(game.match.history).toHaveLength(0);
    expect(game.status.value).toBe('Coup repris. Aux Blancs !');
    tapBox(game, TAKE_BACK_BUTTON);
    expect(game.status.value).toBe('Rien à reprendre pour l’instant.');
  });
});

describe('status', () => {
  /** Every sentence shown while `play` runs. */
  const collect = (game: ChessGame, seen: Set<string>, play: () => void) => {
    const stop = effect(() => void seen.add(game.status.value));
    play();
    stop();
  };
  const tooLong = (texts: Iterable<string>) => [...texts].filter((text) => text.length > MAX_STATUS);

  it('stays on one line at 360 px during whole rounds', () => {
    expect(MAX_STATUS).toBe(38);
    const seen = new Set<string>();
    for (const mode of ['duo', 'ordinateur']) {
      for (let seed = 1; seed <= 4; seed++) {
        const game = start({ mode, camp: 'hasard' }, undefined, seed);
        const random = createRandom(seed);
        collect(game, seen, () => {
          for (let turn = 0; turn < 120 && !game.match.ending; turn++) {
            advance(game, 0.3);
            if (game.match.ending) break;
            for (let square = 0; square < 64; square++) {
              if (game.match.position.board[square] * game.match.turn <= 0) continue;
              tapSquare(game, squareName(square));
              press(game, 'secondary');
            }
            const { legal } = game.match;
            const move = legal[randomInt(random, legal.length)];
            tapSquare(game, squareName(moveFrom(move)));
            tapSquare(game, squareName(moveTo(move)));
            if (game.promotion) tapBox(game, promotionTile(randomInt(random, 4)));
          }
        });
      }
    }
    expect(seen.size).toBeGreaterThan(100);
    expect(tooLong(seen)).toEqual([]);
  });

  it('stays on one line for the longest events', () => {
    const seen = new Set<string>();
    // A knight promotion that captures a knight and gives check.
    const promotion = start({ mode: 'duo' }, '3n4/2P2k2/8/8/8/8/P7/K7 w - - 0 1');
    collect(promotion, seen, () => {
      tapMove(promotion, 'c7d8');
      for (let i = 0; i < 5; i++) press(promotion, 'right');
      tapBox(promotion, promotionTile(3));
    });
    expect(promotion.status.value).toBe('Nouveau cavalier en d8. Échec !');
    const enPassant = start({ mode: 'duo' }, '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1');
    collect(enPassant, seen, () => tapMove(enPassant, 'e5d6'));
    expect(enPassant.status.value).toBe('Pion pris en passant. Aux Noirs !');
    // A knight that cannot answer a check.
    const pinned = start({}, '4k3/8/8/8/8/8/4r3/N3K3 w - - 0 1');
    collect(pinned, seen, () => tapSquare(pinned, 'a1'));
    expect(pinned.status.value).toBe('Cavalier en a1 : le roi est en échec.');
    // Check given to the computer, then its answer.
    const computer = start({}, '7k/8/8/8/8/8/6P1/R5K1 w - - 0 1');
    collect(computer, seen, () => {
      tapSquare(computer, 'a1');
      tapSquare(computer, 'a8');
      expect(computer.status.value).toBe('Échec ! L’ordinateur réfléchit.');
      advance(computer, 1);
    });
    for (const ending of ['checkmate', 'stalemate', 'material', 'repetition', 'fifty'] as const) {
      for (const loser of [WHITE, BLACK]) for (const human of [WHITE, BLACK, null]) seen.add(describeEnding(ending, loser, human));
    }
    for (const { match } of [pinned, start(), start({ mode: 'duo' }, '7k/8/8/8/8/8/8/R5K1 b - - 0 1')]) {
      for (const human of [match.turn, null]) seen.add(describeHint(match, human));
    }
    expect(tooLong(seen)).toEqual([]);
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

  it('chooses the piece under the finger on release', () => {
    const game = start({ mode: 'duo' }, fen);
    tapMove(game, 'a7a8');
    point(game, 'down', middle(promotionTile(0)));
    expect(game.promotion?.index).toBe(0);
    point(game, 'move', middle(promotionTile(1)));
    expect(game.promotion?.index).toBe(1);
    point(game, 'up', middle(promotionTile(1)));
    expect(pieceAt(game, 'a8')).toBe(ROOK);
  });

  it('takes back the previous move from the button, and cancels with one secondary action', () => {
    const game = start({ mode: 'duo' }, '8/P6k/8/8/8/8/8/K7 b - - 0 1');
    tapMove(game, 'h7h6');
    tapMove(game, 'a7a8');
    press(game, 'secondary');
    expect([game.promotion, game.selected, game.match.history.length]).toEqual([null, -1, 1]);
    tapMove(game, 'a7a8');
    tapBox(game, TAKE_BACK_BUTTON);
    expect([game.promotion, game.match.history.length]).toEqual([null, 0]);
  });

  it('asks for the piece with the keyboard', () => {
    const game = start({ mode: 'duo' }, fen);
    tapMove(game, 'a7a8');
    press(game, 'left'); // shows the cursor
    press(game, 'left');
    expect(game.status.value).toBe('Promotion : cavalier.');
    press(game, 'primary');
    expect(pieceAt(game, 'a8')).toBe(KNIGHT);
  });
});

describe('options', () => {
  it('shows only the options that apply to the opponent', () => {
    const shown = (mode: string) => {
      const values = resolveOptions(meta, { mode });
      return meta.options!.filter((option) => optionApplies(option, values)).map(({ id }) => id);
    };
    expect(shown('ordinateur')).toEqual(['mode', 'niveau', 'camp', 'decor', 'vue', 'camera']);
    expect(shown('duo')).toEqual(['mode', 'plateau', 'decor', 'vue', 'camera']);
    expect(optionApplies(meta.options!.find(({ id }) => id === 'camera')!, resolveOptions(meta, { vue: '2d' }))).toBe(false);
    expect(meta.options!.find(({ id }) => id === 'niveau')!.choices.map(({ label }) => label)).toEqual(Array.from({ length: 10 }, (_, index) => `${index + 1}`));
  });

  it('ignores the values of hidden options', () => {
    expect(start({ mode: 'duo', camp: 'noirs' }).bottom).toBe(WHITE);
    const game = start({ plateau: 'tourne' });
    tapMove(game, 'e2e4');
    advance(game, 1);
    expect(game.bottom).toBe(WHITE);
  });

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

  it('draws the board and the button, not the players that the page shows, without changing the game', () => {
    const game = start({ mode: 'duo' });
    const before = game.match.position.toFen();
    const r = render(game);
    expect(r.texts()).toEqual(expect.arrayContaining(['a', 'h', '1', '8', 'Annuler']));
    expect(r.texts().join()).not.toMatch(/Blancs|Noirs/);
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

  it('marks an en passant capture with a ring', () => {
    const game = start({ mode: 'duo' }, '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1');
    tapSquare(game, 'e5');
    const [x, y] = centre('d6');
    const marks = render(game).calls.filter((call) => call.method === 'circle' && call.args[0] === x && call.args[1] === y);
    expect(marks).toHaveLength(2);
    for (const mark of marks) expect(mark.args).toHaveLength(5); // the options hold the stroke
  });

  it.each([['day', testTheme], ['evening', darkTestTheme]] as const)('draws the button as the ones of the page, by %s: raised when a move can be taken back, flat and pale before', (light, theme) => {
    const game = start({ mode: 'duo' });
    const shapes = () => {
      const r = Object.assign(createRecordingRenderer(meta.view), { theme });
      game.render(r);
      const faces = r.calls.flatMap((call) => (call.method === 'rect' && call.args[0] === TAKE_BACK_BUTTON.x && call.args[1] >= TAKE_BACK_BUTTON.y ? [call.args] : []));
      const label = r.calls.flatMap((call) => (call.method === 'text' && call.args[0] === 'Annuler' ? [call.args] : []))[0];
      return { faces, ink: label[4], arrow: r.calls.filter(({ method, args }) => method === 'line' && Number(args[1]) >= TAKE_BACK_BUTTON.y).length };
    };
    const { edge, ring, text } = IVORY[light];
    const before = shapes();
    expect(before.faces).toHaveLength(2); // the face and its ring: no edge under them
    expect(before.arrow).toBe(3);
    expect(contrast(before.ink, before.faces[0][4])).toBeGreaterThanOrEqual(3);
    expect(contrast(before.ink, before.faces[0][4])).toBeLessThan(contrast(text, before.faces[0][4]) / 2);
    tapMove(game, 'e2e4');
    const after = shapes();
    expect(after.faces.map((args) => args[4])).toEqual([edge, expect.anything(), ring]);
    expect([after.arrow, after.ink]).toEqual([3, text]);
    // Always inside the box that a finger can press.
    for (const [, y, , height] of [...before.faces, ...after.faces]) expect(y + height).toBeLessThanOrEqual(TAKE_BACK_BUTTON.y + TAKE_BACK_BUTTON.height);
  });

  it('has the ivory of the theme of the page', () => {
    const values = (name: string) => [...sheet.replace(/\n:root\[data-age[^{]*\{[^}]*\}/g, '').matchAll(new RegExp(`--st-semantic-game-ivory-${name}: (#[0-9a-f]{6});`, 'g'))].map((match) => match[1]);
    const written = (color: Color) => `#${color.slice(0, 3).map((part) => Math.round(part * 255).toString(16).padStart(2, '0')).join('')}`;
    for (const name of ['light', 'dark', 'edge', 'ring', 'text'] as const) {
      expect([written(IVORY.day[name]), written(IVORY.evening[name])]).toEqual([values(name)[0], values(name).at(-1)]);
    }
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

  it('keeps every text inside the view, and the promotion labels inside their tile', () => {
    const promotion = start({ mode: 'duo' }, '8/P6k/8/8/8/8/8/K7 w - - 0 1');
    tapMove(promotion, 'a7a8');
    for (const game of [start({ niveau: '10' }), start({ niveau: 'difficile', camp: 'noirs' }), promotion]) {
      const r = render(game);
      for (const call of r.calls) {
        if (call.method !== 'text') continue;
        const [value, x, y, size, , options] = call.args;
        const width = r.measureText(value, size, options);
        const align = options?.align ?? 'center';
        const left = align === 'left' ? x : align === 'right' ? x - width : x - width / 2;
        const inPanel = game === promotion && align === 'center' && y > PROMOTION_PANEL.y + 38 && y < PROMOTION_PANEL.y + PROMOTION_PANEL.height;
        const tile = inPanel ? promotionTile(['Dame', 'Tour', 'Fou', 'Cavalier'].indexOf(value)) : { x: 0, width: meta.view.width };
        expect(left, value).toBeGreaterThanOrEqual(tile.x);
        expect(left + width, value).toBeLessThanOrEqual(tile.x + tile.width);
      }
    }
  });
});

describe('module', () => {
  it('describes itself', () => {
    expect(meta.id).toBe('echecs');
    expect(meta.view.height / meta.view.width).toBeLessThan(1.4);
  });
});

it('is calm for the time limits', () => {
  expect(energyOf(toCard(module).meta)).toBe('calm');
});

it('tells the shell who plays, and which one is the computer', () => {
  const duo = start({ mode: 'duo' });
  expect([duo.turn.value, duo.robot]).toEqual([0, undefined]);
  tapMove(duo, 'e2e4');
  expect(duo.turn.value).toBe(1);
  tapBox(duo, TAKE_BACK_BUTTON);
  expect(duo.turn.value).toBe(0);
  expect([start().robot, start({ camp: 'noirs' }).robot]).toEqual([1, 0]);
});

describe('a finger that was down before the turn has changed', () => {
  it.each([
    ['the board that turns round', { mode: 'duo', plateau: 'tourne' }],
    ['the computer', { mode: 'ordinateur', niveau: '1' }],
  ])('chooses nothing after it, until it is down again: %s', (_, options) => {
    // A piece of the next player, an empty square, then the button.
    for (const at of [centre('d2'), centre('d5'), middle(TAKE_BACK_BUTTON)]) {
      const game = start(options);
      tapSquare(game, 'e2');
      tapSquare(game, 'e4');
      advance(game, 0.05);
      point(game, 'down', at);
      advance(game, 0.6);
      expect(game.match.history).toHaveLength(options.mode === 'duo' ? 1 : 2);
      const { value } = game.status;
      point(game, 'move', centre('c2'));
      point(game, 'move', at);
      point(game, 'up', at);
      expect([game.selected, game.mark, game.status.value]).toEqual([-1, null, value]);
      expect(game.match.history).toHaveLength(options.mode === 'duo' ? 1 : 2);
      tap(game, ...centre('d2'));
      expect(game.selected).toBeGreaterThanOrEqual(0);
    }
  });
});
