import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { FREE_LEVEL, levelById, LEVELS, type LevelDef } from './levels';
import {
  cloneRun,
  colOf,
  createRun,
  findRuns,
  goalDone,
  goalProgress,
  hintMove,
  planSwap,
  possibleMoves,
  rowOf,
  shuffleBoard,
  solveRun,
  type RunState,
  type Swap,
} from './rules';
import { en, fr } from './texts';
import verger from './index';

/** A run on a hand-laid board: `types` is one fruit kind per cell, row by row. */
function crafted(shape: string[], types: readonly number[], goal: LevelDef['goal'], moves = 20): RunState {
  const cols = shape[0].length;
  const level: LevelDef = {
    id: 99,
    name: 'Test',
    cols,
    rows: shape.length,
    shape,
    fruitTypes: [0, 1, 2],
    moves,
    goal,
  };
  const state = createRun(level, createRandom(5));
  types.forEach((type, cell) => {
    if (state.playable[cell]) state.fruit[cell] = { id: 1000 + cell, type, special: 'none' };
  });
  state.leaves.clear();
  return state;
}

const rect = (cols: number, rows: number) => Array.from({ length: rows }, () => 'x'.repeat(cols));
const typesOf = (state: RunState) => state.fruit.map((f) => (f ? `${f.type}${f.special === 'none' ? '' : ':' + f.special}` : '.'));
const swap = (state: RunState, aCol: number, aRow: number, bCol: number, bRow: number): Swap => ({
  a: aRow * state.cols + aCol,
  b: bRow * state.cols + bCol,
});

describe('level data', () => {
  it('has at least 40 levels with consistent shapes and goals', () => {
    expect(LEVELS.length).toBeGreaterThanOrEqual(40);
    const kinds = new Set<string>();
    const shapes = new Set<string>();
    for (const level of LEVELS) {
      kinds.add(level.goal.kind);
      shapes.add(level.shape.join('/'));
      expect(level.shape.length).toBe(level.rows);
      expect(level.shape.every((row) => [...row].length === level.cols)).toBe(true);
      const state = createRun(level, createRandom(level.id));
      const count = (ch: string) => level.shape.flatMap((row) => [...row]).filter((c) => c === ch).length;
      expect(state.mossTotal).toBe(count('m'));
      expect(state.cratesTotal).toBe(count('c') + count('C'));
      if (level.goal.kind === 'down') expect(state.leavesTotal).toBe(level.goal.count + 2);
      if (level.goal.kind === 'free') expect(state.cratesTotal).toBe(level.goal.count);
      if (level.goal.kind === 'moss') expect(state.mossTotal).toBe(level.goal.count);
      const { have, need } = goalProgress(state);
      expect(have).toBe(0);
      expect(need).toBeGreaterThan(0);
      expect(findRuns(state.fruit, state.playable, state.cols, state.rows)).toEqual([]);
      expect(possibleMoves(state).length).toBeGreaterThan(0);
      expect(state.movesLeft).toBe(level.moves);
    }
    expect(kinds).toEqual(new Set(['gather', 'free', 'down', 'moss']));
    expect(shapes.size).toBeGreaterThan(8);
  });

  it('makes levels 21, 35 and 39 need some thought', () => {
    // Five fruit kinds and a tight budget: random swaps no longer drift home.
    for (const id of [21, 35, 39]) {
      const level = levelById(id);
      expect(level.fruitTypes.length, `level ${id}`).toBe(5);
      expect(level.moves, `level ${id}`).toBeLessThanOrEqual(38);
      expect(level.goal.count, `level ${id}`).toBeGreaterThanOrEqual(24);
    }
  });

  it('names no fruit a gather level does not ask for', () => {
    const words: readonly (readonly string[])[] = [
      ['pomme', 'pommes'],
      ['poire', 'poires'],
      ['prune', 'prunes'],
      ['fraise', 'fraises'],
      ['cerise', 'cerises'],
      ['raisin', 'raisins'],
    ];
    for (const level of LEVELS) {
      const name = level.name.toLowerCase();
      words.forEach((variants, fruit) => {
        if (variants.some((w) => name.includes(w))) {
          expect(level.goal.kind, `level ${level.id}`).toBe('gather');
          expect(level.goal.fruit, `level ${level.id} (${level.name})`).toBe(fruit);
        }
      });
    }
    expect(levelById(2).name).toBe('Sous les fraisiers');
    expect(levelById(6).name).toBe('Prunes mûres');
    expect(levelById(8).name).toBe('Raisins en haut');
    expect(levelById(11).name).toBe('Pommes serrées');
    expect(levelById(35).name).toBe('Cerises du bord');
  });

  it('explains every goal kind in the rules', () => {
    const rules = verger.meta.rules.join('\n').toLowerCase();
    expect(rules).toContain('caisses');
    expect(rules).toContain('mousse');
    expect(rules).toContain('feuille dorée');
    expect(rules).toContain('tout en bas');
  });

  it('says the basket harvests one whole kind, in both languages', () => {
    expect(fr.msgBasket).toBe('La corbeille récolte un genre entier.');
    expect(en.msgBasket).toBe('The basket harvests a whole kind.');
    expect(fr.msgBasket).not.toContain('tout un fruit');
    expect(en.msgBasket).not.toContain('a whole fruit');
  });

  it('keeps fr and en messages in step and statuses on one line', () => {
    expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort());
    for (const value of Object.values(fr)) {
      if (typeof value === 'string') expect([...value].length).toBeLessThanOrEqual(38);
    }
    expect([...fr.statusLine(fr.movesLeft(99), fr.gatherGoal(3, 99, 99))].length).toBeLessThanOrEqual(38);
    expect([...fr.msgWin(44, 'Les dernières caisses')].length).toBeLessThanOrEqual(100);
  });
});

