/**
 * One round: state and input. The same model by touch, by mouse and by keyboard.
 *
 * - Cell first (default): choosing a cell only selects it; a digit is written in the selected cell.
 * - Digit first (a mode with its own button): a digit or the eraser is picked, then used on each chosen cell.
 *
 * A pointer acts on release, on the target highlighted at that moment. A gesture stays in the zone where it
 * started, the board or the keys: released elsewhere, it does nothing. A mouse that hovers does nothing.
 * With the keyboard, the arrows go from the board down to the keys. Primary on a cell goes to the digits, and
 * primary on a digit confirms it. Secondary erases, and does nothing else.
 */
import { signal } from '@preact/signals';
import type { Action, GameContext, GameInstance, InputEvent, Outcome } from '../../core/contract';
import type { Puzzle } from './grids';
import { findHint, type Hint } from './hints';
import { PANEL_KEYS, PLAY_KEYS, cellAt, cellBox, keyAt, nearestKey, type Key, type KeyId } from './layout';
import { boxPlace, colOf, conflictsOf, geometryOf, isSolved, rowOf, type Size, type Unit } from './rules';
import { possibleMasks } from './techniques';
import type { SymbolMode, Texts } from './texts';
import { drawGame } from './view';

/** Length of the final animation. The outcome is set after it. */
export const WIN_SECONDS = 0.9;

export type Target = { cell: number } | { key: KeyId };

export interface State {
  readonly size: Size;
  readonly mode: SymbolMode;
  readonly markConflicts: boolean;
  readonly given: readonly boolean[];
  grid: number[];
  /** One mask of values for each cell. */
  notes: number[];
  selected: number | null;
  notesOn: boolean;
  digitFirst: boolean;
  /** Picked in digit-first mode. */
  tool: number | 'erase' | null;
  /** Under the finger during a gesture: what a release would play. */
  hot: Target | null;
  /** Key under the keyboard focus, or null while the keyboard is on the board. */
  focus: KeyId | null;
  /** Candidates of the cells of an elimination, shown with the hint. */
  hint: { hint: Hint; text: string; candidates: Map<number, number> } | null;
  conflicts: Set<number>;
  canUndo: boolean;
  /** Seconds since the win. */
  win: number | null;
}

interface Snapshot {
  grid: number[];
  notes: number[];
  excluded: number[];
  cell: number | null;
}

export interface SudokuInit {
  puzzle: Puzzle;
  mode: SymbolMode;
  markConflicts: boolean;
  texts: Texts;
  sound?: GameContext['sound'];
}

export interface SudokuGame extends GameInstance {
  readonly state: Readonly<State>;
}

