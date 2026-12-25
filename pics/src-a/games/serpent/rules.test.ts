import { describe, expect, it } from 'vitest';
import { advance, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import { createRandom } from '../../core/random';
import serpent, { BOARD_X, BOARD_Y, CELL, PAD_CENTERS } from './index';
import {
  COLS,
  ROWS,
  SPEEDS,
  TOTAL_CELLS,
  createGame,
  queueDirection,
  spawnFruit,
  step,
} from './rules';
import type { Cell, GameState } from './rules';
import { toCard } from '../../shell/build/card';
import { energyOf } from '../../shell/catalogue/organise';

const cell = (x: number, y: number): Cell => ({ x, y });

function stateWith(overrides: Partial<GameState>): GameState {
  const base = createGame(createRandom(1), 'stop');
  const snake = overrides.snake ?? base.snake;
  return { ...base, previous: snake, ...overrides };
}

describe('initial state', () => {
  it('starts centred, heading right, with a fruit off the snake', () => {
    const state = createGame(createRandom(3));
    expect(state.snake).toEqual([cell(7, 10), cell(6, 10), cell(5, 10)]);
    expect(state.direction).toBe('right');
    expect(state.score).toBe(0);
    expect(state.fruit).not.toBeNull();
    expect(state.snake.some((c) => c.x === state.fruit?.x && c.y === state.fruit?.y)).toBe(false);
  });
});

describe('growth', () => {
  it('grows by one when the head reaches the fruit, and respawns off the snake', () => {
    const state = stateWith({
      snake: [cell(5, 5), cell(4, 5), cell(3, 5)],
      direction: 'right',
      fruit: cell(6, 5),
    });
    const { state: next, event } = step(state, createRandom(9));
    expect(event.ate).toBe(true);
    expect(next.snake).toHaveLength(4);
    expect(next.snake[0]).toEqual(cell(6, 5));
    // The tail stayed in place on the eating step.
    expect(next.snake[3]).toEqual(cell(3, 5));
    expect(next.score).toBe(1);
    expect(next.fruit).not.toBeNull();
    expect(next.fruit).not.toEqual(cell(6, 5));
    expect(next.snake.some((c) => c.x === next.fruit?.x && c.y === next.fruit?.y)).toBe(false);
    // Previous positions stay aligned for interpolation after growth.
    expect(next.previous).toHaveLength(next.snake.length);
  });

  it('keeps its length on a plain step', () => {
    const state = stateWith({ snake: [cell(5, 5), cell(4, 5), cell(3, 5)], fruit: cell(0, 0) });
    const { state: next, event } = step(state, createRandom(9));
    expect(event.ate).toBe(false);
    expect(next.snake).toEqual([cell(6, 5), cell(5, 5), cell(4, 5)]);
    expect(next.previous).toEqual([cell(5, 5), cell(4, 5), cell(3, 5)]);
  });
});

describe('buffered turns and reversal', () => {
  it('refuses a direct reversal and a repeat', () => {
    const state = createGame(createRandom(1));
    expect(queueDirection(state, 'left')).toMatchObject({ accepted: false, rejection: 'reversal' });
    expect(queueDirection(state, 'right')).toMatchObject({ accepted: false, rejection: 'duplicate' });
  });

  it('checks a new turn against the last queued turn', () => {
    const state = stateWith({ snake: [cell(7, 10), cell(6, 10), cell(5, 10)], fruit: cell(0, 0) });
    // Down reverses the queued up, even though it matches nothing else yet.
    const up = queueDirection(state, 'up');
    expect(up.accepted).toBe(true);
    expect(queueDirection(up.state, 'down')).toMatchObject({ accepted: false, rejection: 'reversal' });
  });

  it('buffers up to two turns and applies them one per step', () => {
    const state = stateWith({ snake: [cell(7, 10), cell(6, 10), cell(5, 10)], fruit: cell(0, 0) });
    const first = queueDirection(state, 'up');
    const second = queueDirection(first.state, 'left');
    expect(second.accepted).toBe(true);
    expect(second.state.pending).toEqual(['up', 'left']);
    // A third quick turn is dropped: the buffer holds two.
    expect(queueDirection(second.state, 'down')).toMatchObject({ accepted: false, rejection: 'full' });

    const one = step(second.state, createRandom(2));
    expect(one.state.direction).toBe('up');
    expect(one.state.snake[0]).toEqual(cell(7, 9));
    expect(one.state.pending).toEqual(['left']);
    const two = step(one.state, createRandom(2));
    // Left is legal now that up has been applied.
    expect(two.state.direction).toBe('left');
    expect(two.state.snake[0]).toEqual(cell(6, 9));
  });
});

describe('walls', () => {
  it('wraps the head to the opposite side in wrap mode', () => {
    const state = stateWith({
      snake: [cell(14, 5), cell(13, 5), cell(12, 5)],
      direction: 'right',
      fruit: cell(0, 0),
      walls: 'wrap',
    });
    const { state: next, event } = step(state, createRandom(4));
    expect(event).toMatchObject({ wrapped: true, died: false });
    expect(next.alive).toBe(true);
    expect(next.snake[0]).toEqual(cell(0, 5));
  });

  it('wraps vertically too', () => {
    const state = stateWith({
      snake: [cell(3, 0), cell(3, 1), cell(3, 2)],
      direction: 'up',
      fruit: cell(0, 0),
      walls: 'wrap',
    });
    const { state: next } = step(state, createRandom(4));
    expect(next.snake[0]).toEqual(cell(3, ROWS - 1));
  });

  it('stops the snake at a closed wall', () => {
    const state = stateWith({
      snake: [cell(14, 5), cell(13, 5), cell(12, 5)],
      direction: 'right',
      fruit: cell(0, 0),
      walls: 'stop',
    });
    const { state: next, event } = step(state, createRandom(4));
    expect(event.died).toBe(true);
    expect(next.alive).toBe(false);
    expect(next.snake[0]).toEqual(cell(14, 5));
  });
});

describe('self collision', () => {
  it('allows moving into the cell the tail is leaving', () => {
    const state = stateWith({
      snake: [cell(1, 1), cell(1, 2), cell(2, 2), cell(2, 1)],
      direction: 'right',
      fruit: cell(0, 0),
    });
    const { state: next, event } = step(state, createRandom(5));
    expect(event.died).toBe(false);
    expect(next.alive).toBe(true);
    expect(next.snake[0]).toEqual(cell(2, 1));
    expect(next.snake).toHaveLength(4);
  });

  it('ends the round when running into the body', () => {
    const state = stateWith({
      snake: [cell(1, 1), cell(2, 1), cell(2, 2), cell(3, 2), cell(3, 1), cell(3, 0)],
      direction: 'right',
      fruit: cell(0, 0),
    });
    const { state: next, event } = step(state, createRandom(5));
    expect(event.died).toBe(true);
    expect(next.alive).toBe(false);
  });

  it('does nothing once the round is over', () => {
    const dead = stateWith({ alive: false, fruit: cell(0, 0) });
    const { state: next, event } = step(dead, createRandom(5));
    expect(next).toBe(dead);
    expect(event.died).toBe(false);
  });
});

describe('fruit placement', () => {
  it('never lands on the snake, across seeds and shapes', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const state = createGame(createRandom(seed));
      expect(state.fruit).not.toBeNull();
      expect(state.snake.some((c) => c.x === state.fruit?.x && c.y === state.fruit?.y)).toBe(false);
      expect(state.fruit?.x).toBeGreaterThanOrEqual(0);
      expect(state.fruit?.x).toBeLessThan(COLS);
      expect(state.fruit?.y).toBeGreaterThanOrEqual(0);
      expect(state.fruit?.y).toBeLessThan(ROWS);
      // The first fruit stays clear of the start panel over the last rows.
      expect(state.fruit?.y).toBeLessThan(ROWS - 4);
    }
  });

  it('finds the only free cell and returns null on a full grid', () => {
    const almostFull: Cell[] = [];
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (!(x === 0 && y === 0)) almostFull.push(cell(x, y));
      }
    }
    for (let seed = 1; seed <= 10; seed++) {
      expect(spawnFruit(almostFull, createRandom(seed))).toEqual(cell(0, 0));
    }
    expect(spawnFruit([...almostFull, cell(0, 0)], createRandom(1))).toBeNull();
  });
});