describe('swapping and gathering', () => {
  it('refuses a swap that lines nothing up, without touching the board or the moves', () => {
    const state = crafted(rect(4, 4), [0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2, 1], { kind: 'gather', fruit: 0, count: 9 });
    const before = typesOf(state);
    // (0,0)=0 with (1,0)=1 lines nothing up on this diagonal board. Extra tweak below avoids runs.
    expect(before).toHaveLength(16);
    const plan = planSwap(state, swap(state, 0, 0, 0, 1), createRandom(3));
    // Swapping (0,0) and (0,1) also lines nothing up here; both must be refused.
    expect(plan).toBeNull();
    expect(typesOf(state)).toEqual(before);
    expect(state.movesLeft).toBe(20);
  });

  it('gathers a line of three, spends one move and leaves no line behind', () => {
    const state = crafted(
      rect(5, 5),
      [
        1, 2, 1, 2, 1,
        2, 1, 2, 1, 2,
        0, 0, 1, 0, 2,
        1, 2, 1, 2, 1,
        2, 1, 2, 1, 2,
      ],
      { kind: 'gather', fruit: 0, count: 9 },
    );
    const plan = planSwap(state, swap(state, 2, 2, 3, 2), createRandom(7));
    expect(plan).not.toBeNull();
    expect(plan?.kind).toBe('match');
    expect(plan?.gatheredDelta).toBeGreaterThanOrEqual(3);
    expect(state.movesLeft).toBe(19);
    expect(plan?.stages[plan.stages.length - 1].scoreAfter).toBe(state.score);
    expect(findRuns(state.fruit, state.playable, state.cols, state.rows)).toEqual([]);
    expect(state.fruit.every(Boolean)).toBe(true);
  });

  it('keeps fruits inside their segment when a hole splits the column', () => {
    const state = crafted(
      ['xxx', 'xxx', '...', 'xxx', 'xxx'],
      [
        0, 1, 2,
        1, 2, 0,
        0, 0, 0,
        0, 0, 2,
        1, 2, 0,
      ],
      { kind: 'gather', fruit: 0, count: 9 },
    );
    const topIds = [0, 1, 3, 4].map((cell) => state.fruit[cell]?.id).sort();
    // Bring the 0 from (2,4) up to (2,3): row 3 becomes three 0s in the lower segment.
    const plan = planSwap(state, swap(state, 2, 3, 2, 4), createRandom(11));
    expect(plan).not.toBeNull();
    const topAfter = [0, 1, 3, 4].map((cell) => state.fruit[cell]?.id).sort();
    expect(topAfter).toEqual(topIds);
  });
});

