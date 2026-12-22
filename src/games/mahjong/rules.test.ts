import { describe, expect, it } from 'vitest';
import { createRandom, randomInt } from '../../core/random';
import { LAYOUT_IDS, LAYOUT_SLOTS, type LayoutId, MAX_ACROSS } from './layouts';
import {
  blockers, type Board, canRemove, createLayout, createRound, deal, findHint, freePairs, freeTiles, isFree, type Pair, play, PLAN_TRIES,
  remaining, removePair, type RoundEvent, searchPlan, shuffleTiles, undo,
} from './rules';
import { choosePairs, FLOWERS, type Kind, type SetId, SETS } from './tiles';

const layouts = Object.fromEntries(LAYOUT_IDS.map((id) => [id, createLayout(LAYOUT_SLOTS[id])])) as Record<LayoutId, ReturnType<typeof createLayout>>;
const SET_IDS: readonly SetId[] = ['images', 'familles'];

function newBoard(id: LayoutId, set: SetId, seed: number) {
  const random = createRandom(seed);
  const layout = layouts[id];
  return { board: deal(layout, choosePairs(set, layout.slots.length / 2, random), random), random };
}

/** Small boards written as slots: [x, y, z] in half tiles. */
const custom = (slots: [number, number, number][], pairs: Kind[], seed = 1) =>
  deal(createLayout(slots.map(([x, y, z]) => ({ x, y, z }))), pairs, createRandom(seed));

/** Plays free pairs at random until none is left. */
function playAtRandom(board: Board, random: () => number, each: () => void = () => {}) {
  for (let pairs = freePairs(board); pairs.length > 0; pairs = freePairs(board)) {
    expect(removePair(board, ...pairs[randomInt(random, pairs.length)])).toBe(true);
    each();
  }
}

/** Plays the plan to the end: the proof that a position can be won. */
function playPlan(board: Board) {
  while (board.left > 0) {
    expect(board.plan).not.toBeNull();
    expect(removePair(board, ...board.plan![0])).toBe(true);
  }
}

const copy = (board: Board) => structuredClone({ slotOf: board.slotOf, tileAt: board.tileAt, left: board.left });

describe('boards', () => {
  it('offers at least eight boards, from 24 to 144 tiles, all different', () => {
    const sizes = LAYOUT_IDS.map((id) => LAYOUT_SLOTS[id].length);
    expect(sizes).toEqual([24, 36, 48, 60, 72, 84, 96, 120, 144]);
  });

  it.each(LAYOUT_IDS)('%s: tiles do not overlap, are held up, and fit on a phone', (id) => {
    const slots = LAYOUT_SLOTS[id];
    slots.forEach((a, i) => {
      expect([a.x, a.y, a.z].every((value) => Number.isInteger(value) && value >= 0)).toBe(true);
      expect(Math.max(a.x, a.y) / 2 + 1).toBeLessThanOrEqual(MAX_ACROSS);
      expect(slots.some((b, j) => j > i && a.z === b.z && Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2)).toBe(false);
      if (a.z === 0) return;
      // Each of the four quarters of a tile lies on something.
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const x = a.x + dx;
        const y = a.y + dy;
        expect(slots.some((b) => b.z === a.z - 1 && x >= b.x && x < b.x + 2 && y >= b.y && y < b.y + 2), `${a.x},${a.y},${a.z}`).toBe(true);
      }
    });
  });
});

describe('tiles', () => {
  it('uses the 144 tiles of the families, four of each and two of each flower', () => {
    const pairs = choosePairs('familles', 72, createRandom(1));
    expect(new Set(pairs).size).toBe(SETS.familles.length);
    for (const kind of SETS.familles) expect(pairs.filter((other) => other === kind).length).toBe((FLOWERS as readonly Kind[]).includes(kind) ? 1 : 2);
  });

  it('gives as many different pictures as possible in the easy set', () => {
    for (const pairs of [12, 18]) expect(new Set(choosePairs('images', pairs, createRandom(2))).size).toBe(pairs);
    expect(new Set(choosePairs('images', 72, createRandom(2))).size).toBe(SETS.images.length);
  });

  it('gives exactly the number of pairs asked for', () => {
    for (const set of SET_IDS) for (let pairs = 1; pairs <= 72; pairs++) expect(choosePairs(set, pairs, createRandom(pairs)).length).toBe(pairs);
  });
});

