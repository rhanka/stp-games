import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import {
  type Cube, CUBIES, FACES, inverse, isSolved, type Move, moveOf, movesOf, nameOf, PLACES, placesOf, puzzle, read, readMoves, rotated, sameCube, scramble, shortest, SOLVED, turned, turnedBy,
  undoing, WHOLE, written, writtenMoves,
} from './rules';

const ALL: Move[] = ([0, 1, 2] as const).flatMap((axis) => [1, 2, 3, 4, 5, 6, WHOLE].flatMap((layers) => [1, 2, 3].map((quarters) => ({ axis, layers, quarters }))));
/** Every place has a mark of its own: two places are never taken one for the other. */
const MARKED: Cube = Uint8Array.from({ length: 54 }, (_, i) => i);
const after = (names: string, cube = SOLVED) => turnedBy(cube, movesOf(names));
const times = (cube: Cube, moves: Move[], count: number) => Array.from({ length: count }).reduce<Cube>((now) => turnedBy(now, moves), cube);

describe('the turns', () => {
  it('move every place to another one, and lose none', () => {
    for (const move of ALL) expect([...turned(MARKED, move)].sort((a, b) => a - b)).toEqual([...MARKED]);
  });

  it('are a group: four times is nothing, a turn and its inverse too, and two quarters are a half', () => {
    for (const move of ALL) {
      expect(sameCube(times(MARKED, [{ ...move, quarters: 1 }], 4), MARKED)).toBe(true);
      expect(sameCube(turned(turned(MARKED, move), inverse(move)), MARKED)).toBe(true);
      expect(sameCube(times(MARKED, [{ ...move, quarters: 1 }], move.quarters), turned(MARKED, move))).toBe(true);
    }
  });

  it('commute around one axis, and not around two', () => {
    for (const a of ALL) for (const b of ALL) {
      if (a.axis === b.axis) expect(sameCube(turnedBy(MARKED, [a, b]), turnedBy(MARKED, [b, a]))).toBe(true);
    }
    expect(sameCube(after('R U', MARKED), after('U R', MARKED))).toBe(false);
  });

  it('are associative, and undone from the last one', () => {
    const moves = scramble(createRandom(3), 40);
    expect(sameCube(turnedBy(turnedBy(MARKED, moves.slice(0, 17)), moves.slice(17)), turnedBy(MARKED, moves))).toBe(true);
    expect(sameCube(turnedBy(turnedBy(MARKED, moves), undoing(moves)), MARKED)).toBe(true);
  });

  it('go the way that their letters say, seen from in front of each face', () => {
    // Clockwise: the top of the front goes to the left when the up face turns, and the front goes up with the right one.
    expect(after('U')[36]).toBe(2); // left, first row: what was in front
    expect(after('R')[2]).toBe(2); // up, right column
    expect(after('F')[9]).toBe(0); // right, column next to the front: what was up
    expect(after('D')[9 + 6]).toBe(2);
    expect(after('L')[27]).toBe(2);
    expect(after('B')[36]).toBe(0);
    expect(sameCube(after('x', MARKED), after('R M\' L\'', MARKED))).toBe(true);
    expect(sameCube(after('y', MARKED), after('U E\' D\'', MARKED))).toBe(true);
    expect(sameCube(after('z', MARKED), after('F S B\'', MARKED))).toBe(true);
  });

  it('have the orders that a mathematician knows', () => {
    const order = (names: string) => { let count = 1; for (let cube = after(names, MARKED); !sameCube(cube, MARKED); cube = after(names, cube)) count++; return count; };
    expect(order('R U')).toBe(105 * 1);
    expect(order('R U R\' U\'')).toBe(6);
    expect(order('R\' D\' R D')).toBe(6);
    expect(order('M E')).toBeGreaterThan(1);
  });

  it('leave the six centres at their places, whatever the faces do', () => {
    const cube = turnedBy(SOLVED, scramble(createRandom(9), 200));
    FACES.forEach((_, face) => expect(cube[face * 9 + 4]).toBe(face));
  });

  it('have a name that can be read again', () => {
    for (const names of ['R U R\' U\'', 'M2 E S\' x y2 z\'', 'F2 B D\' L2']) expect(writtenMoves(movesOf(names))).toBe(names);
    expect(readMoves('R U2 Q')).toEqual([]);
    expect(readMoves(undefined)).toEqual([]);
    expect(nameOf(moveOf('B2'))).toBe('B2');
  });
});

