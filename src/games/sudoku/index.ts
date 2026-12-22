/**
 * Sudoku: the number puzzle in three sizes (4x4 with shapes or digits
 * for young children, 6x6, 9x9) and three levels graded by the solving
 * techniques needed (see rules.ts). Every grid has exactly one
 * solution, dug from a full solution grid in slices inside `update()`
 * so creating the game never blocks. There is no countdown.
 *
 * Touch follows the real input order: pointer events first, a possible
 * swipe after the pointer up, mouse hover moves without a down. So a
 * gesture commits on release at the up position: the finger can slide
 * to correct before letting go. Tap a cell then a digit, or a digit
 * then cells (the digit stays armed). Buttons need the press to start
 * and end inside them, so sliding off cancels. Keyboard: arrows move
 * the cursor, primary cycles or places, secondary erases (then undoes,
 * then hints). Notes mode writes small trial symbols instead of
 * filling cells. Undo is unlimited. A hint fills or cleans a cell and
 * names its technique; conflicts show a cross as well as a colour.
 *
 * The board is drawn on a 360 x 640 logical view. At 360 px wide one
 * logical unit is about 0.93 CSS px: cell text stays at 14 units or
 * more (above 12 CSS px), the pad and buttons are at least 48 units
 * tall (above 44 CSS px), and 9x9 cells are about 37 CSS px wide, so
 * hit testing covers the whole cell pitch and release commits.
 * Colours come from `r.theme`; every colour cue is backed by a shape.
 * The shell already shows the title and status, so the canvas draws
 * neither: no score is kept (`score` stays null).
 */
import { signal } from '@preact/signals';
import type { GameInstance, GameModule, InputEvent, Outcome, Renderer } from '../../core/contract';
import { mix } from '../../gl/color';
import type { Color } from '../../gl/types';
import {
  boxFor,
  boxIndexOf,
  conflictsOf,
  coordOf,
  createDigger,
  diggerPuzzle,
  diggerStep,
  findHint,
  indexOf,
  isCompleteNoConflict,
  parseConflictsVisible,
  parseLevel,
  parseSize,
  parseSymbolMode,
  peersOf,
  symbolName,
} from './rules';
import type { Coord, Puzzle, Size, Unit } from './rules';

export const VIEW_WIDTH = 360;
export const VIEW_HEIGHT = 640;

/** Board square, same spot at every size so the frame never jumps. */
export const BOARD_X = 6;
export const BOARD_Y = 6;
export const BOARD_SIZE = 348;

/** Seconds of win animation; the outcome is set only after it. */
export const WIN_SECONDS = 0.9;
const DIG_STEPS_PER_UPDATE = 8;

export interface ButtonRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const BUTTON_NOTES: ButtonRect = { x: 6, y: 362, width: 82.5, height: 48 };
export const BUTTON_HINT: ButtonRect = { x: 94.5, y: 362, width: 82.5, height: 48 };
export const BUTTON_UNDO: ButtonRect = { x: 183, y: 362, width: 82.5, height: 48 };
export const BUTTON_ERASE: ButtonRect = { x: 271.5, y: 362, width: 82.5, height: 48 };

const PAD_Y = 418;
const CONTROL_IDS = ['notes', 'hint', 'undo', 'erase'] as const;
type ControlId = (typeof CONTROL_IDS)[number];
const CONTROL_RECTS: Record<ControlId, ButtonRect> = {
  notes: BUTTON_NOTES,
  hint: BUTTON_HINT,
  undo: BUTTON_UNDO,
  erase: BUTTON_ERASE,
};

export function layoutFor(size: Size): { pitch: number } {
  return { pitch: BOARD_SIZE / size };
}

/** Pad rows of values: at most five per row so targets stay wide. */
export function padRows(size: Size): number[][] {
  if (size === 9) return [[1, 2, 3, 4, 5], [6, 7, 8, 9]];
  if (size === 6) return [[1, 2, 3], [4, 5, 6]];
  return [[1, 2, 3, 4]];
}

