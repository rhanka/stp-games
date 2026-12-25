import { describe, expect, it } from 'vitest';
import { optionApplies } from '../../core/options';
import { woodsOf } from '../../gl/wood';
import { STEP, advance, costsOf, createRecordingRenderer, createTestContext, press, tap, testTheme } from '../../core/testing';
import { inputKind } from '../../core/words';
import gameModule, { AI_SLICES_PER_UPDATE } from './index';
import { BOARD_LEFT, BOARD_SIZE, BOARD_TOP, CELL_SIZE, VIEW_HEIGHT, cellCenter } from './view';
import { applyMove, countDiscs, indexOf, initialBoard, legalMoves, opponent, resolveTurn } from './rules';
import type { Board, Player } from './rules';
import { toCard } from '../../shell/build/card';
import { energyOf } from '../../shell/catalogue/organise';

function tapCell(game: ReturnType<typeof gameModule.create>, index: number): void {
  const centre = cellCenter(index);
  tap(game, centre.x, centre.y);
}

/** Centre of the cursor square as drawn (its stroked accent rect), or null when no cursor is drawn. */
function cursorCentre(game: ReturnType<typeof gameModule.create>): { x: number; y: number } | null {
  const r = createRecordingRenderer(gameModule.meta.view);
  game.render(r);
  for (const call of r.calls) {
    if (call.method !== 'rect') continue;
    const [x, y, width, height, , options] = call.args;
    if (width === CELL_SIZE - 4 && height === CELL_SIZE - 4 && options?.stroke === 3) {
      return { x: x + width / 2, y: y + height / 2 };
    }
  }
  return null;
}

/** Runs the game until the human turn comes back, so the next scripted tap lands on a live turn. */
function awaitHumanTurn(game: ReturnType<typeof gameModule.create>): void {
  for (let chunk = 0; chunk < 60 && game.status.value !== 'À toi de jouer.' && !game.outcome.value; chunk++) {
    advance(game, 0.5);
  }
  expect(game.status.value).toBe('À toi de jouer.');
}

/** The light edge of the disc of each player: black, then ivory. */
const rims = [woodsOf(testTheme).ebony.light, woodsOf(testTheme).ivory.light];

/** The settled board as drawn: one character per square, read back from the rendered discs. */
function renderedBoard(game: ReturnType<typeof gameModule.create>): string {
  const r = createRecordingRenderer(gameModule.meta.view);
  game.render(r);
  let signature = '';
  for (let index = 0; index < 64; index++) {
    const centre = cellCenter(index);
    const owner = ([0, 1] as const).find((player) =>
      r.calls.some(
        (call) =>
          call.method === 'circle' &&
          call.args[0] === centre.x &&
          call.args[1] === centre.y &&
          call.args[2] === 18 &&
          call.args[3].join(',') === rims[player].join(','),
      ),
    );
    signature += owner === undefined ? '.' : String(owner);
  }
  return signature;
}

function luminance(color: readonly number[]): number {
  const linear = (channel: number): number =>
    channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  return 0.2126 * linear(color[0]) + 0.7152 * linear(color[1]) + 0.0722 * linear(color[2]);
}

describe('meta', () => {
  it('describes a 1-2 player game on a portrait view with opponent and level choices', () => {
    expect(gameModule.meta.id).toBe('reversi');
    expect(gameModule.meta.players).toBe('1-2');
    expect(gameModule.meta.view.width).toBeGreaterThan(0);
    const [mode, niveau, decor, vue] = gameModule.meta.options ?? [];
    expect(mode.id).toBe('mode');
    expect(mode.choices.map((choice) => choice.value)).toEqual(['ordinateur', 'duo']);
    expect(niveau.id).toBe('niveau');
    expect(niveau.choices).toEqual([
      { value: 'facile', label: 'Facile' },
      { value: 'moyen', label: 'Moyen' },
      { value: 'difficile', label: 'Difficile' },
    ]);
    // The level only shows against the computer, never in a two-player game.
    expect(niveau.when).toEqual({ option: 'mode', value: 'ordinateur' });
    expect(optionApplies(niveau, { mode: 'ordinateur' })).toBe(true);
    expect(optionApplies(niveau, { mode: 'duo' })).toBe(false);
    expect([decor.id, decor.default, vue.id, vue.default]).toEqual(['decor', 'classique', 'vue', '3d']);
  });
});

