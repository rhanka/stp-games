/** The common round, on every game of the family. */
import { computed } from '@preact/signals';
import { describe, expect, it, vi } from 'vitest';
import type { GameInstance } from '../core/contract';
import { advance, checkTutorial, createRecordingRenderer, createTestContext, darkTestTheme, frenchFaults, press, tap, testTheme } from '../core/testing';
import { createRecordingRenderer3D } from '../gl3d/testing';
import { BoardRound } from './game';
import { createBoardGame } from './module';
import { boardGames, playRound } from './testing';
import * as common from './texts';
import { VIEW, WIDE_HEIGHT, placeOf } from './view';
import { createRoundMessage, toldBy } from '../shell/message';
import { placeWide } from '../shell/placeBoard';

const wait = (game: GameInstance, until: () => boolean, seconds = 20) => {
  for (let i = 0; i < seconds * 20 && !until(); i++) advance(game, 0.05);
  expect(until()).toBe(true);
};
const push = (game: GameInstance, name: 'undo' | 'hint') => {
  const { x, y, width, height } = placeOf(boardGames[0].size).buttons.find((button) => button.name === name)!;
  tap(game, x + width / 2, y + height / 2);
};
/** The number of pieces that are shown, and the marks around them, by the 2D view. */
const drawn = (game: GameInstance) => {
  const r = createRecordingRenderer(VIEW);
  game.render(r);
  return JSON.stringify(r.calls);
};

