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
  it('lifts a piece, carries it across and lands it with a small rebound, in about half a second', () => {
    const playback = start();
    playback.push([{ type: 'moved', piece: 1, from: 0, to: 2 }]);
    expect(find(playback.pieces, 1)).toMatchObject({ column: 0, lift: 0 });
    const { film, seconds } = run(playback);
    const path = film.map((pieces) => find(pieces, 1)!);
    expect(seconds).toBeLessThan(0.65);
    // An arc, highest in the middle of the way, then a rebound that is much lower, in a little dust.
    const top = path.reduce((best, shown) => (shown.lift > best.lift ? shown : best));
    expect(top.lift).toBeGreaterThan(0.45);
    expect(Math.abs(top.column - 1)).toBeLessThan(0.2);
    const after = path.filter(({ dust }) => dust);
    expect(after.length).toBeGreaterThan(5);
    expect(Math.max(...after.map(({ lift }) => lift))).toBeGreaterThan(0.04);
    expect(Math.max(...after.map(({ lift }) => lift))).toBeLessThan(0.1);
    for (const { column } of after) expect(column).toBe(2);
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

  it('tips a captured piece over and rolls it off the board, on the side with fewer pieces', () => {
    const roll = (board: number[], columns: number, at: number) => {
      const playback = createPlayback(board, columns);
      playback.push([{ type: 'captured', piece: board[at], at }, { type: 'moved', piece: 1, from: board.indexOf(1), to: at }]);
      return run(playback).film.flatMap((pieces) => pieces.filter(({ piece }) => piece === board[at]));
    };
    const free = roll([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -1, 0, 0, 0, 0], 8, 11);
    expect(free.some(({ tip }) => tip === 1)).toBe(true);
    expect(Math.min(...free.map(({ column }) => column))).toBeLessThan(-1);
    expect(Math.max(...free.map(({ roll }) => roll!))).toBeGreaterThan(Math.PI);
    for (const { row } of free) expect(row).toBe(1);
    expect(Math.min(...free.map(({ lift }) => lift))).toBeLessThan(-0.3); // down to the table
    // Two pieces on its left, one on its right: it goes right, over that one.
    const crowded = roll([1, 0, 0, 0, 0, 0, 0, 0, 2, 2, 0, -1, 0, 2, 0, 0], 8, 11);
    expect(Math.max(...crowded.map(({ column }) => column))).toBeGreaterThan(8);
    expect(Math.max(...crowded.filter(({ column }) => Math.abs(column - 5) < 0.5).map(({ lift }) => lift))).toBeGreaterThan(1.2);
  });

  it('keeps a captured piece until the other one comes near', () => {
    const playback = start();
    playback.push(CAPTURE);
    expect(places(playback.settled)).toEqual(['1@3', '2@4']);
    expect(places(playback.pieces)).toEqual(['-1@3', '1@3', '2@4']);
    const { film } = run(playback);
    const leaving = film.findIndex((pieces) => (find(pieces, -1)?.tip ?? 1) > 0);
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
    const { film } = run(playback);
    expect(Math.max(...film.map((pieces) => (find(pieces, 1) ?? find(pieces, 5)!).lift))).toBeGreaterThan(0.7); // it rises
    expect(find(playback.pieces, 5)).toMatchObject({ scale: 1, lift: 0, yaw: 0 });
    expect(places(playback.pieces)).toEqual(['-1@3', '-2@7', '2@4', '5@0']);
    expect(find(playback.pieces, -1)!.fall).toBe(1);
    playback.push([{ type: 'undone' }]);
    expect(find(playback.pieces, -1)!.fall).toBe(0);
  });

  it('changes a piece as soon as it lands, and lets the check answer from the middle of the change', () => {
    const playback = start();
    playback.push([
      { type: 'captured', piece: -1, at: 3 }, { type: 'moved', piece: 1, from: 0, to: 3 },
      { type: 'promoted', at: 3, piece: 1, into: 5 }, { type: 'noted', what: 'anything', at: 4, hops: true },
    ]);
    const { film, seconds } = run(playback);
    expect(seconds).toBeLessThan(0.9);
    const hop = film.findIndex((pieces) => find(pieces, 2)!.lift > 0);
    expect(find(film[hop], 5)).toBeDefined(); // never before the new piece is seen
    expect(places(playback.pieces)).toEqual(['2@4', '5@3']);
    expect(find(playback.pieces, 5)).toMatchObject({ scale: 1, lift: 0, yaw: 0, column: 3 });
  });

  it('turns discs over together, and shows the other side from the middle of the turn', () => {
    const playback = createPlayback([1, 1, 0, 0], 4);
    playback.push([{ type: 'turned', at: 0, piece: 1, into: -1 }, { type: 'turned', at: 1, piece: 1, into: -1 }]);
    expect(places(playback.settled)).toEqual(['-1@0', '-1@1']);
    const { film, seconds } = run(playback);
    expect(seconds).toBeLessThan(0.5);
    const disc = film.map((pieces) => pieces.find(({ square }) => square === 0)!);
    // Never a jump: the side that is up has turned by `flip`, and the other one is half a turn from it.
    const angles = disc.map(({ piece, flip }) => flip + (piece === 1 ? 0 : Math.PI));
    angles.forEach((angle, i) => {
      expect(angle).toBeGreaterThanOrEqual(i ? angles[i - 1] : 0);
      expect(angle - (i ? angles[i - 1] : 0)).toBeLessThan(0.3);
    });
    expect(Math.max(...disc.map(({ lift }) => lift))).toBeGreaterThan(0.45);
    expect(film.some((pieces) => pieces.every(({ flip }) => flip !== 0))).toBe(true);
    expect(disc.at(-1)).toMatchObject({ piece: -1, flip: 0, lift: 0 });
  });

  it('keeps the direction of a piece when it moves, and pivots it on demand', () => {
    const playback = createPlayback([1, 0, 0, -1], 4, { yawOf: (piece) => (piece < 0 ? Math.PI : 0) });
    playback.push([{ type: 'moved', piece: -1, from: 3, to: 2 }]);
    expect(find(playback.settled, -1)).toMatchObject({ square: 2, yaw: Math.PI });
    playback.push([{ type: 'turned', at: 0, piece: 1, yaw: 1 }, { type: 'moved', piece: 1, from: 0, to: 1 }]);
    const { film } = run(playback);
    expect(film.some((pieces) => find(pieces, 1)!.yaw > 0.2 && find(pieces, 1)!.yaw < 0.8)).toBe(true);
    expect(film.every((pieces) => find(pieces, 1)!.flip === 0)).toBe(true);
    expect(places(playback.pieces)).toEqual(['-1@2', '1@1']);
    for (const pieces of [playback.pieces, playback.settled]) {
      expect([find(pieces, 1)!.yaw, find(pieces, -1)!.yaw]).toEqual([1, Math.PI]);
    }
  });

  it('knows no word of a game: a note moves its piece only when asked', () => {
    const quiet = start();
    quiet.push([{ type: 'noted', what: 'anything', at: 0 }]);
    expect(quiet.busy).toBe(false);
    const hopping = start();
    hopping.push([{ type: 'noted', what: 'anything', at: 0, hops: true }]);
    const { film } = run(hopping);
    expect(Math.max(...film.map((pieces) => find(pieces, 1)!.lift))).toBeGreaterThan(0.15);
    expect(find(hopping.pieces, 1)).toMatchObject({ square: 0, lift: 0 });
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