describe('render', () => {
  it('draws both disc symbols by name, live counts and hints, with no restart button', () => {
    const game = gameModule.create(createTestContext({ seed: 4, meta: gameModule.meta, options: { vue: '2d', mode: 'duo' } }));
    const r = createRecordingRenderer(gameModule.meta.view);
    game.render(r);
    const texts = r.texts();
    inputKind.value = 'keys';
    game.render(r);
    texts.push(...r.texts().slice(texts.length).filter((text) => !texts.includes(text)));
    inputKind.value = 'mouse';
    expect(texts).toContain('Touche une case marquée pour jouer.');
    expect(texts).toContain('Disque point');
    expect(texts).toContain('Disque losange');
    expect(texts.filter((text) => text === '2')).toHaveLength(2);
    expect(texts).not.toContain('Nouvelle partie');
    expect(texts.some((text) => text.includes('coup légal suivant'))).toBe(true);
    // Four discs on the board plus two miniature discs on the cards.
    expect(r.calls.filter((call) => call.method === 'circle').length).toBeGreaterThanOrEqual(6);
    expect(r.calls.some((call) => call.method === 'poly')).toBe(true);
  });

  it('keeps the board wide and the view short enough to scale by width at 360 px', () => {
    expect(BOARD_LEFT + BOARD_SIZE).toBeGreaterThanOrEqual(gameModule.meta.view.width - 4);
    expect(VIEW_HEIGHT).toBeLessThanOrEqual(560);
    expect(BOARD_TOP + BOARD_SIZE).toBeLessThan(VIEW_HEIGHT);
  });

  it('draws the settled position under reduced motion, even mid-animation', () => {
    const game = gameModule.create(createTestContext({ seed: 4, meta: gameModule.meta, options: { vue: '2d', mode: 'duo' } }));
    tapCell(game, indexOf(2, 4));
    advance(game, 0.05);
    const settled = createRecordingRenderer({ ...gameModule.meta.view, reducedMotion: true });
    game.render(settled);
    expect(settled.calls.length).toBeGreaterThan(0);
    expect(game.status.value).toBe('1 disque retourné.');
    // Placed disc (2,4) and flipped disc (3,4) drawn at full size in their final state.
    for (const index of [indexOf(2, 4), indexOf(3, 4)]) {
      const centre = cellCenter(index);
      const drawn = settled.calls.some(
        (call) =>
          call.method === 'circle' &&
          call.args[0] === centre.x &&
          call.args[1] === centre.y &&
          call.args[2] === 18 &&
          call.args[3].join(',') === rims[0].join(','),
      );
      expect(drawn).toBe(true);
    }
  });

  it('draws a readable checkerboard and grid in the light theme', () => {
    const game = gameModule.create(createTestContext({ seed: 4, meta: gameModule.meta, options: { vue: '2d', mode: 'duo' } }));
    const r = createRecordingRenderer(gameModule.meta.view);
    game.render(r);
    const squares = r.calls.filter(
      (call) => call.method === 'rect' && call.args[2] === CELL_SIZE && call.args[3] === CELL_SIZE && !call.args[5]?.radius,
    );
    expect(squares).toHaveLength(64);
    const fills = [...new Set(squares.map((call) => (call.method === 'rect' ? call.args[4].join(',') : '')))];
    expect(fills).toHaveLength(2);
    const tones = fills.map((fill) => fill.split(',').map(Number));
    const [hi, lo] = tones.map(luminance).sort((a, b) => b - a);
    expect((hi + 0.05) / (lo + 0.05)).toBeGreaterThan(1.4);
    const lines = r.calls.filter((call) => call.method === 'line');
    expect(lines.length).toBe(14);
    expect(lines.every((call) => call.method === 'line' && call.args[5].join(',') === woodsOf(testTheme).feltLine.join(','))).toBe(true);
  });
});