export function padRect(size: Size, value: number): ButtonRect {
  const rows = padRows(size);
  for (let row = 0; row < rows.length; row++) {
    const col = rows[row].indexOf(value);
    if (col < 0) continue;
    const gap = 6;
    const width = (BOARD_SIZE - gap * (rows[row].length - 1)) / rows[row].length;
    const height = size === 4 ? 54 : 50;
    return {
      x: BOARD_X + col * (width + gap),
      y: PAD_Y + row * (height + 8),
      width,
      height,
    };
  }
  return { x: BOARD_X, y: PAD_Y, width: 0, height: 0 };
}

export function cellCenter(size: Size, coord: Coord): { x: number; y: number } {
  const pitch = BOARD_SIZE / size;
  return {
    x: BOARD_X + coord.col * pitch + pitch / 2,
    y: BOARD_Y + coord.row * pitch + pitch / 2,
  };
}

/** Forgiving hit test: the whole cell pitch counts, gaps included. */
export function cellAt(size: Size, x: number, y: number): Coord | null {
  const pitch = BOARD_SIZE / size;
  const col = Math.floor((x - BOARD_X) / pitch);
  const row = Math.floor((y - BOARD_Y) / pitch);
  const coord = { row, col };
  return row >= 0 && row < size && col >= 0 && col < size ? coord : null;
}

