import { describe, expect, it } from 'vitest';
import { replay } from '../../boards/game';
import { createBoardGame } from '../../boards/module';
import { Thinker } from '../../boards/search';
import { faultsOf } from '../../boards/testing';
import type { LevelName } from '../../boards/types';
import { createRandom, randomInt } from '../../core/random';
import { checkTutorial, frenchFaults } from '../../core/testing';
import { shade, toLinear } from '../../gl3d/moods';
import { board } from './family';
import { BESIEGER, CORNERS, GUARD, KING, KingEscape, MAX_PLIES, MIDDLE } from './rules';
import { en, fr } from './texts';
import { EBONY, IVORY, WALNUT_A, WALNUT_B } from './view';
import { ground } from './view3d';

const mv = (from: number, to: number) => from * 49 + to;
const make = (besiegers: readonly number[], guards: readonly number[], king: number, turn: 0 | 1 = 0) => {
  const pos = new KingEscape();
  pos.setPosition(besiegers, guards, king, turn);
  return pos;
};
const lum = (c: readonly [number, number, number, number]) =>
  0.2126 * toLinear(c[0]) + 0.7152 * toLinear(c[1]) + 0.0722 * toLinear(c[2]);
const contrast = (a: readonly [number, number, number, number], b: readonly [number, number, number, number]) => {
  const [la, lb] = [lum(a), lum(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

describe('start and movement', () => {
  it('starts with 8 besiegers, 4 guards, the king in the middle and 40 opening moves', () => {
    const pos = new KingEscape();
    expect(pos.turn).toBe(0);
    expect(pos.count).toEqual([8, 5]);
    expect(pos.king).toBe(MIDDLE);
    expect(pos.board[MIDDLE]).toBe(KING);
    for (const c of [3, 10, 21, 22, 26, 27, 38, 45]) expect(pos.board[c]).toBe(BESIEGER);
    for (const c of [17, 23, 25, 31]) expect(pos.board[c]).toBe(GUARD);
    expect(pos.moves().length).toBe(40);
    expect(pos.end()).toBeNull();
  });

  it('slides straight without jumping and only lets the king stop on the middle or corners', () => {
    const guard = make([20], [10], 40, 1);
    const dests = guard.moves().filter((m) => ((m / 49) | 0) === 10).map((m) => m % 49);
    expect(dests).not.toContain(MIDDLE);
    expect(dests).toContain(31);
    expect(dests).not.toContain(0);
    expect(dests).not.toContain(6);
    const blocked = make([17], [10], 40, 1);
    const bDests = blocked.moves().filter((m) => ((m / 49) | 0) === 10).map((m) => m % 49);
    expect(bDests).not.toContain(MIDDLE);
    expect(bDests).not.toContain(31);
    // King alone near a corner wins in one move.
    const near = make([30], [], 1, 1);
    expect(near.moves()).toContain(mv(1, 0));
    near.play(mv(1, 0));
    expect(near.end()).toEqual({ winner: 1, reason: 'escaped', cells: [0] });
    // Besieger cannot stop on corners or empty middle, but may pass over empty middle.
    const bes = make([3], [], 40, 0);
    const besDests = bes.moves().map((m) => m % 49);
    for (const c of CORNERS) expect(besDests).not.toContain(c);
    expect(besDests).not.toContain(MIDDLE);
    expect(besDests).toContain(31);
  });
});

describe('captures and endings', () => {
  it('captures normal pieces, uses corners and empty middle as enemies, allows safe entry and multi-capture', () => {
    const p1 = make([15, 10], [16], 40, 0);
    p1.play(mv(10, 17));
    expect(p1.board[16]).toBe(0);
    // Corner acts as enemy for both sides.
    const p2 = make([8], [1], 40, 0);
    p2.play(mv(8, 2));
    expect(p2.board[1]).toBe(0);
    // Empty middle acts as enemy for both sides.
    const p3 = make([11], [17], 40, 0);
    p3.play(mv(11, 10));
    expect(p3.board[17]).toBe(0);
    // Moving between two enemies is safe.
    const safe = make([15, 17], [9], 40, 1);
    safe.play(mv(9, 16));
    expect(safe.board[16]).toBe(GUARD);
    // Multiple captures in one move (left guard 15 and right guard 17).
    const multi = make([14, 18, 9], [15, 17], 40, 0);
    multi.play(mv(9, 16));
    expect(multi.board[15]).toBe(0);
    expect(multi.board[17]).toBe(0);
    // King does not capture or help capture a besieger (mover, anvil for a guard, or against a corner).
    const noMover = make([18], [19], 24, 1);
    noMover.play(mv(24, 17));
    expect(noMover.board[18]).toBe(BESIEGER);
    const noAnvil = make([18], [20], 17, 1);
    noAnvil.play(mv(20, 19));
    expect(noAnvil.board[18]).toBe(BESIEGER);
    const noCorner = make([1], [], 9, 1);
    noCorner.play(mv(9, 2));
    expect(noCorner.board[1]).toBe(BESIEGER);
  });

  it('captures the king between two enemies in row and column, on the middle, beside the empty middle, and against a corner', () => {
    // In a row (away from the middle).
    const row = make([1, 10], [], 2, 0);
    row.play(mv(10, 3));
    expect(row.end()).toEqual({ winner: 0, reason: 'captured', cells: [2] });
    // In a column (away from the middle).
    const col = make([9, 22], [], 16, 0);
    col.play(mv(22, 23));
    expect(col.end()).toEqual({ winner: 0, reason: 'captured', cells: [16] });
    // On the middle between two besiegers (column and row).
    const midCol = make([17, 38], [], MIDDLE, 0);
    midCol.play(mv(38, 31));
    expect(midCol.end()).toEqual({ winner: 0, reason: 'captured', cells: [MIDDLE] });
    const midRow = make([23, 26], [], MIDDLE, 0);
    midRow.play(mv(26, 25));
    expect(midRow.end()).toEqual({ winner: 0, reason: 'captured', cells: [MIDDLE] });
    // Beside the empty middle: the empty middle counts as an enemy against the king too.
    const nextMid = make([11], [], 17, 0);
    nextMid.play(mv(11, 10));
    expect(nextMid.end()).toEqual({ winner: 0, reason: 'captured', cells: [17] });
    // Against a corner: the corner counts as an enemy against the king too.
    const corner = make([9], [], 1, 0);
    corner.play(mv(9, 2));
    expect(corner.end()).toEqual({ winner: 0, reason: 'captured', cells: [1] });
    // Moving the king voluntarily between two besiegers is safe.
    const safeKing = make([1, 3], [], 9, 1);
    safeKing.play(mv(9, 2));
    expect(safeKing.board[2]).toBe(KING);
    expect(safeKing.end()).toBeNull();
  });

  it('loses when blocked, forbids third repetition, draws when only repetitions remain, and draws at 100 moves each', () => {
    const blocked = make([4], [3, 5, 11], 40, 0);
    expect(blocked.end()).toEqual({ winner: 1, reason: 'blocked' });
    // Third repetition is forbidden from moves().
    const rep = make([3], [], 40, 0);
    for (const m of [mv(3, 4), mv(40, 41), mv(4, 3), mv(41, 40), mv(3, 4), mv(40, 41), mv(4, 3)]) rep.play(m);
    expect(rep.moves()).not.toContain(mv(41, 40));
    // Repetition-only draw: besieger at 1 only has 1->2, which would create the start state a third time.
    const drawRep = make([2], [3, 8], 40, 1);
    for (const m of [mv(3, 4), mv(2, 1), mv(4, 3), mv(1, 2), mv(40, 41), mv(2, 1), mv(41, 40)]) drawRep.play(m);
    expect(drawRep.moves()).toEqual([]);
    expect(drawRep.end()).toEqual({ winner: null, reason: 'repetition' });
    // Move limit (200 plies = 100 moves each side).
    const lim = make([3], [], 40, 0);
    lim.ply = MAX_PLIES;
    expect(lim.end()).toEqual({ winner: null, reason: 'limit' });
  });

  it('restores exact board, key and turn with undo after 300 random moves', () => {
    expect(faultsOf(() => new KingEscape(), 12)).toEqual([]);
    const rng = createRandom(42);
    const pos = new KingEscape();
    const snaps: { board: number[]; key: number; turn: number }[] = [];
    for (let i = 0; i < 300 && !pos.end(); i++) {
      const moves = pos.moves();
      snaps.push({ board: Array.from(pos.board), key: pos.key(), turn: pos.turn });
      pos.play(moves[randomInt(rng, moves.length)]);
    }
    for (let i = snaps.length - 1; i >= 0; i--) {
      pos.undo();
      expect(Array.from(pos.board)).toEqual(snaps[i].board);
      expect(pos.key()).toBe(snaps[i].key);
      expect(pos.turn).toBe(snaps[i].turn);
    }
  });

  it('gives different keys for the same board with different forbidden replies', () => {
    const h1 = make([10], [], 37, 0);
    for (const m of [mv(10, 11), mv(37, 38), mv(11, 9), mv(38, 36), mv(9, 11), mv(36, 38), mv(11, 10), mv(38, 37), mv(10, 11)]) {
      expect(h1.moves()).toContain(m);
      h1.play(m);
    }
    const h2 = make([10], [], 37, 0);
    for (const m of [mv(10, 11), mv(37, 36), mv(11, 9), mv(36, 38), mv(9, 11), mv(38, 36), mv(11, 10), mv(36, 37), mv(10, 11)]) {
      expect(h2.moves()).toContain(m);
      h2.play(m);
    }
    expect(Array.from(h1.board)).toEqual(Array.from(h2.board));
    expect(h1.turn).toBe(h2.turn);
    expect(h1.ply).toBe(h2.ply);
    expect(h1.moves()).toContain(mv(37, 36));
    expect(h1.moves()).not.toContain(mv(37, 38));
    expect(h2.moves()).toContain(mv(37, 38));
    expect(h2.moves()).not.toContain(mv(37, 36));
    expect(h1.key()).not.toBe(h2.key());
  });
});

describe('tutorial, texts, contrasts and balance', () => {
  it('has a valid tutorial, clean French/English texts and a valid e2e escape line', () => {
    const mod = createBoardGame(board);
    expect(checkTutorial(mod)).toEqual([]);
    expect(frenchFaults(mod.meta)).toEqual([]);
    expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort());
    expect(Object.keys(fr.reasons).sort()).toEqual(Object.keys(en.reasons).sort());
    expect(Object.keys(fr.tutorial).sort()).toEqual(Object.keys(en.tutorial).sort());
    const demo = new KingEscape();
    replay(demo, '10-12 17-16 3-2 24-3 38-37 3-6');
    expect(demo.end()).toEqual({ winner: 1, reason: 'escaped', cells: [6] });
  });

  it('keeps at least 3:1 contour contrast for pieces on walnut cells by day and evening', () => {
    for (const cell of [WALNUT_A, WALNUT_B]) {
      expect(contrast(EBONY, cell)).toBeGreaterThanOrEqual(3);
      expect(contrast(IVORY, cell)).toBeGreaterThanOrEqual(3);
    }
    for (const dark of [false, true]) {
      const mood = ground.look({ dark } as Parameters<typeof ground.look>[0]).mood!;
      for (const cell of [WALNUT_A, WALNUT_B]) {
        const sCell = shade(mood, [0, 1, 0], cell, { material: 'polish' });
        const sEbony = shade(mood, [0, 1, 0], EBONY, { material: 'turned' });
        const sIvory = shade(mood, [0, 1, 0], IVORY, { material: 'turned' });
        expect(contrast(sEbony, sCell)).toBeGreaterThanOrEqual(3);
        expect(contrast(sIvory, sCell)).toBeGreaterThanOrEqual(3);
      }
    }
  });

  type SearchSpec = { depth: number; nodes: number; spread: number; slip: number };
  const playRounds = (pair: readonly [SearchSpec, SearchSpec], rounds: number, seed: number): [number, number] => {
    const wins: [number, number] = [0, 0];
    for (let i = 0; i < rounds; i++) {
      const pos = new KingEscape();
      const rng = createRandom(seed + i);
      while (!pos.end()) {
        const thinker = new Thinker(pos, pair[pos.turn], rng);
        while (!thinker.run(10_000));
        pos.play(thinker.choice);
      }
      const w = pos.end()!.winner;
      if (w !== null) wins[w]++;
    }
    return wins;
  };

  it('plays 40 quick facile rounds with each side winning at least 10', () => {
    const [f0, f1] = board.levels.facile as readonly [SearchSpec, SearchSpec];
    const wins = playRounds([{ ...f0, nodes: 350 }, { ...f1, nodes: 350 }], 40, 100);
    expect(wins[0]).toBeGreaterThanOrEqual(10);
    expect(wins[1]).toBeGreaterThanOrEqual(10);
    const levels: LevelName[] = ['facile', 'moyen', 'difficile'];
    for (const lvl of levels) expect(board.levels[lvl]).toHaveLength(2);
  }, 5_000);

  it('plays 30 moyen rounds with each side winning at least 8', () => {
    const moyen = board.levels.moyen as readonly [SearchSpec, SearchSpec];
    const wins = playRounds(moyen, 30, 200);
    expect(wins[0]).toBeGreaterThanOrEqual(8);
    expect(wins[1]).toBeGreaterThanOrEqual(8);
  }, 30_000);
});