describe('playing moves', () => {
  it('places and flips by touch, and refuses an illegal square', () => {
    const game = gameModule.create(createTestContext({ seed: 2, meta: gameModule.meta, options: { vue: '2d', mode: 'duo' } }));
    tapCell(game, indexOf(0, 0));
    expect(game.status.value).toContain('Coup illégal');
    expect(game.score.value).toBe(2);

    tapCell(game, indexOf(2, 4));
    expect(game.score.value).toBe(4);
    expect(game.status.value).toBe('1 disque retourné.');
    advance(game, 1);
    expect(game.status.value).toContain('Joueur 2');
  });

  it('plays on release, not on touch down, and aims at the nearest legal square', () => {
    const game = gameModule.create(createTestContext({ seed: 2, meta: gameModule.meta, options: { vue: '2d', mode: 'duo' } }));
    const centre = cellCenter(indexOf(2, 4));
    game.input({ type: 'pointer', phase: 'down', x: centre.x, y: centre.y });
    expect(game.score.value).toBe(2);
    game.input({ type: 'pointer', phase: 'up', x: centre.x, y: centre.y });
    expect(game.score.value).toBe(4);

    // A release just left of the border with (2,4) is half a cell from its centre: aim assist plays it.
    const assisted = gameModule.create(createTestContext({ seed: 2, meta: gameModule.meta, options: { vue: '2d', mode: 'duo' } }));
    tap(assisted, BOARD_LEFT + 4 * CELL_SIZE - 1, centre.y);
    expect(assisted.score.value).toBe(4);
    expect(assisted.status.value).toBe('1 disque retourné.');
  });

  it('plays by keyboard: arrows wrap, primary plays, secondary cycles legal moves', () => {
    const game = gameModule.create(createTestContext({ seed: 2, meta: gameModule.meta, options: { vue: '2d', mode: 'duo' } }));
    // The cursor starts on a legal move; step right onto an illegal square and try.
    press(game, 'right');
    press(game, 'primary');
    expect(game.score.value).toBe(2);
    // Secondary cycles on to the next legal move instead of always the first.
    press(game, 'secondary');
    expect(cursorCentre(game)).toEqual(cellCenter(indexOf(3, 5)));
    press(game, 'secondary');
    expect(cursorCentre(game)).toEqual(cellCenter(indexOf(4, 2)));
    press(game, 'primary');
    expect(game.score.value).toBe(4);
    advance(game, 1);
    // Wrap-around verified on the drawn cursor: top row up lands on the bottom row.
    const wrapped = gameModule.create(createTestContext({ seed: 2, meta: gameModule.meta, options: { vue: '2d', mode: 'duo' } }));
    press(wrapped, 'up');
    press(wrapped, 'up');
    expect(cursorCentre(wrapped)).toEqual(cellCenter(indexOf(0, 4)));
    press(wrapped, 'up');
    expect(cursorCentre(wrapped)).toEqual(cellCenter(indexOf(7, 4)));
  });

  it('holds the flip message under reduced motion instead of flashing it for one frame', () => {
    const game = gameModule.create(createTestContext({ seed: 2, meta: gameModule.meta, options: { vue: '2d', mode: 'duo' } }));
    game.render(createRecordingRenderer({ ...gameModule.meta.view, reducedMotion: true }));
    tapCell(game, indexOf(2, 4));
    advance(game, 0.5);
    expect(game.status.value).toBe('1 disque retourné.');
    advance(game, 1);
    expect(game.status.value).toContain('Au tour du Joueur 2');
  });

  it('does not restart when the old button area is tapped: the shell owns restarting', () => {
    const game = gameModule.create(createTestContext({ seed: 2, meta: gameModule.meta, options: { vue: '2d', mode: 'duo' } }));
    tapCell(game, indexOf(2, 4));
    expect(game.score.value).toBe(4);
    tap(game, 180, 572);
    expect(game.score.value).toBe(4);
    expect(game.outcome.value).toBeNull();
    expect(game.status.value).toBe('1 disque retourné.');
  });
});

