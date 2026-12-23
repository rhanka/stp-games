/**
 * Players for the tests: they see what a player sees, the board, the slingshot and the next bubble, and shoot with the rules.
 * `planShot` is the careful one, which proves that every level can be finished; `childShot` is a child with a hasty eye and an unsure hand.
 */
import {
  type Board, type Course, CLAM, createPath, eachNeighbour, EMPTY, type GameState, KINDS, looseOf, MAX_ANGLE, resolve, trace, WIDTH,
} from './rules';

const DEGREE = Math.PI / 180;
const path = createPath();

/** One place that a bubble can reach, with the angle in the middle of those that lead there. */
export interface Choice { row: number; column: number; angle: number; /** Width of the angles, in radians. */ width: number; bounces: number }

export function choicesOf(course: Course, stepDegrees = 1): Choice[] {
  const found = new Map<number, Choice>();
  const size = stepDegrees * DEGREE;
  let run: { key: number; from: number; to: number; bounces: number } | null = null;
  const close = () => {
    if (!run) return;
    const width = run.to - run.from + size;
    const known = found.get(run.key);
    if (!known || known.width < width) {
      found.set(run.key, { row: Math.floor(run.key / WIDTH), column: run.key % WIDTH, angle: (run.from + run.to) / 2, width, bounces: run.bounces });
    }
  };
  const last = Math.floor(MAX_ANGLE / size);
  for (let i = -last; i <= last; i++) {
    const angle = i * size;
    trace(course, angle, path);
    const key = path.row * WIDTH + path.column;
    const bounces = path.bounces.length;
    if (run && run.key === key && run.bounces === bounces) {
      run.to = angle;
      continue;
    }
    close();
    run = { key, from: angle, to: angle, bounces };
  }
  close();
  return [...found.values()];
}

const copy = ({ cells, parity }: Board): Board => ({ cells: cells.slice(), parity });

/** How good a board is for the player: few bubbles, little below, creatures of a kind together. */
function worth(board: Board): number {
  let value = 0;
  const { cells, parity } = board;
  for (let i = 0; i < cells.length; i++) {
    const kind = cells[i];
    if (kind === EMPTY) continue;
    const row = Math.floor(i / WIDTH);
    value -= 10 + row;
    if (kind === CLAM) continue;
    let friends = 0;
    eachNeighbour(parity, row, i % WIDTH, (r, c) => {
      if (cells[r * WIDTH + c] === kind) friends++;
    });
    value += Math.min(friends, 2) * 3;
  }
  // Each kind left needs at least one more shot.
  for (let kind = 0; kind < KINDS; kind++) if (cells.includes(kind)) value -= 12;
  return value;
}

interface Tried { choice: Choice; board: Board; value: number }

function tryAll(course: Course, kind: number, step: number): Tried[] {
  return choicesOf(course, step).map((choice) => {
    const board = copy(course.board);
    resolve(board, choice.row, choice.column, kind);
    // A ray of two degrees or less asks for luck.
    return { choice, board, value: worth(board) - (choice.width < 2.5 * DEGREE ? 4 : 0) };
  }).sort((a, b) => b.value - a.value);
}

export interface Shot { swap: boolean; angle: number }

/** Looks at both bubbles of the boat, in both orders. */
export function planShot(state: GameState, { width = 5, step = 2 } = {}): Shot {
  const { loaded, next, reef, currents } = state;
  let best: Shot = { swap: false, angle: 0 };
  let value = -Infinity;
  const orders = next === EMPTY || next === loaded ? [[loaded, next]] : [[loaded, next], [next, loaded]];
  orders.forEach(([first, second], order) => {
    for (const { choice, board, value: now } of tryAll({ board: state.board, reef, currents }, first, 1).slice(0, width)) {
      const after = second === EMPTY || board.cells.every((cell) => cell === EMPTY)
        ? now + 20
        : Math.max(...tryAll({ board, reef, currents }, second, step).slice(0, 1).map((tried) => tried.value));
      const total = after + now * 0.35;
      if (total <= value) continue;
      value = total;
      best = { swap: order === 1, angle: choice.angle };
    }
  });
  return best;
}

/** Sum of three draws, close to a bell curve of the given deviation. */
const unsure = (random: () => number, deviation: number) => (random() + random() + random() - 1.5) * 2 * deviation;

/**
 * A child of about six, who has read the tips: looks for a place where the loaded bubble pops, sees that the other bubble would do better two
 * times in three, takes a rebound only when no straight way pops, and points beside the place by `deviation`. One time in six, the child
 * shoots without a thought for what falls. A useless bubble goes high, next to its own kind when there is one.
 */
export function childShot(state: GameState, random: () => number, deviation = 1.5 * DEGREE): Shot {
  const choices = choicesOf(state, 2);
  const hasty = random() < 1 / 6;
  const best = (kind: number) => {
    let found = { angle: 0, value: -Infinity, pops: false };
    for (const { row, column, angle, width, bounces } of choices) {
      const board = copy(state.board);
      const { popped, fallen } = resolve(board, row, column, kind);
      let friends = 0;
      eachNeighbour(state.board.parity, row, column, (r, c) => {
        if (state.board.cells[r * WIDTH + c] === kind) friends++;
      });
      const value = (popped.length + (hasty ? 0 : fallen.length)) * 10 + friends * 6 - row * 3 + width * 10 - (bounces > 0 ? 25 : 0) + random();
      if (value > found.value) found = { angle, value, pops: popped.length > 0 };
    }
    return found;
  };
  let choice = best(state.loaded);
  let swap = false;
  if (!choice.pops && state.next !== EMPTY && random() < 2 / 3) {
    const other = best(state.next);
    if (other.pops) [choice, swap] = [other, true];
  }
  return { swap, angle: Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, choice.angle + unsure(random, deviation))) };
}

/** True when nothing hangs in the air: the rules must keep it so. */
export const isHeld = (board: Board): boolean => looseOf(board).length === 0;