describe('winning', () => {
  it('wins when the eating step fills the grid', () => {
    const snake: Cell[] = [];
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (!(x === 0 && y === 0)) snake.push(cell(x, y));
      }
    }
    const state = stateWith({ snake, direction: 'left', fruit: cell(0, 0), score: 296 });
    expect(state.snake).toHaveLength(TOTAL_CELLS - 1);
    expect(state.snake[0]).toEqual(cell(1, 0));
    const { state: next, event } = step(state, createRandom(6));
    expect(event).toMatchObject({ ate: true, won: true, died: false });
    expect(next.won).toBe(true);
    expect(next.snake).toHaveLength(TOTAL_CELLS);
    expect(next.fruit).toBeNull();
    expect(next.score).toBe(297);
  });
});

describe('death cause', () => {
  it('tells a closed wall from the snake’s own body', () => {
    const wall = stateWith({
      snake: [cell(14, 5), cell(13, 5), cell(12, 5)],
      direction: 'right',
      fruit: cell(0, 0),
      walls: 'stop',
    });
    expect(step(wall, createRandom(4)).event.deathCause).toBe('wall');
    const self = stateWith({
      snake: [cell(1, 1), cell(2, 1), cell(2, 2), cell(3, 2), cell(3, 1), cell(3, 0)],
      direction: 'right',
      fruit: cell(0, 0),
    });
    expect(step(self, createRandom(5)).event.deathCause).toBe('self');
    const alive = stateWith({ snake: [cell(5, 5), cell(4, 5), cell(3, 5)], fruit: cell(0, 0) });
    expect(step(alive, createRandom(5)).event.deathCause).toBeNull();
  });
});

