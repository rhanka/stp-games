import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext, press, STEP, tap } from '../../core/testing';
import { createRandom } from '../../core/random';
import { createSession, type RoundEvent } from '../../core/session';
import { boardGeom, buttonRects, centreX, centreY } from './layout';
import { FREE_LEVEL, levelById } from './levels';
import module from './index';
import {
  adjacent,
  cloneRun,
  colOf,
  goalDone,
  hasPossibleMove,
  type Fruit,
  createRun,
  neighbours,
  peekSwap,
  planSwap,
  possibleMoves,
  possibleMovesOn,
  rowOf,
  shuffleBoard,
  solveRun,
  type RunState,
  type Swap,
} from './rules';
import { fr } from './texts';
import { energyOf } from '../../shell/catalogue/organise';

const { meta } = module;

/** The rules run a session with the same seed would live, solved by the test player. */
function mirror(levelId: number, seed: number, mode: 'best' | 'worst' = 'best') {
  const random = createRandom(seed);
  const state = createRun(levelById(levelId), random);
  const firstPlayable = state.playable.findIndex(Boolean);
  const { won, swaps } = solveRun(state, random, mode);
  return { state, won, swaps, firstPlayable, finalScore: state.score };
}

function createGame(seed: number, options: Record<string, string>): GameInstance {
  return module.create(createTestContext({ seed, meta, options }));
}

/** Taps both cells of every swap, letting each plan finish animating. */
function playByTouch(game: GameInstance, levelId: number, swaps: readonly Swap[]) {
  const level = levelById(levelId);
  const geom = boardGeom(level.cols, level.rows);
  for (const swap of swaps) {
    tap(game, centreX(geom, colOf(level, swap.a)), centreY(geom, rowOf(level, swap.a)));
    tap(game, centreX(geom, colOf(level, swap.b)), centreY(geom, rowOf(level, swap.b)));
    advance(game, 6);
    if (game.outcome.value) return;
  }
}

type Dir = 'up' | 'down' | 'left' | 'right';

