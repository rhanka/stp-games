import { describe, expect, it } from 'vitest';
import type { BoardEvent } from './events';
import { createPlayback, type Playback, type ShownPiece } from './playback';

const STEP = 1 / 60;
/** Four columns, two rows: 1 and 2 are two pieces of one side, -1 of the other. */
const start = () => createPlayback([1, 0, 0, -1, 2, 0, 0, 0], 4);
const find = (pieces: readonly ShownPiece[], piece: number) => pieces.find((shown) => shown.piece === piece);
const places = (pieces: readonly ShownPiece[]) => pieces.map(({ piece, square }) => `${piece}@${square}`).sort();
/** Runs to the end. Returns the poses of every step and the seconds spent. */
const run = (playback: Playback) => {
  const film: ShownPiece[][] = [];
  while (playback.busy) {
    playback.update(STEP);
    film.push(playback.pieces.map((shown) => ({ ...shown })));
    if (film.length > 600) throw new Error('endless playback');
  }
  return { film, seconds: film.length * STEP };
};
const CAPTURE: BoardEvent[] = [{ type: 'captured', piece: -1, at: 3 }, { type: 'moved', piece: 1, from: 0, to: 3 }];

describe('playback', () => {
  it('lifts a piece, carries it across and lands it, in less than half a second', () => {
    const playback = start();
    playback.push([{ type: 'moved', piece: 1, from: 0, to: 2 }]);
    expect(find(playback.pieces, 1)).toMatchObject({ column: 0, lift: 0 });
    const { film, seconds } = run(playback);
    const path = film.map((pieces) => find(pieces, 1)!);
    expect(seconds).toBeLessThan(0.5);
    expect(Math.max(...path.map(({ lift }) => lift))).toBeGreaterThan(0.3);
    path.forEach(({ column }, i) => expect(column).toBeGreaterThanOrEqual(i ? path[i - 1].column : 0));
    expect(path.at(-1)).toMatchObject({ square: 2, column: 2, row: 0, lift: 0, scale: 1 });
  });

  it('flies higher over other pieces, and only lands a piece that a finger carried', () => {
    const highest = (event: Partial<BoardEvent>) => {
      const playback = start();
      playback.push([{ type: 'moved', piece: 1, from: 0, to: 5, ...event } as BoardEvent]);
      const { film } = run(playback);
      return { lift: Math.max(...film.map((pieces) => find(pieces, 1)!.lift)), first: film[0].find(({ piece }) => piece === 1)! };
    };
    expect(highest({ jumps: true }).lift).toBeGreaterThan(1);
    expect(highest({ dropped: 5 }).first).toMatchObject({ column: 1, row: 1 });
    // Dropped beside its square, it slides to it from there.
    const { column, row, lift } = highest({ dropped: 7 }).first;
    expect([column > 2 && column < 3, row, lift > 0]).toEqual([true, 1, true]);
  });

  it('keeps a captured piece until the other one comes near', () => {
    const playback = start();
    playback.push(CAPTURE);
    expect(places(playback.settled)).toEqual(['1@3', '2@4']);
    expect(places(playback.pieces)).toEqual(['-1@3', '1@3', '2@4']);
    const { film } = run(playback);
    const leaving = film.findIndex((pieces) => (find(pieces, -1)?.scale ?? 0) < 1);
    expect(find(film[leaving], 1)!.column).toBeGreaterThan(0.5);
    expect(places(playback.pieces)).toEqual(['1@3', '2@4']);
  });

  it('moves two pieces together, and one piece twice in a row', () => {
    const together = start();
    together.push([{ type: 'moved', piece: 1, from: 0, to: 2 }, { type: 'moved', piece: 2, from: 4, to: 5 }]);
    expect(run(together).film.some((pieces) => find(pieces, 1)!.lift > 0.1 && find(pieces, 2)!.lift > 0.1)).toBe(true);
    const twice = start();
    twice.push([{ type: 'moved', piece: 1, from: 0, to: 5 }, { type: 'moved', piece: 1, from: 5, to: 2 }]);
    const { film } = run(twice);
    expect(film.some((pieces) => find(pieces, 1)!.row > 0.95)).toBe(true);
    expect(find(film.at(-1)!, 1)).toMatchObject({ column: 2, row: 0 });
  });

  it('changes a promoted piece, brings one back, and lays down the loser', () => {
    const playback = start();
    playback.push([{ type: 'promoted', at: 0, piece: 1, into: 5 }, { type: 'placed', piece: -2, at: 7 }, { type: 'ended', reason: 'checkmate', fallen: 3 }]);
    expect(find(playback.pieces, 5)).toBeUndefined();
    run(playback);
    expect(places(playback.pieces)).toEqual(['-1@3', '-2@7', '2@4', '5@0']);
    expect(find(playback.pieces, -1)!.fall).toBe(1);
    playback.push([{ type: 'undone' }]);
    expect(find(playback.pieces, -1)!.fall).toBe(0);
  });

  it('is not busy with an event that moves nothing', () => {
    const playback = start();
    playback.push([{ type: 'refused', at: 1 }]);
    playback.push([{ type: 'ended', reason: 'stalemate', fallen: -1 }]);
    expect(playback.busy).toBe(false);
    expect(playback.pieces).toEqual(playback.settled);
  });

  it('shows the actions one after the other, faster while others wait', () => {
    const one = start();
    one.push([{ type: 'moved', piece: 1, from: 0, to: 1 }]);
    const alone = run(one).seconds;
    const two = start();
    two.push([{ type: 'moved', piece: 1, from: 0, to: 1 }]);
    two.push([{ type: 'moved', piece: 2, from: 4, to: 5 }]);
    const { film, seconds } = run(two);
    expect(film.some((pieces) => find(pieces, 1)!.lift > 0 && find(pieces, 2)!.lift > 0)).toBe(false);
    expect(seconds).toBeLessThan(alone * 1.8);
  });

  it('ends at the same place when it is cut short', () => {
    for (let steps = 0; steps < 40; steps += 3) {
      const playback = start();
      playback.push(CAPTURE);
      playback.push([{ type: 'undone' }, { type: 'moved', piece: 1, from: 3, to: 0 }, { type: 'placed', piece: -1, at: 3 }]);
      for (let i = 0; i < steps; i++) playback.update(STEP);
      playback.settle();
      expect(playback.busy).toBe(false);
      const order = (pieces: readonly ShownPiece[]) => [...pieces].sort((a, b) => a.square - b.square);
      expect(order(playback.pieces)).toEqual(order(playback.settled));
      expect(places(playback.pieces)).toEqual(['-1@3', '1@0', '2@4']);
    }
  });
});