export function createSudoku({ puzzle, mode, markConflicts, texts, sound }: SudokuInit): SudokuGame {
  const { size, givens, solution } = puzzle;
  const { peers, cellCount } = geometryOf(size);
  const say = texts.status;
  const symbol = (value: number) => texts.symbol(mode, value);
  const unitName = ({ kind, index }: Unit) => texts.unit(kind, index, kind === 'box' ? boxPlace(size, index) : null);

  const status = signal(say.start[mode]);
  const score = signal<number | null>(null);
  const outcome = signal<Outcome | null>(null);

  const state: State = {
    size,
    mode,
    markConflicts,
    given: givens.map((value) => value !== 0),
    grid: [...givens],
    notes: Array(cellCount).fill(0),
    selected: null,
    notesOn: false,
    digitFirst: false,
    tool: null,
    hot: null,
    focus: null,
    hint: null,
    conflicts: new Set(),
    canUndo: false,
    win: null,
  };
  /**
   * Values that earlier hints have ruled out, one mask for each cell. They are deduced from right digits
   * only, so they stay true whatever the player does next.
   */
  let excluded: number[] = Array(cellCount).fill(0);
  const past: Snapshot[] = [];
  /** Zone in which the current gesture started. */
  let zone: 'board' | 'keys' | null = null;
  let lastDigit = 1;

  // Changes of the grid

  function remember(cell: number | null) {
    past.push({ grid: [...state.grid], notes: [...state.notes], excluded: [...excluded], cell });
    state.canUndo = true;
  }

  /** Says what matters most after a change: the win, a repeated symbol, a full but wrong grid, else `news`. */
  function afterChange(cell: number | null, news: string) {
    const conflicts = conflictsOf(state.grid, size);
    state.conflicts = new Set(markConflicts ? conflicts.flatMap((conflict) => conflict.cells) : []);
    if (isSolved(state.grid, size)) {
      state.win = 0;
      Object.assign(state, { selected: null, tool: null, focus: null });
      status.value = say.won;
    } else if (markConflicts && conflicts.length > 0) {
      const shown = conflicts.find(({ cells }) => cell !== null && cells.includes(cell)) ?? conflicts[0];
      status.value = say.conflict(symbol(shown.value), unitName(shown.unit));
    } else {
      status.value = state.grid.includes(0) ? news : say.fullButWrong;
    }
  }

  function place(cell: number, value: number) {
    remember(cell);
    state.grid[cell] = value;
    state.notes[cell] = 0;
    for (const peer of peers[cell]) state.notes[peer] &= ~(1 << value);
    afterChange(cell, say.placed(symbol(value)));
    // A mistake is heard only when it is shown, and never more than a touch that changes nothing.
    sound?.(state.win !== null ? 'pickup' : state.conflicts.has(cell) || !state.grid.includes(0) ? 'tap' : 'move');
  }

  /** The touch changes nothing: only the message says why. */
  function refuse(why: string) {
    status.value = why;
    sound?.('tap');
  }

  function write(cell: number, value: number) {
    if (state.given[cell]) {
      refuse(say.given);
    } else if (state.notesOn) {
      if (state.grid[cell]) {
        refuse(say.filled);
        return;
      }
      remember(cell);
      state.notes[cell] ^= 1 << value;
      status.value = (state.notes[cell] & (1 << value) ? say.noteAdded : say.noteRemoved)(symbol(value));
      sound?.('card'); // the pencil on the paper
    } else if (state.grid[cell] === value) {
      refuse(say.already(symbol(value)));
    } else {
      place(cell, value);
    }
  }

  function erase(cell: number) {
    if (state.given[cell]) {
      refuse(say.given);
    } else if (!state.grid[cell] && !state.notes[cell]) {
      refuse(say.nothingToErase);
    } else {
      remember(cell);
      state.grid[cell] = 0;
      state.notes[cell] = 0;
      afterChange(cell, say.erased);
      sound?.('card');
    }
  }

  function undo() {
    const previous = past.pop();
    if (!previous) {
      refuse(say.nothingToUndo);
      return;
    }
    ({ grid: state.grid, notes: state.notes, excluded } = previous);
    // Shows where the change happened.
    if (previous.cell !== null) state.selected = previous.cell;
    state.canUndo = past.length > 0;
    afterChange(null, say.undone);
    sound?.('card');
  }

  // Hints

  function explain(hint: Hint): string {
    const { explain: why } = texts;
    if (hint.kind === 'mistake') return why.mistake(symbol(hint.value));
    if (hint.kind === 'reveal') return why.reveal;
    if (hint.kind === 'place') {
      return hint.unit
        ? why.hiddenSingle(symbol(hint.value), hint.unit.kind, unitName(hint.unit), hint.direct)
        : why.nakedSingle(symbol(hint.value), mode, hint.direct);
    }
    const [first, second] = hint.values.map(symbol);
    return hint.technique === 'nakedPair'
      ? why.nakedPair(first, second, hint.unit.kind, unitName(hint.unit))
      : why.lockedCandidates(first, hint.unit.kind, unitName(hint.unit), hint.cleaned.kind, unitName(hint.cleaned));
  }

  function openHint() {
    const hint = findHint(state.grid, solution, excluded, size, state.selected);
    const candidates = new Map<number, number>();
    if (hint.kind === 'eliminate') {
      const masks = possibleMasks(state.grid, excluded, size);
      for (const cell of [...hint.because, ...hint.removals.map((removal) => removal.cell)]) candidates.set(cell, masks[cell]);
    } else {
      state.selected = hint.cell;
    }
    state.hint = { hint, text: explain(hint), candidates };
    status.value = say.hint[hint.kind === 'place' || hint.kind === 'eliminate' ? hint.technique : hint.kind];
  }

  function closeHint() {
    state.hint = null;
    state.focus = null;
    status.value = idleStatus();
  }

  function applyHint() {
    const { hint, candidates } = state.hint!;
    closeHint();
    if (hint.kind === 'mistake') {
      erase(hint.cell);
    } else if (hint.kind !== 'eliminate') {
      place(hint.cell, hint.value);
    } else {
      // Written as notes, so that the deduction stays visible on the grid.
      remember(null);
      for (const { cell, mask } of hint.removals) excluded[cell] |= mask;
      for (const [cell, mask] of candidates) {
        state.notes[cell] = (state.notes[cell] & ~excluded[cell]) || (mask & ~excluded[cell]);
      }
      status.value = say.notesUpdated;
      sound?.('card');
    }
  }

  // Choices of the player

  function idleStatus(): string {
    if (state.digitFirst) {
      if (state.tool === null) return say.toolFirst[mode];
      return state.tool === 'erase' ? say.eraserReady : say.toolReady(symbol(state.tool));
    }
    if (state.selected === null) return say.start[mode];
    if (state.given[state.selected]) return say.given;
    return (state.notesOn ? say.cellChosenForNotes : say.cellChosen)[mode];
  }

  function useTool(cell: number) {
    if (state.tool === 'erase') erase(cell);
    else if (state.tool !== null) write(cell, state.tool);
  }

  function chooseCell(cell: number) {
    if (state.hint) closeHint();
    state.selected = cell;
    status.value = idleStatus();
    if (state.digitFirst) useTool(cell);
  }

  /** A digit, or the eraser. */
  function chooseTool(tool: number | 'erase') {
    if (tool !== 'erase') lastDigit = tool;
    if (state.digitFirst) {
      state.tool = state.tool === tool ? null : tool;
      status.value = idleStatus();
    } else if (state.selected === null) {
      refuse(say.cellFirst);
    } else if (tool === 'erase') {
      erase(state.selected);
    } else {
      write(state.selected, tool);
    }
  }

  function chooseKey(id: KeyId) {
    if (typeof id === 'number' || id === 'erase') {
      chooseTool(id);
    } else if (id === 'notes') {
      state.notesOn = !state.notesOn;
      status.value = state.notesOn ? say.notesOn : say.notesOff;
    } else if (id === 'digitFirst') {
      state.digitFirst = !state.digitFirst;
      state.tool = null;
      status.value = state.digitFirst ? say.toolFirst[mode] : say.cellFirstAgain[mode];
    } else if (id === 'undo') {
      undo();
    } else if (id === 'hint') {
      openHint();
    } else if (id === 'close') {
      closeHint();
    } else {
      applyHint();
    }
  }

  // Input

  const keys = () => (state.hint ? PANEL_KEYS : PLAY_KEYS[size]);

  function targetAt(x: number, y: number): Target | null {
    if (zone === 'board') {
      const cell = cellAt(size, x, y);
      return cell === null ? null : { cell };
    }
    const key = keyAt(keys(), x, y);
    return key === null ? null : { key };
  }

  function onPointer({ phase, x, y }: Extract<InputEvent, { type: 'pointer' }>) {
    if (phase === 'down') {
      state.focus = null;
      zone = cellAt(size, x, y) === null ? 'keys' : 'board';
      state.hot = targetAt(x, y);
      if (!state.hot) zone = null;
    } else if (zone) {
      const target = phase === 'cancel' ? null : targetAt(x, y);
      if (phase === 'move') {
        state.hot = target;
        return;
      }
      zone = null;
      state.hot = null;
      if (target) 'cell' in target ? chooseCell(target.cell) : chooseKey(target.key);
    }
  }

  function moveOnBoard(action: Action) {
    if (state.selected === null) {
      state.selected = state.grid.indexOf(0);
    } else {
      const row = rowOf(state.selected, size);
      const col = colOf(state.selected, size);
      if (action === 'down' && row === size - 1) {
        const { x, pitch } = cellBox(size, state.selected);
        state.focus = nearestKey(keys(), 0, x + pitch / 2)!.id;
        return;
      }
      if (action === 'up' && row > 0) state.selected -= size;
      if (action === 'down') state.selected += size;
      if (action === 'left' && col > 0) state.selected -= 1;
      if (action === 'right' && col < size - 1) state.selected += 1;
    }
    status.value = idleStatus();
  }

  function moveOnKeys(action: Action, from: Key) {
    const all = keys();
    if (action === 'left' || action === 'right') {
      const next = all[all.indexOf(from) + (action === 'left' ? -1 : 1)];
      if (next?.row === from.row) state.focus = next.id;
    } else {
      const next = nearestKey(all, from.row + (action === 'up' ? -1 : 1), from.x + from.width / 2);
      if (next) state.focus = next.id;
      else if (action === 'up' && !state.hint) state.focus = null;
    }
  }

  function confirmKey(id: KeyId) {
    chooseKey(id);
    if (state.hint) state.focus = 'apply';
    // Back to the board, unless the player is writing several notes.
    else if ((typeof id === 'number' || id === 'erase') && (state.digitFirst || !state.notesOn)) state.focus = null;
  }

  function onAction(action: Action) {
    // A key pressed during a gesture ends the gesture.
    zone = null;
    state.hot = null;
    const focused = keys().find((key) => key.id === state.focus);
    if (action === 'secondary') {
      if (state.hint) return;
      if (state.selected === null) refuse(say.cellFirst);
      else erase(state.selected);
    } else if (action !== 'primary') {
      if (focused) moveOnKeys(action, focused);
      else if (state.hint) state.focus = action === 'left' ? 'close' : 'apply';
      else moveOnBoard(action);
    } else if (focused) {
      confirmKey(focused.id);
    } else if (state.hint) {
      state.focus = 'apply';
    } else if (state.selected === null) {
      moveOnBoard(action);
    } else if (state.digitFirst && state.tool !== null) {
      useTool(state.selected);
    } else if (state.given[state.selected] && !state.digitFirst) {
      refuse(say.given);
    } else {
      state.focus = state.grid[state.selected] || lastDigit;
      status.value = idleStatus();
    }
  }

  return {
    state,
    status,
    score,
    outcome,
    input(event) {
      if (state.win !== null) return;
      if (event.type === 'pointer') onPointer(event);
      else if (event.type === 'action' && event.phase === 'down') onAction(event.action);
      // A swipe follows the release of a gesture that has already been played.
    },
    update(dt) {
      if (state.win === null || outcome.value) return;
      state.win += dt;
      if (state.win >= WIN_SECONDS) outcome.value = { result: 'won', message: texts.outcome };
    },
    render: (r) => drawGame(r, state, texts),
    dispose() {},
  };
}