describe('computer opponent', () => {
  it('answers inside update at the three levels and hands the turn back', () => {
    for (const niveau of ['facile', 'moyen', 'difficile'] as const) {
      const game = gameModule.create(
        createTestContext({ seed: 9, meta: gameModule.meta, options: { vue: '2d', mode: 'ordinateur', niveau } }),
      );
      tapCell(game, indexOf(2, 4));
      expect(game.score.value).toBe(4);
      advance(game, 8);
      // The computer placed a disc and flipped at least one: six discs on the board in total.
      const yours = game.score.value ?? -1;
      expect(yours).toBeLessThan(4);
      expect(game.status.value).toContain('À toi de jouer');
      expect(game.outcome.value).toBeNull();
    }
  });

  it('reaches the computer through the niveau option: stronger levels part from facile', () => {
    // One scripted human move under the same seed at every level: under seed 4 the
    // computer answers 21 at facile, 19 at moyen and 37 at difficile, so the settled
    // boards part. If the option never reached the computer, all three identical.
    const script = [indexOf(2, 4)];
    const boards = (['facile', 'moyen', 'difficile'] as const).map((niveau) => {
      const game = gameModule.create(
        createTestContext({ seed: 4, meta: gameModule.meta, options: { vue: '2d', mode: 'ordinateur', niveau } }),
      );
      for (const index of script) {
        tapCell(game, index);
        awaitHumanTurn(game);
      }
      return renderedBoard(game);
    });
    expect(boards[1]).not.toBe(boards[0]);
    expect(boards[2]).not.toBe(boards[0]);
  });

  // The discs that the player turned are shown first, a little longer in 3D: this wait has its own limit.
  it.each([['2d', 0.32], ['3d', 0.52]])('answers within 300 ms at the hardest level, in slices that never stall a frame, in %s', (vue, longestTurn) => {
    const begin = () => {
      const game = gameModule.create(
        createTestContext({ seed: 9, meta: gameModule.meta, options: { vue, mode: 'ordinateur', niveau: 'difficile' } }),
      );
      // The first legal square, by the keyboard: the same one in both views.
      press(game, 'primary');
      return game;
    };
    const game = begin();
    expect(game.score.value).toBe(4);
    let turningSteps = 0;
    // Step update by update: from the first "thinking" status to the computer's
    // flip message must stay inside 300 ms of simulated time.
    let thinkingSteps = -1;
    for (let step = 0; step < 600 && thinkingSteps < 0.3 / STEP; step++) {
      game.update(STEP);
      if (game.status.value.includes('réfléchit')) {
        if (thinkingSteps < 0) thinkingSteps = 0;
        else thinkingSteps++;
      } else if (thinkingSteps >= 0) {
        thinkingSteps++;
        break;
      } else {
        turningSteps++;
      }
    }
    expect(thinkingSteps).toBeGreaterThanOrEqual(0);
    expect(thinkingSteps * STEP).toBeLessThanOrEqual(0.3);
    expect(turningSteps * STEP).toBeGreaterThan(0.2);
    expect(turningSteps * STEP).toBeLessThanOrEqual(longestTurn);
    expect(game.status.value).toContain('retourne');
    // A handful of search slices per update at most: no single update runs the search.
    expect(AI_SLICES_PER_UPDATE).toBeLessThanOrEqual(8);
    const updates = costsOf((measure) => {
      const again = begin();
      for (let step = 0; step <= turningSteps + thinkingSteps; step++) measure(() => again.update(STEP));
    });
    expect(Math.max(...updates)).toBeLessThan(50);
  });
});