describe('the pieces', () => {
  it('are six centres, twelve edges and eight corners', () => {
    expect([1, 2, 3].map((count) => CUBIES.filter((at) => placesOf(at).length === count).length)).toEqual([6, 12, 8]);
    expect(PLACES).toHaveLength(54);
    expect(rotated([1, 0, 0], 1, 1)).toEqual([0, 0, -1]);
  });
});

describe('a scramble', () => {
  it('is the same for a seed, never solved, and never turns one axis twice in a row', () => {
    for (let seed = 1; seed <= 300; seed++) for (const count of [4, 9, 25]) {
      const moves = scramble(createRandom(seed), count);
      expect(moves).toHaveLength(count);
      expect(moves).toEqual(scramble(createRandom(seed), count));
      moves.slice(1).forEach(({ axis }, i) => expect(axis).not.toBe(moves[i].axis));
      expect(isSolved(turnedBy(SOLVED, moves))).toBe(false);
    }
  });

  it('knows the shortest way to every cube at one, two or three turns', () => {
    // A plain search in width, which knows nothing of `shortest`: all the cubes, by how far they are.
    const faces = ['U', 'R', 'F', 'D', 'L', 'B'].flatMap((letter) => ['', '2', '\''].map((way) => movesOf(letter + way)[0]));
    const known = new Map([[written(SOLVED), SOLVED]]);
    const rings = [[SOLVED]];
    for (let far = 1; far <= 3; far++) {
      const ring: Cube[] = [];
      for (const cube of rings[far - 1]) for (const move of faces) {
        const next = turned(cube, move);
        const name = written(next);
        if (known.has(name)) continue;
        known.set(name, next);
        ring.push(next);
      }
      rings.push(ring);
    }
    expect(rings.map((ring) => ring.length)).toEqual([1, 18, 243, 3240]);
    rings.forEach((ring, far) => ring.forEach((cube, i) => {
      if (far > 0) expect(shortest(cube, far - 1)).toBeNull();
      if (far === 3 && i % 6 > 0) return; // one out of six is enough for the long search
      const way = shortest(cube, far)!;
      expect(way).toHaveLength(far);
      expect(isSolved(turnedBy(cube, way))).toBe(true);
    }));
    for (const names of ['R L', 'L R', 'U D2', 'B\' F']) expect(shortest(after(names), 2)).toHaveLength(2);
  }, 30_000);

  it('gives a puzzle even when chance always says the same thing', () => {
    for (const value of [0, 0.5, 0.999]) for (const count of [1, 2, 3, 4]) {
      expect(scramble(() => value, 25)).toHaveLength(25);
      expect(shortest(puzzle(() => value, count), count)).toHaveLength(count);
      expect(shortest(turnedBy(SOLVED, movesOf('R U F L\'').slice(0, count)), count - 1)).toBeNull();
    }
  });

  it('gives puzzles that need exactly as many turns as they say', () => {
    for (let seed = 1; seed <= 12; seed++) for (const count of [1, 2, 3, 4]) {
      const cube = puzzle(createRandom(seed), count);
      expect(shortest(cube, count - 1)).toBeNull();
      const way = shortest(cube, count)!;
      expect(way).toHaveLength(count);
      expect(isSolved(turnedBy(cube, way))).toBe(true);
    }
  });
});

describe('a cube that is written', () => {
  it('is read again, and a damaged one is not', () => {
    const cube = turnedBy(SOLVED, scramble(createRandom(5), 25));
    expect(sameCube(read(written(cube))!, cube)).toBe(true);
    for (const text of ['', '012', written(cube).slice(1), `${written(cube).slice(0, 53)}9`, '0'.repeat(54), 7, null]) expect(read(text)).toBeNull();
  });
});
