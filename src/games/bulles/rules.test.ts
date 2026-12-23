import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import type { LevelPlan } from './levels';
import {
  BASKET, BUOYS, canShoot, cellX, cellY, CLAM, columnsOf, type Course, createGame, createPath, descentAt, eachNeighbour, EMPTY, endlessCurrents,
  fallPoints, flightAt, type GameEvent, type GameInit, groupAt, isEmpty, isHigh, kindsOn, lastRow, LAUNCH, LINE, looseOf, MAX_ANGLE,
  readBoard, RISE, ROWS, shoot, SPARE_POINTS, step, STRIDE, swap, trace, untilTurn, usefulKinds, WIDTH,
} from './rules';

const DEGREE = Math.PI / 180;
const empty: Course = { board: readBoard([]), reef: 0, currents: [] };

function play(init: Partial<GameInit> & { plan?: LevelPlan }, seed = 1) {
  const events: GameEvent[] = [];
  const state = createGame({ random: createRandom(seed), tell: (event) => events.push(event), ...init });
  return {
    state,
    events,
    /** Shoots, then runs until the player can act again. */
    shoot(degrees: number) {
      state.angle = degrees * DEGREE;
      expect(shoot(state)).toBe(true);
      this.wait();
    },
    wait() {
      for (let i = 0; i < 600 && !canShoot(state) && state.phase !== 'over'; i++) step(state, 1 / 60);
    },
    of: <T extends GameEvent['type']>(type: T) => events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type),
  };
}
const board = (rows: string[], more: Partial<LevelPlan> = {}): LevelPlan => ({ rows, par: 5, ...more });

describe('path', () => {
  it('goes straight, and comes back from both sides at the same angle', () => {
    for (let degrees = -76; degrees <= 76; degrees++) {
      const path = trace(empty, degrees * DEGREE, createPath());
      const way = Math.tan(degrees * DEGREE);
      for (let i = 0; i < path.count - 1; i++) {
        // Unfolded, the way is one straight line; folded between the two sides, it is what the player sees.
        const span = WIDTH - 1;
        const far = LAUNCH.x - 0.5 + way * (LAUNCH.y - path.y[i]);
        const turn = ((far % (2 * span)) + 2 * span) % (2 * span);
        expect(Math.abs(path.x[i] - 0.5 - (turn > span ? 2 * span - turn : turn))).toBeLessThan(1e-6);
      }
      expect(path.y[path.count - 1]).toBeCloseTo(0.5);
    }
  });

  it('is the mirror image on the other side, currents included', () => {
    const wind = (push: number): Course => ({ ...empty, currents: [{ top: 5, bottom: 8, push }] });
    for (let degrees = 0; degrees <= 76; degrees += 2) {
      const right = trace(wind(0.4), degrees * DEGREE, createPath());
      const left = trace(wind(-0.4), -degrees * DEGREE, createPath());
      expect(left.count).toBe(right.count);
      for (let i = 0; i < right.count; i += 7) expect(left.x[i]).toBeCloseTo(WIDTH - right.x[i], 6);
    }
  });

  it('moves by the same distance in a current, whatever the angle', () => {
    const wind: Course = { ...empty, currents: [{ top: 7, bottom: 9, push: 0.1 }] };
    const drift = [0, -5, -10, -15].map((degrees) => {
      const still = trace(empty, degrees * DEGREE, createPath());
      const pushed = trace(wind, degrees * DEGREE, createPath());
      return pushed.x[pushed.count - 1] - still.x[still.count - 1];
    });
    expect(drift[0]).toBeGreaterThan(1);
    for (const value of drift) expect(value).toBeCloseTo(drift[0], 1);
  });

  it('always reaches a free place that holds, at any angle and on any board', () => {
    const random = createRandom(9);
    for (let round = 0; round < 60; round++) {
      const course: Course = { board: readBoard([]), reef: round % 3 ? 0 : RISE, currents: endlessCurrents(round % 12) };
      course.board.parity = round % 2;
      for (let row = 0; row < 7; row++) {
        for (let column = 0; column < columnsOf(course.board.parity, row); column++) if (random() < 0.7) course.board.cells[row * WIDTH + column] = 0;
      }
      for (const { row, column } of looseOf(course.board)) course.board.cells[row * WIDTH + column] = EMPTY;
      for (let degrees = -76; degrees <= 76; degrees += 1.5) {
        const path = trace(course, degrees * DEGREE, createPath());
        expect(course.board.cells[path.row * WIDTH + path.column]).toBe(EMPTY);
        expect(path.column).toBeLessThan(columnsOf(course.board.parity, path.row));
        let holds = path.row === 0;
        eachNeighbour(course.board.parity, path.row, path.column, (r, c) => {
          if (course.board.cells[r * WIDTH + c] !== EMPTY) holds = true;
        });
        expect(holds).toBe(true);
        // It hangs next to where it touched: never a jump that the player would not understand.
        const [x, y] = [path.x[path.count - 1], path.y[path.count - 1]];
        expect(Math.hypot(x - cellX(course.board.parity, path.row, path.column), y - course.reef - cellY(path.row))).toBeLessThan(0.75);
      }
    }
  });

  it('never leads out of the angles', () => {
    const steep = trace(empty, 3, createPath());
    const most = trace(empty, MAX_ANGLE, createPath());
    expect(steep.count).toBe(most.count);
  });
});