describe('free tiles', () => {
  it('needs an open top and one open side', () => {
    // A row of three, with a tile astride the last two, and a lone tile.
    const board = custom([[0, 0, 0], [2, 0, 0], [4, 0, 0], [3, 0, 1], [8, 0, 0], [8, 4, 0]], ['chat', 'ours', 'lapin']);
    expect(freeTiles(board)).toEqual([0, 3, 4, 5]);
    expect(blockers(board, 1)).toEqual({ over: true, tiles: [3] });
    board.tileAt[3] = -1;
    expect(blockers(board, 1)).toEqual({ over: false, tiles: [0, 2] });
    expect(isFree(board, 2)).toBe(true);
  });

  it('counts a neighbour that is half a tile lower', () => {
    const board = custom([[0, 1, 0], [2, 0, 0], [4, 1, 0], [10, 0, 0]], ['chat', 'ours']);
    expect(isFree(board, 1)).toBe(false);
    expect(blockers(board, 1).tiles).toEqual([0, 2]);
  });

  it('refuses a blocked tile, two different drawings and a tile with itself', () => {
    const { board } = newBoard('nid', 'images', 4);
    const [free] = freeTiles(board);
    const blocked = remaining(board).find((tile) => !isFree(board, tile))!;
    const other = freeTiles(board).find((tile) => board.kinds[tile] !== board.kinds[free])!;
    const before = copy(board);
    for (const tile of [free, blocked, other]) expect(removePair(board, free, tile)).toBe(false);
    expect(copy(board)).toEqual(before);
  });
});

describe('every deal can be won', () => {
  it.each(LAYOUT_IDS)('%s', (id) => {
    for (const set of SET_IDS) {
      for (let seed = 1; seed <= 25; seed++) {
        const { board } = newBoard(id, set, seed);
        const count = new Map<Kind, number>();
        for (const kind of board.kinds) count.set(kind, (count.get(kind) ?? 0) + 1);
        expect([...count.values()].every((copies) => copies % 2 === 0)).toBe(true);
        playPlan(board);
        expect(board.left).toBe(0);
      }
    }
  });

  it('empties every board in its known order', () => {
    for (const { slots, order } of Object.values(layouts)) {
      const board = deal(createLayout(slots), order.map(() => 'chat'), createRandom(1));
      for (const pair of order) expect(removePair(board, ...pair)).toBe(true);
      expect(board.left).toBe(0);
    }
  });

  it('gives different deals for different seeds, and the same one for the same seed', () => {
    const kinds = (seed: number) => newBoard('pont', 'familles', seed).board.kinds.join();
    expect(kinds(5)).toBe(kinds(5));
    expect(kinds(5)).not.toBe(kinds(6));
  });

  it('never gets stuck on a small board of pictures, whatever the choices', () => {
    for (const id of ['nid', 'escargot'] as const) {
      for (let seed = 1; seed <= 40; seed++) {
        const { board, random } = newBoard(id, 'images', seed);
        playAtRandom(board, random);
        expect(board.left).toBe(0);
      }
    }
  });
});