describe.each(boardGames.map((board) => [board.id, board] as const))('%s', (_, board) => {
  const module = createBoardGame(board);
  const start = (options: Record<string, string> = {}, seed = 1) => new BoardRound(board, createTestContext({ meta: module.meta, options, seed }));
  /** The cells of the first move of a new round. */
  const first = () => {
    const position = board.start();
    return position.steps(position.moves()[0]).map(({ cell }) => cell);
  };
  const playFirst = (game: BoardRound) => {
    for (const cell of first()) {
      const { x, y } = game.centre(cell);
      tap(game, x, y);
    }
  };

  it('has a tutorial that can be played, and texts that speak to the player', () => {
    expect(checkTutorial(module)).toEqual([]);
    expect(frenchFaults(module.meta)).toEqual([]);
    expect(frenchFaults(common.fr)).toEqual([]);
  });

  it.each(['2d', '3d'])('plays the cell that is touched, and the computer answers: %s', (vue) => {
    const game = start({ vue });
    advance(game, 2);
    playFirst(game);
    expect(game.turn.value).toBe(1);
    expect(game.status.value).toBe(common.texts.thinking);
    wait(game, () => game.turn.value === 0);
    expect(game.outcome.value).toBeNull();
  });

  /** A round for two where the first two places refuse a touch. */
  const refusing = () => {
    const game = start({ mode: 'duo', vue: '2d' });
    advance(game, 2);
    const places = Array.from({ length: board.size.columns * board.size.rows }, (_, cell) => cell).filter((cell) => board.isCell?.(cell) ?? true).slice(0, 2);
    const touch = (cell: number) => {
      const { x, y } = game.centre(cell);
      tap(game, x, y);
      advance(game, 2);
      return drawn(game);
    };
    // Where a piece can enter, this fills them.
    for (const cell of places) touch(cell);
    // What was said of them is over.
    press(game, 'left');
    game.fit({ width: VIEW.width, height: VIEW.height, wide: false, over: { left: 0, right: 0 } });
    return { game, places, touch };
  };
  const placeName = (cell: number) => common.texts.notAt(Math.floor(cell / board.size.columns) + 1, (cell % board.size.columns) + 1);

  it('marks each place that it refuses, and says each refusal, the same place included', () => {
    const { game, places: [one, two], touch } = refusing();
    const said: string[] = [];
    const stop = game.status.subscribe((status) => said.push(status));
    said.length = 0;
    const seen = [touch(one), touch(two), touch(two)];
    stop();
    // On the paper, the short sentence alone.
    expect(toldBy(game)).toMatchObject({ status: '', hint: expect.stringContaining(common.texts.notHere) });
    push(game, 'hint');
    expect(toldBy(game)).toMatchObject({ status: game.status.value, hint: '' });
    expect(said.filter((text) => text.startsWith(placeName(one)) || text.startsWith(placeName(two)))).toEqual([placeName(one), placeName(two), `${placeName(two)} `]);
    expect(seen[0]).not.toBe(seen[1]);
    expect(seen[1]).toBe(seen[2]);
  });

  it('opens the paper again at each refusal, once a touch has closed it', () => {
    const { game, places: [one, two], touch } = refusing();
    const paper = createRoundMessage();
    // As the page does: it tells only what has changed.
    const told = computed(() => toldBy(game));
    let before = '';
    const stop = told.subscribe((now) => {
      if (JSON.stringify(now) !== before) paper.tell(now);
      before = JSON.stringify(now);
    });
    for (const cell of [one, two, two, one]) {
      paper.close();
      expect(paper.shown.value).toBeNull();
      touch(cell);
      expect(paper.shown.value?.hint).toContain(common.texts.notHere);
    }
    stop();
    paper.stop();
  });

  it.each<[string, (game: BoardRound) => void]>([
    ['a turn of the view', ({ view }) => { view.turn({ key: 'right', phase: 'down' }); view.turn({ key: 'right', phase: 'up' }); }],
    ['another view', ({ view }) => { view.show('3d'); view.show('2d'); }],
    ['a new size', (game) => game.fit({ width: VIEW.width, height: VIEW.height, wide: false, over: { left: 0, right: 0 } })],
    ['the keyboard', (game) => press(game, 'secondary')],
  ])('no longer marks the refused place after %s, and the keyboard does not start from it', (_, change) => {
    const { game, places: [one], touch } = refusing();
    const marked = (game as unknown as { scene(): { aimed: number | null } });
    touch(one);
    expect(marked.scene().aimed).toBe(one);
    change(game);
    expect(marked.scene().aimed).toBeNull();
  });

  it('lets the computer start, and gives a whole turn back', () => {
    const game = start({ debut: 'ordinateur', vue: '2d' });
    expect(game.robot).toBe(0);
    wait(game, () => game.turn.value === 1);
    advance(game, 1);
    // Any press, for what is said at the start.
    tap(game, 1, 459);
    const before = game.status.value;
    push(game, 'undo');
    expect(game.status.value).toBe(before);
    push(game, 'hint');
    wait(game, () => game.status.value !== common.texts.searching);
    expect(game.turn.value).toBe(1);
  });

  it('gives a hint in less than a second of steps', () => {
    const game = start({ mode: 'duo', vue: '2d' });
    playFirst(game);
    push(game, 'hint');
    expect(game.status.value).toBe(common.texts.searching);
    wait(game, () => game.status.value !== common.texts.searching, 1);
  });

  it('says what a side of its own has to do, until the first press', () => {
    const { sides } = board.texts;
    if (!sides) return;
    for (const [debut, goal] of [['toi', sides.goals[0]], ['ordinateur', sides.goals[1]]]) {
      const game = start({ debut, vue: '2d' });
      expect(game.status.value).toBe(goal);
      wait(game, () => game.turn.value !== game.robot);
      expect(game.status.value).toBe(goal);
      expect([...goal].length).toBeLessThanOrEqual(38);
      tap(game, 1, 459);
      expect(game.status.value).not.toBe(goal);
    }
  });

  it('takes a touch where the only piece goes', () => {
    const position = board.start();
    const moves = position.moves().map((move) => position.steps(move));
    if (moves[0][0].does !== 'lift' || new Set(moves.map(([{ cell }]) => cell)).size > 1) return;
    const game = start({ mode: 'duo', vue: '2d' });
    for (const { cell } of moves[0].slice(1)) {
      const { x, y } = game.centre(cell);
      tap(game, x, y);
    }
    expect(game.saves.value).toBe(moves[0].map(({ cell }) => cell).join('-'));
  });

  it('lets each one start in turn, once a round is over', () => {
    const next = (progress: string, options = {}) => new BoardRound(board, { ...createTestContext({ meta: module.meta, options }), progress }).robot;
    expect([next(''), next('toi'), next('ordinateur')]).toEqual([1, 0, 1]);
    expect([next('toi', { debut: 'toi' }), next('ordinateur', { debut: 'ordinateur' })]).toEqual([1, 0]);
  });

  it('keeps the round, and goes on with it', () => {
    const game = start({ vue: '2d' });
    expect(game.saves.value).toBe('');
    playFirst(game);
    wait(game, () => game.turn.value === 0);
    const kept = game.saves.value;
    expect(kept.split(' ').length).toBe(2);
    const resumed = (prepared: string) => new BoardRound(board, createTestContext({ meta: module.meta, options: { vue: '2d' }, prepared }));
    const pieces = (one: BoardRound) => (one as unknown as { shown: number[] }).shown;
    expect(resumed(kept).saves.value).toBe(kept);
    expect(pieces(resumed(kept))).toEqual(pieces(game));
    // A damaged text goes on from what can be read.
    expect(resumed(`${kept} 999-1 0`).saves.value).toBe(kept);
    push(game, 'undo');
    expect(game.saves.value).toBe(' ');
    expect(pieces(resumed(' '))).toEqual(pieces(start()));
  });

  describe('a kept round', () => {
    /** The first moves of a round, as they are kept. */
    const some = (count: number) => {
      const position = board.start();
      return Array.from({ length: count }, () => {
        const [move] = position.moves();
        const cells = position.steps(move).map(({ cell }) => cell).join('-');
        position.play(move);
        return cells;
      });
    };
    const open = (prepared: string, options = {}) => new BoardRound(board, createTestContext({ meta: module.meta, options: { mode: 'duo', vue: '2d', ...options }, prepared }));
    /** What is said, each time it changes: that is what a screen reader reads. */
    const heard = (game: BoardRound) => {
      const said: string[] = [];
      game.status.subscribe((text) => said.push(text));
      return said;
    };

    it('that cannot be read starts anew, and says so once, until the first gesture', () => {
      for (const text of ['#%!', '999 0', 'NaN-3']) {
        const game = open(text);
        const said = heard(game);
        advance(game, 3);
        expect(said).toEqual([common.texts.damaged]);
        expect(game.turn.value).toBe(0);
        playFirst(game);
        expect(said.lastIndexOf(common.texts.damaged)).toBe(0);
        expect(said.length).toBeGreaterThan(1);
      }
      // The computer that starts does not hide it.
      const game = open('#%!', { mode: 'ordinateur', debut: 'ordinateur' });
      const said = heard(game);
      advance(game, 2);
      expect(said).toEqual([common.texts.damaged]);
      // There is time to read it; once the computer has answered, it is the player's turn.
      wait(game, () => game.turn.value === 1);
      expect(said).toHaveLength(2);
      expect(said[1]).not.toBe(common.texts.damaged);
    });

    it('any first press takes the message away', () => {
      const presses: ((game: BoardRound) => void)[] = [(game) => tap(game, 1, 459), (game) => press(game, 'left'), (game) => push(game, 'undo')];
      for (const first of presses) {
        const game = open('#%!');
        first(game);
        expect(game.status.value).not.toBe(common.texts.damaged);
      }
    });

    it('that is over, with more text behind it, shows its end', () => {
      const { text, end } = playRound(board, ['facile', 'facile'], 3);
      const game = open(`${text} 0 1`);
      expect(end).not.toBeNull();
      expect(game.saves.value).toBe(text);
      wait(game, () => game.outcome.value !== null);
      expect(game.outcome.value!.message).toContain(board.texts.reasons[end!.reason]);
    });

    it('that is cut short goes on from its last move that can be read, and says so', () => {
      const game = open([...some(4), '99'].join(' '));
      const said = heard(game);
      advance(game, 3);
      expect(game.saves.value).toBe(some(4).join(' '));
      expect(said).toEqual([common.texts.earlier]);
      push(game, 'undo');
      expect(said.lastIndexOf(common.texts.earlier)).toBe(0);
      expect(said.length).toBeGreaterThan(1);
    });

    it('that is sound says nothing of it', () => {
      for (const text of ['', ' ', some(1).join(' '), some(5).join(' ')]) {
        expect([common.texts.damaged, common.texts.earlier]).not.toContain(open(text).status.value);
      }
    });
  });

  it('takes a touch just outside the outer cells', () => {
    const game = start({ mode: 'duo', vue: '2d' });
    const moves = board.start().moves().map((move) => board.start().steps(move));
    const cells = moves.map(([{ cell }]) => cell);
    const { layout } = placeOf(board.size);
    const lowest = cells.reduce((a, b) => (Math.floor(b / board.size.columns) > Math.floor(a / board.size.columns) ? b : a));
    if (Math.floor(lowest / board.size.columns) < board.size.rows - 1) return;
    const { x, y } = game.centre(lowest);
    expect(y).toBeCloseTo(layout.y + (board.size.rows - 1) * layout.cell);
    tap(game, x, Math.min(y + 32, 408));
    // The other gestures of the move, if there are any.
    for (const { cell } of moves.find(([first]) => first.cell === lowest)!.slice(1)) tap(game, game.centre(cell).x, game.centre(cell).y);
    expect(game.saves.value.split('-')[0]).toBe(String(lowest));
  });

  it('takes moves back to the first one, for two and against the computer', () => {
    for (const mode of ['duo', 'ordinateur']) {
      const game = start({ mode, vue: '2d' });
      const empty = drawn(game);
      playFirst(game);
      if (mode === 'ordinateur') wait(game, () => game.turn.value === 0);
      advance(game, 2);
      expect(drawn(game)).not.toBe(empty);
      push(game, 'undo');
      advance(game, 2);
      expect(game.turn.value).toBe(0);
      expect(drawn(game)).toBe(empty);
      push(game, 'undo');
      expect(drawn(game)).toBe(empty);
    }
  });

  it('shows each piece once after a whole turn is taken back, wherever the round is', () => {
    const game = start({ vue: '2d', niveau: 'facile' });
    const inside = game as unknown as { choices: readonly { steps: readonly { cell: number }[] }[]; choose(cell: number): boolean; shown: number[]; playback: { pieces: readonly { square: number }[] } };
    for (let i = 0; i < 24 && !game.outcome.value; i++) {
      wait(game, () => game.turn.value === 0 || game.outcome.value !== null);
      if (inside.choices.length === 0) break;
      for (const { cell } of inside.choices[(i * 5) % inside.choices.length].steps) inside.choose(cell);
      wait(game, () => game.turn.value === 0 || game.outcome.value !== null);
      if (i % 3 > 0 || game.outcome.value) continue;
      push(game, 'undo');
      advance(game, 3);
      const cells = inside.shown.flatMap((piece, cell) => (piece ? [cell] : []));
      expect(inside.playback.pieces.map(({ square }) => square).sort((a, b) => a - b), `turn ${i}`).toEqual(cells);
    }
  });

  it('plays the hints of the computer to the end of a round, for two', () => {
    const game = start({ mode: 'duo', vue: '2d' });
    const pick = vi.fn();
    for (let i = 0; i < 400 && !game.outcome.value; i++) {
      // Not the hints themselves, which are slow: any move, by its gestures.
      const { choices } = game as unknown as { choices: readonly { steps: readonly { cell: number }[] }[] };
      if (choices.length > 0) for (const { cell } of choices[(i * 7) % choices.length].steps) (game as unknown as { choose(cell: number): boolean }).choose(cell);
      pick(game.status.value);
      advance(game, 1);
    }
    wait(game, () => game.outcome.value !== null);
    expect(['finished', 'draw']).toContain(game.outcome.value!.result);
    for (const [status] of pick.mock.calls) expect([...status].length, status).toBeLessThanOrEqual(38);
  });

  it('can be played with the keyboard alone, buttons included', () => {
    const game = start({ mode: 'duo', vue: '2d' });
    for (let i = 0; i < 400 && game.turn.value === 0; i++) press(game, i % 2 === 0 ? 'primary' : i % 7 === 1 ? 'right' : i % 5 === 1 ? 'up' : 'left');
    expect(game.turn.value).toBe(1);
    for (let i = 0; i < 30; i++) press(game, 'down');
    press(game, 'primary');
    expect(game.turn.value).toBe(0);
    press(game, 'right');
    press(game, 'primary');
    expect(game.status.value).toBe(common.texts.searching);
  });

  it('gives the same round for the same seed', () => {
    const play = () => {
      const game = start({ niveau: 'moyen', vue: '2d' }, 9);
      playFirst(game);
      wait(game, () => game.turn.value === 0);
      advance(game, 2);
      return drawn(game);
    };
    expect(play()).toBe(play());
  });

  it('draws both views in both lights, with no small text, and few triangles', () => {
    for (const theme of [testTheme, darkTestTheme]) {
      const game = start({ mode: 'duo' });
      playFirst(game);
      advance(game, 1);
      const r3 = createRecordingRenderer3D({ ...VIEW, theme }).record(game);
      expect(r3.stats().triangles).toBeLessThan(60_000);
      const r = Object.assign(createRecordingRenderer(VIEW), { theme });
      game.render(r);
      for (const call of r.calls) if (call.method === 'text') expect(call.args[3]).toBeGreaterThanOrEqual(12);
    }
  });
});

