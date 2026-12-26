import { signal } from '@preact/signals';
import type { Action, GameContext, GameInstance, GameModule, Outcome, Rect } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import { drawBox } from './box';
import {
  BUTTON_IDS, type ButtonId, edgeAt, edgeRect, inside, layoutOf, nextEdgeCursor, postAt, upright, VIEW, WIDE,
} from './layout';
import {
  computeInsideRegion, computeLoopOrder, createPuzzleStepper, dailySeed, decodeProgress, decodeSave,
  edgeBetweenPosts, type EdgeState, encodeSave, findHint, gridTopo, isSolved, type LevelId, LEVELS,
  type LoopOrder, MAX_HINTS, type ModeId, postPathBetween, type Puzzle, type PuzzleStepper, PUZZLES_PER_ROUND,
  recordBest, type SavedEdit, starsForHints, trimHistory, tutorialPuzzle,
} from './rules';
import { texts } from './texts';
import { drawMeadow2D, drawOverlay, type DrawState, type SheepSpot } from './view2d';
import { drawMeadow3D, meadowCamera } from './view3d';

const id = 'la-cloture-du-pre';
const DIRS: Readonly<Record<Exclude<Action, 'primary' | 'secondary'>, readonly [number, number]>> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};
const WIN_CELEBRATION_SEC = 2.0;
const EMPTY_ORDER: LoopOrder = { edges: [], posts: [] };
const TUT_EDGE = edgeRect(upright.board, 5, 0);
const TUT_UNDO = upright.buttons.undo;
const TUT_HINT = upright.buttons.hint;

function clampRect(r: Rect, w: number, h: number): Rect {
  const x = Math.max(0, r.x);
  const y = Math.max(0, r.y);
  return { x, y, width: Math.min(w, r.x + r.width) - x, height: Math.min(h, r.y + r.height) - y };
}

function pickSheepSpots(size: number, insideArr: Uint8Array, clues: readonly number[], seed: number): SheepSpot[] {
  const cells: number[] = [];
  for (let c = 0; c < size * size; c++) {
    if (insideArr[c] === 1 && clues[c] < 0) cells.push(c);
  }
  if (cells.length === 0) return [];
  const target = Math.min(3, cells.length);
  const chosenCells: number[] = [];
  const chosen: SheepSpot[] = [];
  for (let k = 0; k < target; k++) {
    let pick = cells[Math.abs(seed * 7 + k * 5) % cells.length];
    let bestScore = -1;
    for (let i = 0; i < cells.length; i++) {
      const cand = cells[i];
      if (chosenCells.includes(cand)) continue;
      if (chosenCells.length === 0) {
        if (cand === pick) { bestScore = 1; break; }
        continue;
      }
      const cr = (cand / size) | 0;
      const cc = cand % size;
      let minDist = Infinity;
      for (let j = 0; j < chosenCells.length; j++) {
        const pr = (chosenCells[j] / size) | 0;
        const pc = chosenCells[j] % size;
        const d = Math.abs(cr - pr) + Math.abs(cc - pc);
        if (d < minDist) minDist = d;
      }
      if (minDist > bestScore) { bestScore = minDist; pick = cand; }
    }
    chosenCells.push(pick);
    chosen.push({
      r: (pick / size) | 0,
      c: pick % size,
      phase: k * 2.1,
      facing: k % 2 === 0 ? 1 : -1,
    });
  }
  return chosen;
}