describe('speeds', () => {
  it('offers three distinct constant speeds', () => {
    const values = [SPEEDS.slow.stepsPerSecond, SPEEDS.medium.stepsPerSecond, SPEEDS.fast.stepsPerSecond];
    expect(new Set(values).size).toBe(3);
    expect(values.every((v) => v > 0)).toBe(true);
    expect(SPEEDS.slow.stepsPerSecond).toBeLessThan(SPEEDS.medium.stepsPerSecond);
    expect(SPEEDS.medium.stepsPerSecond).toBeLessThan(SPEEDS.fast.stepsPerSecond);
  });
});

function newGame(seed: number, options: Record<string, string> = {}) {
  return serpent.create(createTestContext({ seed, meta: serpent.meta, options }));
}

/** One pointer event, as the shell input sends it (logical units). */
function pointer(game: ReturnType<typeof newGame>, phase: 'down' | 'move' | 'up' | 'cancel', x: number, y: number): void {
  game.input({ type: 'pointer', phase, x, y });
}

describe('game instance', () => {
  it('drives a full round through input/update to a non-null outcome', () => {
    const game = newGame(7, { walls: 'stop', speed: 'fast' });
    press(game, 'up');
    advance(game, 5);
    expect(game.outcome.value).not.toBeNull();
    expect(game.outcome.value?.result).toBe('lost');
    expect(game.outcome.value?.score).toBe(game.score.value);
    expect(game.outcome.value?.message.length).toBeGreaterThan(0);
    expect(game.status.value).toContain('arrêté');
  });

  it('plays by touch pad alone to the end of the round', () => {
    const game = newGame(11, { walls: 'stop', speed: 'fast' });
    tap(game, PAD_CENTERS.up.x, PAD_CENTERS.up.y);
    advance(game, 5);
    expect(game.outcome.value?.result).toBe('lost');
  });

  it('plays by a swipe drag (full pointer sequence, then the swipe event)', () => {
    const game = newGame(13, { walls: 'stop', speed: 'fast' });
    // As the shell sends it: down, moves, up, then the swipe for the gesture.
    pointer(game, 'down', 180, 300);
    pointer(game, 'move', 180, 260);
    pointer(game, 'move', 180, 240);
    pointer(game, 'up', 180, 235);
    game.input({ type: 'swipe', direction: 'up' });
    advance(game, 5);
    expect(game.outcome.value?.result).toBe('lost');
  });

  it('adds no phantom turn from the swipe after an L-shaped drag', () => {
    const game = newGame(13, { walls: 'stop', speed: 'fast' });
    press(game, 'primary'); // heading right, not yet moved
    // Drag up then left, with time passing between the segments (as in a real
    // ~350 ms gesture): each queued turn is applied by a step meanwhile.
    pointer(game, 'down', 180, 250);
    pointer(game, 'move', 180, 205); // up queued
    advance(game, 0.1); // up applied: head at (7, 9), buffer empty again
    pointer(game, 'move', 150, 205); // left queued
    advance(game, 0.1); // left applied: head at (6, 9)
    pointer(game, 'up', 150, 205);
    // The shell then reports the whole gesture: mostly up. It must be ignored.
    game.input({ type: 'swipe', direction: 'up' });
    // Correct path: left to the wall — 7 steps (0.58 s) plus the 0.9 s end
    // pause. A phantom extra up would climb first: 10 steps (0.83 s) + pause.
    advance(game, 1.6);
    expect(game.outcome.value?.result).toBe('lost');
  });

  it('does not start the round when a refused drag ends on the board', () => {
    const game = newGame(17, { walls: 'stop', speed: 'medium' });
    // Before the start, a leftward drag is a refused reversal (heading right).
    pointer(game, 'down', 180, 250);
    pointer(game, 'move', 170, 250);
    pointer(game, 'move', 145, 250);
    expect(game.status.value).toContain('droite');
    // Releasing a few units further is not a tap: the round must stay unstarted,
    // unlike a keyboard refusal. A wrong start would hit the wall within 2 s.
    pointer(game, 'up', 140, 250);
    game.input({ type: 'swipe', direction: 'left' });
    advance(game, 2);
    expect(game.outcome.value).toBeNull();
    expect(game.status.value).toContain('droite');
  });

  it('refuses a first leftward reversal, then runs right into the wall', () => {
    const game = newGame(17, { walls: 'stop', speed: 'fast' });
    press(game, 'left');
    expect(game.status.value).toContain('droite');
    advance(game, 0.4);
    expect(game.outcome.value).toBeNull();
    press(game, 'right');
    advance(game, 5);
    expect(game.outcome.value?.result).toBe('lost');
  });

  it('starts with Enter (primary) and keeps going', () => {
    const game = newGame(19, { walls: 'stop', speed: 'fast' });
    press(game, 'primary');
    advance(game, 5);
    expect(game.outcome.value?.result).toBe('lost');
  });

  it('keeps playing in wrap mode instead of dying at the edge', () => {
    const game = newGame(23, { walls: 'wrap', speed: 'fast' });
    press(game, 'primary');
    // Right edge reached in about a second; wrapping keeps the round alive.
    advance(game, 2);
    expect(game.outcome.value).toBeNull();
  });

  it('draws no bar across the board while the snake wraps', () => {
    const game = newGame(3, { walls: 'wrap', speed: 'fast' });
    press(game, 'primary'); // straight right along the middle row
    const r = createRecordingRenderer(serpent.meta.view);
    let sawWrappedHead = false;
    for (let i = 0; i < 40; i++) {
      advance(game, 0.05);
      r.reset();
      game.render(r);
      for (const call of r.calls) {
        if (call.method === 'line') {
          const [x1, y1, x2, y2, width] = call.args;
          // Body links are wide; grid lines and frame dashes are not.
          if (width > 5) expect(Math.hypot(x2 - x1, y2 - y1)).toBeLessThanOrEqual(CELL * 1.5);
        }
        if (call.method === 'circle') {
          const [cx, cy, radius] = call.args;
          if (Math.abs(radius - CELL * 0.36) < 1e-6 && cx === BOARD_X + CELL / 2 && cy === BOARD_Y + 10.5 * CELL) {
            sawWrappedHead = true;
          }
        }
      }
    }
    expect(sawWrappedHead).toBe(true);
    expect(game.outcome.value).toBeNull();
  });

  it('keeps the eaten fruit drawn until the head reaches its cell', () => {
    let seed = 1;
    let fruit: Cell | null = null;
    while (fruit === null) {
      const initial = createGame(createRandom(seed));
      if (initial.fruit && initial.fruit.y === 10 && initial.fruit.x > 7) fruit = initial.fruit;
      else seed++;
    }
    const eaten = fruit as Cell;
    const game = newGame(seed, { walls: 'stop', speed: 'medium' });
    press(game, 'primary');
    // Just past the eating step (1/8 s per step), mid-way through the move.
    advance(game, (eaten.x - 7) * 0.125 + 0.05);
    expect(game.score.value).toBe(1);
    expect(game.status.value.length).toBeLessThanOrEqual(44);
    const r = createRecordingRenderer(serpent.meta.view);
    game.render(r);
    const cx = BOARD_X + (eaten.x + 0.5) * CELL;
    const cy = BOARD_Y + (eaten.y + 0.5) * CELL;
    const fruitDrawn = r.calls.some(
      (call) => call.method === 'circle' && call.args[0] === cx && call.args[1] === cy,
    );
    expect(fruitDrawn).toBe(true);
  });

  it('applies the speed option to the pace of the round', () => {
    const fast = newGame(5, { walls: 'stop', speed: 'fast' });
    press(fast, 'primary');
    advance(fast, 1.8);
    expect(fast.outcome.value?.result).toBe('lost');
    const slow = newGame(5, { walls: 'stop', speed: 'slow' });
    press(slow, 'primary');
    advance(slow, 1.8);
    expect(slow.outcome.value).toBeNull();
  });

  it('keeps every status short enough for one shell line at 360 px', () => {
    const statuses: string[] = [];
    statuses.push(newGame(1, { walls: 'stop' }).status.value);
    statuses.push(newGame(1, { walls: 'wrap' }).status.value);
    const started = newGame(1, {});
    press(started, 'primary');
    statuses.push(started.status.value);
    press(started, 'left'); // refused reversal once running
    statuses.push(started.status.value);
    const refused = newGame(1, {});
    press(refused, 'left'); // refused reversal before the start
    statuses.push(refused.status.value);
    const dead = newGame(1, { walls: 'stop', speed: 'fast' });
    press(dead, 'up');
    advance(dead, 5);
    statuses.push(dead.status.value);
    for (const status of statuses) expect(status.length).toBeLessThanOrEqual(44);
  });

  it('announces the death cause with agreed French', () => {
    // A seed whose first fruit is outside the upward column: the run scores 0.
    let seed = 1;
    while (createGame(createRandom(seed)).fruit?.x === 7) seed++;
    const game = newGame(seed, { walls: 'stop', speed: 'fast' });
    press(game, 'up');
    advance(game, 5);
    expect(game.outcome.value?.result).toBe('lost');
    expect(game.outcome.value?.message).toContain('contre un mur');
    expect(game.outcome.value?.message).toContain('aucun fruit mangé');
    expect(game.outcome.value?.message).not.toContain('(s)');
    const r = createRecordingRenderer(serpent.meta.view);
    game.render(r);
    expect(r.texts().some((text) => text.includes('Mur touché'))).toBe(true);
    expect(r.texts().some((text) => text.includes('(s)'))).toBe(false);
  });

  it('calls render without throwing, in both motion modes', () => {
    const game = newGame(29);
    const r = createRecordingRenderer(serpent.meta.view);
    game.render(r);
    expect(r.calls.length).toBeGreaterThan(0);
    expect(r.texts()).toContain('Fruits : 0');
    expect(r.texts()).toContain('Longueur : 3');

    press(game, 'right');
    advance(game, 0.3);
    r.reset();
    game.render(r);
    expect(r.calls.length).toBeGreaterThan(0);

    const calm = createRecordingRenderer({ ...serpent.meta.view, reducedMotion: true });
    game.render(calm);
    expect(calm.calls.length).toBeGreaterThan(0);
  });

  it('snaps the snake to its cells and stops the fruit pulse under reduced motion', () => {
    // A seed whose fruit is not on the first step right, so it stays put.
    let seed = 1;
    let fruit: Cell | null = null;
    while (fruit === null) {
      const initial = createGame(createRandom(seed));
      if (initial.fruit && !(initial.fruit.x === 8 && initial.fruit.y === 10)) fruit = initial.fruit;
      else seed++;
    }
    const target = fruit as Cell;
    const game = newGame(seed, { walls: 'stop', speed: 'medium' });
    press(game, 'primary');
    advance(game, 0.2); // one step at 0.125 s, then mid-interpolation
    const normal = createRecordingRenderer(serpent.meta.view);
    game.render(normal);
    const calm = createRecordingRenderer({ ...serpent.meta.view, reducedMotion: true });
    game.render(calm);
    const headCentre = (calls: typeof normal.calls) => {
      for (const call of calls) {
        if (call.method === 'circle' && Math.abs(call.args[2] - CELL * 0.36) < 1e-6) {
          return { x: call.args[0], y: call.args[1] };
        }
      }
      throw new Error('head circle not found');
    };
    // Cell centres sit on multiples of CELL from the board origin offset;
    // the interpolated head is between cells, the reduced-motion one is not.
    expect(headCentre(calm.calls).x % CELL).toBe(0);
    expect(headCentre(normal.calls).x % CELL).not.toBe(0);
    const fruitRadius = (calls: typeof normal.calls) => {
      const cx = BOARD_X + (target.x + 0.5) * CELL;
      const cy = BOARD_Y + (target.y + 0.5) * CELL;
      for (const call of calls) {
        if (call.method === 'circle' && call.args[0] === cx && call.args[1] === cy) return call.args[2];
      }
      throw new Error('fruit circle not found');
    };
    expect(Math.abs(fruitRadius(calm.calls) - CELL * 0.34)).toBeLessThan(1e-9);
    expect(Math.abs(fruitRadius(normal.calls) - CELL * 0.34)).toBeGreaterThan(0.1);
  });

  it('exposes a sane French meta with both options', () => {
    expect(serpent.meta.id).toBe('serpent');
    expect(serpent.meta.view).toEqual({ width: 360, height: 640 });
    expect(serpent.meta.options?.map((o) => o.id)).toEqual(['walls', 'speed']);
    expect(serpent.meta.options?.[0]?.choices.map((c) => c.value)).toEqual(['stop', 'wrap']);
    expect(serpent.meta.options?.[1]?.choices.map((c) => c.value)).toEqual(['slow', 'medium', 'fast']);
    expect(serpent.meta.rules.length).toBeGreaterThan(0);
    // The rules state the own-body ending and the reversal wording.
    expect(serpent.meta.rules.some((rule) => rule.includes('propre corps'))).toBe(true);
    expect(serpent.meta.rules.some((rule) => rule.includes('Le demi-tour est refusé'))).toBe(true);
  });
});

it('is lively for the time limits', () => {
  expect(energyOf(toCard(serpent).meta)).toBe('lively');
});