describe('a screen held flat', () => {
  // Phones, then tablets, in a round and in a lesson, whose bar is above the stage.
  it.each([[568, 320], [640, 360], [740, 360], [844, 390], [1024, 768], [1280, 720], [1280, 800]])('has letters of 12 px and buttons of 44 px, clear of the page: %d x %d', (across, tall) => {
    for (const lesson of [false, true]) {
      const { shape, scale } = placeWide({ width: across - 24, height: tall - 24 - (lesson ? 60 : 0) }, WIDE_HEIGHT, { width: 100, height: 228 }, !lesson);
      const { plates, buttons, letter } = placeOf(boardGames[0].size, shape);
      expect(letter * scale).toBeGreaterThanOrEqual(12);
      for (const { width, height } of buttons) expect(Math.min(width, height) * scale).toBeGreaterThanOrEqual(44);
      const column = [...plates, ...buttons];
      // A message of one line; on the lowest phone, the second line of a long one is over the first plate while it lasts.
      expect(plates[0].y).toBeGreaterThanOrEqual(shape.over.left * 0.85);
      column.slice(1).forEach(({ y }, i) => expect(y).toBeGreaterThanOrEqual(column[i].y + column[i].height));
      expect(column.at(-1)!.y + column.at(-1)!.height).toBeLessThanOrEqual(shape.height);
    }
  });
});

