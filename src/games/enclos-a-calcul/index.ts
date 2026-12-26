import { signal } from '@preact/signals';
import type { Action, GameContext, GameInstance, GameModule, Outcome, Rect } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import { drawBox } from './box';
import { cellAt, cellRect, inside, layoutOf, TOOL_IDS, type ToolId, upright, VIEW, WIDE } from './layout';
import {
  createPuzzleStepper, dailySeed, decodeProgress, decodeSave, encodeSave, findFault, findHint,
  isPenSatisfied, isSolved, type LevelId, LEVELS, MAX_HINTS, type ModeId, OP_SYMBOL, type Puzzle,
  puzzlesPerRound, type PuzzleStepper, recordBest, type SavedEdit, starsForHints, trimHistory,
  tutorialPuzzle,
} from './rules';
import { texts } from './texts';
import { drawGarden2D, drawOverlay, type DrawState } from './view2d';
import { drawSlate3D, slateCamera } from './view3d';

const id = 'enclos-a-calcul';
const WIN_CELEBRATION_SEC = 1.9;
const TUT_CELL = cellRect(upright.board, 4, 0);
const TUT_DIGIT = upright.digits(4)[0];
const TUT_NOTES = upright.tools.notes;
const TUT_HINT = upright.tools.hint;

function create(ctx: GameContext): GameInstance {
  const solid = ctx.options.vue !== '2d';
  const teaching = !!ctx.did;
  const optLevel: LevelId = Object.hasOwn(LEVELS, ctx.options.niveau) ? (ctx.options.niveau as LevelId) : 'facile';
  const optMode: ModeId = ctx.options.partie === 'jour' ? 'jour' : 'libre';
  const loaded = !teaching ? decodeSave(ctx.prepared) : null;
  const level: LevelId = loaded ? loaded.saved.level : optLevel;
  const mode: ModeId = loaded ? loaded.saved.mode : optMode;
  const size = LEVELS[level].size;
  const totalPuzzles = puzzlesPerRound(level);
  const seed = loaded
    ? loaded.saved.seed
    : mode === 'jour'
      ? dailySeed(new Date())
      : Math.floor(ctx.random() * 0x7ffffffe) + 1;

  let puzzleIndex = loaded ? loaded.saved.puzzleIndex : 0;
  let puzzle: Puzzle | null = teaching ? tutorialPuzzle() : (loaded ? loaded.puzzle : null);
  let stepper: PuzzleStepper | null = !teaching && !loaded ? createPuzzleStepper(level, seed, puzzleIndex) : null;
  let nextStepper: PuzzleStepper | null = null;
  let making = stepper !== null;

  const totalCells = size * size;
  let values: number[] = loaded ? loaded.saved.values.slice() : new Array<number>(totalCells).fill(0);
  let notes: number[] = loaded ? loaded.saved.notes.slice() : new Array<number>(totalCells).fill(0);
  const history: SavedEdit[][] = loaded ? loaded.saved.history.map((g) => g.slice()) : [];
  const shownKeys = new Set<string>(loaded ? loaded.saved.shownKeys : []);
  const penPulse = new Float32Array(36);
  const penWasDone = new Uint8Array(36);

  let hintsUsed = loaded ? loaded.saved.hintsUsed : 0;
  let starsSum = loaded ? loaded.saved.starsSum : 0;
  let elapsedMs = loaded ? loaded.saved.elapsedMs : 0;
  let savedSec = Math.floor(elapsedMs / 1000);
  let selected = ctx.prepared === 'tut-pick' ? 0 : -1;
  let pencil = loaded ? loaded.saved.pencil : false;
  let activeDigit = 1;
  let cursorZone: 'board' | 'digit' | 'tool' = 'board';
  let cursorIdx = 0;
  let usedKeys = false;
  let downKind: 'cell' | 'digit' | 'tool' | null = null;
  let downIdx = -1;
  let puzzleWon = false;
  let winWait = 0;
  let waveT = 0;
  let finished = false;
  let dsDirty = true;
  let layout = upright;
  let camera = slateCamera(layout, size);

  const status = signal(loaded ? texts.resumed : making ? texts.preparing : texts.start);
  const score = signal<number | null>(null);
  const outcome = signal<Outcome | null>(null);
  const saves = signal('');
  const progress = signal(ctx.progress ?? '');

  // Run one initial small slice (<= 3.5 ms) so easy grids open ready without blocking.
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
    const ready = runSlice(stepper, 3.5);
    if (ready) {
      puzzle = ready;
      stepper = null;
      making = false;
      status.value = texts.start;
    }
  }

  let fault = puzzle ? findFault(puzzle, values, notes) : null;
  let hint: ReturnType<typeof findHint> | null = null;

  const syncPenFlags = (announce: boolean) => {
    if (!puzzle) return;
    let newlyDone = false;
    for (let pid = 0; pid < puzzle.pens.length; pid++) {
      const done = isPenSatisfied(puzzle, values, pid);
      if (done && !penWasDone[pid]) {
        penWasDone[pid] = 1;
        if (announce) { penPulse[pid] = 1; newlyDone = true; }
      } else if (!done) {
        penWasDone[pid] = 0;
      }
    }
    if (newlyDone) ctx.sound?.('pop', 0, 5);
  };
  syncPenFlags(false);

  const persist = () => {
    if (teaching || finished || puzzleWon || making || !puzzle) return;
    savedSec = Math.floor(elapsedMs / 1000);
    saves.value = encodeSave({
      level, mode, seed, puzzleIndex, elapsedMs, hintsUsed, starsSum, pencil, values, notes, history,
      shownKeys: Array.from(shownKeys),
    });
  };

  const pushHistory = (edits: SavedEdit[]) => {
    if (edits.length === 0) return;
    history.push(edits);
    trimHistory(history);
  };

  const cancelPointer = () => {
    downKind = null;
    downIdx = -1;
    dsDirty = true;
  };

  const checkWin = () => {
    if (teaching || puzzleWon || making || !puzzle || !isSolved(puzzle, values)) return;
    puzzleWon = true;
    winWait = 0;
    waveT = 0;
    hint = null;
    fault = null;
    selected = -1;
    usedKeys = false;
    dsDirty = true;
    for (let pid = 0; pid < puzzle.pens.length; pid++) penPulse[pid] = 1;
    const earned = starsForHints(hintsUsed);
    starsSum += earned;
    ctx.sound?.('capture', 0.06, 7);
    if (puzzleIndex + 1 >= totalPuzzles) {
      // Clear the save and store progress immediately so quitting during the end celebration never leaves a solved grid on disk.
      saves.value = '';
      const prev = decodeProgress(progress.value)[level];
      const ms = Math.max(1000, Math.round(elapsedMs));
      const isBest = !prev || starsSum > prev.stars || (starsSum === prev.stars && ms < prev.ms);
      progress.value = recordBest(progress.value, level, starsSum, elapsedMs);
      status.value = texts.won(totalPuzzles, starsSum, elapsedMs, isBest);
    } else {
      status.value = texts.puzzleWon(puzzleIndex + 1, totalPuzzles, earned);
      nextStepper = createPuzzleStepper(level, seed, puzzleIndex + 1);
    }
  };

  const refreshState = (announce: boolean) => {
    if (!puzzle) return;
    fault = findFault(puzzle, values, notes);
    syncPenFlags(announce);
    dsDirty = true;
    if (fault && announce) {
      status.value = texts.fault(fault.kind);
      ctx.sound?.('error', 0, 1);
    }
  };

  const applyDigitToCell = (cell: number, digit: number) => {
    if (making || puzzleWon || !puzzle || cell < 0 || cell >= totalCells) return;
    activeDigit = digit;
    hint = null;
    const prevVal = values[cell];
    const prevNote = notes[cell];
    if (pencil) {
      if (prevVal > 0) {
        status.value = texts.eraseFirst;
        ctx.sound?.('tap', 0, 0);
        dsDirty = true;
        return;
      }
      const nextNote = prevNote ^ (1 << (digit - 1));
      if (nextNote === prevNote) return;
      notes[cell] = nextNote;
      pushHistory([{ cell, prevVal, prevNote }]);
      status.value = texts.noteToggled(digit);
      ctx.sound?.('tap', 0, 3);
      refreshState(true);
      persist();
      return;
    }
    const nextVal = prevVal === digit ? 0 : digit;
    if (nextVal === prevVal && prevNote === 0) return;
    values[cell] = nextVal;
    notes[cell] = 0;
    pushHistory([{ cell, prevVal, prevNote }]);
    status.value = nextVal === 0 ? texts.erased : texts.placed(nextVal);
    ctx.sound?.('move', 0, nextVal);
    if (nextVal === 1 && cell === 0) ctx.did?.('digit');
    refreshState(true);
    checkWin();
    persist();
  };

  const eraseCell = (cell: number) => {
    if (making || puzzleWon || !puzzle) return;
    if (cell < 0 || cell >= totalCells) { status.value = texts.selectFirst; return; }
    if (values[cell] === 0 && notes[cell] === 0) return;
    pushHistory([{ cell, prevVal: values[cell], prevNote: notes[cell] }]);
    values[cell] = 0;
    notes[cell] = 0;
    hint = null;
    status.value = texts.erased;
    ctx.sound?.('tap', 0, 1);
    refreshState(false);
    persist();
  };

  const undo = () => {
    if (making || puzzleWon) return;
    const group = history.pop();
    if (!group) { status.value = texts.nothingUndo; dsDirty = true; return; }
    for (let i = group.length - 1; i >= 0; i--) {
      values[group[i].cell] = group[i].prevVal;
      notes[group[i].cell] = group[i].prevNote;
    }
    hint = null;
    status.value = texts.undone;
    ctx.sound?.('move', 0, 2);
    refreshState(false);
    persist();
  };

  const resetGrid = () => {
    if (making || puzzleWon || !puzzle) return;
    const edits: SavedEdit[] = [];
    for (let i = 0; i < totalCells; i++) {
      if (values[i] !== 0 || notes[i] !== 0) {
        edits.push({ cell: i, prevVal: values[i], prevNote: notes[i] });
        values[i] = 0;
        notes[i] = 0;
      }
    }
    if (edits.length === 0) return;
    pushHistory(edits);
    hint = null;
    status.value = texts.restarted;
    ctx.sound?.('tap', 0, 0);
    refreshState(false);
    persist();
  };

  const runHint = () => {
    if (making || puzzleWon || !puzzle) return;
    const h = findHint(puzzle, values, notes);
    const sig = `${h.reason}:${h.cell}:${h.digit}`;
    const freeRepeat = shownKeys.has(sig);
    if (!teaching && !freeRepeat && hintsUsed >= MAX_HINTS) {
      status.value = texts.noHint;
      ctx.sound?.('warn', 0, 0);
      return;
    }
    hint = h;
    selected = h.cell;
    dsDirty = true;
    if (!teaching && !freeRepeat) {
      hintsUsed++;
      shownKeys.add(sig);
    }
    status.value = texts.reason(h.reason, h.digit, h.isElim, h.lineKind);
    ctx.sound?.(h.isError ? 'error' : 'pop', 0, h.isError ? 1 : 6);
    ctx.did?.('hint');
    if (!freeRepeat) persist();
  };

  const pressTool = (tool: ToolId) => {
    if (tool === 'notes') {
      pencil = !pencil;
      dsDirty = true;
      status.value = pencil ? texts.notesOn : texts.notesOff;
      ctx.sound?.('tap', 0, 4);
      ctx.did?.('notes');
      persist();
    } else if (tool === 'erase') eraseCell(selected);
    else if (tool === 'undo') undo();
    else if (tool === 'hint') runHint();
    else resetGrid();
  };

  const advancePuzzle = () => {
    puzzleIndex++;
    hintsUsed = 0;
    history.length = 0;
    shownKeys.clear();
    values = new Array<number>(totalCells).fill(0);
    notes = new Array<number>(totalCells).fill(0);
    penPulse.fill(0);
    penWasDone.fill(0);
    selected = -1;
    hint = null;
    fault = null;
    puzzleWon = false;
    winWait = 0;
    waveT = 0;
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

  const announceCursor = () => {
    if (!puzzle) return;
    if (cursorZone === 'board') {
      const r = (cursorIdx / size) | 0;
      const c = cursorIdx % size;
      const pen = puzzle.pens[puzzle.penOf[cursorIdx]];
      status.value = texts.cursorCell(r + 1, c + 1, values[cursorIdx], `${pen.target}${OP_SYMBOL[pen.op]}`);
    } else if (cursorZone === 'digit') {
      status.value = texts.cursorDigit(cursorIdx + 1);
    } else {
      status.value = texts.cursorTool(TOOL_IDS[cursorIdx]);
    }
  };

  const onAction = (action: Action) => {
    cancelPointer();
    if (making || puzzleWon || finished || outcome.value) return;
    usedKeys = true;
    dsDirty = true;
    if (action === 'secondary') { undo(); return; }
    if (action === 'primary') {
      if (cursorZone === 'board') {
        selected = cursorIdx;
        if (teaching && cursorIdx === 0) ctx.did?.('select');
        else applyDigitToCell(cursorIdx, activeDigit);
      } else if (cursorZone === 'digit') {
        const d = cursorIdx + 1;
        if (selected >= 0) applyDigitToCell(selected, d);
        else { activeDigit = d; status.value = texts.selectFirst; }
      } else {
        pressTool(TOOL_IDS[cursorIdx]);
      }
      return;
    }
    if (cursorZone === 'board') {
      const r = (cursorIdx / size) | 0;
      const c = cursorIdx % size;
      if (action === 'left' && c > 0) cursorIdx--;
      else if (action === 'right' && c + 1 < size) cursorIdx++;
      else if (action === 'up' && r > 0) cursorIdx -= size;
      else if (action === 'down') {
        if (r + 1 < size) cursorIdx += size;
        else { cursorZone = 'digit'; cursorIdx = Math.min(size - 1, c); }
      }
    } else if (cursorZone === 'digit') {
      if (action === 'left') cursorIdx = Math.max(0, cursorIdx - 1);
      else if (action === 'right') cursorIdx = Math.min(size - 1, cursorIdx + 1);
      else if (action === 'up') { cursorZone = 'board'; cursorIdx = (size - 1) * size + Math.min(size - 1, cursorIdx); }
      else if (action === 'down') { cursorZone = 'tool'; cursorIdx = Math.min(TOOL_IDS.length - 1, cursorIdx); }
    } else {
      if (action === 'left') cursorIdx = Math.max(0, cursorIdx - 1);
      else if (action === 'right') cursorIdx = Math.min(TOOL_IDS.length - 1, cursorIdx + 1);
      else if (action === 'up') { cursorZone = 'digit'; cursorIdx = Math.min(size - 1, cursorIdx); }
    }
    announceCursor();
  };

  const ds: DrawState = {
    puzzle, size, values, notes, selected, pencil, activeDigit, fault, hint,
    cursorZone: 'board', cursorIdx: -1, pressedKind: null, pressedIdx: -1,
    canUndo: history.length > 0, hintsLeft: Math.max(0, MAX_HINTS - hintsUsed),
    puzzleIndex, puzzlesTotal: totalPuzzles, elapsedMs, penPulse,
    won: false, waveT: 0, making,
  };

  const sync = () => {
    if (dsDirty) {
      dsDirty = false;
      ds.puzzle = puzzle;
      ds.values = values;
      ds.notes = notes;
      ds.selected = selected;
      ds.pencil = pencil;
      ds.activeDigit = activeDigit;
      ds.fault = fault;
      ds.hint = hint;
      ds.cursorZone = cursorZone;
      ds.cursorIdx = usedKeys ? cursorIdx : -1;
      ds.pressedKind = downKind === 'digit' || downKind === 'tool' ? downKind : null;
      ds.pressedIdx = downIdx;
      ds.canUndo = history.length > 0;
      ds.hintsLeft = Math.max(0, MAX_HINTS - hintsUsed);
      ds.puzzleIndex = puzzleIndex;
      ds.won = puzzleWon;
      ds.making = making;
    }
    ds.elapsedMs = elapsedMs;
    ds.waveT = waveT;
  };

  const hitControl = (x: number, y: number): { kind: 'cell' | 'digit' | 'tool'; idx: number } | null => {
    const db = layout.digits(size);
    for (let i = 0; i < db.length; i++) if (inside(db[i], x, y)) return { kind: 'digit', idx: i };
    for (let i = 0; i < TOOL_IDS.length; i++) if (inside(layout.tools[TOOL_IDS[i]], x, y)) return { kind: 'tool', idx: i };
    const cell = cellAt(layout.board, size, x, y);
    if (cell >= 0) return { kind: 'cell', idx: cell };
    return null;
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
      if (ev.phase === 'down') {
        usedKeys = false;
        const hit = hitControl(ev.x, ev.y);
        downKind = hit ? hit.kind : null;
        downIdx = hit ? hit.idx : -1;
        dsDirty = true;
      } else if (ev.phase === 'cancel') {
        cancelPointer();
      } else if (ev.phase === 'up') {
        const hit = hitControl(ev.x, ev.y);
        const match = hit && hit.kind === downKind && hit.idx === downIdx;
        downKind = null;
        downIdx = -1;
        dsDirty = true;
        if (!match) return;
        if (hit.kind === 'cell') {
          selected = hit.idx;
          status.value = texts.start;
          ctx.sound?.('tap', 0, 2);
          ctx.did?.('select');
        } else if (hit.kind === 'digit') {
          const d = hit.idx + 1;
          if (selected >= 0) applyDigitToCell(selected, d);
          else { activeDigit = d; status.value = texts.selectFirst; ctx.sound?.('tap', 0, 1); }
        } else {
          pressTool(TOOL_IDS[hit.idx]);
        }
      }
    },
    update(dt) {
      for (let i = 0; i < penPulse.length; i++) {
        if (penPulse[i] > 0) penPulse[i] = Math.max(0, penPulse[i] - dt * 2.4);
      }
      if (making && stepper) {
        const ready = runSlice(stepper, 3.5);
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
      if (nextStepper && !nextStepper.done) runSlice(nextStepper, 3.5);
      if (finished || outcome.value) return;
      if (!puzzleWon) {
        if (!teaching) {
          elapsedMs += dt * 1000;
          if (saves.value && Math.floor(elapsedMs / 1000) !== savedSec) persist();
        }
        return;
      }
      waveT = Math.min(1, waveT + dt / 1.0);
      winWait += dt;
      if (winWait >= WIN_CELEBRATION_SEC) {
        if (puzzleIndex + 1 < totalPuzzles) advancePuzzle();
        else {
          finished = true;
          const prev = decodeProgress(ctx.progress)[level];
          const ms = Math.max(1000, Math.round(elapsedMs));
          const isBest = !prev || starsSum > prev.stars || (starsSum === prev.stars && ms < prev.ms);
          outcome.value = { result: 'won', message: texts.won(totalPuzzles, starsSum, elapsedMs, isBest) };
        }
      }
    },
    fit(shape) {
      layout = layoutOf(shape);
      camera = slateCamera(layout, size);
    },
    field: () => [
      layout.board.x, layout.board.y,
      layout.board.x + layout.board.width, layout.board.y,
      layout.board.x + layout.board.width, layout.board.y + layout.board.height,
      layout.board.x, layout.board.y + layout.board.height,
    ],
    target3d(target: Rect): Rect | null {
      if (target.x === TUT_CELL.x && target.y === TUT_CELL.y) return cellRect(layout.board, size, 0);
      if (target.x === TUT_DIGIT.x && target.y === TUT_DIGIT.y) return layout.digits(size)[0];
      if (target.x === TUT_NOTES.x && target.y === TUT_NOTES.y) return layout.tools.notes;
      if (target.x === TUT_HINT.x && target.y === TUT_HINT.y) return layout.tools.hint;
      return null;
    },
    render3d: solid ? (r3) => { sync(); drawSlate3D(r3, camera, ds, layout); } : undefined,
    render(r) { sync(); if (!solid) drawGarden2D(r, layout, ds); drawOverlay(r, layout, ds, solid); },
    dispose() { cancelPointer(); if (!puzzleWon && saves.value) persist(); },
  };
}

const tut = texts.tutorial;
const game: GameModule = {
  scene: SceneRenderer,
  create,
  kept: (p) => texts.kept(decodeProgress(p)),
  cover: { box: drawBox, area: { x: 10, y: 124, size: 340 }, play: ({ wait }) => wait(0.1) },
  meta: {
    id,
    title: texts.title,
    summary: texts.summary,
    learning: texts.learning,
    rules: texts.rules,
    players: 1,
    hands: 'one',
    educational: true,
    categories: ['grilles', 'calcul'],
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
      { ...tut[0], start: { prepared: 'tut' }, target: TUT_CELL, action: 'select' },
      { ...tut[1], start: { prepared: 'tut-pick' }, target: TUT_DIGIT, action: 'digit' },
      { ...tut[2], start: { prepared: 'tut' }, target: TUT_NOTES, action: 'notes' },
      { ...tut[3], start: { prepared: 'tut' }, target: TUT_HINT, action: 'hint' },
    ],
  },
};

export default game;