export function centreOf(rect: ButtonRect): { x: number; y: number } {
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

function inside(rect: ButtonRect, x: number, y: number): boolean {
  return x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height;
}

const meta: GameModule['meta'] = {
  id: 'sudoku',
  title: 'Sudoku',
  summary:
    'Remplis la grille de 4 × 4, 6 × 6 ou 9 × 9, une case à la fois, sans limite de temps.',
  learning:
    'Logique et déduction : le nom des techniques de résolution, de la case nue à la paire pointante.',
  rules: [
    'Chaque ligne, colonne et bloc contient chaque symbole une fois.',
    'Touche une case puis un symbole, ou un symbole puis des cases.',
    'Notes écrit de petits symboles d’essai, sans remplir la grille.',
    'Annuler défait le dernier coup, sans limite. Effacer vide la case.',
    'Indice remplit ou nettoie une case en nommant la technique.',
    'Clavier : flèches pour bouger, Entrée pour essayer, Retour arrière pour effacer.',
  ],
  players: 1,
  view: { width: VIEW_WIDTH, height: VIEW_HEIGHT },
  options: [
    {
      id: 'size',
      label: 'Taille',
      choices: [
        { value: '4', label: '4 × 4 — petit' },
        { value: '6', label: '6 × 6' },
        { value: '9', label: '9 × 9 — grand' },
      ],
      default: '4',
    },
    {
      id: 'level',
      label: 'Niveau',
      choices: [
        { value: 'facile', label: 'Facile' },
        { value: 'moyen', label: 'Moyen' },
        { value: 'difficile', label: 'Difficile' },
      ],
      default: 'facile',
    },
    {
      id: 'symbols',
      label: 'Symboles (4 × 4)',
      choices: [
        { value: 'shapes', label: 'Formes' },
        { value: 'digits', label: 'Chiffres' },
      ],
      default: 'shapes',
      when: { option: 'size', value: '4' },
    },
    {
      id: 'conflicts',
      label: 'Conflits visibles',
      choices: [
        { value: 'on', label: 'Montrer les croix' },
        { value: 'off', label: 'Cacher les croix' },
      ],
      default: 'on',
    },
  ],
};

type Phase = 'prep' | 'play' | 'win';
type Hit =
  | { type: 'cell'; coord: Coord }
  | { type: 'pad'; value: number }
  | { type: 'button'; id: ControlId }
  | null;

interface Snapshot {
  grid: number[];
  notes: number[];
  excluded: number[];
}

/** French phrase for a unit, for conflict messages. */
function conflictUnitPhrase(size: Size, unit: Unit): string {
  if (unit.kind === 'ligne') return `la ligne ${unit.index + 1}`;
  if (unit.kind === 'colonne') return `la colonne ${unit.index + 1}`;
  const boxesPerRow = size === 4 ? 2 : size === 6 ? 3 : 3;
  const boxRow = Math.floor(unit.index / boxesPerRow);
  const boxCol = unit.index % boxesPerRow;
  const vertical = boxRow === 0 ? 'haut' : 'bas';
  const horizontal = boxCol === 0 ? 'gauche' : boxCol === boxesPerRow - 1 ? 'droite' : 'centre';
  return `le bloc en ${vertical} à ${horizontal}`;
}

function createGame(ctx: { random: () => number; options: Readonly<Record<string, string>> }): GameInstance {
  const size = parseSize(ctx.options.size);
  const level = parseLevel(ctx.options.level);
  const mode = size === 4 ? parseSymbolMode(ctx.options.symbols) : 'digits';
  const conflictsVisible = parseConflictsVisible(ctx.options.conflicts);
  const cellCount = size * size;
  const nameOf = (value: number): string => symbolName(size, mode, value);
  const symbolWord = mode === 'shapes' ? 'une forme' : 'un chiffre';

  const statusSignal = signal('Je prépare la grille…');
  const scoreSignal = signal<number | null>(null);
  const outcomeSignal = signal<Outcome | null>(null);

  const digger = createDigger(ctx.random, size, level);
  let phase: Phase = 'prep';
  let grid: number[] = new Array(cellCount).fill(0);
  let givenMask: boolean[] = new Array(cellCount).fill(false);
  let notes: number[] = new Array(cellCount).fill(0);
  let excluded: number[] = new Array(cellCount).fill(0);
  const undoStack: Snapshot[] = [];
  let cursor: Coord = { row: 0, col: 0 };
  let armedDigit = 0;
  let notesOn = false;
  let cycleValue = 0;
  let hintCell: number | null = null;
  let hintText: string | null = null;
  let winT = 0;
  let time = 0;
  let pointerDown = false;
  let downHit: Hit = null;

  const cursorIndex = (): number => indexOf(cursor, size);

  function snapshot(): void {
    undoStack.push({ grid: [...grid], notes: [...notes], excluded: [...excluded] });
  }

  function guidanceStatus(): string {
    if (armedDigit > 0) return `${nameOf(armedDigit)} actif : touche d’autres cases.`;
    if (notesOn) return 'Notes actives : touche une case pour noter.';
    return `Touche une case, puis ${symbolWord} du pavé.`;
  }

  function startWin(): void {
    phase = 'win';
    winT = 0;
    armedDigit = 0;
    pointerDown = false;
    downHit = null;
    hintCell = null;
    statusSignal.value = 'Bravo ! Grille terminée.';
  }

  /** Status after a board change: win, conflict, full grid, or guidance. */
  function afterBoardChange(): void {
    if (isCompleteNoConflict(grid, size)) {
      startWin();
      return;
    }
    if (conflictsVisible) {
      const conflicts = conflictsOf(grid, size);
      if (conflicts.length > 0) {
        const conflict = conflicts[0];
        statusSignal.value =
          `Conflit : deux « ${nameOf(conflict.value)} » dans ` +
          `${conflictUnitPhrase(size, conflict.unit)}.`;
        return;
      }
    }
    if (grid.every((value) => value !== 0)) {
      statusSignal.value = conflictsVisible
        ? 'Grille pleine, mais il reste des conflits : cherche les croix.'
        : 'Grille pleine, mais ce n’est pas la solution.';
      return;
    }
    statusSignal.value = guidanceStatus();
  }

  function prunePeerNotes(index: number, value: number): void {
    for (const peer of peersOf(size, coordOf(index, size))) {
      const peerIndex = indexOf(peer, size);
      notes[peerIndex] &= ~(1 << value);
    }
  }

  /** Place a value, or toggle it as a note in notes mode. True on change. */
  function placeValue(index: number, value: number): boolean {
    if (phase !== 'play') return false;
    if (givenMask[index]) {
      statusSignal.value = 'Case donnée : elle ne change pas.';
      return false;
    }
    if (notesOn) {
      if (grid[index] !== 0) {
        statusSignal.value = 'Case remplie : efface-la pour noter.';
        return false;
      }
      snapshot();
      notes[index] ^= 1 << value;
      hintText = null;
      cursor = coordOf(index, size);
      statusSignal.value = guidanceStatus();
      return true;
    }
    if (grid[index] === value) return false;
    snapshot();
    grid[index] = value;
    notes[index] = 0;
    excluded[index] = 0;
    prunePeerNotes(index, value);
    if (hintCell === index) hintCell = null;
    hintText = null;
    cursor = coordOf(index, size);
    afterBoardChange();
    return true;
  }

  function eraseCell(index: number): boolean {
    if (phase !== 'play') return false;
    if (givenMask[index]) {
      statusSignal.value = 'Case donnée : elle ne change pas.';
      return false;
    }
    if (grid[index] === 0 && notes[index] === 0 && excluded[index] === 0) {
      statusSignal.value = 'Case vide : rien à effacer.';
      return false;
    }
    snapshot();
    grid[index] = 0;
    notes[index] = 0;
    excluded[index] = 0;
    if (hintCell === index) hintCell = null;
    hintText = null;
    cursor = coordOf(index, size);
    afterBoardChange();
    return true;
  }

  function undoLast(): void {
    if (phase !== 'play') return;
    const restored = undoStack.pop();
    if (!restored) {
      statusSignal.value = 'Rien à annuler.';
      return;
    }
    grid = restored.grid;
    notes = restored.notes;
    excluded = restored.excluded;
    hintCell = null;
    hintText = null;
    statusSignal.value = 'Coup annulé.';
  }

  function applyHint(): void {
    if (phase !== 'play') return;
    const hint = findHint(grid, excluded, size, nameOf);
    if (!hint) {
      hintCell = null;
      hintText = null;
      statusSignal.value = 'Aucune technique simple ici : vérifie tes notes, ou annule un coup.';
      return;
    }
    snapshot();
    cursor = coordOf(hint.index, size);
    hintCell = hint.index;
    hintText = hint.reasonFr;
    if (hint.kind === 'place') {
      grid[hint.index] = hint.value;
      notes[hint.index] = 0;
      excluded[hint.index] = 0;
      prunePeerNotes(hint.index, hint.value);
    } else {
      for (const removal of hint.removals) {
        for (const value of removal.values) {
          excluded[removal.index] |= 1 << value;
          notes[removal.index] &= ~(1 << value);
        }
      }
    }
    if (isCompleteNoConflict(grid, size)) {
      startWin();
      return;
    }
    statusSignal.value = hint.reasonFr;
  }

  function activateControl(id: ControlId): void {
    if (phase !== 'play') return;
    if (id === 'notes') {
      notesOn = !notesOn;
      cycleValue = 0;
      statusSignal.value = notesOn ? 'Mode notes activé.' : 'Mode notes désactivé.';
    } else if (id === 'undo') {
      undoLast();
    } else if (id === 'erase') {
      eraseCell(cursorIndex());
    } else {
      applyHint();
    }
  }

  /** Keyboard primary: place the armed symbol, else cycle the cell. */
  function primaryOnCell(): void {
    const index = cursorIndex();
    if (givenMask[index]) {
      statusSignal.value = 'Case donnée : elle ne change pas.';
      return;
    }
    if (armedDigit > 0) {
      placeValue(index, armedDigit);
      return;
    }
    if (notesOn) {
      cycleValue = (cycleValue % size) + 1;
      placeValue(index, cycleValue);
      return;
    }
    const next = grid[index] >= size ? 0 : grid[index] + 1;
    if (next === 0) eraseCell(index);
    else placeValue(index, next);
  }

  /** Keyboard secondary: erase, else undo, else hint. */
  function secondaryOnCell(): void {
    const index = cursorIndex();
    if (givenMask[index]) {
      statusSignal.value = 'Case donnée : elle ne change pas.';
      return;
    }
    if (grid[index] !== 0 || notes[index] !== 0 || excluded[index] !== 0) {
      eraseCell(index);
    } else if (undoStack.length > 0) {
      undoLast();
    } else {
      applyHint();
    }
  }

  function hitAt(x: number, y: number): Hit {
    for (let value = 1; value <= size; value++) {
      if (inside(padRect(size, value), x, y)) return { type: 'pad', value };
    }
    for (const id of CONTROL_IDS) {
      if (inside(CONTROL_RECTS[id], x, y)) return { type: 'button', id };
    }
    const coord = cellAt(size, x, y);
    return coord ? { type: 'cell', coord } : null;
  }

  /** Commit a gesture on release: positions are the up positions. */
  function resolveGesture(down: Hit, up: Hit): void {
    if (!up) return;
    if (up.type === 'pad') {
      const value = up.value;
      if (down?.type === 'cell') {
        // One-gesture cell then digit, released over the pad.
        placeValue(indexOf(down.coord, size), value);
        return;
      }
      if (!notesOn && down?.type === 'pad' && down.value === value && armedDigit === value) {
        armedDigit = 0;
        afterBoardChange();
        return;
      }
      // Digit then cells: place in the cursor cell and stay armed.
      // Arm before placing so the status names the armed symbol.
      const previousArmed = armedDigit;
      if (!notesOn) armedDigit = value;
      if (!placeValue(cursorIndex(), value)) armedDigit = previousArmed;
      return;
    }
    if (up.type === 'cell') {
      cursor = up.coord;
      const index = indexOf(up.coord, size);
      if (down?.type === 'pad') {
        const previousArmed = armedDigit;
        if (!notesOn) armedDigit = down.value;
        if (!placeValue(index, down.value)) armedDigit = previousArmed;
      } else if (armedDigit > 0) {
        placeValue(index, armedDigit);
      } else if (down?.type === 'cell') {
        statusSignal.value = `Choisis ${symbolWord} dans le pavé.`;
      }
      return;
    }
    // Buttons require press and release inside the same button.
    if (down?.type === 'button' && down.id === up.id) activateControl(up.id);
  }

  function handleInput(event: InputEvent): void {
    // A release must land even during the win animation, or a hovering
    // mouse would keep a stale gesture over the next screen.
    if (event.type === 'pointer' && (event.phase === 'up' || event.phase === 'cancel')) {
      const wasDown = pointerDown;
      const down = downHit;
      pointerDown = false;
      downHit = null;
      if (event.phase === 'up' && wasDown && phase === 'play') {
        resolveGesture(down, hitAt(event.x, event.y));
      }
      return;
    }
    if (outcomeSignal.value || phase !== 'play') return;
    if (event.type === 'swipe') return; // arrives after the up: already acted
    if (event.type === 'action') {
      if (event.phase !== 'down') return;
      if (event.action === 'up') {
        cursor = { row: Math.max(0, cursor.row - 1), col: cursor.col };
      } else if (event.action === 'down') {
        cursor = { row: Math.min(size - 1, cursor.row + 1), col: cursor.col };
      } else if (event.action === 'left') {
        cursor = { row: cursor.row, col: Math.max(0, cursor.col - 1) };
      } else if (event.action === 'right') {
        cursor = { row: cursor.row, col: Math.min(size - 1, cursor.col + 1) };
      } else if (event.action === 'primary') {
        primaryOnCell();
      } else if (event.action === 'secondary') {
        secondaryOnCell();
      }
      return;
    }
    if (event.phase === 'down') {
      pointerDown = true;
      downHit = hitAt(event.x, event.y);
      if (downHit?.type === 'cell') cursor = downHit.coord;
      return;
    }
    if (event.phase === 'move') {
      // Hover without a down only moves the frame; with a down it
      // previews the slide target. Neither commits anything.
      const coord = cellAt(size, event.x, event.y);
      if (coord) cursor = coord;
    }
  }

  function finishPreparation(): void {
    const puzzle: Puzzle = diggerPuzzle(digger);
    grid = [...puzzle.givens];
    givenMask = puzzle.givens.map((value) => value !== 0);
    notes = new Array(cellCount).fill(0);
    excluded = new Array(cellCount).fill(0);
    phase = 'play';
    const firstEmpty = grid.indexOf(0);
    cursor = firstEmpty >= 0 ? coordOf(firstEmpty, size) : { row: 0, col: 0 };
    statusSignal.value = `Touche une case, puis ${symbolWord} du pavé.`;
  }

  function handleUpdate(dt: number): void {
    if (outcomeSignal.value) return;
    time += dt;
    if (phase === 'prep') {
      for (let step = 0; step < DIG_STEPS_PER_UPDATE; step++) {
        if (diggerStep(digger)) break;
      }
      if (digger.done) finishPreparation();
      return;
    }
    if (phase === 'win') {
      winT += dt;
      if (winT >= WIN_SECONDS) {
        outcomeSignal.value = { result: 'won', message: 'Bravo ! Grille terminée.' };
      }
    }
  }

  const pitch = BOARD_SIZE / size;
  const mainSize = size === 9 ? 24 : size === 6 ? 32 : 42;
  const padSize = size === 9 ? 26 : size === 6 ? 28 : 34;
  const noteSize = size === 9 ? 14 : size === 6 ? 16 : 20;

  function cellRect(coord: Coord): { x: number; y: number; w: number; h: number } {
    return {
      x: BOARD_X + coord.col * pitch + 1,
      y: BOARD_Y + coord.row * pitch + 1,
      w: pitch - 2,
      h: pitch - 2,
    };
  }

  /** Geometric symbol for shapes mode: given filled, entered outlined. */
  function drawShape(
    r: Renderer,
    cx: number,
    cy: number,
    value: number,
    half: number,
    filled: boolean,
    color: Color,
  ): void {
    if (value === 1) {
      if (filled) r.circle(cx, cy, half, color);
      else r.circle(cx, cy, half, color, { stroke: 3 });
    } else if (value === 2) {
      if (filled) r.rect(cx - half, cy - half, half * 2, half * 2, color, { radius: 3 });
      else r.rect(cx - half, cy - half, half * 2, half * 2, color, { radius: 3, stroke: 3 });
    } else if (value === 3) {
      const points = [cx, cy - half, cx - half, cy + half * 0.8, cx + half, cy + half * 0.8];
      if (filled) r.poly(points, color);
      else {
        r.line(points[0], points[1], points[2], points[3], 3, color);
        r.line(points[2], points[3], points[4], points[5], 3, color);
        r.line(points[4], points[5], points[0], points[1], 3, color);
      }
    } else {
      const points = [cx, cy - half, cx + half, cy, cx, cy + half, cx - half, cy];
      if (filled) r.poly(points, color);
      else {
        for (let i = 0; i < 4; i++) {
          const a = i * 2;
          const b = ((i + 1) % 4) * 2;
          r.line(points[a], points[a + 1], points[b], points[b + 1], 3, color);
        }
      }
    }
  }

  function wrapLines(r: Renderer, text: string, size: number, maxWidth: number): string[] {
    const lines: string[] = [];
    let current = '';
    for (const word of text.split(' ')) {
      const candidate = current ? `${current} ${word}` : word;
      if (current && r.measureText(candidate, size) > maxWidth) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function helpLine(): string {
    if (phase === 'prep') return 'La grille se prépare…';
    if (phase === 'win') return 'Grille terminée.';
    if (notesOn) return 'Notes : touche encore pour retirer.';
    if (armedDigit > 0) return `${nameOf(armedDigit)} actif : touche d’autres cases.`;
    return mode === 'shapes' ? 'Case puis forme, ou l’inverse.' : 'Case puis chiffre, ou l’inverse.';
  }

  function drawControl(
    r: Renderer,
    rect: ButtonRect,
    label: string,
    active: boolean,
    dimmed: boolean,
  ): void {
    const theme = r.theme;
    const centre = centreOf(rect);
    r.rect(rect.x, rect.y, rect.width, rect.height, active ? theme.accent : theme.raised, {
      radius: 12,
    });
    r.rect(rect.x, rect.y, rect.width, rect.height, active ? theme.accent : theme.borderStrong, {
      radius: 12,
      stroke: 2,
    });
    const color = active ? theme.accentText : dimmed ? theme.textSecondary : theme.text;
    r.text(label, centre.x, centre.y + 1, 15, color, { weight: 'bold' });
    if (active) {
      r.rect(centre.x - 20, rect.y + rect.height - 9, 40, 3, theme.accentText);
    }
  }

  function handleRender(r: Renderer): void {
    const theme = r.theme;
    r.clear(theme.background);
    const box = boxFor(size);
    // Board panel, under every cell.
    r.rect(BOARD_X - 3, BOARD_Y - 3, BOARD_SIZE + 6, BOARD_SIZE + 6, theme.surface, {
      radius: 10,
    });
    r.rect(BOARD_X - 3, BOARD_Y - 3, BOARD_SIZE + 6, BOARD_SIZE + 6, theme.border, {
      radius: 10,
      stroke: 1.5,
    });

    const conflictCells = new Set<number>();
    if (conflictsVisible && phase !== 'prep') {
      for (const conflict of conflictsOf(grid, size)) {
        for (const cell of conflict.cells) conflictCells.add(indexOf(cell, size));
      }
    }
    const cursorIdx = cursorIndex();
    const cursorValue = phase === 'play' ? grid[cursorIdx] : 0;
    const winDone = (coord: Coord): boolean =>
      phase === 'win' && (r.reducedMotion || winT >= (coord.row + coord.col) * 0.06);

    // Cell fills: peers washed, equal values stronger, conflicts tinted.
    for (let index = 0; index < cellCount; index++) {
      const coord = coordOf(index, size);
      const rect = cellRect(coord);
      let fill: Color = givenMask[index] ? theme.surface : theme.raised;
      const isPeer =
        phase === 'play' &&
        index !== cursorIdx &&
        (coord.row === cursor.row ||
          coord.col === cursor.col ||
          boxIndexOf(coord, size) === boxIndexOf(cursor, size));
      const isEqual = phase === 'play' && index !== cursorIdx && cursorValue !== 0 && grid[index] === cursorValue;
      if (isPeer) fill = mix(fill, theme.accent, 0.16);
      if (isEqual) fill = mix(fill, theme.accent, 0.3);
      if (conflictCells.has(index)) fill = mix(fill, theme.error, 0.22);
      if (winDone(coord)) fill = mix(fill, theme.success, 0.35);
      r.rect(rect.x, rect.y, rect.w, rect.h, fill, { radius: size === 9 ? 3 : 5 });
    }

    // Conflict crosses, behind the digits so they stay readable.
    for (const index of conflictCells) {
      const rect = cellRect(coordOf(index, size));
      const inset = 5;
      r.line(rect.x + inset, rect.y + inset, rect.x + rect.w - inset, rect.y + rect.h - inset, 2.5, theme.error);
      r.line(rect.x + rect.w - inset, rect.y + inset, rect.x + inset, rect.y + rect.h - inset, 2.5, theme.error);
    }

    // Grid lines, box boundaries thicker.
    for (let i = 1; i < size; i++) {
      const atBox = i % box.cols === 0;
      const x = BOARD_X + i * pitch;
      r.line(x, BOARD_Y, x, BOARD_Y + BOARD_SIZE, atBox ? 2.5 : 1, atBox ? theme.borderStrong : theme.border);
      const atBoxRow = i % box.rows === 0;
      const y = BOARD_Y + i * pitch;
      r.line(BOARD_X, y, BOARD_X + BOARD_SIZE, y, atBoxRow ? 2.5 : 1, atBoxRow ? theme.borderStrong : theme.border);
    }

    // Frames before every text they surround: equal, hint, selection.
    for (let index = 0; index < cellCount; index++) {
      if (phase !== 'play' || index === cursorIdx || cursorValue === 0 || grid[index] !== cursorValue) continue;
      const rect = cellRect(coordOf(index, size));
      r.rect(rect.x + 4, rect.y + 4, rect.w - 8, rect.h - 8, theme.accent, { radius: 4, stroke: 2.5 });
    }
    if (phase === 'play' && hintCell !== null) {
      const rect = cellRect(coordOf(hintCell, size));
      const pulse = r.reducedMotion ? 2 : 2 + Math.sin(time * 5);
      r.rect(rect.x + pulse, rect.y + pulse, rect.w - 2 * pulse, rect.h - 2 * pulse, theme.warning, {
        radius: 4,
        stroke: 3,
      });
      r.poly([rect.x + 3, rect.y + 10, rect.x + 10, rect.y + 3, rect.x + 3, rect.y + 3], theme.warning);
    }
    if (phase === 'play') {
      const rect = cellRect(cursor);
      r.rect(rect.x + 1.5, rect.y + 1.5, rect.w - 3, rect.h - 3, theme.accent, { radius: 5, stroke: 3.5 });
    }

    // Notes: small trial symbols in a mini-grid inside empty cells.
    const noteCols = size === 4 ? 2 : 3;
    const noteRows = Math.ceil(size / noteCols);
    for (let index = 0; index < cellCount; index++) {
      if (grid[index] !== 0 || notes[index] === 0) continue;
      const rect = cellRect(coordOf(index, size));
      const slotW = (rect.w - 4) / noteCols;
      const slotH = (rect.h - 4) / noteRows;
      for (let value = 1; value <= size; value++) {
        if ((notes[index] & (1 << value)) === 0 || (excluded[index] & (1 << value)) !== 0) continue;
        const slot = value - 1;
        const cx = rect.x + 2 + (slot % noteCols + 0.5) * slotW;
        const cy = rect.y + 2 + (Math.floor(slot / noteCols) + 0.5) * slotH;
        if (mode === 'shapes') {
          drawShape(r, cx, cy, value, Math.min(slotW, slotH) / 2 - 2, true, theme.textSecondary);
        } else {
          r.text(String(value), cx, cy + 1, noteSize, theme.textSecondary);
        }
      }
    }

    // Main symbols: givens bold with a bar, entries with a corner dot.
    for (let index = 0; index < cellCount; index++) {
      const value = grid[index];
      if (value === 0) continue;
      const coord = coordOf(index, size);
      const rect = cellRect(coord);
      const cx = rect.x + rect.w / 2;
      const cy = rect.y + rect.h / 2;
      const inConflict = conflictCells.has(index);
      const color = inConflict ? theme.error : theme.text;
      if (mode === 'shapes') {
        drawShape(r, cx, cy, value, pitch * 0.22, givenMask[index], color);
      } else {
        r.text(String(value), cx, cy + 1, mainSize, color, {
          weight: givenMask[index] || inConflict ? 'bold' : 'normal',
        });
      }
      if (givenMask[index]) {
        r.rect(cx - pitch * 0.16, rect.y + rect.h - 8, pitch * 0.32, 3, theme.text);
      } else {
        r.circle(rect.x + rect.w - 7, rect.y + 7, 3, theme.accent);
      }
      if (winDone(coord)) {
        const checkX = rect.x + rect.w - 11;
        const checkY = rect.y + rect.h - 10;
        r.line(checkX - 7, checkY, checkX - 2.5, checkY + 4.5, 2.5, theme.success);
        r.line(checkX - 2.5, checkY + 4.5, checkX + 6, checkY - 6, 2.5, theme.success);
      }
    }

    // Digit pad: armed (or equal to the cursor value) is inverted.
    for (let value = 1; value <= size; value++) {
      const rect = padRect(size, value);
      const centre = centreOf(rect);
      const active = armedDigit === value || (phase === 'play' && cursorValue === value);
      r.rect(rect.x, rect.y, rect.width, rect.height, active ? theme.accent : theme.raised, {
        radius: 12,
      });
      r.rect(rect.x, rect.y, rect.width, rect.height, active ? theme.accent : theme.borderStrong, {
        radius: 12,
        stroke: 2,
      });
      const color = active ? theme.accentText : theme.text;
      if (mode === 'shapes') {
        drawShape(r, centre.x, centre.y, value, 12, active, color);
      } else {
        r.text(String(value), centre.x, centre.y + 1, padSize, color, { weight: 'bold' });
      }
      if (active) {
        r.rect(centre.x - 18, rect.y + rect.height - 8, 36, 3, theme.accentText);
      }
    }

    drawControl(r, BUTTON_NOTES, 'Notes', notesOn, false);
    drawControl(r, BUTTON_HINT, 'Indice', false, false);
    drawControl(r, BUTTON_UNDO, 'Annuler', false, undoStack.length === 0);
    drawControl(r, BUTTON_ERASE, 'Effacer', false, false);

    // Reserved hint zone, then one help line. Nothing overlaps.
    if (phase === 'win' && (r.reducedMotion || winT >= 0.55)) {
      r.rect(6, 534, VIEW_WIDTH - 12, 46, theme.raised, { radius: 12 });
      r.rect(6, 534, VIEW_WIDTH - 12, 46, theme.borderStrong, { radius: 12, stroke: 2 });
      r.text('Bravo ! Grille terminée.', VIEW_WIDTH / 2, 553, 20, theme.text, { weight: 'bold' });
      r.rect(VIEW_WIDTH / 2 - 85, 570, 170, 3, theme.success);
    } else if (hintText && phase === 'play') {
      const lines = wrapLines(r, hintText, 14, VIEW_WIDTH - 24).slice(0, 3);
      lines.forEach((line, lineIndex) => {
        r.text(line, VIEW_WIDTH / 2, 544 + lineIndex * 20, 14, theme.text);
      });
    }
    r.text(helpLine(), VIEW_WIDTH / 2, 620, 14, theme.textSecondary);
  }

  return {
    status: statusSignal,
    score: scoreSignal,
    outcome: outcomeSignal,
    input: handleInput,
    update: handleUpdate,
    render: handleRender,
    dispose: () => undefined,
  };
}

const gameModule: GameModule = { meta, create: (ctx) => createGame(ctx) };

export default gameModule;