it('captures the piece under the one that lands before writing the mover', () => {
  const board = boardGames[0];
  const game = new BoardRound(board, createTestContext({ meta: createBoardGame(board).meta, options: { mode: 'duo', vue: '2d' } }));
  const inside = game as unknown as { shown: number[]; done: { does: string; cell: number }[]; make(step: { does: string; cell: number; over?: number }): unknown[] };
  inside.shown[0] = 1;
  inside.shown[1] = 2;
  inside.done = [{ does: 'lift', cell: 0 }];
  expect(inside.make({ does: 'land', cell: 1, over: 1 })).toEqual([
    { type: 'captured', piece: 2, at: 1 },
    { type: 'moved', piece: 1, from: 0, to: 1, jumps: false },
  ]);
  expect(inside.shown.slice(0, 2)).toEqual([0, 1]);
});

it('highlights land captures where over equals cell as victims', () => {
  const board = boardGames[0];
  const game = new BoardRound(board, createTestContext({ meta: createBoardGame(board).meta, options: { mode: 'duo', vue: '2d' } }));
  const inside = game as unknown as {
    done: { does: string; cell: number }[];
    choices: { move: number; steps: readonly { does: string; cell: number; over?: number }[] }[];
    scene(): { victims: number[] };
  };
  inside.done = [{ does: 'lift', cell: 0 }];
  inside.choices = [
    { move: 0, steps: [{ does: 'lift', cell: 0 }, { does: 'land', cell: 1, over: 1 }] },
    { move: 1, steps: [{ does: 'lift', cell: 0 }, { does: 'land', cell: 2, over: 1 }] },
    { move: 2, steps: [{ does: 'lift', cell: 0 }, { does: 'land', cell: 3 }] },
  ];
  expect(inside.scene().victims).toEqual([1]);
});