describe('special fruits', () => {
  const base = [
    1, 2, 1, 2, 1, 2,
    2, 1, 2, 1, 2, 1,
    0, 0, 1, 0, 2, 1,
    1, 2, 1, 2, 1, 2,
    2, 1, 2, 1, 2, 1,
  ];

  it('makes a row clearer from four in a row', () => {
    const types = [...base];
    types[2 * 6 + 2] = 0; // row 2 starts 0,0,0,1,...
    types[3 * 6 + 3] = 0; // ...and a 0 sits below the 1, ready to swap up.
    const state = crafted(rect(6, 5), types, { kind: 'gather', fruit: 0, count: 9 });
    const plan = planSwap(state, swap(state, 3, 2, 3, 3), createRandom(7));
    expect(plan?.created).toContainEqual(expect.objectContaining({ kind: 'row' }));
    // Created is not fired: the first stage must not claim a row blast.
    expect(plan?.stages[0].fired).not.toContain('row');
    const made = plan?.created.find((c) => c.kind === 'row');
    expect(made).toBeDefined();
    expect(state.fruit[made?.cell as number]?.special).toBe('row');
  });

  it('makes a basket from five in a row', () => {
    const state = crafted(
      rect(6, 5),
      [
        1, 2, 1, 2, 1, 2,
        2, 1, 2, 1, 2, 1,
        0, 0, 1, 0, 0, 2,
        1, 2, 0, 1, 2, 1,
        2, 1, 2, 1, 2, 0,
      ],
      { kind: 'gather', fruit: 0, count: 9 },
    );
    // Swap the 1 at (2,2) with the 0 below it: row 2 becomes five 0s.
    const plan = planSwap(state, swap(state, 2, 2, 2, 3), createRandom(7));
    expect(plan?.created).toContainEqual(expect.objectContaining({ kind: 'basket' }));
    const made = plan?.created.find((c) => c.kind === 'basket');
    expect(state.fruit[made?.cell as number]).toMatchObject({ type: -1, special: 'basket' });
  });

  it('makes a column clearer from four down a column', () => {
    const state = crafted(
      rect(5, 6),
      [
        1, 2, 0, 1, 2,
        2, 1, 0, 2, 1,
        1, 2, 1, 0, 2,
        2, 1, 0, 1, 2,
        1, 2, 1, 2, 1,
        2, 1, 2, 1, 2,
      ],
      { kind: 'gather', fruit: 0, count: 9 },
    );
    // Column 2 is 0,0,1,0: swapping row 2 with its right neighbour completes four.
    const plan = planSwap(state, swap(state, 2, 2, 3, 2), createRandom(7));
    expect(plan?.created).toContainEqual(expect.objectContaining({ kind: 'col' }));
  });

  it('fires an arrow fruit caught in a line along its row', () => {
    const state = crafted(
      rect(5, 5),
      [
        1, 2, 0, 1, 2,
        2, 1, 2, 0, 1,
        1, 2, 0, 2, 1,
        2, 1, 0, 1, 2,
        1, 2, 1, 2, 1,
      ],
      { kind: 'gather', fruit: 0, count: 9 },
    );
    const specialCell = 2 * 5 + 2;
    const fruit = state.fruit[specialCell];
    if (fruit) fruit.special = 'row';
    // Swap (2,1) with (3,1): column 2 becomes four 0s including the arrow fruit, which fires its row.
    const plan = planSwap(state, swap(state, 2, 1, 3, 1), createRandom(7));
    expect(plan).not.toBeNull();
    expect(plan?.clearedCells).toContain(2 * 5 + 0);
    expect(plan?.clearedCells).toContain(2 * 5 + 4);
    // Exactly the column run plus the row it fires (minus the created fruit's
    // cell): a row clearer must not also take its column.
    expect([...(plan?.stages[0].cleared ?? [])].sort((x, y) => x - y)).toEqual([2, 10, 11, 12, 13, 14, 17]);
    expect(plan?.stages[0].fired).toContain('row');
  });

  it('harvests only the swapped kind when a basket meets a plain fruit', () => {
    const state = crafted(
      rect(6, 5),
      [
        1, 2, 1, 2, 1, 0,
        0, 1, 2, 1, 2, 1,
        1, 2, 1, 2, 1, 2,
        2, 1, 2, 1, 2, 1,
        1, 2, 1, 2, 1, 2,
      ],
      { kind: 'gather', fruit: 0, count: 9 },
    );
    const basket = state.fruit[1 * 6 + 1];
    if (basket) {
      basket.type = -1;
      basket.special = 'basket';
    }
    // The partner is type 0 (twice on the board); type 1 is the most common.
    const plan = planSwap(state, swap(state, 0, 1, 1, 1), createRandom(7));
    expect(plan?.kind).toBe('basket');
    expect([...(plan?.stages[0].cleared ?? [])].sort((x, y) => x - y)).toEqual([5, 6, 7]);
  });

  it('harvests a whole kind when a basket is swapped with a plain fruit', () => {
    const state = crafted(rect(5, 4), base.slice(0, 20), { kind: 'gather', fruit: 2, count: 9 });
    const basketCell = 1 * 5 + 1;
    const basket = state.fruit[basketCell];
    if (basket) {
      basket.type = -1;
      basket.special = 'basket';
    }
    const typeTwoCells = state.fruit.flatMap((f, at) => (f && at !== basketCell && f.type === 2 ? [at] : []));
    const plan = planSwap(state, swap(state, 0, 1, 1, 1), createRandom(7));
    expect(plan?.kind).toBe('basket');
    for (const cell of typeTwoCells) expect(plan?.clearedCells).toContain(cell);
  });

  it('combines a row and a column clearer into a cross', () => {
    const state = crafted(rect(5, 5), base.slice(0, 25), { kind: 'gather', fruit: 0, count: 9 });
    const a = state.fruit[2 * 5 + 1];
    const b = state.fruit[2 * 5 + 2];
    if (a) a.special = 'row';
    if (b) b.special = 'col';
    const plan = planSwap(state, swap(state, 1, 2, 2, 2), createRandom(7));
    expect(plan?.kind).toBe('combo');
    // After the swap the row fruit sits in column 2, the column fruit in column 1.
    expect(plan?.clearedCells).toContain(2 * 5 + 0);
    expect(plan?.clearedCells).toContain(0 * 5 + 1);
    expect(plan?.clearedCells).toContain(4 * 5 + 1);
  });

  it('combines a basket with an arrow fruit: its kind and its line', () => {
    const state = crafted(rect(5, 4), base.slice(0, 20), { kind: 'gather', fruit: 0, count: 9 });
    const basket = state.fruit[1 * 5 + 1];
    const arrow = state.fruit[1 * 5 + 2];
    if (basket) {
      basket.type = -1;
      basket.special = 'basket';
    }
    if (arrow) {
      arrow.type = 2;
      arrow.special = 'row';
    }
    const plan = planSwap(state, swap(state, 1, 1, 2, 1), createRandom(7));
    expect(plan?.kind).toBe('basketCombo');
    // The arrow fruit lands in column 1: its kind (2) everywhere, plus row 1.
    expect(plan?.clearedCells).toContain(1);
    expect(plan?.clearedCells).toContain(1 * 5 + 4);
  });

  it('clears exactly a cross when a row and a column clearer meet', () => {
    const state = crafted(rect(5, 5), base.slice(0, 25), { kind: 'gather', fruit: 0, count: 9 });
    const a = state.fruit[2 * 5 + 1];
    const b = state.fruit[2 * 5 + 2];
    if (a) a.special = 'row';
    if (b) b.special = 'col';
    const plan = planSwap(state, swap(state, 1, 2, 2, 2), createRandom(7));
    expect(plan?.kind).toBe('combo');
    expect([...(plan?.stages[0].cleared ?? [])].sort((x, y) => x - y)).toEqual([1, 6, 10, 11, 12, 13, 14, 16, 21]);
  });

  it('gains the perpendiculars when two row clearers meet on one row', () => {
    const state = crafted(rect(5, 5), base.slice(0, 25), { kind: 'gather', fruit: 0, count: 9 });
    const a = state.fruit[2 * 5 + 1];
    const b = state.fruit[2 * 5 + 2];
    if (a) a.special = 'row';
    if (b) b.special = 'row';
    const plan = planSwap(state, swap(state, 1, 2, 2, 2), createRandom(7));
    expect(plan?.kind).toBe('combo');
    // Their row, plus the column through each fruit: more than one row alone.
    expect([...(plan?.stages[0].cleared ?? [])].sort((x, y) => x - y)).toEqual([
      1, 2, 6, 7, 10, 11, 12, 13, 14, 16, 17, 21, 22,
    ]);
    expect(plan?.stages[0].cleared.length).toBeGreaterThan(5);
  });

  it('gains the perpendiculars when two column clearers meet on one column', () => {
    const state = crafted(rect(5, 5), base.slice(0, 25), { kind: 'gather', fruit: 0, count: 9 });
    const a = state.fruit[1 * 5 + 2];
    const b = state.fruit[2 * 5 + 2];
    if (a) a.special = 'col';
    if (b) b.special = 'col';
    const plan = planSwap(state, swap(state, 2, 1, 2, 2), createRandom(7));
    expect(plan?.kind).toBe('combo');
    expect([...(plan?.stages[0].cleared ?? [])].sort((x, y) => x - y)).toEqual([
      2, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 17, 22,
    ]);
    expect(plan?.stages[0].cleared.length).toBeGreaterThan(5);
  });

  it('clears the board when two baskets meet', () => {
    const state = crafted(rect(4, 4), base.slice(0, 16), { kind: 'gather', fruit: 0, count: 9 });
    for (const cell of [5, 6]) {
      const f = state.fruit[cell];
      if (f) {
        f.type = -1;
        f.special = 'basket';
      }
    }
    const plan = planSwap(state, swap(state, 1, 1, 2, 1), createRandom(7));
    expect(plan?.kind).toBe('combo');
    // The first stage gathers the whole board (refills may then chain).
    expect(plan?.stages[0].cleared.length).toBe(16);
    expect(plan?.clearedCells.length).toBeGreaterThanOrEqual(16);
  });
});