describe('bubbles', () => {
  it('pop by three or more of a kind, and what they held falls', () => {
    const game = play({ plan: board(['. . . c c . .', ' . . . . e .', '. . . . t t .'], { first: 'cet' }) });
    game.shoot(0);
    expect(game.of('popped')[0].places).toHaveLength(3);
    expect(game.of('fell')[0].places).toHaveLength(3);
    expect(game.state.score).toBeGreaterThanOrEqual(30 + fallPoints(3));
    expect(fallPoints(6)).toBeGreaterThan(3 * fallPoints(3));
  });

  it('stay when they are only two', () => {
    const game = play({ plan: board(['c . . e . . t'], { first: 'ce' }) });
    game.shoot(-16);
    expect(game.of('popped')).toHaveLength(0);
    expect(groupAt(game.state.board, 0, 0)).toHaveLength(2);
  });

  it('leave the clam, which falls with what holds it', () => {
    const plan = board(['. . e . e . .', ' . . # # . .'], { first: 'e' });
    expect(groupAt(readBoard(plan.rows), 1, 2)).toHaveLength(0);
    expect(kindsOn(readBoard(plan.rows))).toEqual([1]);
    expect(readBoard(plan.rows).cells).toContain(CLAM);
  });

  it('are only given while their kind still hangs on the reef', () => {
    for (let seed = 1; seed <= 12; seed++) {
      for (const difficulty of ['facile', 'difficile'] as const) {
        const game = play({ difficulty, stage: seed % 6 }, seed);
        const random = createRandom(seed);
        for (let i = 0; i < 25 && game.state.phase !== 'over'; i++) {
          const present = kindsOn(game.state.board);
          expect(present).toContain(game.state.loaded);
          if (game.state.next !== EMPTY) expect(present).toContain(game.state.next);
          expect(looseOf(game.state.board)).toEqual([]);
          game.shoot((random() - 0.5) * 140);
        }
      }
    }
  });

  it('are useful at the easy level', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const game = play({ mode: 'sansfin', difficulty: 'facile' }, seed);
      const random = createRandom(seed);
      for (let i = 0; i < 12 && game.state.phase !== 'over'; i++) {
        const useful = usefulKinds(game.state);
        if (useful.length > 0) expect(useful).toContain(game.state.next);
        game.shoot((random() - 0.5) * 100);
      }
    }
  });

  it('are exchanged without a cost, but not while one flies', () => {
    const game = play({ plan: board(['c c . e . t t'], { first: 'ct' }) });
    const { state } = game;
    const { left } = state;
    expect([state.loaded, state.next]).toEqual([0, 4]);
    expect(swap(state)).toBe(true);
    expect([state.loaded, state.next, state.left]).toEqual([4, 0, left]);
    shoot(state);
    expect(swap(state)).toBe(false);
    expect(shoot(state)).toBe(false);
  });
});