describe('plan and hint', () => {
  it('keeps a plan that really wins, after any choice that allows one', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { board, random } = newBoard(LAYOUT_IDS[seed % LAYOUT_IDS.length], 'familles', seed);
      for (let turn = 0; turn < 8; turn++) {
        const pairs = freePairs(board);
        if (pairs.length === 0) break;
        removePair(board, ...pairs[randomInt(random, pairs.length)]);
      }
      if (!board.plan) searchPlan(board, random, 200);
      if (board.plan) playPlan(board);
    }
  });

  it('shows a sure pair as long as a plan is known: following the hints always wins', () => {
    for (const id of LAYOUT_IDS) {
      const { board } = newBoard(id, 'familles', 9);
      while (board.left > 0) {
        const hint = findHint(board)!;
        expect(hint.sure).toBe(true);
        expect(removePair(board, ...hint.pair)).toBe(true);
      }
    }
  });

  it('finds a plan again, or stops looking', () => {
    let found = 0;
    let given = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const { board, random } = newBoard('volcan', 'familles', seed);
      while (board.plan && freePairs(board).length > 0) removePair(board, ...freePairs(board)[randomInt(random, freePairs(board).length)]);
      if (board.plan || freePairs(board).length === 0) continue;
      expect(board.tries).toBe(PLAN_TRIES);
      expect(findHint(board)!.sure).toBe(false);
      for (let i = 0; i < PLAN_TRIES && board.tries > 0; i++) searchPlan(board, random, 1);
      expect(board.tries).toBe(0);
      if (board.plan) {
        found++;
        playPlan(board);
      } else given++;
    }
    expect(found).toBeGreaterThan(0);
    expect(found + given).toBeGreaterThan(4);
  });

  it('has no hint when no pair is left', () => {
    const board = stuckBoard();
    expect(findHint(board)).toBeNull();
  });
});

/** Two piles of two, with the same two drawings the other way round: nothing can be removed. */
function stuckBoard(): Board {
  const board = custom([[0, 0, 0], [0, 0, 1], [6, 0, 0], [6, 0, 1]], ['chat', 'ours']);
  (board.kinds as Kind[]).splice(0, 4, 'chat', 'ours', 'ours', 'chat');
  board.plan = null;
  return board;
}

describe('undo', () => {
  it('goes back to the first position, through removals and shuffles', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const { board, random } = newBoard('papillon', 'familles', seed);
      const story = [copy(board)];
      for (let turn = 0; turn < 12 && board.left > 0; turn++) {
        const pairs = freePairs(board);
        if (turn % 5 === 4 || pairs.length === 0) shuffleTiles(board, random);
        else removePair(board, ...pairs[0]);
        story.push(copy(board));
      }
      while (story.length > 1) {
        expect(copy(board)).toEqual(story.pop());
        expect(undo(board)).not.toBeNull();
      }
      expect(copy(board)).toEqual(story[0]);
      expect(undo(board)).toBeNull();
      playPlan(board);
    }
  });
});

describe('shuffle', () => {
  it('always gives a position that can be won, even from a dead end, and keeps the tiles', () => {
    let deadEnds = 0;
    let moved = 0;
    for (const id of LAYOUT_IDS) {
      for (let seed = 1; seed <= 25; seed++) {
        const { board, random } = newBoard(id, 'familles', seed);
        playAtRandom(board, random);
        if (board.left === 0) continue;
        deadEnds++;
        const tiles = remaining(board);
        const places = board.slotOf.filter((slot) => slot >= 0).sort((a, b) => a - b).join();
        shuffleTiles(board, random);
        expect(remaining(board)).toEqual(tiles);
        expect(new Set(tiles.map((tile) => board.slotOf[tile])).size).toBe(tiles.length);
        for (const tile of tiles) expect(board.tileAt[board.slotOf[tile]]).toBe(tile);
        if (board.slotOf.filter((slot) => slot >= 0).sort((a, b) => a - b).join() !== places) moved++;
        expect(freePairs(board).length).toBeGreaterThan(0);
        playPlan(board);
      }
    }
    expect(deadEnds).toBeGreaterThan(30);
    expect(moved).toBeGreaterThan(0); // piles that no order can empty were laid out again
  });

  it('lays a single pile out again', () => {
    const board = custom([[0, 0, 0], [0, 0, 1], [6, 0, 0], [12, 0, 0]], ['chat', 'chat']);
    board.tileAt[2] = board.tileAt[3] = board.slotOf[2] = board.slotOf[3] = -1;
    board.left = 2;
    expect(freePairs(board)).toEqual([]);
    shuffleTiles(board, createRandom(3));
    expect(freePairs(board).length).toBe(1);
  });
});