function create(ctx: GameContext): GameInstance {
  const solid = ctx.options.vue !== '2d';
  const teaching = !!ctx.did;
  const optLevel: LevelId = Object.hasOwn(LEVELS, ctx.options.niveau) ? (ctx.options.niveau as LevelId) : 'facile';
  const optMode: ModeId = ctx.options.partie === 'jour' ? 'jour' : 'libre';
  const loaded = !teaching ? decodeSave(ctx.prepared) : null;
  const level: LevelId = loaded ? loaded.saved.level : optLevel;
  const mode: ModeId = loaded ? loaded.saved.mode : optMode;
  const size = LEVELS[level].size;
  const puzzlesTotal = PUZZLES_PER_ROUND;
  const seed = loaded
    ? loaded.saved.seed
    : mode === 'jour'
      ? dailySeed(new Date())
      : Math.floor(ctx.random() * 0x7ffffffe) + 1;

  let puzzleIndex = loaded ? loaded.saved.puzzleIndex : 0;
  let puzzle: Puzzle | null = teaching ? tutorialPuzzle(0) : (loaded ? loaded.puzzle : null);
  let stepper: PuzzleStepper | null = !teaching && !loaded ? createPuzzleStepper(level, seed, puzzleIndex) : null;
  let nextStepper: PuzzleStepper | null = null;
  let making = stepper !== null;

  const numEdges = gridTopo(size).numEdges;
  let edges: EdgeState[] = loaded ? loaded.saved.edges.slice() : new Array<EdgeState>(numEdges).fill(0);
  const history: SavedEdit[][] = loaded ? loaded.saved.history.map((g) => g.slice()) : [];
  const edgeDrop = new Float32Array(numEdges).fill(1);
  let insideArr: Uint8Array = new Uint8Array(size * size);
  let loopOrder: LoopOrder = EMPTY_ORDER;
  let sheep: SheepSpot[] = [];

  let hintsUsed = loaded ? loaded.saved.hintsUsed : 0;
  let starsSum = loaded ? loaded.saved.starsSum : 0;
  let elapsedMs = loaded ? loaded.saved.elapsedMs : 0;
  let savedSec = Math.floor(elapsedMs / 1000);
  let cursor = -1;
  let usedKeys = false;
  let btnFocus: ButtonId | null = null;
  let pressed: ButtonId | null = null;
  let hintEdge = -1;
  let hintIsError = false;
  const shownErrors = new Map<number, EdgeState>();
  let downEdge = -1;
  let downPost = -1;
  let downX = 0;
  let downY = 0;
  let dragging = false;
  let slidePost = -1;
  let slideTrail: number[] = [];
  /** True once the finger has passed from a post to another: before, it is still a tap that moved a little. */
  let slid = false;
  let slideEdits: SavedEdit[] = [];
  let slideHintEdge = -1;
  let slideHintIsError = false;
  let slideStatus = '';
  let dsDirty = true;
  let dropping = false;
  let puzzleWon = false;
  let winWait = 0;
  let waveT = 0;
  let time = 0;
  let finished = false;
  let layout = upright;
  let camera = meadowCamera(layout, size);

  if (teaching && ctx.prepared === 'tut-cross') {
    edges[0] = 1;
    history.push([{ edge: 0, prev: 0 }]);
    cursor = 0;
  } else if (teaching && ctx.prepared === 'tut-undo') {
    edges[0] = 1;
    history.push([{ edge: 0, prev: 0 }]);
  }
  if (loaded?.saved.shownErrors && puzzle) {
    for (const e of loaded.saved.shownErrors) {
      const st = edges[e];
      if (st !== 0 && st !== puzzle.solution[e]) shownErrors.set(e, st);
    }
  }

  const status = signal(loaded ? texts.resumed : making ? texts.preparing : texts.start);
  const score = signal<number | null>(null);
  const outcome = signal<Outcome | null>(null);
  const saves = signal('');
  const progress = signal(ctx.progress ?? '');

  // Run one initial small slice (<= 6 ms) so easy puzzles open ready on frame 0 without blocking.
  const runSlice = (active: PuzzleStepper, budgetMs: number): Puzzle | null => {
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    let out: Puzzle | null = null;
    while (!active.done) {
      out = active.step();
      if (out) break;
      if (typeof performance !== 'undefined' && performance.now() - t0 >= budgetMs) break;
    }
    return out;
  };
  if (stepper) {
    const ready = runSlice(stepper, 6);
    if (ready) {
      puzzle = ready;
      stepper = null;
      making = false;
      status.value = texts.start;
    }
  }

  const pruneShownErrors = () => {
    for (const [e, st] of shownErrors) {
      if (edges[e] !== st) shownErrors.delete(e);
    }
  };

  const persist = () => {
    if (teaching || finished || making || dragging || !puzzle) return;
    savedSec = Math.floor(elapsedMs / 1000);
    saves.value = encodeSave({
      level, mode, seed, puzzleIndex, elapsedMs, hintsUsed, starsSum, edges, history,
      shownErrors: Array.from(shownErrors.keys()),
    });
  };

  const pushHistory = (edits: SavedEdit[]) => {
    if (edits.length === 0) return;
    history.push(edits);
    trimHistory(history);
  };

  const checkWin = (lastEdge = -1) => {
    if (teaching || puzzleWon || making || !puzzle || !isSolved(puzzle, edges)) return;
    puzzleWon = true;
    winWait = 0;
    waveT = 0;
    hintEdge = -1;
    hintIsError = false;
    cursor = -1;
    usedKeys = false;
    btnFocus = null;
    dsDirty = true;
    insideArr = computeInsideRegion(size, edges);
    loopOrder = computeLoopOrder(size, edges, lastEdge);
    sheep = pickSheepSpots(size, insideArr, puzzle.clues, seed + puzzleIndex * 17);
    const earned = starsForHints(hintsUsed);
    starsSum += earned;
    ctx.sound?.('bell', 0.08, 6);
    ctx.sound?.('bell', 0.24, 9);
    if (puzzleIndex + 1 >= puzzlesTotal) {
      saves.value = '';
      const prev = decodeProgress(progress.value)[level];
      const ms = Math.max(1000, Math.round(elapsedMs));
      const isBest = !prev || starsSum > prev.stars || (starsSum === prev.stars && ms < prev.ms);
      progress.value = recordBest(progress.value, level, starsSum, elapsedMs);
      status.value = texts.won(puzzlesTotal, starsSum, elapsedMs, isBest);
    } else {
      status.value = texts.puzzleWon(puzzleIndex + 1, puzzlesTotal, earned);
      nextStepper = createPuzzleStepper(level, seed, puzzleIndex + 1);
    }
  };

  const cancelPointer = () => {
    if (dragging) {
      for (let i = slideEdits.length - 1; i >= 0; i--) {
        edges[slideEdits[i].edge] = slideEdits[i].prev;
      }
      hintEdge = slideHintEdge;
      hintIsError = slideHintIsError;
      status.value = slideStatus;
    }
    dragging = false;
    downEdge = -1;
    downPost = -1;
    slidePost = -1;
    slideTrail = [];
    slideEdits = [];
    pressed = null;
    dsDirty = true;
  };

  const toggleEdge = (edge: number, crossOnly = false) => {
    if (making || puzzleWon || !puzzle) return;
    const prev = edges[edge];
    const next: EdgeState = crossOnly ? (prev === 2 ? 0 : 2) : prev === 0 ? 1 : prev === 1 ? 2 : 0;
    edges[edge] = next;
    pruneShownErrors();
    hintEdge = -1;
    hintIsError = false;
    dsDirty = true;
    if (next === 1) {
      edgeDrop[edge] = 0;
      dropping = true;
      ctx.sound?.('wood', 0, 3);
      status.value = texts.placed;
      ctx.did?.('fence');
    } else if (next === 2) {
      ctx.sound?.('tap', 0, 2);
      status.value = texts.crossed;
      ctx.did?.('cross');
    } else {
      ctx.sound?.('flip', 0, 1);
      status.value = texts.cleared;
    }
    pushHistory([{ edge, prev }]);
    persist();
    checkWin(edge);
  };

  const undo = () => {
    if (making || puzzleWon) return;
    const group = history.pop();
    if (!group) { status.value = texts.nothingUndo; return; }
    for (let i = group.length - 1; i >= 0; i--) {
      edges[group[i].edge] = group[i].prev;
    }
    pruneShownErrors();
    hintEdge = -1;
    hintIsError = false;
    dsDirty = true;
    status.value = texts.undone;
    ctx.sound?.('flip', 0, 2);
    ctx.did?.('undo');
    persist();
  };

  const restartPuzzle = () => {
    if (making || puzzleWon) return;
    const edits: SavedEdit[] = [];
    for (let e = 0; e < edges.length; e++) {
      if (edges[e] !== 0) { edits.push({ edge: e, prev: edges[e] }); edges[e] = 0; }
    }
    if (edits.length === 0) return;
    pruneShownErrors();
    pushHistory(edits);
    hintEdge = -1;
    hintIsError = false;
    dsDirty = true;
    status.value = texts.restarted;
    ctx.sound?.('flip', 0, 0);
    persist();
  };

  const runHint = () => {
    if (making || puzzleWon || !puzzle) return;
    pruneShownErrors();
    let h = findHint(puzzle, edges);
    let sameError = h.isError && shownErrors.get(h.edge) === edges[h.edge];
    if (!teaching && !sameError && hintsUsed >= MAX_HINTS) {
      const paid = shownErrors.entries().next();
      if (!paid.done) {
        const [e, st] = paid.value;
        h = { edge: e, value: st === 1 ? 0 : 1, isError: true, reason: st === 1 ? 'error-fence' : 'error-cross' };
        sameError = true;
      } else {
        status.value = texts.noHint;
        ctx.sound?.('warn');
        return;
      }
    }
    hintEdge = h.edge;
    hintIsError = h.isError;
    dsDirty = true;
    if (!teaching && !sameError) hintsUsed++;
    if (h.isError) {
      shownErrors.set(h.edge, edges[h.edge]);
    } else {
      const next: EdgeState = h.value === 1 ? 1 : 2;
      if (edges[h.edge] !== next) {
        pushHistory([{ edge: h.edge, prev: edges[h.edge] }]);
        edges[h.edge] = next;
        pruneShownErrors();
        if (next === 1) {
          edgeDrop[h.edge] = 0;
          dropping = true;
        }
      }
    }
    status.value = texts.reason(h.reason, h.clue);
    ctx.sound?.(h.isError ? 'error' : 'glass', 0, h.isError ? 1 : 5);
    ctx.did?.('hint');
    if (!sameError) {
      persist();
      checkWin(h.edge);
    }
  };

  const pressBtn = (b: ButtonId) => {
    if (b === 'undo') undo();
    else if (b === 'hint') runHint();
    else restartPuzzle();
  };

  const advancePuzzle = () => {
    puzzleIndex++;
    hintsUsed = 0;
    history.length = 0;
    edges = new Array<EdgeState>(numEdges).fill(0);
    edgeDrop.fill(1);
    dropping = false;
    insideArr.fill(0);
    loopOrder = EMPTY_ORDER;
    sheep = [];
    puzzleWon = false;
    winWait = 0;
    waveT = 0;
    hintEdge = -1;
    hintIsError = false;
    shownErrors.clear();
    dsDirty = true;
    if (nextStepper?.done && nextStepper.result) {
      puzzle = nextStepper.result;
      nextStepper = null;
      making = false;
      status.value = texts.start;
      persist();
    } else {
      stepper = nextStepper ?? createPuzzleStepper(level, seed, puzzleIndex);
      nextStepper = null;
      puzzle = null;
      making = true;
      status.value = texts.preparing;
    }
  };

  const onAction = (action: Action) => {
    cancelPointer();
    if (making || puzzleWon || finished || outcome.value) return;
    usedKeys = true;
    dsDirty = true;
    if (action === 'secondary') {
      if (btnFocus === null && cursor >= 0) toggleEdge(cursor, true);
      else undo();
      return;
    }
    if (action === 'primary') {
      if (btnFocus) { pressBtn(btnFocus); return; }
      if (cursor < 0) { cursor = 0; return; }
      toggleEdge(cursor, false);
      return;
    }
    if (btnFocus) {
      const idx = BUTTON_IDS.indexOf(btnFocus);
      if (layout.wide) {
        if (action === 'up') btnFocus = BUTTON_IDS[(idx + 2) % 3];
        else if (action === 'down') btnFocus = BUTTON_IDS[(idx + 1) % 3];
        else if (action === 'right') { btnFocus = null; if (cursor < 0) cursor = 0; }
      } else {
        if (action === 'left') btnFocus = BUTTON_IDS[(idx + 2) % 3];
        else if (action === 'right') btnFocus = BUTTON_IDS[(idx + 1) % 3];
        else if (action === 'up') { btnFocus = null; if (cursor < 0) cursor = 0; }
      }
      return;
    }
    if (cursor < 0) { cursor = 0; return; }
    const [dx, dy] = DIRS[action];
    const next = nextEdgeCursor(size, cursor, dx, dy);
    if (next >= 0) cursor = next;
    else if (!layout.wide && action === 'down') btnFocus = BUTTON_IDS[1];
    else if (layout.wide && action === 'left') btnFocus = BUTTON_IDS[1];
  };

  const ds: DrawState = {
    puzzle,
    size,
    edges,
    edgeDrop,
    inside: insideArr,
    loopOrder,
    sheep,
    puzzleIndex,
    puzzlesTotal,
    hintsLeft: Math.max(0, MAX_HINTS - hintsUsed),
    starsSum,
    elapsedMs,
    cursor,
    btnFocus,
    pressed,
    hintEdge,
    hintIsError,
    canUndo: history.length > 0,
    won: false,
    winT: 0,
    waveT: 0,
    time: 0,
    making,
  };

  const sync = () => {
    if (dsDirty) {
      dsDirty = false;
      ds.puzzle = puzzle;
      ds.size = size;
      ds.edges = edges;
      ds.inside = insideArr;
      ds.loopOrder = loopOrder;
      ds.sheep = sheep;
      ds.puzzleIndex = puzzleIndex;
      ds.puzzlesTotal = puzzlesTotal;
      ds.hintsLeft = Math.max(0, MAX_HINTS - hintsUsed);
      ds.starsSum = starsSum;
      ds.cursor = usedKeys ? cursor : -1;
      ds.btnFocus = btnFocus;
      ds.pressed = pressed;
      ds.hintEdge = hintEdge;
      ds.hintIsError = hintIsError;
      ds.canUndo = history.length > 0;
      ds.won = puzzleWon;
      ds.making = making;
    }
    ds.elapsedMs = elapsedMs;
    ds.winT = puzzleWon ? Math.min(1, winWait / WIN_CELEBRATION_SEC) : 0;
    ds.waveT = waveT;
    ds.time = time;
  };

  const slideMove = (x: number, y: number) => {
    if (pressed || (downEdge < 0 && downPost < 0)) return;
    const u = layout.board.width / size;
    if (!dragging && Math.hypot(x - downX, y - downY) >= u * 0.24) {
      const anchor = downPost >= 0 ? downPost : postAt(layout.board, size, downX, downY, 0.55);
      if (anchor >= 0) {
        dragging = true;
        slidePost = anchor;
        slideTrail = [anchor];
        slid = false;
        slideEdits = [];
        slideHintEdge = hintEdge;
        slideHintIsError = hintIsError;
        slideStatus = status.value;
      }
    }
    if (!dragging || slidePost < 0) return;
    const p = postAt(layout.board, size, x, y, 0.42);
    if (p < 0 || p === slidePost) return;
    const path = postPathBetween(size, slidePost, p);
    let played = false;
    let backtracked = false;
    for (let i = 0; i < path.length; i++) {
      const nextP = path[i];
      if (slideTrail.length >= 2 && nextP === slideTrail[slideTrail.length - 2]) {
        slideTrail.pop();
        const last = slideEdits.pop();
        if (last) edges[last.edge] = last.prev;
        slidePost = nextP;
        backtracked = true;
        continue;
      }
      const e = edgeBetweenPosts(size, slidePost, nextP);
      if (e < 0) break;
      const prev = edges[e];
      slideEdits.push({ edge: e, prev });
      if (prev !== 1) {
        edges[e] = 1;
        edgeDrop[e] = 0;
        dropping = true;
        hintEdge = -1;
        hintIsError = false;
        played = true;
      }
      slideTrail.push(nextP);
      slid = true;
      slidePost = nextP;
    }
    if (played) {
      dsDirty = true;
      status.value = texts.slid;
      ctx.sound?.('wood', 0, 3);
    } else if (backtracked) {
      if (!slideEdits.some((ed) => ed.prev !== 1)) {
        hintEdge = slideHintEdge;
        hintIsError = slideHintIsError;
        status.value = slideStatus;
      }
      dsDirty = true;
      ctx.sound?.('flip', 0, 1);
    }
  };

  if (loaded) { persist(); checkWin(); }

  return {
    status,
    score,
    outcome,
    saves,
    progress,
    input(ev) {
      if (puzzleWon || finished || outcome.value || ev.type === 'swipe') return;
      if (ev.type === 'action') {
        if (ev.phase === 'down') onAction(ev.action);
        return;
      }
      if (making) return;
      const { phase, x, y } = ev;
      if (phase === 'down') {
        cursor = -1;
        usedKeys = false;
        btnFocus = null;
        dsDirty = true;
        const btn = BUTTON_IDS.find((k) => inside(layout.buttons[k], x, y));
        if (btn) { pressed = btn; return; }
        downX = x;
        downY = y;
        downEdge = edgeAt(layout.board, size, x, y);
        downPost = postAt(layout.board, size, x, y, 0.36);
        dragging = false;
        slidePost = -1;
        slideTrail = [];
        slideEdits = [];
      } else if (phase === 'move') {
        slideMove(x, y);
      } else if (phase === 'cancel') {
        cancelPointer();
      } else {
        if (pressed) {
          if (BUTTON_IDS.find((k) => inside(layout.buttons[k], x, y)) === pressed) pressBtn(pressed);
          pressed = null;
          dsDirty = true;
        } else {
          const upEdge = edgeAt(layout.board, size, x, y);
          const upPost = postAt(layout.board, size, x, y, 0.36);
          if (
            dragging ||
            (upEdge >= 0 && upEdge !== downEdge) ||
            (downPost >= 0 && upPost >= 0 && upPost !== downPost)
          ) {
            slideMove(x, y);
          }
          if (dragging && (slid || upEdge !== downEdge)) {
            const changed = slideEdits.filter((ed) => ed.prev !== 1);
            dragging = false;
            downEdge = -1;
            downPost = -1;
            slidePost = -1;
            slideTrail = [];
            slideEdits = [];
            if (changed.length > 0) {
              pruneShownErrors();
              pushHistory(changed);
              status.value = texts.slid;
              ctx.did?.('fence');
              persist();
              checkWin(changed[changed.length - 1].edge);
            } else {
              hintEdge = slideHintEdge;
              hintIsError = slideHintIsError;
              status.value = slideStatus;
              dsDirty = true;
            }
          } else if (downEdge >= 0 && upEdge === downEdge) {
            dragging = false;
            toggleEdge(downEdge, false);
          }
        }
        dragging = false;
        downEdge = -1;
        downPost = -1;
        slidePost = -1;
        slideTrail = [];
        slideEdits = [];
      }
    },
    update(dt) {
      time += dt;
      if (dropping) {
        let any = false;
        for (let e = 0; e < edgeDrop.length; e++) {
          if (edgeDrop[e] < 1) {
            edgeDrop[e] = Math.min(1, edgeDrop[e] + dt / 0.34);
            if (edgeDrop[e] < 1) any = true;
          }
        }
        dropping = any;
      }
      if (making && stepper) {
        const ready = runSlice(stepper, 7);
        if (ready) {
          puzzle = ready;
          stepper = null;
          making = false;
          dsDirty = true;
          status.value = texts.start;
          persist();
        }
        return;
      }
      if (nextStepper && !nextStepper.done) runSlice(nextStepper, 6);
      if (finished || outcome.value) return;
      if (!puzzleWon) {
        if (!teaching) {
          elapsedMs += dt * 1000;
          if (!dragging && saves.value && Math.floor(elapsedMs / 1000) !== savedSec) persist();
        }
        return;
      }
      waveT = Math.min(1, waveT + dt / 1.1);
      winWait += dt;
      if (winWait >= WIN_CELEBRATION_SEC) {
        if (puzzleIndex + 1 < puzzlesTotal) advancePuzzle();
        else {
          finished = true;
          const prev = decodeProgress(ctx.progress)[level];
          const ms = Math.max(1000, Math.round(elapsedMs));
          const isBest = !prev || starsSum > prev.stars || (starsSum === prev.stars && ms < prev.ms);
          outcome.value = { result: 'won', message: texts.won(puzzlesTotal, starsSum, elapsedMs, isBest) };
        }
      }
    },
    fit(shape) {
      layout = layoutOf(shape);
      camera = meadowCamera(layout, size);
    },
    field: () => [
      layout.board.x, layout.board.y,
      layout.board.x + layout.board.width, layout.board.y,
      layout.board.x + layout.board.width, layout.board.y + layout.board.height,
      layout.board.x, layout.board.y + layout.board.height,
    ],
    target3d(target) {
      if (target.x === TUT_EDGE.x && target.y === TUT_EDGE.y) {
        return clampRect(edgeRect(layout.board, size, 0), layout.width, layout.height);
      }
      if (target.x === TUT_UNDO.x && target.y === TUT_UNDO.y) return layout.buttons.undo;
      if (target.x === TUT_HINT.x && target.y === TUT_HINT.y) return layout.buttons.hint;
      return null;
    },
    render3d: solid ? (r3) => { sync(); drawMeadow3D(r3, camera, ds, layout); } : undefined,
    render(r) { sync(); if (!solid) drawMeadow2D(r, layout, ds); drawOverlay(r, layout, ds, solid); },
    dispose() { cancelPointer(); if (!puzzleWon && saves.value) persist(); },
  };
}

