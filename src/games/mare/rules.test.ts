import { describe, expect, it } from 'vitest';
import { replay } from '../../boards/game';
import { board } from './family';
import { AROUND, FIRST, Pond, partsOf } from './rules';

const waysOf = (pond: Pond) => pond.moves().map((move) => pond.steps(move).map(({ cell }) => cell).join('-'));
const SHORT = '45-38-10 3-11-44 38-31-17 11-18-32 31-24-19 18-11-23 24-18-3 11-4-12 18-11-5';

describe('the pond', () => {
  it('starts with a frog on both sides, and every pad afloat', () => {
    const pond = new Pond();
    expect(pond.pads.reduce((count, pad) => count + pad, 0)).toBe(49);
    expect([pond.board[FIRST[0]], pond.board[FIRST[1]]]).toEqual([1, 2]);
    // Five hops, and then every pad but the two of the frogs.
    expect(pond.moves()).toHaveLength(5 * 47);
  });

  it('hops to a pad next to it, in any direction, never on the other frog nor in the water', () => {
    const pond = new Pond();
    replay(pond, '45-38-31 3-10-24 38-30-32 10-17-23');
    const hops = new Set(pond.moves().map((move) => partsOf(move).to));
    expect([...hops].sort((a, b) => a - b)).toEqual([22, 29, 36, 37, 38]);
    expect(AROUND[30]).toEqual([22, 23, 24, 29, 31, 36, 37, 38]);
  });

  it('may sink the pad that it leaves, but not the one of a frog', () => {
    const ways = waysOf(new Pond());
    expect(ways).toContain('45-38-45');
    expect(ways).not.toContain('45-38-38');
    expect(ways).not.toContain('45-38-3');
  });

  it('is lost by the frog that has nowhere to hop', () => {
    const pond = new Pond();
    replay(pond, SHORT);
    expect(pond.end()).toEqual({ winner: 0, reason: 'stuck', cells: [4] });
    expect(pond.hops(1)).toBe(0);
    pond.undo();
    expect(pond.end()).toBeNull();
  });

  it('looks only at moves that are allowed', () => {
    const pond = new Pond();
    for (const text of SHORT.split(' ')) {
      const allowed = new Set(pond.moves());
      expect(pond.likely().length).toBeGreaterThan(0);
      expect(pond.likely().every((move) => allowed.has(move))).toBe(true);
      replay(pond, text);
    }
  });

  it('is worth as much for one frog as for the other in the same place', () => {
    expect(new Pond().value()).toBeGreaterThan(0);
    const [ahead, behind] = [new Pond(), new Pond()];
    replay(ahead, '45-38-2 3-10-49'.replace('-49', '-46'));
    replay(behind, '45-38-46 3-10-2');
    expect(ahead.value()).toBe(behind.value());
  });
});

describe('what is said', () => {
  const pond = new Pond();
  const move = pond.moves().find((move) => pond.steps(move).map(({ cell }) => cell).join('-') === '45-38-10')!;

  it('counts the hops of each frog, also between the hop and the pad', () => {
    expect([board.plate(pond, 0, []), board.plate(pond, 1, [])]).toEqual(['5 sauts', '5 sauts']);
    expect(board.plate(pond, 0, pond.steps(move).slice(0, 2))).toBe('8 sauts');
  });

  it('says in the hint the room that is left to each one, in a short line', () => {
    expect(board.why!(pond, move)).toBe('Il te restera 8 sauts, à l’autre 4.');
    expect(board.achieves!(pond, move)).toEqual(['near']);
    replay(pond, SHORT.split(' ').slice(0, 8).join(' '));
    const last = pond.moves().find((move) => pond.steps(move).map(({ cell }) => cell).join('-') === '18-11-5')!;
    expect(board.why!(pond, last)).toBe('L’autre ne peut plus sauter !');
    expect(board.achieves!(pond, last)).toEqual(['near', 'win']);
  });
});