describe('round', () => {
  const types = (events: RoundEvent[]) => events.map(({ type }) => type);
  const start = (id: LayoutId = 'nid', set: SetId = 'images', seed = 3) => {
    const { board, random } = newBoard(id, set, seed);
    const round = createRound(board);
    return { round, board, ask: (type: 'table' | 'undo' | 'hint' | 'shuffle') => play(round, { type }, random), touch: (tile: number) => play(round, { type: 'tile', tile }, random) };
  };

  it('picks a tile, then removes its twin', () => {
    const { board, touch } = start();
    const [a, b] = board.plan![0];
    expect(touch(a)).toEqual([{ type: 'picked', tile: a }]);
    expect(touch(b)).toEqual([{ type: 'removed', pair: [a, b], slots: [a, b] }]);
    expect(board.left).toBe(22);
  });

  it('picks another tile when the drawings differ, and puts a tile back when it is touched twice', () => {
    const { round, board, ask, touch } = start();
    const [a] = board.plan![0];
    const other = freeTiles(board).find((tile) => board.kinds[tile] !== board.kinds[a])!;
    touch(a);
    expect(touch(other)).toEqual([{ type: 'picked', tile: other }]);
    expect(round.selected).toBe(other);
    expect(touch(other)).toEqual([{ type: 'dropped', tile: other }]);
    touch(a);
    expect(ask('table')).toEqual([{ type: 'dropped', tile: a }]);
    expect(ask('table')).toEqual([{ type: 'refused', what: 'table' }]);
  });

  it('says why a tile is blocked and keeps the tile picked before', () => {
    const { round, board, touch } = start();
    const [a] = board.plan![0];
    const blocked = remaining(board).find((tile) => !isFree(board, tile))!;
    touch(a);
    const [event] = touch(blocked);
    expect(event.type === 'blocked' && event.by.length > 0).toBe(true);
    expect(round.selected).toBe(a);
  });

  it('answers undo at the start, and takes back a pair', () => {
    const { board, ask, touch } = start();
    expect(ask('undo')).toEqual([{ type: 'refused', what: 'undo' }]);
    const [a, b] = board.plan![0];
    touch(a);
    touch(b);
    expect(ask('undo')).toEqual([{ type: 'returned', pair: [a, b] }]);
    expect(board.left).toBe(24);
  });

  it('counts hints and shuffles, and clears the hint once the tiles have moved', () => {
    const { round, ask } = start();
    expect(types(ask('hint'))).toEqual(['hinted']);
    expect(round.hint).not.toBeNull();
    expect(types(ask('shuffle'))).toEqual(['moved']);
    expect(round).toMatchObject({ hint: null, hints: 1, shuffles: 1 });
    expect(ask('undo')).toMatchObject([{ type: 'moved', back: true }]);
  });

  it('says that no pair is left, offers a way out, and is won in the end', () => {
    let stuck = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const { round, board, ask, touch } = start('escargot', 'familles', seed);
      let last: RoundEvent[] = [];
      for (let turn = 0; turn < 500 && board.left > 0; turn++) {
        if (round.stuck) {
          stuck++;
          expect(last.at(-1)).toEqual({ type: 'stuck' });
          expect(types(ask('hint'))).toEqual(['stuck']);
          expect(types(ask('shuffle'))).toEqual(['moved']);
          expect(round.stuck).toBe(false);
        }
        const [pair]: Pair[] = freePairs(board);
        expect(canRemove(board, ...pair)).toBe(true);
        touch(pair[0]);
        last = touch(pair[1]);
      }
      expect(types(last)).toEqual(['removed', 'won']);
      expect(touch(0)).toEqual([]);
    }
    expect(stuck).toBeGreaterThan(0);
  });
});