describe('crates, moss and leaves', () => {
  const fourRunTypes = (overrides: Record<number, number>) => {
    const types = [
      1, 2, 1, 2, 1, 2,
      2, 1, 2, 1, 2, 1,
      0, 0, 1, 0, 2, 1,
      1, 2, 1, 2, 1, 2,
      2, 1, 2, 1, 2, 1,
    ];
    types[2 * 6 + 2] = 0;
    types[3 * 6 + 3] = 0;
    for (const [cell, type] of Object.entries(overrides)) types[Number(cell)] = type;
    return types;
  };

  it('clears the moss under the cell where a special fruit is created', () => {
    const state = crafted(
      ['xxxxxx', 'xxxxxx', 'xmxxxx', 'xxxxxx', 'xxxxxx'],
      fourRunTypes({}),
      { kind: 'moss', fruit: -1, count: 1 },
    );
    // Swapping (3,2) with (3,3) makes four; the new fruit takes cell (1,2).
    const plan = planSwap(state, swap(state, 3, 2, 3, 3), createRandom(7));
    const made = plan?.created.find((c) => c.kind === 'row');
    expect(made?.cell).toBe(2 * 6 + 1);
    expect(state.fruit[2 * 6 + 1]?.special).toBe('row');
    expect(state.moss[2 * 6 + 1]).toBe(false);
    expect(plan?.stages[0].mossClearedAt).toContain(2 * 6 + 1);
  });

  it('breaks one crate layer under the cell where a special fruit is created', () => {
    const state = crafted(
      ['xxxxxx', 'xxxxxx', 'xCxxxx', 'xxxxxx', 'xxxxxx'],
      fourRunTypes({}),
      { kind: 'free', fruit: -1, count: 1 },
    );
    expect(state.crate[2 * 6 + 1]).toBe(2);
    const plan = planSwap(state, swap(state, 3, 2, 3, 3), createRandom(7));
    const made = plan?.created.find((c) => c.kind === 'row');
    expect(made?.cell).toBe(2 * 6 + 1);
    expect(state.crate[2 * 6 + 1]).toBe(1);
    expect(plan?.stages[0].cratesBrokenAt).toContain(2 * 6 + 1);
  });

  it('breaks one crate layer per gathering on its cell', () => {
    const state = crafted(
      ['xxxxx', 'xxxxx', 'xxCxx', 'xxxxx', 'xxxxx'],
      [
        1, 2, 1, 2, 1,
        2, 1, 2, 1, 2,
        0, 0, 1, 0, 2,
        1, 2, 1, 2, 1,
        2, 1, 2, 1, 2,
      ],
      { kind: 'free', fruit: -1, count: 1 },
    );
    const cell = 2 * 5 + 2;
    expect(state.crate[cell]).toBe(2);
    const plan = planSwap(state, swap(state, 2, 2, 3, 2), createRandom(7));
    expect(plan).not.toBeNull();
    expect(state.crate[cell]).toBe(1);
    expect(state.cratesFreed).toBe(0);
  });

  it('clears moss under a gathered fruit', () => {
    const state = crafted(
      ['xxxxx', 'xxxxx', 'xxmxx', 'xxxxx', 'xxxxx'],
      [
        1, 2, 1, 2, 1,
        2, 1, 2, 1, 2,
        0, 0, 1, 0, 2,
        1, 2, 1, 2, 1,
        2, 1, 2, 1, 2,
      ],
      { kind: 'moss', fruit: -1, count: 1 },
    );
    // Row 2 becomes 0,0,0,1,2: the gathered line covers the moss cell (2,2).
    const plan = planSwap(state, swap(state, 2, 2, 3, 2), createRandom(7));
    expect(plan).not.toBeNull();
    expect(state.moss[2 * 5 + 2]).toBe(false);
    expect(state.mossLeft).toBe(0);
    expect(goalDone(state)).toBe(true);
  });

  it('brings a leaf down when the fruit below it is gathered', () => {
    const state = crafted(
      ['lxxx', 'xxxx', 'xxxx', 'xxxx', 'xxxx'],
      [
        1, 2, 1, 2,
        2, 1, 2, 1,
        1, 2, 1, 2,
        0, 0, 2, 0,
        1, 2, 1, 0,
      ],
      { kind: 'down', fruit: -1, count: 1 },
    );
    const carrier = state.fruit[0];
    expect(carrier).toBeDefined();
    if (carrier) state.leaves.set(carrier.id, 1);
    const plan = planSwap(state, swap(state, 2, 3, 3, 3), createRandom(7));
    expect(plan).not.toBeNull();
    const carrierCell = state.fruit.findIndex((f) => f?.id === carrier?.id);
    expect(rowOf(state, carrierCell) > 0 || state.leavesGot > 0).toBe(true);
  });

  // One board, three goals: swapping (0,3) with (0,4) is the only move that
  // gathers the bottom-left cell, while longer-looking runs play elsewhere.
  const goalBoardTypes = [
    1, 2, 1, 2, 1, 2,
    2, 1, 2, 1, 2, 1,
    0, 0, 0, 1, 2, 1,
    1, 2, 1, 0, 1, 2,
    2, 1, 1, 2, 1, 2,
  ];
  const goalSwap: Swap = { a: 3 * 6 + 0, b: 4 * 6 + 0 };

  it('hints the swap that brings the leaf down, over longer runs elsewhere', () => {
    const state = crafted(rect(6, 5), goalBoardTypes, { kind: 'down', fruit: -1, count: 1 });
    const carrier = state.fruit[3 * 6 + 0];
    if (carrier) state.leaves.set(carrier.id, 1);
    state.leavesTotal = 1;
    expect(hintMove(state)).toEqual(goalSwap);
  });

  it('hints the swap that frees the crate, over longer runs elsewhere', () => {
    const state = crafted(
      ['xxxxxx', 'xxxxxx', 'xxxxxx', 'xxxxxx', 'cxxxxx'],
      goalBoardTypes,
      { kind: 'free', fruit: -1, count: 1 },
    );
    expect(hintMove(state)).toEqual(goalSwap);
  });

  it('hints the swap that clears the moss, over longer runs elsewhere', () => {
    const state = crafted(
      ['xxxxxx', 'xxxxxx', 'xxxxxx', 'xxxxxx', 'mxxxxx'],
      goalBoardTypes,
      { kind: 'moss', fruit: -1, count: 1 },
    );
    expect(hintMove(state)).toEqual(goalSwap);
  });
});

