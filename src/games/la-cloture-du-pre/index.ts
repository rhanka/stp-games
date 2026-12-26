import { signal } from '@preact/signals';
import type { Action, GameContext, GameInstance, GameModule, Outcome } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import { drawBox } from './box';
import {
  BUTTON_IDS, type ButtonId, edgeAt, edgeRect, inside, layoutOf, nextEdgeCursor, postAt, upright, VIEW, WIDE,
} from './layout';
import {
  computeInsideRegion, computeLoopOrder, createPuzzleStepper, dailySeed, decodeProgress, decodeSave,
  edgeBetweenPosts, type EdgeState, encodeSave, findHint, gridTopo, isSolved, type LevelId, LEVELS,
  type LoopOrder, MAX_HINTS, MAX_UNDO, type ModeId, type Puzzle, type PuzzleStepper, PUZZLES_PER_ROUND,
  recordBest, type SavedEdit, starsForHints, tutorialPuzzle,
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

function pickSheepSpots(size: number, insideArr: Uint8Array, seed: number): SheepSpot[] {
  const cells: number[] = [];
  for (let c = 0; c < size * size; c++) if (insideArr[c] === 1) cells.push(c);
  if (cells.length === 0) return [];
  const chosen: SheepSpot[] = [];
  const used = new Set<number>();
  for (let k = 0; k < 3; k++) {
    let pick = cells[(Math.abs(seed * 7 + k * 5) % cells.length)];
    for (let step = 0; step < cells.length; step++) {
      const cand = cells[(cells.indexOf(pick) + step) % cells.length];
      if (!used.has(cand) || used.size >= cells.length) { pick = cand; break; }
    }
    used.add(pick);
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
  const puzzlesTotal = mode === 'jour' ? 1 : PUZZLES_PER_ROUND;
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
  let insideArr = new Uint8Array(size * size);
  let loopOrder: LoopOrder = EMPTY_ORDER;
  let sheep: SheepSpot[] = [];

  let hintsUsed = loaded ? loaded.saved.hintsUsed : 0;
  let starsSum = loaded ? loaded.saved.starsSum : 0;
  let elapsedMs = loaded ? loaded.saved.elapsedMs : 0;
  let savedSec = Math.floor(elapsedMs / 1000);
  let cursor = -1;
  let btnFocus: ButtonId | null = null;
  let pressed: ButtonId | null = null;
  let hintEdge = -1;
  let hintIsError = false;
  let downEdge = -1;
  let downPost = -1;
  let downX = 0;
  let downY = 0;
  let dragging = false;
  let slidePost = -1;
  let slideTrail: number[] = [];
  let slideEdits: SavedEdit[] = [];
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

  const persist = () => {
    if (teaching || finished || making || !puzzle) return;
    savedSec = Math.floor(elapsedMs / 1000);
    saves.value = encodeSave({ level, mode, seed, puzzleIndex, elapsedMs, hintsUsed, starsSum, edges, history });
  };

  const pushHistory = (edits: SavedEdit[]) => {
    if (edits.length === 0) return;
    history.push(edits);
    if (history.length > MAX_UNDO) history.shift();
  };

  const checkWin = (lastEdge = -1) => {
    if (teaching || puzzleWon || making || !puzzle || !isSolved(puzzle, edges)) return;
    puzzleWon = true;
    winWait = 0;
    waveT = 0;
    hintEdge = -1;
    hintIsError = false;
    cursor = -1;
    btnFocus = null;
    insideArr = computeInsideRegion(size, edges);
    loopOrder = computeLoopOrder(size, edges, lastEdge);
    sheep = pickSheepSpots(size, insideArr, seed + puzzleIndex * 17);
    const earned = starsForHints(hintsUsed);
    starsSum += earned;
    ctx.sound?.('bell', 0.08, 6);
    ctx.sound?.('bell', 0.24, 9);
    if (puzzleIndex + 1 >= puzzlesTotal) {
      saves.value = '';
      const prev = decodeProgress(progress.value)[level];
      const isBest = !prev || starsSum > prev.stars || (starsSum === prev.stars && Math.round(elapsedMs) < prev.ms);
      progress.value = recordBest(progress.value, level, starsSum, elapsedMs);
      status.value = texts.won(puzzlesTotal, starsSum, elapsedMs, isBest);
    } else {
      status.value = texts.puzzleWon(puzzleIndex + 1, puzzlesTotal, earned);
      nextStepper = createPuzzleStepper(level, seed, puzzleIndex + 1);
    }
  };

  const cancelPointer = () => {
    if (dragging && slideEdits.length > 0) {
      pushHistory(slideEdits);
      slideEdits = [];
      persist();
    }
    dragging = false;
    downEdge = -1;
    downPost = -1;
    slidePost = -1;
    slideTrail = [];
    pressed = null;
  };

  const toggleEdge = (edge: number, crossOnly = false) => {
    if (making || puzzleWon || !puzzle) return;
    const prev = edges[edge];
    const next: EdgeState = crossOnly ? (prev === 2 ? 0 : 2) : prev === 0 ? 1 : prev === 1 ? 2 : 0;
    edges[edge] = next;
    hintEdge = -1;
    hintIsError = false;
    if (next === 1) {
      edgeDrop[edge] = 0;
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
    hintEdge = -1;
    hintIsError = false;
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
    pushHistory(edits);
    hintEdge = -1;
    hintIsError = false;
    status.value = texts.restarted;
    ctx.sound?.('flip', 0, 0);
    persist();
  };

  const runHint = () => {
    if (making || puzzleWon || !puzzle) return;
    if (!teaching && hintsUsed >= MAX_HINTS) {
      status.value = texts.noHint;
      ctx.sound?.('warn');
      return;
    }
    const h = findHint(puzzle, edges);
    hintEdge = h.edge;
    hintIsError = h.isError;
    if (!teaching) hintsUsed++;
    if (!h.isError) {
      const next: EdgeState = h.value === 1 ? 1 : 2;
      if (edges[h.edge] !== next) {
        pushHistory([{ edge: h.edge, prev: edges[h.edge] }]);
        edges[h.edge] = next;
        if (next === 1) edgeDrop[h.edge] = 0;
      }
    }
    status.value = texts.reason(h.reason, h.clue);
    ctx.sound?.(h.isError ? 'error' : 'glass', 0, h.isError ? 1 : 5);
    ctx.did?.('hint');
    persist();
    checkWin(h.edge);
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
    insideArr.fill(0);
    loopOrder = EMPTY_ORDER;
    sheep = [];
    puzzleWon = false;
    winWait = 0;
    waveT = 0;
    hintEdge = -1;
    hintIsError = false;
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
    ds.elapsedMs = elapsedMs;
    ds.cursor = cursor;
    ds.btnFocus = btnFocus;
    ds.pressed = pressed;
    ds.hintEdge = hintEdge;
    ds.hintIsError = hintIsError;
    ds.canUndo = history.length > 0;
    ds.won = puzzleWon;
    ds.winT = Math.min(1, winWait / WIN_CELEBRATION_SEC);
    ds.waveT = waveT;
    ds.time = time;
    ds.making = making;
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
        btnFocus = null;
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
        if (pressed || (downEdge < 0 && downPost < 0)) return;
        const u = layout.board.width / size;
        if (!dragging && Math.hypot(x - downX, y - downY) >= u * 0.24) {
          const anchor = downPost >= 0 ? downPost : postAt(layout.board, size, downX, downY, 0.55);
          if (anchor >= 0) {
            dragging = true;
            slidePost = anchor;
            slideTrail = [anchor];
            slideEdits = [];
          }
        }
        if (!dragging || slidePost < 0) return;
        const p = postAt(layout.board, size, x, y, 0.42);
        if (p < 0 || p === slidePost) return;
        const e = edgeBetweenPosts(size, slidePost, p);
        if (e < 0) return;
        if (slideTrail.length >= 2 && p === slideTrail[slideTrail.length - 2]) {
          slideTrail.pop();
          const last = slideEdits.pop();
          if (last) edges[last.edge] = last.prev;
          slidePost = p;
          ctx.sound?.('flip', 0, 1);
          return;
        }
        if (edges[e] !== 1) {
          slideEdits.push({ edge: e, prev: edges[e] });
          edges[e] = 1;
          edgeDrop[e] = 0;
          hintEdge = -1;
          hintIsError = false;
          ctx.sound?.('wood', 0, 3);
        }
        slideTrail.push(p);
        slidePost = p;
        status.value = texts.slid;
      } else if (phase === 'cancel') {
        cancelPointer();
      } else {
        if (pressed) {
          if (BUTTON_IDS.find((k) => inside(layout.buttons[k], x, y)) === pressed) pressBtn(pressed);
          pressed = null;
        } else if (dragging) {
          if (slideEdits.length > 0) {
            pushHistory(slideEdits);
            slideEdits = [];
            ctx.did?.('fence');
            persist();
            checkWin();
          }
        } else if (downEdge >= 0 && edgeAt(layout.board, size, x, y) === downEdge) {
          toggleEdge(downEdge, false);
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
      for (let e = 0; e < edgeDrop.length; e++) {
        if (edgeDrop[e] < 1) edgeDrop[e] = Math.min(1, edgeDrop[e] + dt / 0.34);
      }
      if (making && stepper) {
        const ready = runSlice(stepper, 7);
        if (ready) {
          puzzle = ready;
          stepper = null;
          making = false;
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
          if (saves.value && Math.floor(elapsedMs / 1000) !== savedSec) persist();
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
          const isBest = !prev || starsSum > prev.stars || (starsSum === prev.stars && Math.round(elapsedMs) < prev.ms);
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
    render3d: solid ? (r3) => { sync(); drawMeadow3D(r3, camera, ds); } : undefined,
    render(r) { sync(); if (!solid) drawMeadow2D(r, layout, ds); drawOverlay(r, layout, ds, solid); },
    dispose() { if (!puzzleWon && saves.value) persist(); cancelPointer(); },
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
      { ...tut[0], start: { prepared: 'tut' }, target: edgeRect(upright.board, 5, 0), action: 'fence' },
      { ...tut[1], start: { prepared: 'tut-cross' }, target: edgeRect(upright.board, 5, 0), action: 'cross' },
      { ...tut[2], start: { prepared: 'tut-undo' }, target: upright.buttons.undo, action: 'undo' },
      { ...tut[3], start: { prepared: 'tut' }, target: upright.buttons.hint, action: 'hint' },
    ],
  },
};

export default game;
