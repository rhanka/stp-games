/** One round of Cascade: timing, input and announcements on top of the pure rules. */
import { signal } from '@preact/signals';
import type { Action, GameContext, GameInstance, InputEvent, Outcome } from '../../core/contract';
import { drawGame } from './draw';
import { buttonAt, type ButtonId } from './layout';
import {
  clearScore, COLUMNS, createSupply, emptyGrid, fallInterval, findClears, fits, landPiece, levelFor, lockPiece, movePiece,
  removeAndSettle, rotatePiece, type Clears, type Grid, type Kind, type Piece,
} from './rules';
import { CLEAR_TIME, DROP_TIME, OVER_TIME, settleTime, type CascadeState, type Phase } from './state';

/** Durations in seconds. */
export const LOCK_DELAY = 0.5;
const SOFT_INTERVAL = 0.05;
const SHIFT_DELAY = 0.22;
const SHIFT_REPEAT = 0.07;
/** A piece that has landed can be adjusted this many times before the lock delay stops restarting. */
const MAX_ADJUSTMENTS = 10;
/** A symbol in these rows is near the top. */
export const HIGH_ROWS = 4;

/** Gestures on the well, in logical units and seconds. */
const TAP_SLOP = 12;
const DRAG_STEP = 26;
const FLICK_DISTANCE = 60;
const FLICK_TIME = 0.3;

export interface CascadeInstance extends GameInstance {
  readonly state: Readonly<CascadeState>;
  isHeld(button: ButtonId): boolean;
}

const KIND_NAMES: Record<Kind, string> = { leaf: 'feuilles', drop: 'gouttes', sun: 'soleils', stone: 'pierres' };

const points = (count: number): string => `${count} ${count > 1 ? 'points' : 'point'}`;

/** Fits one line at 360 px, about 38 characters. `newLevel` is null when the level did not change. */
export function describeClears({ rows, groups }: Clears, chain: number, gained: number, newLevel: number | null): string {
  const gain = `+${points(gained)}.`;
  if (chain > 1) return `${newLevel ? `Niveau ${newLevel}. ` : ''}Chaîne ×${chain} : ${gain}`;
  if (newLevel) return `Niveau ${newLevel} : ${gain}`;
  const parts: string[] = [];
  if (rows.length > 0) parts.push(`${rows.length} ${rows.length > 1 ? 'lignes' : 'ligne'}`);
  if (groups.length === 1) parts.push(`${groups[0].cells.length} ${KIND_NAMES[groups[0].kind]}`);
  else if (groups.length > 1) parts.push(`${groups.length} groupes`);
  return `${parts.join(' et ')} : ${gain}`;
}

const ACTION_BUTTONS: Record<Exclude<Action, 'secondary'>, ButtonId> = {
  left: 'left', right: 'right', down: 'down', up: 'rotate', primary: 'drop',
};

interface Gesture {
  startX: number;
  startY: number;
  /** Position of the last step sent to the piece. */
  x: number;
  y: number;
  time: number;
  /** Went too far to be a tap. */
  moved: boolean;
  /** Chosen when the first step is due, so that a slanted start does not decide too early. */
  axis: 'none' | 'x' | 'y';
  /** The piece on screen at the start: a gesture never carries over to the next piece. */
  serial: number;
}