describe('full rounds', () => {
  it('drives a two-player round through input/update to a non-null outcome', () => {
    const game = gameModule.create(createTestContext({ seed: 7, meta: gameModule.meta, options: { vue: '2d', mode: 'duo' } }));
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
      // The outcome is set only after the last flip animation, never at commit time.
      expect(game.outcome.value).toBeNull();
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
    // Duo carries no single score: the shell would append the first player's count as "the" score.
    expect(game.outcome.value!.score).toBeUndefined();
    expect(game.outcome.value!.message).toContain(`${counts[0]}`);
    expect(game.outcome.value!.message).toContain(`${counts[1]}`);
    expect(game.outcome.value!.message.length).toBeLessThanOrEqual(38);
    expect(game.status.value.length).toBeLessThanOrEqual(38);
  });

  it('holds a forced-pass message long enough to read, even under reduced motion', () => {
    let found: string | null = null;
    let foundGame: ReturnType<typeof gameModule.create> | null = null;
    for (let seed = 1; seed <= 16 && !found; seed++) {
      const game = gameModule.create(createTestContext({ seed, meta: gameModule.meta, options: { vue: '2d', mode: 'duo' } }));
      // Cache the reduced-motion preference so the pass runs under it.
      game.render(createRecordingRenderer({ ...gameModule.meta.view, reducedMotion: true }));
      let board: Board = initialBoard();
      let player: Player = 0;
      let state = seed * 2654435761 % 2147483648;
      const rand = (): number => {
        state = (state * 1103515245 + 12345) % 2147483648;
        return state / 2147483648;
      };
      for (let turn = 0; turn < 70 && !found && !game.outcome.value; turn++) {
        for (let chunk = 0; chunk < 12; chunk++) {
          advance(game, 0.6);
          if (game.outcome.value) break;
          if (game.status.value.includes('passe')) {
            found = game.status.value;
            foundGame = game;
            break;
          }
          if (game.status.value.startsWith(`Au tour du Joueur ${player + 1}`)) break;
        }
        if (found || game.outcome.value) break;
        const resolution = resolveTurn(board, player);
        if (resolution.kind === 'pass') player = resolution.player;
        const moves = legalMoves(board, player);
        if (moves.length === 0) break;
        const move = moves[Math.floor(rand() * moves.length)];
        tapCell(game, move.index);
        const applied = applyMove(board, player, move.index);
        if (!applied) break;
        board = applied.board;
        player = opponent(player);
      }
    }
    expect(found).not.toBeNull();
    expect(found!.length).toBeLessThanOrEqual(38);
    // Half a second later the old reduced-motion hold (0.3 s) would already be gone.
    advance(foundGame!, 0.5);
    expect(foundGame!.status.value).toBe(found);
    advance(foundGame!, 3);
    expect(foundGame!.status.value).toContain('Au tour du Joueur');
  });

  it('drives a solo round against the computer to a non-null outcome', () => {
    const game = gameModule.create(
      createTestContext({ seed: 3, meta: gameModule.meta, options: { vue: '2d', mode: 'ordinateur', niveau: 'facile' } }),
    );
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

  it('keeps every status on one line at 360 px (at most 38 characters)', () => {
    const game = gameModule.create(
      createTestContext({ seed: 5, meta: gameModule.meta, options: { vue: '2d', mode: 'ordinateur', niveau: 'difficile' } }),
    );
    const seen = new Set<string>([game.status.value]);
    // Short steps so transient statuses (thinking, flips, passes) are all recorded.
    for (let chunk = 0; chunk < 1200 && !game.outcome.value; chunk++) {
      advance(game, 0.25);
      seen.add(game.status.value);
      if (game.status.value === 'À toi de jouer.') {
        press(game, 'secondary');
        press(game, 'primary');
        seen.add(game.status.value);
      }
    }
    advance(game, 2);
    seen.add(game.status.value);
    expect(game.outcome.value).not.toBeNull();
    expect(seen.size).toBeGreaterThanOrEqual(4);
    for (const status of seen) {
      expect(status.length).toBeLessThanOrEqual(38);
    }
  }, 30000);
});

it('is calm for the time limits', () => {
  expect(energyOf(toCard(gameModule).meta)).toBe('calm');
});

it('tells the shell who plays, and which one is the computer', () => {
  const duo = gameModule.create(createTestContext({ seed: 2, meta: gameModule.meta, options: { vue: '2d', mode: 'duo' } }));
  expect([duo.turn!.value, duo.robot]).toEqual([0, undefined]);
  tapCell(duo, indexOf(2, 4));
  advance(duo, 1);
  expect(duo.turn!.value).toBe(1);
  const alone = gameModule.create(createTestContext({ seed: 9, meta: gameModule.meta, options: { vue: '2d', mode: 'ordinateur', niveau: 'facile' } }));
  expect(alone.robot).toBe(1);
  tapCell(alone, indexOf(2, 4));
  const turns = [alone.turn!.value];
  for (let i = 0; i < 8 / STEP; i++) {
    alone.update(STEP);
    if (alone.turn!.value !== turns.at(-1)) turns.push(alone.turn!.value);
  }
  expect(turns).toEqual([0, 1, 0]);
});

describe('a finger that was down before the turn has changed', () => {
  type Game = ReturnType<typeof gameModule.create>;
  const finger = (game: Game, phase: 'down' | 'move' | 'up' | 'cancel', index: number) => {
    const { x, y } = cellCenter(index);
    game.input({ type: 'pointer', phase, x, y });
  };
  const untilTurn = (game: Game, turn: 0 | 1) => {
    for (let i = 0; i < 600 && game.turn!.value !== turn; i++) game.update(STEP);
    expect(game.turn!.value).toBe(turn);
  };
  const create = (mode: string) => gameModule.create(createTestContext({ seed: 2, meta: gameModule.meta, options: { vue: '2d', mode } }));
  /** The squares where the player of the first or of the second move can play. */
  const after = applyMove(initialBoard(), 0, indexOf(2, 4))!.board;
  const [first, second] = legalMoves(after, 1).map(({ index }) => index);

  it('plays nothing for the other player, and leaves their cursor where it is, until it is down again', () => {
    const game = create('duo');
    tapCell(game, indexOf(2, 4));
    finger(game, 'down', first); // the disc still turns
    untilTurn(game, 1);
    const cursor = cursorCentre(game);
    const { value } = game.status;
    for (const phase of ['move', 'up'] as const) {
      finger(game, phase, second);
      advance(game, 1);
      expect([game.turn!.value, game.status.value, game.score.value]).toEqual([1, value, 4]);
      expect(cursorCentre(game)).toEqual(cursor);
    }
    // A mouse that hovers aims again, and the next touch plays.
    finger(game, 'move', second);
    expect(cursorCentre(game)).toEqual(cellCenter(second));
    tapCell(game, second);
    expect(game.status.value).toBe('1 disque retourné.');
  });

  it('aims again as soon as it slides, once the computer has played, and plays nothing until it is down again', () => {
    for (const from of [0, 1] as const) {
      const game = create('ordinateur');
      tapCell(game, indexOf(2, 4));
      untilTurn(game, from);
      finger(game, 'down', indexOf(0, 0)); // the disc of the player still turns, or the computer plays
      untilTurn(game, 1);
      untilTurn(game, 0);
      const [cursor, score, squares] = [cursorCentre(game), game.score.value, renderedBoard(game)];
      // The turn alone does nothing.
      advance(game, 1);
      expect(cursorCentre(game)).toEqual(cursor);
      for (let index = 0; index < 64; index++) {
        finger(game, 'move', index);
        expect(cursorCentre(game)).toEqual(cellCenter(index));
      }
      const legal = Array.from({ length: 64 }, (_, index) => index).find((index) => {
        const other = create('ordinateur');
        tapCell(other, indexOf(2, 4));
        untilTurn(other, 1);
        untilTurn(other, 0);
        tapCell(other, index);
        return other.score.value !== score;
      })!;
      finger(game, 'move', legal);
      finger(game, 'up', legal);
      advance(game, 1);
      expect([game.turn!.value, game.score.value, renderedBoard(game)]).toEqual([0, score, squares]);
      tapCell(game, legal);
      expect(game.score.value).toBeGreaterThan(score!);
    }
  });

  it('plays nothing either when the computer has answered meanwhile', () => {
    const game = create('ordinateur');
    tapCell(game, indexOf(2, 4));
    untilTurn(game, 1);
    finger(game, 'down', indexOf(0, 0));
    untilTurn(game, 0);
    const [score, squares] = [game.score.value, renderedBoard(game)];
    for (let index = 0; index < 64; index++) finger(game, 'move', index);
    finger(game, 'up', indexOf(4, 5));
    advance(game, 1);
    expect([game.turn!.value, game.score.value, renderedBoard(game)]).toEqual([0, score, squares]);
  });
});