const tut = texts.tutorial;
const game: GameModule = {
  scene: SceneRenderer,
  create,
  kept: (p) => texts.kept(decodeProgress(p)),
  cover: { box: drawBox, area: { x: 0, y: 112, size: 360 }, play: ({ wait }) => wait(0.1) },
  meta: {
    id,
    title: texts.title,
    summary: texts.summary,
    learning: texts.learning,
    rules: texts.rules,
    players: 1,
    hands: 'one',
    educational: true,
    categories: ['grilles'],
    energy: 'calm',
    view: VIEW,
    wide: WIDE,
    around: true,
    options: [
      {
        id: 'niveau',
        label: texts.level.label,
        choices: [
          { value: 'facile', label: texts.level.facile },
          { value: 'moyen', label: texts.level.moyen },
          { value: 'difficile', label: texts.level.difficile },
        ],
        default: 'facile',
      },
      {
        id: 'partie',
        label: texts.mode.label,
        choices: [
          { value: 'libre', label: texts.mode.libre },
          { value: 'jour', label: texts.mode.jour },
        ],
        default: 'libre',
      },
      {
        id: 'vue',
        label: texts.view,
        choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }],
        default: '3d',
      },
    ],
    tutorial: [
      { ...tut[0], start: { prepared: 'tut' }, target: TUT_EDGE, action: 'fence' },
      { ...tut[1], start: { prepared: 'tut-cross' }, target: TUT_EDGE, action: 'cross' },
      { ...tut[2], start: { prepared: 'tut-undo' }, target: TUT_UNDO, action: 'undo' },
      { ...tut[3], start: { prepared: 'tut' }, target: TUT_HINT, action: 'hint' },
    ],
  },
};

export default game;