/** Arrow presses walking the cursor from one cell to another over playable cells. */
function pathBetween(state: RunState, from: number, to: number): Dir[] {
  if (from === to) return [];
  const previous = new Map<number, number>([[from, -1]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    for (const next of neighbours(state, queue[head])) {
      if (!previous.has(next)) {
        previous.set(next, queue[head]);
        queue.push(next);
      }
    }
  }
  const dirs: Dir[] = [];
  let at = to;
  while (at !== from && at >= 0) {
    const before = previous.get(at) as number;
    const dc = colOf(state, at) - colOf(state, before);
    const dr = rowOf(state, at) - rowOf(state, before);
    dirs.unshift(dr < 0 ? 'up' : dr > 0 ? 'down' : dc < 0 ? 'left' : 'right');
    at = before;
  }
  return dirs;
}

/** Plays every swap at the keyboard, collecting the status story along the way. */
function playByKeyboard(game: GameInstance, levelId: number, swaps: readonly Swap[], firstPlayable: number): string[] {
  const playableState = createRun(levelById(levelId), createRandom(1));
  let cursor = firstPlayable;
  const story: string[] = [];
  for (const swap of swaps) {
    for (const dir of pathBetween(playableState, cursor, swap.a)) press(game, dir);
    press(game, 'primary');
    const dc = colOf(playableState, swap.b) - colOf(playableState, swap.a);
    const dr = rowOf(playableState, swap.b) - rowOf(playableState, swap.a);
    press(game, dr < 0 ? 'up' : dr > 0 ? 'down' : dc < 0 ? 'left' : 'right');
    cursor = swap.b;
    advance(game, 0.7);
    story.push(game.status.value, String(game.score.value));
    advance(game, 5.3);
    if (game.outcome.value) break;
  }
  return story;
}

describe('a full round by touch', () => {
  it('wins a basket-order level and lands on the mirrored score', { timeout: 120_000 }, () => {
    const { swaps, won, finalScore } = mirror(5, 11);
    expect(won).toBe(true);
    expect(swaps.length).toBeGreaterThan(2);
    const game = createGame(11, { niveau: '5', vue: '2d' });
    playByTouch(game, 5, swaps);
    advance(game, 1);
    expect(game.outcome.value?.result).toBe('won');
    expect(game.score.value).toBe(finalScore);
  });

  it('swaps by dragging a finger to the neighbouring fruit', () => {
    const level = levelById(2);
    const probe = createRun(level, createRandom(11));
    const move = possibleMoves(probe).find(
      (s) => rowOf(probe, s.a) === rowOf(probe, s.b) && colOf(probe, s.b) === colOf(probe, s.a) + 1,
    );
    expect(move).toBeDefined();
    const game = createGame(11, { niveau: '2', vue: '2d' });
    const geom = boardGeom(level.cols, level.rows);
    const x = centreX(geom, colOf(level, move?.a as number));
    const y = centreY(geom, rowOf(level, move?.a as number));
    game.input({ type: 'pointer', phase: 'down', x, y });
    game.input({ type: 'pointer', phase: 'move', x: x + 30, y });
    game.input({ type: 'pointer', phase: 'up', x: x + 30, y });
    advance(game, 3);
    expect(game.score.value).toBeGreaterThan(0);
    expect(game.outcome.value).toBeNull();
  });

  it('does not play a drag that came back to its start cell', () => {
    const level = levelById(2);
    const probe = createRun(level, createRandom(11));
    const move = possibleMoves(probe).find(
      (s) => rowOf(probe, s.a) === rowOf(probe, s.b) && colOf(probe, s.b) === colOf(probe, s.a) + 1,
    );
    expect(move).toBeDefined();
    const game = createGame(11, { niveau: '2', vue: '2d' });
    const geom = boardGeom(level.cols, level.rows);
    const x = centreX(geom, colOf(level, move?.a as number));
    const y = centreY(geom, rowOf(level, move?.a as number));
    game.input({ type: 'pointer', phase: 'down', x, y });
    game.input({ type: 'pointer', phase: 'move', x: x + 40, y });
    game.input({ type: 'pointer', phase: 'move', x, y });
    game.input({ type: 'pointer', phase: 'up', x, y });
    advance(game, 1);
    expect(game.score.value).toBe(0);
    expect(game.status.value).toBe(fr.msgSelected);
  });

  it('swaps by dragging down, and by dragging up', () => {
    const level = levelById(2);
    const probe = createRun(level, createRandom(11));
    const geom = boardGeom(level.cols, level.rows);
    const vertical = possibleMoves(probe).filter(
      (s) => colOf(probe, s.a) === colOf(probe, s.b) && rowOf(probe, s.b) === rowOf(probe, s.a) + 1,
    );
    const downMove = vertical.find((s) => {
      const above = s.a - level.cols;
      return !probe.playable[above] || !peekSwap(probe, { a: above, b: s.a });
    });
    const upMove = vertical.find((s) => {
      const below = s.b + level.cols;
      return !probe.playable[below] || !peekSwap(probe, { a: s.b, b: below });
    });
    expect(downMove).toBeDefined();
    expect(upMove).toBeDefined();
    const centre = (cell: number) => [centreX(geom, colOf(level, cell)), centreY(geom, rowOf(level, cell))] as const;
    const drag = (game: GameInstance, from: number, dx: number, dy: number) => {
      const [x, y] = centre(from);
      game.input({ type: 'pointer', phase: 'down', x, y });
      game.input({ type: 'pointer', phase: 'move', x: x + dx, y: y + dy });
      game.input({ type: 'pointer', phase: 'up', x: x + dx, y: y + dy });
    };
    const downGame = createGame(11, { niveau: '2', vue: '2d' });
    drag(downGame, downMove?.a as number, 4, 40);
    advance(downGame, 3);
    expect(downGame.score.value).toBeGreaterThan(0);
    const upGame = createGame(11, { niveau: '2', vue: '2d' });
    drag(upGame, upMove?.b as number, -4, -40);
    advance(upGame, 3);
    expect(upGame.score.value).toBeGreaterThan(0);
  });
});

describe('opening view', () => {
  it('is the 3D one unless the player chooses 2D', () => {
    expect(createGame(1, {}).render3d).toBeDefined();
    expect(createGame(1, { vue: '2d' }).render3d).toBeUndefined();
  });
});

describe('progress display', () => {
  it('changes crates in 2D when the harvest lands, not when the swap starts', () => {
    const levelId = 3;
    const level = levelById(levelId);
    const geom = boardGeom(level.cols, level.rows);
    const picture = (game: GameInstance) => {
      const r = createRecordingRenderer(meta.view);
      game.render(r);
      return JSON.stringify(r.calls.filter((call) => call.method === 'rect' && call.args[5]?.radius === 2));
    };
    let checked = 0;
    for (let seed = 1; seed <= 30 && checked < 3; seed++) {
      const random = createRandom(seed);
      const state = createRun(level, random);
      const move = possibleMoves(state)[0];
      const stage = planSwap(state, move, random, true)?.stages[0];
      if (!stage || stage.cratesBrokenAt.length === 0) continue;
      checked++;
      const game = createGame(seed, { niveau: String(levelId), vue: '2d' });
      const before = picture(game);
      expect(before.length, 'crates').toBeGreaterThan(2);
      for (const cell of [move.a, move.b]) tap(game, centreX(geom, colOf(level, cell)), centreY(geom, rowOf(level, cell)));
      for (const wait of [0.08, 0.2]) {
        advance(game, wait); // swapping, then being gathered
        expect(picture(game), `crates seed ${seed}`).toBe(before);
      }
      advance(game, 0.12); // the harvest has landed
      expect(picture(game), `crates seed ${seed}`).not.toBe(before);
    }
    expect(checked, 'crates').toBeGreaterThan(0);
  });

  it('changes the basket order in 2D when the harvest lands, not when the swap starts', () => {
    const levelId = 5;
    const level = levelById(levelId);
    const geom = boardGeom(level.cols, level.rows);
    const goalOf = (game: GameInstance) => {
      const r = createRecordingRenderer(meta.view);
      game.render(r);
      return r.texts().find((t) => t.startsWith('Commande')) ?? '';
    };
    let checked = 0;
    for (let seed = 1; seed <= 30 && checked < 3; seed++) {
      const random = createRandom(seed);
      const state = createRun(level, random);
      const move = possibleMoves(state)[0];
      const stage = planSwap(state, move, random, true)?.stages[0];
      if (!stage || stage.orderAfter === 0) continue;
      checked++;
      const game = createGame(seed, { niveau: String(levelId), vue: '2d' });
      const before = goalOf(game);
      expect(before, 'order').toBe(fr.orderGoal(0, level.goal.order?.length ?? 0));
      for (const cell of [move.a, move.b]) tap(game, centreX(geom, colOf(level, cell)), centreY(geom, rowOf(level, cell)));
      for (const wait of [0.08, 0.2]) {
        advance(game, wait); // swapping, then being gathered
        expect(goalOf(game), `order seed ${seed}`).toBe(before);
      }
      advance(game, 0.12); // the harvest has landed
      expect(goalOf(game), `order seed ${seed}`).not.toBe(before);
    }
    expect(checked, 'order').toBeGreaterThan(0);
  });

  it('shows score, goal and moves only when the harvest lands', () => {
    const level = levelById(1);
    const probe = createRun(level, createRandom(11));
    const move = possibleMoves(probe).find((candidate) => {
      const clone = cloneRun(probe);
      return (planSwap(clone, candidate, createRandom(5), false)?.stages[0].gatheredAfter ?? 0) > 0;
    });
    expect(move).toBeDefined();
    const game = createGame(11, { niveau: '1', vue: '2d' });
    const geom = boardGeom(level.cols, level.rows);
    tap(game, centreX(geom, colOf(level, move!.a)), centreY(geom, rowOf(level, move!.a)));
    tap(game, centreX(geom, colOf(level, move!.b)), centreY(geom, rowOf(level, move!.b)));
    advance(game, 0.05); // fruits still swapping places
    expect(game.score.value).toBe(0);
    const during = createRecordingRenderer(meta.view);
    game.render(during);
    expect(during.texts()).toContain('Pommes 0/16');
    expect(during.texts()).toContain('30 coups');
    advance(game, 0.4); // gathering is over, fruits are falling
    expect(game.score.value).toBeGreaterThan(0);
    const after = createRecordingRenderer(meta.view);
    game.render(after);
    expect(after.texts()).toContain('29 coups');
    expect(after.texts()).not.toContain('Pommes 0/16');
  });
});

describe('inputs during a chain', () => {
  it('keeps one swipe made during a chain and plays it when the board rests', () => {
    const { swaps } = mirror(5, 11);
    expect(swaps.length).toBeGreaterThan(1);
    const level = levelById(5);
    const rng = createRandom(11);
    const firstState = createRun(level, rng);
    const plan = planSwap(firstState, swaps[0], rng, true) as NonNullable<ReturnType<typeof planSwap>>;
    const scoreAfterFirst = firstState.score;
    // Seen at the first fall: a swap whose two fruits are still neighbours,
    // and still a valid swap, once the whole chain has settled.
    const seen: (Fruit | null)[] = Array(level.cols * level.rows).fill(null);
    for (const p of plan.stages[0].placementAfter) seen[p.cell] = { id: p.id, type: p.type, special: p.special, born: 0 };
    const seenSwap = possibleMovesOn(seen, firstState.playable, level.cols, level.rows).find((q) => {
      const aId = seen[q.a]?.id;
      const bId = seen[q.b]?.id;
      if (aId === undefined || bId === undefined) return false;
      const ca = firstState.fruit.findIndex((f) => f?.id === aId);
      const cb = firstState.fruit.findIndex((f) => f?.id === bId);
      return ca >= 0 && cb >= 0 && adjacent(firstState, ca, cb) && peekSwap(firstState, { a: ca, b: cb });
    });
    expect(seenSwap, 'a seen swap that stays valid should exist').toBeDefined();
    const geom = boardGeom(level.cols, level.rows);
    const centre = (cell: number) => [centreX(geom, colOf(level, cell)), centreY(geom, rowOf(level, cell))] as const;
    const game = createGame(11, { niveau: '5', vue: '2d' });
    tap(game, ...centre(swaps[0].a));
    tap(game, ...centre(swaps[0].b));
    advance(game, 0.6); // end of the first fall: the seen board is in place
    const [ax, ay] = centre(seenSwap!.a);
    const [bx, by] = centre(seenSwap!.b);
    game.input({ type: 'pointer', phase: 'down', x: ax, y: ay });
    game.input({ type: 'pointer', phase: 'move', x: bx, y: by });
    game.input({ type: 'pointer', phase: 'up', x: bx, y: by });
    advance(game, 0.02); // still busy: the swipe is only noted
    expect(game.status.value).toBe(fr.msgQueued);
    advance(game, 6);
    expect(game.score.value).toBeGreaterThan(scoreAfterFirst);
    expect(game.status.value).toContain(fr.movesLeft(level.moves - 2));
  });
});

describe('a full round by keyboard', () => {
  it('wins a crate level with arrows and Enter', { timeout: 120_000 }, () => {
    const { swaps, won, firstPlayable, finalScore } = mirror(12, 11);
    expect(won).toBe(true);
    const game = createGame(11, { niveau: '12', vue: '2d' });
    playByKeyboard(game, 12, swaps, firstPlayable);
    advance(game, 1);
    expect(game.outcome.value?.result).toBe('won');
    expect(game.score.value).toBe(finalScore);
  });
});

describe('buttons from the keyboard', () => {
  it('cycles board and buttons with secondary, arrows browse, Enter activates', () => {
    const game = createGame(5, { niveau: '1', vue: '2d' });
    press(game, 'secondary');
    advance(game, 0.05);
    expect(game.status.value).toBe(fr.msgFocusButton(fr.prevButton));
    press(game, 'right');
    advance(game, 0.05);
    expect(game.status.value).toBe(fr.msgFocusButton(fr.hintButton));
    press(game, 'primary');
    advance(game, 0.05);
    expect(game.status.value).toBe(fr.msgHint);
    press(game, 'right');
    advance(game, 0.05);
    expect(game.status.value).toBe(fr.msgFocusButton(fr.nextButton));
    press(game, 'primary'); // fresh level: no confirmation yet, level 2 opens
    advance(game, 0.1);
    expect(game.outcome.value).toBeNull();
    const r = createRecordingRenderer(meta.view);
    game.render(r);
    expect(r.texts()).toContain(fr.levelShort(2));
    // A new level starts with the board focused; cycle all the way round.
    press(game, 'secondary');
    press(game, 'secondary');
    press(game, 'secondary');
    press(game, 'secondary');
    advance(game, 0.05);
    expect(game.status.value).toBe(fr.msgFocusBoard);
  });

  it('reaches the shuffle button in free mode', () => {
    const game = createGame(5, { mode: 'libre', vue: '2d' });
    press(game, 'secondary');
    press(game, 'secondary');
    advance(game, 0.05);
    expect(game.status.value).toBe(fr.msgFocusButton(fr.shuffleButton));
    press(game, 'primary');
    advance(game, 0.05);
    expect(game.status.value).toBe(fr.msgShuffleManual);
  });
});

describe('leaving a level', () => {
  it('asks for a second tap once play has started, and forgets after a while', () => {
    const level = levelById(1);
    const probe = createRun(level, createRandom(11));
    const move = possibleMoves(probe)[0];
    const geom = boardGeom(level.cols, level.rows);
    const game = createGame(11, { niveau: '1', vue: '2d' });
    tap(game, centreX(geom, colOf(level, move.a)), centreY(geom, rowOf(level, move.a)));
    tap(game, centreX(geom, colOf(level, move.b)), centreY(geom, rowOf(level, move.b)));
    advance(game, 2); // one move played, board at rest
    const next = buttonRects('aventure').next;
    const tapNext = () => tap(game, next.x + next.width / 2, next.y + next.height / 2);
    const shownLevel = () => {
      const r = createRecordingRenderer(meta.view);
      game.render(r);
      return r.texts();
    };
    tapNext();
    advance(game, 0.05);
    expect(game.status.value).toBe(fr.msgLeave);
    expect(shownLevel()).toContain(fr.levelShort(1));
    advance(game, 3.2); // the prompt expires
    tapNext();
    advance(game, 0.05);
    expect(shownLevel()).toContain(fr.levelShort(1));
    tapNext();
    advance(game, 0.1);
    expect(shownLevel()).toContain(fr.levelShort(2));
  });
});

describe('a swipe kept during a chain', () => {
  it('plays the two fruits it started from, or nothing', { timeout: 300_000 }, () => {
    // Search, on the rules mirror, a first fall that ends on a board where a
    // seen swap makes sense, but whose two fruits are no longer a valid pair
    // once the whole chain has settled, while the same two cells would be.
    let found: { levelId: number; seed: number; first: Swap; seenSwap: Swap } | null = null;
    outer: for (const levelId of [1, 2, 3]) {
      for (let seed = 1; seed <= 40 && !found; seed++) {
        const random = createRandom(seed);
        const state = createRun(levelById(levelId), random);
        const first = possibleMoves(state)[0];
        const plan = planSwap(state, first, random, true);
        if (!plan || plan.stages.length < 2 || goalDone(state)) continue;
        const seen: (Fruit | null)[] = Array(state.cols * state.rows).fill(null);
        for (const p of plan.stages[0].placementAfter) seen[p.cell] = { id: p.id, type: p.type, special: p.special, born: 0 };
        for (const q of possibleMovesOn(seen, state.playable, state.cols, state.rows)) {
          const aId = seen[q.a]?.id;
          const bId = seen[q.b]?.id;
          if (aId === undefined || bId === undefined) continue;
          const ca = state.fruit.findIndex((f) => f?.id === aId);
          const cb = state.fruit.findIndex((f) => f?.id === bId);
          const seenPairStillValid = ca >= 0 && cb >= 0 && adjacent(state, ca, cb) && peekSwap(state, { a: ca, b: cb });
          const cellPairValid = peekSwap(state, q);
          if (!seenPairStillValid && cellPairValid) {
            found = { levelId, seed, first, seenSwap: q };
            break outer;
          }
        }
      }
    }
    expect(found, 'a discriminating chain should exist in the search range').not.toBeNull();
    const { levelId, seed, first, seenSwap } = found as NonNullable<typeof found>;
    const level = levelById(levelId);
    const geom = boardGeom(level.cols, level.rows);
    const game = createGame(seed, { niveau: String(levelId), vue: '2d' });
    tap(game, centreX(geom, colOf(level, first.a)), centreY(geom, rowOf(level, first.a)));
    tap(game, centreX(geom, colOf(level, first.b)), centreY(geom, rowOf(level, first.b)));
    advance(game, 0.6); // end of the first fall: the seen board is in place
    const [x, y] = [centreX(geom, colOf(level, seenSwap.a)), centreY(geom, rowOf(level, seenSwap.a))];
    const [u, v] = [centreX(geom, colOf(level, seenSwap.b)), centreY(geom, rowOf(level, seenSwap.b))];
    game.input({ type: 'pointer', phase: 'down', x, y });
    game.input({ type: 'pointer', phase: 'move', x: u, y: v });
    game.input({ type: 'pointer', phase: 'up', x: u, y: v });
    advance(game, 6);
    // Only the first swap spent a move: the kept swipe was dropped, not
    // retargeted on the fruits that fell into its cells.
    expect(game.status.value).toContain(fr.movesLeft(level.moves - 1));
    expect(game.outcome.value).toBeNull();
  });
});

describe('gestures, dead boards and reduced motion', () => {
  it('a cancelled drag plays nothing', () => {
    const level = levelById(1);
    const probe = createRun(level, createRandom(5));
    const move = possibleMoves(probe)[0];
    const geom = boardGeom(level.cols, level.rows);
    const at = (cell: number) => [centreX(geom, colOf(level, cell)), centreY(geom, rowOf(level, cell))] as const;
    const [ax, ay] = at(move.a);
    const [bx, by] = at(move.b);
    const game = createGame(5, { niveau: '1', vue: '2d' });
    game.input({ type: 'pointer', phase: 'down', x: ax, y: ay });
    game.input({ type: 'pointer', phase: 'move', x: bx, y: by });
    game.input({ type: 'pointer', phase: 'cancel', x: bx, y: by });
    game.input({ type: 'pointer', phase: 'up', x: bx, y: by });
    advance(game, 1);
    expect(game.status.value).toContain(fr.movesLeft(level.moves));
    // A fresh tap pair still plays normally afterwards.
    tap(game, ax, ay);
    tap(game, bx, by);
    advance(game, 3);
    expect(game.status.value).toContain(fr.movesLeft(level.moves - 1));
  });

  it('shuffles the board itself when a swap leaves no move', { timeout: 300_000 }, () => {
    // Play a whole mirrored game until a swap leaves a dead board, then
    // replay the same swaps in the real game.
    let found: { levelId: number; seed: number; steps: { swap: Swap; stages: number }[] } | null = null;
    outer: for (const levelId of [26, 41, 13, 1]) {
      for (let seed = 1; seed <= 15 && !found; seed++) {
        const random = createRandom(seed);
        const state = createRun(levelById(levelId), random);
        const steps: { swap: Swap; stages: number }[] = [];
        for (let i = 0; i < 60; i++) {
          const moves = possibleMoves(state);
          if (moves.length === 0) break;
          // Steer towards a dead board: end each step with as few moves as possible.
          let move = moves[0];
          let bestCount = Infinity;
          for (const candidate of moves) {
            const clone = cloneRun(state);
            if (!planSwap(clone, candidate, createRandom(777), true)) continue;
            const count = possibleMoves(clone).length;
            if (count < bestCount) {
              bestCount = count;
              move = candidate;
            }
          }
          const plan = planSwap(state, move, random, true);
          if (!plan) break;
          steps.push({ swap: move, stages: plan.stages.length });
          if (goalDone(state) || !Number.isFinite(state.movesLeft) || state.movesLeft <= 1) break;
          if (!hasPossibleMove(state)) {
            found = { levelId, seed, steps };
            break outer;
          }
        }
      }
    }
    expect(found, 'a game into a dead board should exist in the search range').not.toBeNull();
    const { levelId, seed, steps } = found as NonNullable<typeof found>;
    const level = levelById(levelId);
    const geom = boardGeom(level.cols, level.rows);
    const game = createGame(seed, { niveau: String(levelId), vue: '2d' });
    for (const [index, step] of steps.entries()) {
      tap(game, centreX(geom, colOf(level, step.swap.a)), centreY(geom, rowOf(level, step.swap.a)));
      tap(game, centreX(geom, colOf(level, step.swap.b)), centreY(geom, rowOf(level, step.swap.b)));
      const last = index === steps.length - 1;
      advance(game, 0.16 + step.stages * 0.46 + (last ? 0.05 : 0.2));
      if (last) expect(game.status.value).toBe(fr.msgShuffle);
    }
    advance(game, 2.5); // shuffle done, its notice expired
    expect(game.status.value).toContain(fr.movesLeft(level.moves - steps.length));
    expect(game.outcome.value).toBeNull();
  });

  it('shows the end state at once under reduced motion in 2D', () => {
    const level = levelById(1);
    const random = createRandom(11);
    const probe = createRun(level, random);
    const first = possibleMoves(probe)[0];
    const plan = planSwap(probe, first, random, true) as NonNullable<ReturnType<typeof planSwap>>;
    const lastFallStart = 0.16 + plan.stages.length * 0.2 + (plan.stages.length - 1) * 0.26;
    const geom = boardGeom(level.cols, level.rows);
    const game = createGame(11, { niveau: '1', vue: '2d' });
    tap(game, centreX(geom, colOf(level, first.a)), centreY(geom, rowOf(level, first.a)));
    tap(game, centreX(geom, colOf(level, first.b)), centreY(geom, rowOf(level, first.b)));
    advance(game, lastFallStart + 0.05); // mid-fall: fruits are still moving normally
    const renderJson = (reducedMotion: boolean) => {
      const r = createRecordingRenderer({ ...meta.view, reducedMotion });
      game.render(r);
      return JSON.stringify(r.calls);
    };
    const duringFall = renderJson(true);
    advance(game, 0.3); // the fall has ended
    expect(renderJson(false)).toEqual(duringFall);
  });
});

describe('a key kept during the last chain', () => {
  it('never erases the win, through the real session', { timeout: 300_000 }, () => {
    const { swaps, won } = mirror(1, 11);
    expect(won).toBe(true);
    const level = levelById(1);
    const geom = boardGeom(level.cols, level.rows);
    for (const action of ['primary', 'right'] as const) {
      const events: RoundEvent[] = [];
      const session = createSession(module, {
        seed: () => 11,
        policy: { refusal: () => null, record: (event) => events.push(event) },
      });
      session.start({ niveau: '1', vue: '2d' });
      const tickFor = (seconds: number) => {
        // One fixed step per call: larger elapsed values lose time to the backlog cap.
        for (let t = 0; t < seconds; t += STEP) session.tick(STEP);
      };
      const tapPoint = (x: number, y: number) => {
        session.input({ type: 'pointer', phase: 'down', x, y });
        session.input({ type: 'pointer', phase: 'up', x, y });
      };
      const tapCell = (cell: number) =>
        tapPoint(centreX(geom, colOf(level, cell)), centreY(geom, rowOf(level, cell)));
      for (const swap of swaps.slice(0, -1)) {
        tapCell(swap.a);
        tapCell(swap.b);
        tickFor(6);
      }
      const last = swaps[swaps.length - 1];
      tapCell(last.a);
      tapCell(last.b);
      tickFor(0.5); // the last chain is running
      session.input({ type: 'action', action, phase: 'down' });
      tickFor(8);
      const state = session.state.value;
      expect(state.phase, `action ${action}`).toBe('ended');
      if (state.phase === 'ended') {
        expect(state.outcome.result).toBe('won');
        const r = createRecordingRenderer(meta.view);
        state.game.render(r);
        expect(r.texts()).toContain(fr.levelShort(1));
      }
      expect(events.some((e) => e.type === 'round-end' && e.outcome?.result === 'won')).toBe(true);
    }
  });
});

describe('after a win', () => {
  it('the session ends the round: in-canvas input does nothing, restart replays the same level', { timeout: 300_000 }, () => {
    const { swaps, won } = mirror(1, 11);
    expect(won).toBe(true);
    const level = levelById(1);
    const geom = boardGeom(level.cols, level.rows);
    const session = createSession(module, { seed: () => 11 });
    session.start({ niveau: '1', vue: '2d' });
    const tickFor = (seconds: number) => {
      for (let t = 0; t < seconds; t += STEP) session.tick(STEP);
    };
    const tapCell = (cell: number) => {
      const x = centreX(geom, colOf(level, cell));
      const y = centreY(geom, rowOf(level, cell));
      session.input({ type: 'pointer', phase: 'down', x, y });
      session.input({ type: 'pointer', phase: 'up', x, y });
    };
    for (const swap of swaps) {
      tapCell(swap.a);
      tapCell(swap.b);
      tickFor(6);
      if (session.state.value.phase === 'ended') break;
    }
    tickFor(2);
    expect(session.state.value.phase).toBe('ended');
    // Enter and the in-canvas next arrow reach nothing: the session has
    // stopped forwarding input, so no phantom next level opens.
    session.input({ type: 'action', action: 'primary', phase: 'down' });
    const next = buttonRects('aventure').next;
    const nx = next.x + next.width / 2;
    const ny = next.y + next.height / 2;
    session.input({ type: 'pointer', phase: 'down', x: nx, y: ny });
    session.input({ type: 'pointer', phase: 'up', x: nx, y: ny });
    tickFor(1);
    const ended = session.state.value;
    expect(ended.phase).toBe('ended');
    if (ended.phase === 'ended') expect(ended.outcome.result).toBe('won');
    // The shell's replay restarts the same level with the same options; the
    // next level is chosen from the options, or with the in-canvas arrow
    // during play.
    session.restart();
    expect(session.state.value.phase).toBe('playing');
    const playing = session.state.value;
    if (playing.phase === 'playing') {
      const r = createRecordingRenderer(meta.view);
      playing.game.render(r);
      expect(r.texts()).toContain(fr.levelShort(1));
    }
  });
});

describe('both ends of a round', () => {
  it('loses when the moves run out with the goal unmet', { timeout: 300_000 }, () => {
    let found: ReturnType<typeof mirror> | null = null;
    let seedUsed = 0;
    for (const seed of [11, 99, 7, 23, 4, 42]) {
      const attempt = mirror(41, seed, 'worst');
      if (!attempt.won) {
        found = attempt;
        seedUsed = seed;
        break;
      }
    }
    expect(found, 'the worst player should run out of moves somewhere').not.toBeNull();
    const game = createGame(seedUsed, { niveau: '41', vue: '2d' });
    playByTouch(game, 41, (found as NonNullable<typeof found>).swaps);
    advance(game, 1);
    expect(game.outcome.value?.result).toBe('lost');
    expect(game.score.value).toBe((found as NonNullable<typeof found>).finalScore);
  });
});

describe('both views, same events', () => {
  it('plays the same keyboard round in 2D and in 3D', { timeout: 300_000 }, () => {
    const { swaps, won, firstPlayable } = mirror(16, 11);
    expect(won).toBe(true);
    expect(swaps.length).toBeGreaterThan(5);
    const stories = ['2d', '3d'].map((vue) => {
      const game = createGame(11, { niveau: '16', vue });
      const story = playByKeyboard(game, 16, swaps, firstPlayable);
      advance(game, 1);
      return { story, outcome: game.outcome.value, score: game.score.value };
    });
    expect(stories[1].story).toEqual(stories[0].story);
    expect(stories[1].outcome).toEqual(stories[0].outcome);
    expect(stories[1].score).toBe(stories[0].score);
    expect(stories[0].outcome?.result).toBe('won');
  });
});

describe('free mode and small answers', () => {
  it('plays on without a move limit or an end', () => {
    const random = createRandom(3);
    const mirrorState = createRun(FREE_LEVEL, random);
    const swaps: Swap[] = [];
    for (let i = 0; i < 3; i++) {
      let moves = possibleMoves(mirrorState);
      if (moves.length === 0) {
        expect(shuffleBoard(mirrorState, random)).toBe(true);
        moves = possibleMoves(mirrorState);
      }
      swaps.push(moves[0]);
      expect(planSwap(mirrorState, moves[0], random, false)).not.toBeNull();
    }
    const game = createGame(3, { mode: 'libre', vue: '2d' });
    const geom = boardGeom(FREE_LEVEL.cols, FREE_LEVEL.rows);
    for (const swap of swaps) {
      tap(game, centreX(geom, colOf(FREE_LEVEL, swap.a)), centreY(geom, rowOf(FREE_LEVEL, swap.a)));
      tap(game, centreX(geom, colOf(FREE_LEVEL, swap.b)), centreY(geom, rowOf(FREE_LEVEL, swap.b)));
      advance(game, 3);
    }
    expect(game.outcome.value).toBeNull();
    expect(game.score.value).toBeGreaterThan(0);
    expect(game.status.value).toContain(fr.freeMoves);
  });

  it('answers every tap, and hover answers nothing', () => {
    const game = createGame(5, { niveau: '1', vue: '2d' });
    const before = game.status.value;
    game.input({ type: 'pointer', phase: 'move', x: 180, y: 300 });
    advance(game, 0.1);
    expect(game.status.value).toBe(before);
    tap(game, 4, 4);
    advance(game, 0.1);
    expect(game.status.value).toBe(fr.msgTapFruit);
  });

  it('says the manual shuffle is the player’s doing, not a dead board', () => {
    const game = createGame(5, { mode: 'libre', vue: '2d' });
    const rect = buttonRects('libre').shuffle;
    tap(game, rect.x + rect.width / 2, rect.y + rect.height / 2);
    advance(game, 0.05);
    expect(game.status.value).toBe(fr.msgShuffleManual);
    expect(game.status.value).not.toBe(fr.msgShuffle);
  });

  it('announces a created special as born, not as firing', () => {
    // Search through real games: refills depend on the game's own stream.
    let bornGame: GameInstance | null = null;
    outer: for (const levelId of [1, 2, 3, 4, 5, 6]) {
      const level = levelById(levelId);
      const geom = boardGeom(level.cols, level.rows);
      for (const seed of [11, 3, 7, 23]) {
        const probe = createRun(level, createRandom(seed));
        for (const move of possibleMoves(probe)) {
          const game = createGame(seed, { niveau: String(levelId), vue: '2d' });
          tap(game, centreX(geom, colOf(level, move.a)), centreY(geom, rowOf(level, move.a)));
          tap(game, centreX(geom, colOf(level, move.b)), centreY(geom, rowOf(level, move.b)));
          advance(game, 0.05);
          if (game.status.value === fr.msgSpecialBorn) {
            bornGame = game;
            break outer;
          }
        }
      }
    }
    expect(bornGame).not.toBeNull();
    const game = bornGame as GameInstance;
    expect(game.status.value).toBe(fr.msgSpecialBorn);
    expect(game.status.value).not.toBe(fr.msgSpecialLine);
    expect(game.status.value).not.toBe(fr.msgSpecialColumn);
  });

  it('does not pulse the hint under reduced motion', () => {
    const game = createGame(5, { niveau: '1', vue: '2d' });
    const rect = buttonRects('aventure').hint;
    tap(game, rect.x + rect.width / 2, rect.y + rect.height / 2);
    const renderJson = (reducedMotion: boolean) => {
      const r = createRecordingRenderer({ ...meta.view, reducedMotion });
      game.render(r);
      return JSON.stringify(r.calls);
    };
    advance(game, 0.31);
    const stillFirst = renderJson(true);
    const movingFirst = renderJson(false);
    advance(game, 0.47);
    expect(renderJson(true)).toBe(stillFirst);
    expect(renderJson(false)).not.toBe(movingFirst);
  });

  it('shows a hint after a pause, and on the hint button', () => {
    const idle = createGame(5, { niveau: '1', vue: '2d' });
    advance(idle, 8.2);
    expect(idle.status.value).toBe(fr.msgHint);
    const pressed = createGame(5, { niveau: '1', vue: '2d' });
    const rect = buttonRects('aventure').hint;
    tap(pressed, rect.x + rect.width / 2, rect.y + rect.height / 2);
    advance(pressed, 0.1);
    expect(pressed.status.value).toBe(fr.msgHint);
  });
});

describe('frame work', () => {
  // Work is measured, not time: how much drawing a frame produces, and how
  // many fixed steps an animation takes. Neither depends on machine load.
  const callsOf = (game: GameInstance) => {
    const r = createRecordingRenderer(meta.view);
    game.render(r);
    return r.calls.length;
  };
  const shadowsOf = (game: GameInstance, cols: number, rows: number) => {
    const r = createRecordingRenderer(meta.view);
    game.render(r);
    const geom = boardGeom(cols, rows);
    return r.calls.filter((c) => c.method === 'rect' && Math.abs((c.args[5]?.radius ?? 0) - geom.cell * 0.07) < 1e-6).length;
  };

  it('draws the same work on every idle frame, however many updates pass', () => {
    const game = createGame(11, { niveau: '1', vue: '2d' });
    advance(game, 2); // settle idle (the idle hint only appears after 8 s)
    const settled = callsOf(game);
    const level = levelById(1);
    const playable = level.shape.flatMap((row) => [...row]).filter((c) => c !== '.').length;
    expect(shadowsOf(game, level.cols, level.rows)).toBe(playable);
    for (let i = 0; i < 200; i++) {
      game.update(STEP);
      expect(callsOf(game), `idle frame ${i}`).toBe(settled);
    }
  });

  it('bounds the drawing of every frame while swaps animate, and finishes in the planned steps', { timeout: 120_000 }, () => {
    const { swaps } = mirror(5, 11);
    const game = createGame(11, { niveau: '5', vue: '2d' });
    const level = levelById(5);
    const geom = boardGeom(level.cols, level.rows);
    advance(game, 0.1);
    const settled = callsOf(game);
    const budget = settled * 2 + 100;
    expect(budget).toBeGreaterThan(settled);
    // The first swap, mirrored on the rules alone, says how many stages it has.
    const probeRandom = createRandom(11);
    const probe = createRun(level, probeRandom);
    const firstPlan = planSwap(probe, swaps[0], probeRandom, true);
    expect(firstPlan).not.toBeNull();
    const expectedSteps = Math.ceil((0.16 + (firstPlan?.stages.length ?? 1) * (0.2 + 0.26)) / STEP);
    let steps = 0;
    tap(game, centreX(geom, colOf(level, swaps[0].a)), centreY(geom, rowOf(level, swaps[0].a)));
    tap(game, centreX(geom, colOf(level, swaps[0].b)), centreY(geom, rowOf(level, swaps[0].b)));
    for (let i = 0; i < 600 && !game.status.value.includes(fr.movesLeft(level.moves - 1)); i++) {
      game.update(STEP);
      steps++;
      expect(callsOf(game), `step ${i}`).toBeLessThanOrEqual(budget);
    }
    expect(game.status.value).toContain(fr.movesLeft(level.moves - 1));
    // The swap itself takes the planned steps; a born-special notice may
    // keep the status line busy for up to its 1.8 s (108 steps) afterwards.
    expect(steps).toBeGreaterThanOrEqual(expectedSteps - 2);
    expect(steps).toBeLessThanOrEqual(expectedSteps + 110);
    // The remaining mirrored swaps stay inside the same drawing budget.
    for (const swap of swaps.slice(1, 3)) {
      tap(game, centreX(geom, colOf(level, swap.a)), centreY(geom, rowOf(level, swap.a)));
      tap(game, centreX(geom, colOf(level, swap.b)), centreY(geom, rowOf(level, swap.b)));
      for (let i = 0; i < 240; i++) {
        game.update(STEP);
        expect(callsOf(game)).toBeLessThanOrEqual(budget);
        if (game.outcome.value) break;
      }
      advance(game, 1);
      if (game.outcome.value) break;
    }
  });
});

it('is calm for the time limits', () => {
  expect(energyOf(module.meta)).toBe('calm');
});
