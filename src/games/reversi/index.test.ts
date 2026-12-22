import { describe, expect, it } from 'vitest';
import { advance, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import gameModule, { RESTART_BUTTON, cellCenter } from './index';
import { applyMove, countDiscs, indexOf, initialBoard, legalMoves, opponent, resolveTurn } from './rules';
import type { Board, Player } from './rules';

function tapCell(game: ReturnType<typeof gameModule.create>, index: number): void {
  const centre = cellCenter(index);
  tap(game, centre.x, centre.y);
}

describe('meta', () => {
  it('describes a 1-2 player game on a portrait view with level choices', () => {
    expect(gameModule.meta.id).toBe('reversi');
    expect(gameModule.meta.players).toBe('1-2');
    expect(gameModule.meta.view.width).toBeGreaterThan(0);
    expect(gameModule.meta.options?.[0].choices.map((choice) => choice.value)).toEqual([
      'facile',
      'confirme',
      'duo',
    ]);
  });
});

describe('render', () => {
  it('draws the title, both disc symbols, live counts, hints and the restart button', () => {
    const game = gameModule.create(createTestContext({ seed: 4, meta: gameModule.meta, options: { mode: 'duo' } }));
    const r = createRecordingRenderer(gameModule.meta.view);
    game.render(r);
    const texts = r.texts();
    expect(texts).toContain('Reversi');
    expect(texts).toContain('Soleil');
    expect(texts).toContain('Lune');
    expect(texts.filter((text) => text === '2')).toHaveLength(2);
    expect(texts).toContain('Nouvelle partie');
    // Four discs on the board plus two miniature discs on the cards.
    expect(r.calls.filter((call) => call.method === 'circle').length).toBeGreaterThanOrEqual(6);
    expect(r.calls.some((call) => call.method === 'poly')).toBe(true);
  });

  it('draws the settled position under reduced motion, even mid-animation', () => {
    const game = gameModule.create(createTestContext({ seed: 4, meta: gameModule.meta, options: { mode: 'duo' } }));
    tapCell(game, indexOf(2, 4));
    advance(game, 0.05);
    const settled = createRecordingRenderer({ ...gameModule.meta.view, reducedMotion: true });
    game.render(settled);
    expect(settled.calls.length).toBeGreaterThan(0);
    expect(settled.texts()).toContain('1 disque retourné.');
  });
});

describe('playing moves', () => {
  it('places and flips by touch, and refuses an illegal square', () => {
    const game = gameModule.create(createTestContext({ seed: 2, meta: gameModule.meta, options: { mode: 'duo' } }));
    tapCell(game, indexOf(0, 0));
    expect(game.status.value).toContain('Coup illégal');
    expect(game.score.value).toBe(2);

    tapCell(game, indexOf(2, 4));
    expect(game.score.value).toBe(4);
    expect(game.status.value).toBe('1 disque retourné.');
    advance(game, 1);
    expect(game.status.value).toContain('Joueur 2');
  });

  it('plays by keyboard: arrows wrap, primary plays, secondary aims at a legal move', () => {
    const game = gameModule.create(createTestContext({ seed: 2, meta: gameModule.meta, options: { mode: 'duo' } }));
    // The cursor starts on a legal move; step right onto an illegal square and try.
    press(game, 'right');
    press(game, 'primary');
    expect(game.score.value).toBe(2);
    // Secondary goes back to a legal move, then primary plays it.
    press(game, 'secondary');
    press(game, 'primary');
    expect(game.score.value).toBe(4);
    advance(game, 1);
    // Wrap-around: from the top row, up lands on the bottom row (still just cursor movement).
    press(game, 'up');
    expect(game.outcome.value).toBeNull();
  });

  it('restarts from the on-screen button', () => {
    const game = gameModule.create(createTestContext({ seed: 2, meta: gameModule.meta, options: { mode: 'duo' } }));
    tapCell(game, indexOf(2, 4));
    expect(game.score.value).toBe(4);
    tap(game, RESTART_BUTTON.x + RESTART_BUTTON.width / 2, RESTART_BUTTON.y + RESTART_BUTTON.height / 2);
    expect(game.score.value).toBe(2);
    expect(game.outcome.value).toBeNull();
    expect(game.status.value).toContain('Joueur 1');
  });
});

describe('computer opponent', () => {
  it('answers inside update at both levels and hands the turn back', () => {
    for (const mode of ['facile', 'confirme'] as const) {
      const game = gameModule.create(createTestContext({ seed: 9, meta: gameModule.meta, options: { mode } }));
      tapCell(game, indexOf(2, 4));
      expect(game.score.value).toBe(4);
      advance(game, 8);
      // The computer placed a disc and flipped at least one: six discs on the board in total.
      const yours = game.score.value ?? -1;
      expect(yours).toBeLessThan(4);
      expect(game.status.value).toContain('À vous de jouer');
      expect(game.outcome.value).toBeNull();
    }
  });
});

describe('full rounds', () => {
  it('drives a two-player round through input/update to a non-null outcome', () => {
    const game = gameModule.create(createTestContext({ seed: 7, meta: gameModule.meta, options: { mode: 'duo' } }));
    let board: Board = initialBoard();
    let player: Player = 0;
    for (let turn = 0; turn < 80 && !game.outcome.value; turn++) {
      advance(game, 2.5);
      if (game.outcome.value) break;
      const resolution = resolveTurn(board, player);
      expect(resolution.kind).not.toBe('end');
      if (resolution.kind === 'pass') {
        player = resolution.player;
      }
      const moves = legalMoves(board, player);
      expect(moves.length).toBeGreaterThan(0);
      const move = moves[0];
      tapCell(game, move.index);
      const applied = applyMove(board, player, move.index);
      expect(applied).not.toBeNull();
      board = applied!.board;
      player = opponent(player);
      expect(game.score.value).toBe(countDiscs(board)[0]);
    }
    advance(game, 2);
    expect(game.outcome.value).not.toBeNull();
    const counts = countDiscs(board);
    expect(game.outcome.value!.result).toBe('finished');
    expect(game.outcome.value!.score).toBe(counts[0]);
    expect(game.outcome.value!.message).toContain(`${counts[0]}`);
    expect(game.outcome.value!.message).toContain(`${counts[1]}`);
  });

  it('drives a solo round against the computer to a non-null outcome', () => {
    const game = gameModule.create(createTestContext({ seed: 3, meta: gameModule.meta, options: { mode: 'facile' } }));
    // Aim assist (secondary) plus primary plays a legal move whenever it is the human turn;
    // advance() lets the computer search, flip animation and any automatic pass run their course.
    for (let turn = 0; turn < 300 && !game.outcome.value; turn++) {
      advance(game, 6);
      if (game.outcome.value) break;
      press(game, 'secondary');
      press(game, 'primary');
    }
    advance(game, 2);
    expect(game.outcome.value).not.toBeNull();
    expect(['won', 'lost', 'draw']).toContain(game.outcome.value!.result);
  });
});