describe('shuffle, hint and clone', () => {
  it('shuffles a dead board gently: same fruits, no line, a move available', () => {
    const state = crafted(rect(4, 4), [0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 0], { kind: 'gather', fruit: 0, count: 9 });
    const idsBefore = state.fruit.map((f) => f?.id).sort((x, y) => (x ?? 0) - (y ?? 0));
    expect(shuffleBoard(state, createRandom(9))).toBe(true);
    expect(findRuns(state.fruit, state.playable, state.cols, state.rows)).toEqual([]);
    expect(possibleMoves(state).length).toBeGreaterThan(0);
    expect(state.fruit.map((f) => f?.id).sort((x, y) => (x ?? 0) - (y ?? 0))).toEqual(idsBefore);
  });

  it('shuffles a board that has no possible move at all', () => {
    const state = crafted(
      rect(4, 4),
      [
        0, 1, 2, 0,
        1, 2, 0, 1,
        2, 0, 1, 2,
        0, 1, 2, 0,
      ],
      { kind: 'gather', fruit: 0, count: 9 },
    );
    expect(possibleMoves(state)).toEqual([]);
    expect(shuffleBoard(state, createRandom(9))).toBe(true);
    expect(possibleMoves(state).length).toBeGreaterThan(0);
    expect(findRuns(state.fruit, state.playable, state.cols, state.rows)).toEqual([]);
  });

  it('counts a leaf shuffled onto the bottom cell at once', () => {
    let found: RunState | null = null;
    for (let seed = 0; seed < 400 && !found; seed++) {
      const state = createRun(LEVELS[3], createRandom(seed));
      shuffleBoard(state, createRandom(seed + 10_000));
      if (state.leavesGot > 0) found = state;
    }
    expect(found).not.toBeNull();
    const state = found as RunState;
    // No leaf rides a bottom-row fruit any more, and none was lost.
    state.fruit.forEach((fruit, cell) => {
      if (fruit && rowOf(state, cell) === state.rows - 1) expect(state.leaves.has(fruit.id)).toBe(false);
    });
    const riding = [...state.leaves.values()].reduce((sum, n) => sum + n, 0);
    expect(state.leavesGot + riding).toBe(state.leavesTotal);
  });

  it('always hints a playable swap', () => {
    for (const level of [LEVELS[0], LEVELS[10], LEVELS[25], FREE_LEVEL]) {
      const state = createRun(level, createRandom(4));
      const hint = hintMove(state);
      expect(hint).not.toBeNull();
      expect(possibleMoves(state)).toContainEqual(hint);
    }
  });

  it('clones independently', () => {
    const state = createRun(LEVELS[2], createRandom(6));
    const clone = cloneRun(state);
    const before = typesOf(state);
    const move = possibleMoves(clone)[0];
    expect(move).toBeDefined();
    if (move) planSwap(clone, move, createRandom(8));
    expect(typesOf(state)).toEqual(before);
    expect(colOf(state, 3)).toBe(3);
  });
});