describe('tide', () => {
  it('turns after the shots that are shown, and brings the reef two rows nearer', () => {
    const game = play({ plan: board(['c e m p t o c', ' e m p t o c'], { tide: { low: 3, high: 2 } }) });
    const { state } = game;
    const seen: [boolean, number, number][] = [];
    for (let i = 0; i < 7; i++) {
      seen.push([isHigh(state.tide!), untilTurn(state.tide!), state.reef]);
      state.loaded = i % 6;
      game.shoot([-70, 60, -50, 40, -65, 55, 20][i]);
      if (game.of('level').length > 1) break;
    }
    expect(seen.slice(0, 6)).toEqual([[false, 3, 0], [false, 2, 0], [false, 1, 0], [true, 2, RISE], [true, 1, RISE], [false, 3, 0]]);
    expect(lastRow(0) - lastRow(RISE)).toBe(2);
    expect(cellY(lastRow(RISE)) + RISE + 0.5).toBeLessThanOrEqual(LINE);
    expect(cellY(lastRow(0) + 1) + 0.5).toBeGreaterThan(LINE);
  });
});

describe('round', () => {
  it('flies exactly along the path shown before the shot', () => {
    const game = play({ stage: 3 });
    const { state } = game;
    for (const degrees of [-60, -20, 5, 33, 70]) {
      state.angle = degrees * DEGREE;
      const shown = trace(state, state.angle, createPath());
      shoot(state);
      while (state.phase === 'flight') {
        const { x, y } = flightAt(state);
        const i = Math.min(shown.count - 1, Math.round(state.flown / STRIDE));
        expect(Math.hypot(x - shown.x[i], y - shown.y[i])).toBeLessThan(STRIDE);
        step(state, 1 / 60);
      }
      const landed = game.of('landed').at(-1)!;
      expect([landed.row, landed.column]).toEqual([shown.row, shown.column]);
      game.wait();
    }
  });

  it('is the same for the same seed', () => {
    const run = () => {
      const game = play({ mode: 'sansfin', difficulty: 'moyen' }, 42);
      for (let i = 0; i < 30 && game.state.phase !== 'over'; i++) game.shoot(((i * 37) % 130) - 65);
      return JSON.stringify([game.state.score, [...game.state.board.cells], game.events]);
    };
    expect(run()).toBe(run());
  });

  it('gives the reef back when the basket is empty, as many times as there are buoys, then ends', () => {
    const game = play({ difficulty: 'difficile', stage: 4 });
    const { state } = game;
    const first = state.board.cells.slice();
    expect(state.buoys).toBe(BUOYS.difficile);
    const over = () => state.phase === 'over';
    while (!over() && state.shots < 200) {
      const tries = game.of('retry').length;
      game.shoot(state.shots % 2 ? 76 : -76);
      if (over() || game.of('retry').length === tries) continue;
      expect(state.board.cells).toEqual(first);
      expect(state.score).toBe(0);
      expect(state.left).toBe(BASKET.difficile(9));
    }
    expect(game.of('retry')).toHaveLength(BUOYS.difficile);
    expect(state.won).toBe(false);
    expect(game.of('over')).toEqual([{ type: 'over', won: false }]);
  });

  it('pays the bubbles that stay in the basket, then goes to the next reef', () => {
    const game = play({ stage: 0 });
    game.shoot(-7);
    game.shoot(16);
    expect(game.of('cleared')).toHaveLength(1);
    expect(game.of('cleared')[0].points).toBe((BASKET.facile(2) - 2) * SPARE_POINTS);
    expect(game.state.level).toBe(1);
    expect(game.state.shots).toBe(2);
  });

  it('brings new rows in the endless mode, more and more often, and ends at the line of foam', () => {
    const game = play({ mode: 'sansfin', difficulty: 'difficile' });
    const { state } = game;
    let rows = 0;
    while (state.phase !== 'over' && state.shots < 400) {
      const before = state.descent;
      game.shoot(state.shots % 3 ? 0 : 20);
      if (state.level === rows) expect(state.descent).toBe(before - 1);
      else expect(state.descent).toBe(descentAt('difficile', state.level));
      rows = state.level;
      expect(looseOf(state.board)).toEqual([]);
      expect(isEmpty(state.board)).toBe(false);
    }
    expect(state.phase).toBe('over');
    expect(state.why).toBe('line');
    expect(descentAt('facile', 0)).toBeGreaterThan(descentAt('facile', 24));
  });

  it('keeps every bubble inside the board', () => {
    for (let row = 0; row < ROWS; row++) {
      for (const parity of [0, 1]) {
        expect(cellX(parity, row, 0)).toBeGreaterThanOrEqual(0.5);
        expect(cellX(parity, row, columnsOf(parity, row) - 1)).toBeLessThanOrEqual(WIDTH - 0.5);
      }
    }
  });
});

