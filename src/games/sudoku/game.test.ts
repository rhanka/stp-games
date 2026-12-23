import { describe, expect, it, vi } from 'vitest';
import type { Action, GameInstance } from '../../core/contract';
import { createRandom } from '../../core/random';
import { STEP, advance, createEar, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import { WIN_SECONDS, createSudoku, type SudokuGame, type SudokuInit } from './game';
import { drawPuzzle, levelsOf } from './grids';
import sudoku from './index';
import { PANEL_KEYS, PLAY_KEYS, cellBox, type KeyId } from './layout';
import { SIZES, colOf, geometryOf, rowOf, uniqueSolution, type Size } from './rules';
import type { Level } from './techniques';
import { fr } from './texts';
import { energyOf } from '../../shell/catalogue/organise';

const { status: say } = fr;
const TOO_HARD = [...'800000000003600000070090200050007000000045700000100030001000068008500010090000400'].map(Number);

/** A game with its solution at hand, played through real events only. */
function table(size: Size, level: Level = 'easy', seed = 3, init: Partial<SudokuInit> = {}) {
  const puzzle = init.puzzle ?? drawPuzzle(createRandom(seed), size, level);
  const game = createSudoku({ mode: 'digits', markConflicts: true, texts: fr, ...init, puzzle });
  return drive(game, puzzle.solution, puzzle.givens);
}

function drive(game: SudokuGame, solution: readonly number[], givens: readonly number[]) {
  const { state } = game;
  const { size } = state;
  const cellPoint = (cell: number) => {
    const { x, y, pitch } = cellBox(size, cell);
    return { x: x + pitch / 2, y: y + pitch / 2 };
  };
  const keyPoint = (id: KeyId) => {
    const key = [...PLAY_KEYS[size], ...PANEL_KEYS].find((candidate) => candidate.id === id)!;
    return { x: key.x + key.width / 2, y: key.y + key.height / 2 };
  };
  const point = (at: { x: number; y: number }, phase: 'down' | 'move' | 'up' | 'cancel') => game.input({ type: 'pointer', phase, ...at });
  return {
    game,
    state,
    solution,
    givens,
    empties: givens.flatMap((value, cell) => (value ? [] : [cell])),
    wrongFor: (cell: number) => (solution[cell] % size) + 1,
    cellPoint,
    keyPoint,
    point,
    status: () => game.status.value,
    cell: (cell: number) => tap(game, cellPoint(cell).x, cellPoint(cell).y),
    key: (id: KeyId) => tap(game, keyPoint(id).x, keyPoint(id).y),
    keys: (...actions: Action[]) => actions.forEach((action) => press(game, action)),
  };
}

type Table = ReturnType<typeof table>;

/** Moves the keyboard selection to a cell with the arrows. */
function walkTo({ state, keys }: Table, cell: number) {
  if (state.selected === null) keys('right');
  const { size } = state;
  while (rowOf(state.selected!, size) > rowOf(cell, size)) keys('up');
  while (rowOf(state.selected!, size) < rowOf(cell, size)) keys('down');
  while (colOf(state.selected!, size) > colOf(cell, size)) keys('left');
  while (colOf(state.selected!, size) < colOf(cell, size)) keys('right');
  expect(state.selected).toBe(cell);
}

/** Moves the keyboard focus from the digits or the board to a key, with the arrows alone. */
function focusKey({ state, keys }: Table, id: KeyId) {
  for (let i = 0; state.focus === null && i < 10; i++) keys('down');
  const all = PLAY_KEYS[state.size];
  const row = all.find((key) => key.id === id)!.row;
  const rowNow = () => all.find((key) => key.id === state.focus)!.row;
  while (rowNow() < row) keys('down');
  while (rowNow() > row) keys('up');
  for (let i = 0; state.focus !== id && i < 5; i++) keys('right');
  for (let i = 0; state.focus !== id && i < 5; i++) keys('left');
  expect(state.focus).toBe(id);
}

describe('full rounds', () => {
  it.each(SIZES)('is won by touch, cell then digit: %d', (size) => {
    const t = table(size);
    for (const cell of t.empties) {
      expect(t.game.outcome.value).toBeNull();
      t.cell(cell);
      t.key(t.solution[cell]);
    }
    expect(t.state.grid).toEqual(t.solution);
    expect(t.status()).toBe(say.won);
    expect(t.game.outcome.value).toBeNull(); // the animation is still running
    advance(t.game, WIN_SECONDS + 0.1);
    expect(t.game.outcome.value).toEqual({ result: 'won', message: fr.outcome });
    expect(t.game.score.value).toBeNull();
  });

  it('is won by touch, digit then cells', () => {
    const t = table(6);
    t.key('digitFirst');
    for (let value = 1; value <= 6; value++) {
      t.key(value);
      for (const cell of t.empties) if (t.solution[cell] === value) t.cell(cell);
    }
    advance(t.game, 1);
    expect(t.game.outcome.value?.result).toBe('won');
  });

  it.each(SIZES)('is won by keyboard alone: %d', (size) => {
    const t = table(size);
    for (const cell of t.empties) {
      walkTo(t, cell);
      t.keys('primary');
      focusKey(t, t.solution[cell]);
      t.keys('primary');
      expect(t.state.grid[cell]).toBe(t.solution[cell]);
    }
    advance(t.game, 1);
    expect(t.game.outcome.value?.result).toBe('won');
  });

  it('is won through the module of the shell, by hints alone', () => {
    const { meta } = sudoku;
    const game: GameInstance = sudoku.create(createTestContext({ seed: 5, meta, options: { size: '9', level9: 'hard' } }));
    const { x, y, width, height } = PANEL_KEYS[1];
    const hint = PLAY_KEYS[9].find(({ id }) => id === 'hint')!;
    for (let i = 0; i < 400 && !game.outcome.value; i++) {
      tap(game, hint.x + 20, hint.y + 20);
      tap(game, x + width / 2, y + height / 2);
      game.update(STEP);
    }
    advance(game, 1);
    expect(game.outcome.value?.result).toBe('won');
  });
});

describe('cell first', () => {
  it('writes nothing until a cell is chosen', () => {
    const t = table(9);
    expect(t.state.selected).toBeNull();
    t.key(5);
    t.key('erase');
    expect(t.state.grid).toEqual(t.givens);
    expect(t.status()).toBe(say.cellFirst);
  });

  it('never writes when another cell is chosen, and never replaces a digit there', () => {
    const t = table(9);
    const [a, b, c] = t.empties;
    t.cell(a);
    t.key(5);
    t.cell(b);
    expect(t.state.grid[b]).toBe(0);
    t.key(3);
    expect([t.state.grid[a], t.state.grid[b]]).toEqual([5, 3]);
    t.cell(a);
    t.cell(b);
    t.cell(c);
    expect([a, b, c].map((cell) => t.state.grid[cell])).toEqual([5, 3, 0]);
  });

  it('writes in the selected cell even after the mouse has hovered over others', () => {
    const t = table(9);
    const [a] = t.empties;
    t.cell(a);
    for (const cell of [20, 40, 60, 80]) {
      t.point(t.cellPoint(cell), 'move');
      expect(t.state.selected).toBe(a);
      expect(t.state.hot).toBeNull();
    }
    t.key(5);
    expect(t.state.grid.flatMap((value, cell) => (value === t.givens[cell] ? [] : [[cell, value]]))).toEqual([[a, 5]]);
    t.point(t.cellPoint(80), 'move');
    t.key('erase');
    expect(t.state.grid).toEqual(t.givens);
  });

  it('keeps the starting cells and says so', () => {
    const t = table(4);
    const given = t.givens.findIndex((value) => value !== 0);
    t.cell(given);
    t.key(t.wrongFor(given));
    expect(t.status()).toBe(say.given);
    t.key('erase');
    expect(t.state.grid).toEqual(t.givens);
    expect(t.state.canUndo).toBe(false);
  });
});

describe('gestures', () => {
  it('chooses the cell under the finger at the release, and shows it before', () => {
    const t = table(9);
    const [a, b] = t.empties;
    t.point(t.cellPoint(a), 'down');
    expect(t.state.hot).toEqual({ cell: a });
    t.point(t.cellPoint(b), 'move');
    expect(t.state.hot).toEqual({ cell: b });
    expect(t.state.selected).toBeNull();
    t.point(t.cellPoint(b), 'up');
    t.game.input({ type: 'swipe', direction: 'right' });
    expect(t.state.selected).toBe(b);
    expect(t.state.grid).toEqual(t.givens);
  });

  it('plays the highlighted digit at the release', () => {
    const t = table(9);
    const [a] = t.empties;
    t.cell(a);
    t.point(t.keyPoint(4), 'down');
    t.point(t.keyPoint(5), 'move');
    expect(t.state.hot).toEqual({ key: 5 });
    expect(t.state.grid[a]).toBe(0);
    t.point(t.keyPoint(5), 'up');
    expect(t.state.grid[a]).toBe(5);
  });

  it('does nothing when the gesture goes from the board to the keys', () => {
    const t = table(9);
    const [a, b] = t.empties;
    t.point(t.cellPoint(a), 'down');
    t.point(t.cellPoint(b), 'move');
    t.point(t.keyPoint(5), 'move');
    expect(t.state.hot).toBeNull();
    t.point(t.keyPoint(5), 'up');
    expect(t.state.grid).toEqual(t.givens);
    expect(t.state.selected).toBeNull();
  });

  it('does nothing when the gesture goes from a key to the board, even with a digit picked', () => {
    const t = table(9);
    const [a] = t.empties;
    t.key('digitFirst');
    t.key(5);
    for (const from of ['notes', 'undo', 5] as const) {
      t.point(t.keyPoint(from), 'down');
      t.point(t.cellPoint(a), 'move');
      expect(t.state.hot).toBeNull();
      t.point(t.cellPoint(a), 'up');
      expect(t.state).toMatchObject({ grid: t.givens, selected: null, notesOn: false, tool: 5 });
    }
  });

  it('drops a cancelled gesture, and a release without a press', () => {
    const t = table(9);
    const [a, b] = t.empties;
    t.point(t.cellPoint(a), 'down');
    t.point(t.cellPoint(a), 'cancel');
    expect(t.state.hot).toBeNull();
    t.point(t.cellPoint(b), 'up');
    expect(t.state.selected).toBeNull();
  });
});

describe('digit first', () => {
  it('writes the picked digit in each chosen cell, and changes digit without writing', () => {
    const t = table(9);
    const [a, b, c] = t.empties;
    t.key('digitFirst');
    expect(t.state.digitFirst).toBe(true);
    expect(t.status()).toBe(say.toolFirst.digits);
    t.key(5);
    expect(t.state).toMatchObject({ tool: 5, grid: t.givens });
    t.cell(a);
    t.cell(b);
    t.key(3);
    expect(t.state.tool).toBe(3);
    t.cell(c);
    expect([a, b, c].map((cell) => t.state.grid[cell])).toEqual([5, 5, 3]);
  });

  it('can pick a digit while a starting cell is selected', () => {
    const t = table(9);
    t.cell(t.givens.findIndex((value) => value !== 0));
    t.key('digitFirst');
    t.key(5);
    expect(t.state.tool).toBe(5);
    t.cell(t.empties[0]);
    expect(t.state.grid[t.empties[0]]).toBe(5);
  });

  it('erases the chosen cells with the eraser', () => {
    const t = table(9);
    const [a, b] = t.empties;
    t.key('digitFirst');
    t.key(5);
    t.cell(a);
    t.key('erase');
    expect(t.state).toMatchObject({ tool: 'erase' });
    expect(t.state.grid[a]).toBe(5);
    t.cell(b);
    t.cell(a);
    expect(t.state.grid).toEqual(t.givens);
  });

  it('is left by its button, or puts the digit down when it is chosen again', () => {
    const t = table(9);
    const [a] = t.empties;
    t.key('digitFirst');
    t.key(5);
    t.key(5);
    expect(t.state.tool).toBeNull();
    t.cell(a);
    expect(t.state.grid[a]).toBe(0);
    t.key(5);
    t.key('digitFirst');
    expect(t.state).toMatchObject({ digitFirst: false, tool: null });
    t.cell(t.empties[1]);
    expect(t.state.grid).toEqual(t.givens);
  });

  it('is never entered by writing a digit, with or without notes', () => {
    const t = table(9);
    const [a, b] = t.empties;
    t.cell(a);
    t.key(5);
    t.key('notes');
    t.cell(b);
    expect(t.state).toMatchObject({ digitFirst: false, tool: null });
    expect(t.state.notes[b]).toBe(0);
  });

  it('works by keyboard', () => {
    const t = table(9);
    const [a, b] = t.empties;
    walkTo(t, a);
    focusKey(t, 'digitFirst');
    t.keys('primary');
    focusKey(t, 5);
    t.keys('primary');
    expect(t.state).toMatchObject({ tool: 5, focus: null, grid: t.givens });
    walkTo(t, b);
    expect(t.state.grid).toEqual(t.givens);
    t.keys('primary');
    expect(t.state.grid[b]).toBe(5);
  });
});

describe('keyboard', () => {
  it('stays on the grid at its edges, goes down to the keys from the last row, and comes back to the same cell', () => {
    const t = table(9);
    walkTo(t, 0);
    t.keys('up', 'left');
    expect(t.state.selected).toBe(0);
    walkTo(t, 80);
    t.keys('right');
    expect(t.state).toMatchObject({ selected: 80, focus: null });
    t.keys('down');
    expect(t.state).toMatchObject({ selected: 80, focus: 'hint' });
    t.keys('down', 'down', 'down', 'right');
    expect(t.state).toMatchObject({ selected: 80, focus: 'erase' });
    t.keys('up', 'up', 'up');
    expect(t.state).toMatchObject({ selected: 80, focus: null, grid: t.givens });
  });

  it('reaches a digit without writing the ones before it, nor touching the notes around', () => {
    const t = table(9);
    const [a] = t.empties;
    const near = geometryOf(9).peers[a].find((cell) => !t.givens[cell])!;
    t.key('notes');
    t.cell(near);
    for (const value of [1, 2, 3, 4]) t.key(value);
    t.key('notes');
    walkTo(t, a);
    t.keys('primary');
    focusKey(t, 1);
    for (const digit of [1, 2, 3, 4]) {
      expect(t.state.focus).toBe(digit);
      t.keys('right');
    }
    expect(t.state.grid).toEqual(t.givens);
    t.keys('primary');
    expect(t.state.grid[a]).toBe(5);
    expect(t.state.focus).toBeNull();
    expect(t.state.notes[near]).toBe(0b11110);
  });

  it('writes several notes, then leaves the mode', () => {
    const t = table(9);
    const [a] = t.empties;
    walkTo(t, a);
    // Going through the digits keeps the cell.
    t.keys('primary');
    focusKey(t, 'notes');
    t.keys('primary');
    expect(t.state.notesOn).toBe(true);
    for (const value of [2, 7]) {
      focusKey(t, value);
      t.keys('primary');
    }
    expect(t.state.selected).toBe(a);
    expect(t.state.notes[a]).toBe((1 << 2) | (1 << 7));
    focusKey(t, 'notes');
    t.keys('primary');
    expect(t.state.notesOn).toBe(false);
  });

  it('reaches undo and the hint even after moves', () => {
    const t = table(9);
    const [a] = t.empties;
    walkTo(t, a);
    t.keys('primary');
    focusKey(t, t.solution[a]);
    t.keys('primary');
    focusKey(t, 'undo');
    t.keys('primary');
    expect(t.state.grid).toEqual(t.givens);
    focusKey(t, 'hint');
    t.keys('primary');
    expect(t.state).toMatchObject({ focus: 'apply', grid: t.givens });
    expect(t.state.hint).not.toBeNull();
    t.keys('left', 'primary');
    expect(t.state).toMatchObject({ hint: null, focus: null, grid: t.givens });
    focusKey(t, 'hint');
    t.keys('primary', 'primary');
    expect(t.state.grid.filter(Boolean)).toHaveLength(t.givens.filter(Boolean).length + 1);
  });

  it('erases with secondary, and does nothing else with it', () => {
    const t = table(9);
    const [a, b] = t.empties;
    t.keys('secondary');
    expect(t.state).toMatchObject({ grid: t.givens, hint: null });
    t.cell(a);
    t.key(5);
    t.cell(b);
    t.keys('secondary');
    expect(t.state.grid[a]).toBe(5);
    expect(t.status()).toBe(say.nothingToErase);
    t.cell(a);
    t.keys('secondary', 'secondary', 'secondary');
    expect(t.state).toMatchObject({ grid: t.givens, hint: null });
  });
});

describe('notes and undo', () => {
  it('gives back the notes, the pruned ones as well, step by step without limit', () => {
    const t = table(9);
    const { state } = t;
    const [a] = t.empties;
    const near = geometryOf(9).peers[a].find((cell) => !t.givens[cell])!;
    const history: string[] = [];
    const step = (play: () => void) => {
      history.push(JSON.stringify([state.grid, state.notes]));
      play();
      expect(JSON.stringify([state.grid, state.notes])).not.toBe(history[history.length - 1]);
    };
    t.key('notes');
    t.cell(near);
    step(() => t.key(5));
    step(() => t.key(6));
    t.cell(a);
    step(() => t.key(8));
    t.key('notes');
    step(() => t.key(5));
    expect(state.notes[a]).toBe(0);
    expect(state.notes[near]).toBe(1 << 6);
    step(() => t.key('erase'));
    for (let i = 0; i < 60; i++) step(() => t.key(i % 2 ? 1 : 2));
    while (history.length) {
      t.key('undo');
      expect(JSON.stringify([state.grid, state.notes])).toBe(history.pop());
    }
    expect(state.canUndo).toBe(false);
    t.key('undo');
    expect(t.status()).toBe(say.nothingToUndo);
  });

  it('refuses a note in a filled cell', () => {
    const t = table(9);
    const [a] = t.empties;
    t.cell(a);
    t.key(5);
    t.key('notes');
    t.key(6);
    expect(t.state.grid[a]).toBe(5);
    expect(t.status()).toBe(say.filled);
  });
});

describe('conflicts', () => {
  it('names the right box and marks the cells, unless the option is off', () => {
    const puzzle = { size: 6 as const, givens: [1, ...Array<number>(35).fill(0)], solution: Array<number>(36).fill(1) };
    for (const markConflicts of [true, false]) {
      const t = table(6, 'easy', 1, { puzzle, markConflicts });
      // Cells 4 and 11 share the top right box only.
      t.cell(4);
      t.key(5);
      t.cell(11);
      t.key(5);
      expect(t.status()).toBe(markConflicts ? 'Deux 5, bloc en haut à droite.' : say.placed(fr.symbol('digits', 5)));
      expect([...t.state.conflicts]).toEqual(markConflicts ? [4, 11] : []);
    }
    const nine = table(9, 'easy', 1, { puzzle: { size: 9, givens: [1, ...Array<number>(80).fill(0)], solution: Array<number>(81).fill(1) } });
    nine.cell(27);
    nine.key(5);
    nine.cell(37);
    nine.key(5);
    expect(nine.status()).toBe('Deux 5, bloc au milieu à gauche.');
  });

  it('says that a full grid still has a mistake when conflicts are not marked', () => {
    const t = table(4, 'easy', 3, { markConflicts: false });
    const last = t.empties[t.empties.length - 1];
    for (const cell of t.empties) {
      t.cell(cell);
      t.key(cell === last ? t.wrongFor(cell) : t.solution[cell]);
    }
    expect(t.status()).toBe(say.fullButWrong);
    advance(t.game, 2);
    expect(t.game.outcome.value).toBeNull();
  });
});

describe('hints', () => {
  const levels = SIZES.flatMap((size) => levelsOf(size).map((level) => ({ size, level })));

  /** Plays one hint and checks that it helps: a right digit, or notes without the right value removed. */
  function playHint(t: Table) {
    const before = JSON.stringify([t.state.grid, t.state.notes]);
    t.key('hint');
    const { hint } = t.state.hint!;
    expect(JSON.stringify([t.state.grid, t.state.notes])).toBe(before);
    t.key('apply');
    expect(t.state.hint).toBeNull();
    t.state.grid.forEach((value, cell) => value && expect(value).toBe(t.solution[cell]));
    if (hint.kind === 'eliminate') {
      for (const [cell, mask] of t.state.notes.entries()) if (mask) expect(mask & (1 << t.solution[cell])).not.toBe(0);
      for (const { cell, mask } of hint.removals) {
        expect(t.state.notes[cell]).not.toBe(0);
        expect(t.state.notes[cell] & mask).toBe(0);
      }
    }
    return hint;
  }

  it.each(levels)('lead to the solution, without revealing a cell: $size $level', ({ size, level }) => {
    for (let seed = 1; seed <= 6; seed++) {
      const t = table(size, level, seed);
      for (let i = 0; i < 400 && t.state.win === null; i++) expect(playHint(t).kind).not.toBe('reveal');
      expect(t.state.grid).toEqual(t.solution);
    }
  });

  it.each(levels)('stay right after a mistake, shown first and then erased: $size $level', ({ size, level }) => {
    for (let seed = 1; seed <= 6; seed++) {
      const t = table(size, level, seed);
      const random = createRandom(seed);
      for (let i = 0; i < 600 && t.state.win === null; i++) {
        const open = t.empties.filter((cell) => !t.state.grid[cell]);
        if (i % 4 === 0) {
          // A wrong digit, with no visible conflict when there is one.
          const cell = open[Math.floor(random() * open.length)];
          const free = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((value) =>
            value <= size && value !== t.solution[cell] && geometryOf(size).peers[cell].every((peer) => t.state.grid[peer] !== value));
          const wrong = free[0] ?? t.wrongFor(cell);
          t.cell(cell);
          t.key(wrong);
          t.key('hint');
          expect(t.state.hint!.hint).toEqual({ kind: 'mistake', cell, value: wrong });
          expect(t.status()).toBe(say.hint.mistake);
          t.key('apply');
          expect(t.state.grid[cell]).toBe(0);
        }
        playHint(t);
      }
      expect(t.state.grid).toEqual(t.solution);
    }
  });

  it('say that no technique applies, then reveal the cell only when asked', () => {
    const solution = uniqueSolution(TOO_HARD, 9)!;
    const t = table(9, 'hard', 1, { puzzle: { size: 9, givens: TOO_HARD, solution } });
    t.cell(80);
    t.key('hint');
    expect(t.status()).toBe(say.hint.reveal);
    expect(t.state.hint!.text).toBe(fr.explain.reveal);
    t.key('close');
    expect(t.state).toMatchObject({ grid: TOO_HARD, hint: null });
    t.key('hint');
    t.key('apply');
    expect(t.state.grid[80]).toBe(solution[80]);
  });

  it('show a note that the player writes on an excluded value', () => {
    const t = table(9, 'hard', 1);
    let hint = playHint(t);
    while (hint.kind !== 'eliminate') hint = playHint(t);
    const { cell, mask } = hint.removals[0];
    const value = Math.log2(mask & -mask);
    t.key('notes');
    t.cell(cell);
    t.key(value);
    expect(t.state.notes[cell] & (1 << value)).not.toBe(0);
  });

  it('close without playing when the player goes back to the board', () => {
    const t = table(9);
    t.key('hint');
    t.cell(t.empties[3]);
    expect(t.state).toMatchObject({ hint: null, selected: t.empties[3], grid: t.givens });
    t.key('hint');
    t.keys('secondary');
    expect(t.state.hint).not.toBeNull();
    expect(t.state.grid).toEqual(t.givens);
  });
});

describe('options and time', () => {
  it('offers for each size the levels that exist, and draws the one that is asked', () => {
    const { options = [] } = sudoku.meta;
    for (const size of SIZES) {
      const shown = options.filter(({ id, when }) => id.startsWith('level') && when?.value === String(size));
      const levels = levelsOf(size);
      expect(shown.map(({ choices }) => choices.map(({ value }) => value))).toEqual(levels.length > 1 ? [levels] : []);
      for (const level of levels) {
        const context = createTestContext({ seed: 7, meta: sudoku.meta, options: { size: String(size), [`level${size}`]: level } });
        const { state } = sudoku.create(context) as SudokuGame;
        expect(state.grid).toEqual(drawPuzzle(createRandom(7), size, level).givens);
      }
    }
  });

  it('draws the same thing twice, without Math.random, for every choice of every option', () => {
    const forbidden = vi.spyOn(Math, 'random').mockImplementation(() => {
      throw new Error('Use ctx.random, not Math.random');
    });
    try {
      const { meta } = sudoku;
      for (const { id, choices, when } of meta.options!) {
        for (const { value } of choices) {
          const options = { [id]: value, ...(when && { [when.option]: when.value }) };
          const game = sudoku.create(createTestContext({ meta, options }));
          for (const action of ['right', 'primary', 'down', 'primary', 'secondary'] as const) {
            press(game, action);
            const drawn = [false, true, false].map((reducedMotion) => {
              const r = createRecordingRenderer({ ...meta.view, reducedMotion });
              game.render(r);
              return JSON.stringify(r.calls);
            });
            expect(drawn[2]).toBe(drawn[0]);
          }
        }
      }
    } finally {
      forbidden.mockRestore();
    }
  });

  it('is ready at its creation, in less than a frame, and no update takes 4 ms', () => {
    const fastest = (play: () => void) => Math.min(...Array.from({ length: 5 }, () => {
      const start = performance.now();
      play();
      return performance.now() - start;
    }));
    for (const size of SIZES) {
      for (const level of levelsOf(size)) {
        const context = () => createTestContext({ seed: 11, meta: sudoku.meta, options: { size: String(size), [`level${size}`]: level } });
        expect(fastest(() => sudoku.create(context())), `create ${size} ${level}`).toBeLessThan(16);
        const game = sudoku.create(context()) as SudokuGame;
        expect(game.state.grid.some(Boolean)).toBe(true);
        expect(fastest(() => game.update(STEP)), `update ${size} ${level}`).toBeLessThan(4);
      }
    }
  });
});

it('is calm for the time limits', () => {
  expect(energyOf(sudoku.meta)).toBe('calm');
});

it('gives one sound to a digit, a pencil mark, a touch without effect and the end, and never tells a mistake that is hidden', () => {
  for (const markConflicts of [true, false]) {
    const ear = createEar();
    const round = table(4, 'easy', 3, { sound: ear.sound, markConflicts });
    const { game, solution, empties: [first, ...others], givens, key, cell } = round;
    const digit = (at: number, value: number) => {
      expect(ear.of(() => cell(at)), 'a choice').toEqual([]);
      return ear.of(() => key(value));
    };
    expect(ear.of(() => key(1)), 'no cell yet').toEqual(['tap']);
    expect(digit(givens.findIndex(Boolean), 1), 'printed').toEqual(['tap']);
    const { peers } = geometryOf(4);
    const repeated = [1, 2, 3, 4].find((value) => value !== solution[first] && peers[first].some((peer) => givens[peer] === value))!;
    expect(digit(first, repeated), 'a mistake').toEqual([markConflicts ? 'tap' : 'move']);
    expect(ear.of(() => key('undo'))).toEqual(['card']);
    expect(ear.of(() => key('undo')), 'nothing more').toEqual(['tap']);
    key('notes');
    expect(digit(first, 2), 'a pencil mark').toEqual(['card']);
    key('notes');
    expect(digit(first, solution[first])).toEqual(['move']);
    expect(ear.of(() => key('erase'))).toEqual(['card']);
    digit(first, solution[first]);
    others.forEach((at, i) => expect(digit(at, solution[at])).toEqual([i === others.length - 1 ? 'pickup' : 'move']));
    expect(ear.of(() => { advance(game, 2); })).toEqual([]);
    expect(game.outcome.value?.result).toBe('won');
  }
});