/** `grid` lets tests start from a given position. */
export function createSession(ctx: GameContext, grid: Grid = emptyGrid()): CascadeInstance {
  const supply = createSupply(ctx.random);
  /** `update` cannot see the renderer, and `render` must not change the timing. Absent outside a browser. */
  const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const status = signal('Place la première pièce.');
  const score = signal<number | null>(0);
  const outcome = signal<Outcome | null>(null);
  const state: CascadeState = {
    phase: 'fall', time: 0, grid, piece: null, next: supply(), calm: ctx.options.pace === 'calm',
    level: 1, chain: 0, bestChain: 0, gained: 0, clears: null, drop: null, falls: [],
  };

  let clearedCells = 0;
  let serial = 0;
  let fallTimer = 0;
  let lockTimer = 0;
  let adjustments = 0;
  let lowestRow = 0;
  /** Where the present piece came in. */
  let firstRow = 0;
  /** The player has heard that the pile is high. */
  let high = false;

  const heldKeys = new Set<ButtonId>();
  let heldPointer: ButtonId | null = null;
  let shift: 'left' | 'right' | null = null;
  let shiftTimer = 0;
  /** Cleared at each landing: the next piece speeds up only after a new press. */
  let softArmed = false;
  let gesture: Gesture | null = null;

  const isHeld = (button: ButtonId): boolean => heldKeys.has(button) || heldPointer === button;

  function releaseAll(): void {
    heldKeys.clear();
    heldPointer = shift = gesture = null;
    softArmed = false;
  }

  function enter(phase: Phase): void {
    state.phase = phase;
    state.time = 0;
  }

  function spawn(): void {
    const piece = state.next;
    state.next = supply();
    state.clears = null;
    serial++;
    fallTimer = lockTimer = adjustments = 0;
    lowestRow = firstRow = piece.y;
    if (fits(state.grid, piece)) {
      state.piece = piece;
      enter('fall');
    } else {
      status.value = 'Le puits est plein.';
      ctx.sound?.('error');
      releaseAll();
      enter('over');
    }
  }

  /** Clears what can be cleared now, or brings the next piece. */
  function resolve(): void {
    const clears = findClears(state.grid);
    if (!clears) {
      // The report of a chain stays on screen until the next landing.
      if (state.chain === 0) status.value = 'Forme une ligne ou un groupe de 5.';
      const before = high;
      high = state.grid.slice(0, HIGH_ROWS * COLUMNS).some(Boolean);
      spawn();
      if (state.phase === 'over') return;
      if (high && !before) ctx.sound?.('warn');
      else if (state.chain === 0) ctx.sound?.('move');
      return;
    }
    state.clears = clears;
    state.chain++;
    state.bestChain = Math.max(state.bestChain, state.chain);
    state.gained = clearScore(clears.cells.length, state.chain);
    score.value = (score.value ?? 0) + state.gained;
    clearedCells += clears.cells.length;
    const level = state.calm ? 1 : levelFor(clearedCells);
    status.value = describeClears(clears, state.chain, state.gained, level > state.level ? level : null);
    // The rest of a chain follows by itself.
    if (state.chain === 2 || level > state.level) ctx.sound?.('step');
    else if (state.chain === 1) ctx.sound?.('pickup');
    state.level = level;
    enter('clear');
  }

  function finishClear(): void {
    const settled = removeAndSettle(state.grid, state.clears!.cells);
    state.grid = settled.grid;
    state.falls = settled.falls;
    // With reduced motion the fall is not drawn: waiting for it would look like a stall.
    if (!reducedMotion?.matches && settled.falls.some((rows) => rows > 0)) enter('settle');
    else resolve();
  }

  function lock(): void {
    state.grid = lockPiece(state.grid, state.piece!);
    state.piece = null;
    state.chain = 0;
    softArmed = false;
    resolve();
  }

  /** Applies a player move. A landed piece gets a new lock delay, a limited number of times. */
  function adjust(moved: Piece | null): void {
    if (!moved) return;
    state.piece = moved;
    if (lockTimer > 0 && adjustments < MAX_ADJUSTMENTS) {
      adjustments++;
      lockTimer = 0;
    }
  }

  function shiftPiece(direction: 'left' | 'right'): void {
    if (state.piece) adjust(movePiece(state.grid, state.piece, direction === 'left' ? -1 : 1, 0));
  }

  function turnPiece(clockwise: boolean): void {
    if (state.piece) adjust(rotatePiece(state.grid, state.piece, clockwise));
  }

  function stepDown(): boolean {
    const moved = state.piece && movePiece(state.grid, state.piece, 0, 1);
    if (!moved) return false;
    state.piece = moved;
    if (moved.y > lowestRow) {
      lowestRow = moved.y;
      lockTimer = adjustments = 0;
    }
    return true;
  }

  function dropPiece(): void {
    if (!state.piece) return;
    const from = state.piece;
    state.piece = landPiece(state.grid, from);
    const rows = state.piece.y - from.y;
    state.drop = rows > 0 ? { from, rows, age: 0 } : null;
    lock();
  }

  function press(button: ButtonId): void {
    if (button === 'rotate') turnPiece(true);
    else if (button === 'drop') dropPiece();
    else if (button === 'down') {
      softArmed = true;
      fallTimer = 0;
      stepDown();
    } else {
      shift = button;
      shiftTimer = SHIFT_DELAY;
      shiftPiece(button);
    }
  }

  /** Call after a button left `heldKeys` or `heldPointer`. */
  function released(): void {
    if (shift && !isHeld(shift)) {
      const other = shift === 'left' ? 'right' : 'left';
      shift = isHeld(other) ? other : null;
      shiftTimer = SHIFT_DELAY;
    }
    if (softArmed && !isHeld('down')) {
      softArmed = false;
      fallTimer = 0;
    }
  }

  function onAction(action: Action, down: boolean): void {
    if (action === 'secondary') {
      if (down) turnPiece(false);
      return;
    }
    const button = ACTION_BUTTONS[action];
    if (down) {
      heldKeys.add(button);
      press(button);
    } else if (heldKeys.delete(button)) released();
  }

  function dragTo(drag: Gesture, x: number, y: number): void {
    if (drag.serial !== serial) return;
    const dx = x - drag.startX;
    const dy = y - drag.startY;
    const distance = Math.max(Math.abs(dx), Math.abs(dy));
    if (distance >= TAP_SLOP) drag.moved = true;
    if (drag.axis === 'none' && distance >= DRAG_STEP) drag.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
    if (drag.axis === 'x') {
      while (Math.abs(x - drag.x) >= DRAG_STEP) {
        const right = x > drag.x;
        shiftPiece(right ? 'right' : 'left');
        drag.x += right ? DRAG_STEP : -DRAG_STEP;
      }
    } else if (drag.axis === 'y') {
      while (y - drag.y >= DRAG_STEP) {
        if (stepDown()) fallTimer = 0;
        drag.y += DRAG_STEP;
      }
    }
  }

  function endGesture(drag: Gesture, x: number, y: number): void {
    dragTo(drag, x, y);
    if (drag.serial !== serial) return;
    if (!drag.moved) turnPiece(true);
    else if (drag.axis === 'y' && y - drag.startY >= FLICK_DISTANCE && drag.time <= FLICK_TIME) dropPiece();
  }

  function onPointer(phase: 'down' | 'move' | 'up' | 'cancel', x: number, y: number): void {
    if (phase === 'down') {
      const button = buttonAt(x, y);
      if (button) {
        heldPointer = button;
        press(button);
      } else {
        gesture = { startX: x, startY: y, x, y, time: 0, moved: false, axis: 'none', serial };
      }
      return;
    }
    if (phase === 'move') {
      if (gesture) dragTo(gesture, x, y);
      else if (heldPointer && buttonAt(x, y) !== heldPointer) {
        // Sliding off a button releases it.
        heldPointer = null;
        released();
      }
      return;
    }
    if (gesture && phase === 'up') endGesture(gesture, x, y);
    gesture = null;
    if (heldPointer) {
      heldPointer = null;
      released();
    }
  }

  function updateFall(dt: number): void {
    if (shift) {
      shiftTimer -= dt;
      while (shiftTimer <= 0) {
        shiftPiece(shift);
        shiftTimer += SHIFT_REPEAT;
      }
    }
    if (movePiece(state.grid, state.piece!, 0, 1)) {
      fallTimer += dt;
      const base = fallInterval(state.level, state.calm);
      const interval = softArmed ? Math.min(SOFT_INTERVAL, base) : base;
      while (fallTimer >= interval && stepDown()) fallTimer -= interval;
    } else {
      fallTimer = 0;
      lockTimer += dt;
      if (lockTimer >= LOCK_DELAY) lock();
    }
  }

  spawn();

  return {
    status, score, outcome, state, isHeld,
    input(event: InputEvent): void {
      if (state.phase === 'over') return;
      if (event.type === 'action') onAction(event.action, event.phase === 'down');
      else if (event.type === 'pointer') onPointer(event.phase, event.x, event.y);
      // A `swipe` repeats a pointer gesture that was already followed cell by cell, so it is ignored.
    },
    update(dt: number): void {
      if (outcome.value) return;
      state.time += dt;
      if (state.drop && (state.drop.age += dt) >= DROP_TIME) state.drop = null;
      if (gesture) gesture.time += dt;
      if (state.phase === 'fall') updateFall(dt);
      else if (state.phase === 'clear') {
        if (state.time >= CLEAR_TIME) finishClear();
      } else if (state.phase === 'settle') {
        if (state.time >= settleTime(Math.max(...state.falls))) resolve();
      } else if (state.time >= OVER_TIME) {
        const total = score.value ?? 0;
        outcome.value = { result: 'finished', score: total, message: `Le puits est plein. Tu as ${points(total)}.` };
      }
    },
    // A new piece, still at the top, that nobody is moving.
    atRest: () => state.phase === 'fall' && lowestRow === firstRow && !gesture && !heldPointer && heldKeys.size === 0,
    render(r): void {
      drawGame(r, state, isHeld);
    },
    dispose: releaseAll,
  };
}