describe('free mode', () => {
  it('never runs out of moves and never ends by itself', () => {
    const random = createRandom(21);
    const state = createRun(FREE_LEVEL, random);
    expect(state.movesLeft).toBe(Number.POSITIVE_INFINITY);
    for (let i = 0; i < 25; i++) {
      let moves = possibleMoves(state);
      if (moves.length === 0) {
        expect(shuffleBoard(state, random)).toBe(true);
        moves = possibleMoves(state);
      }
      expect(moves.length).toBeGreaterThan(0);
      expect(planSwap(state, moves[0], random)).not.toBeNull();
      expect(state.movesLeft).toBe(Number.POSITIVE_INFINITY);
      expect(goalDone(state)).toBe(false);
      expect(findRuns(state.fruit, state.playable, state.cols, state.rows)).toEqual([]);
    }
  });
});

describe('the test player', () => {
  it('wins every level with the greedy player (seed 11)', { timeout: 600_000 }, () => {
    for (const level of LEVELS) {
      const random = createRandom(11);
      const state = createRun(level, random);
      const { won } = solveRun(state, random);
      expect(won, `level ${level.id} (${level.name}) should be winnable`).toBe(true);
    }
  });

  it('also wins a sample of levels on another seed', { timeout: 300_000 }, () => {
    for (const id of [1, 3, 11, 21, 23, 27, 30, 31, 38, 41]) {
      const level = levelById(id);
      const random = createRandom(99);
      const state = createRun(level, random);
      const { won } = solveRun(state, random);
      expect(won, `level ${id} on seed 99`).toBe(true);
    }
  });
});
