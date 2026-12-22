import { describe, expect, it } from 'vitest';
import { advance, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import { createRandom } from '../../core/random';
import serpent, { PAD_CENTERS } from './index';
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

  it('plays by swipe alone to the end of the round', () => {
    const game = newGame(13, { walls: 'stop', speed: 'fast' });
    game.input({ type: 'swipe', direction: 'up' });
    advance(game, 5);
    expect(game.outcome.value?.result).toBe('lost');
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

  it('exposes a sane French meta with both options', () => {
    expect(serpent.meta.id).toBe('serpent');
    expect(serpent.meta.view).toEqual({ width: 360, height: 640 });
    expect(serpent.meta.options?.map((o) => o.id)).toEqual(['walls', 'speed']);
    expect(serpent.meta.options?.[0]?.choices.map((c) => c.value)).toEqual(['stop', 'wrap']);
    expect(serpent.meta.options?.[1]?.choices.map((c) => c.value)).toEqual(['slow', 'medium', 'fast']);
    expect(serpent.meta.rules.length).toBeGreaterThan(0);
  });
});

