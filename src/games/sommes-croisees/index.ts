import { signal } from '@preact/signals';
import type {
  Action,
  Chapter,
  GameContext,
  GameInstance,
  GameMeta,
  GameModule,
  GameShape,
  InputEvent,
  Outcome,
} from '../../core/contract';
import { locale } from '../../core/i18n';
import { SceneRenderer } from '../../gl3d/renderer';
import { drawBox } from './box';
import {
  CONTROL_IDS,
  type ControlId,
  effectiveGridSize,
  makeLayout,
  pickBoardCell,
  pickControl,
  VIEW,
  WIDE_HEIGHT,
} from './layout';
import {
  computeHint,
  type CrossHint,
  decodeProgress,
  decodeSave,
  detectFault,
  emptyWhiteCount,
  encodeProgress,
  encodeSave,
  isDone,
  isLevelId,
  isRunSatisfied,
  type LevelId,
  MAX_HINTS,
  generateStage,
  MAX_UNDO,
  remainingCombos,
  ROUND_STAGES,
  sizeForLevel,
  starsForStage,
  totalProgressStars,
  TUTORIAL_F0,
  type UndoEntry,
} from './rules';
import { texts } from './texts';
import { type DrawState, drawView2D } from './view2d';
import { createSceneView3D } from './view3d';

const fmt = (n: number): string => new Intl.NumberFormat(locale()).format(n);
const uprightLayout = makeLayout(undefined, 4);

const meta: GameMeta = {
  id: 'sommes-croisees',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: texts.rules,
  players: 1,
  view: VIEW,
  wide: { height: WIDE_HEIGHT },
  categories: ['calcul', 'grilles'],
  educational: true,
  energy: 'calm',
  hands: 'one',
  options: [
    {
      id: 'niveau',
      label: texts.levelLabel,
      default: 'facile',
      choices: [
        { value: 'facile', label: texts.levels[0] },
        { value: 'moyen', label: texts.levels[1] },
        { value: 'difficile', label: texts.levels[2] },
      ],
    },
    {
      id: 'vue',
      label: texts.viewLabel,
      default: '3d',
      choices: [
        { value: '2d', label: texts.views[0] },
        { value: '3d', label: texts.views[1] },
      ],
    },
  ],
  tutorial: [
    {
      ...texts.tutorial[0],
      start: { options: { vue: '2d', niveau: 'facile' }, prepared: TUTORIAL_F0 },
      target: uprightLayout.cellRects[5], // (1,1)
      action: 'select',
    },
    { ...texts.tutorial[1], target: uprightLayout.buttons.d9, action: 'place' },
    { ...texts.tutorial[2], target: uprightLayout.buttons.note, action: 'note' },
    { ...texts.tutorial[3], target: uprightLayout.buttons.hint, action: 'hint' },
    { ...texts.tutorial[4], target: uprightLayout.buttons.undo, action: 'undo' },
  ],
};

function create(ctx: GameContext): GameInstance {
  const is3d = ctx.options.vue !== '2d';
  const scene3d = is3d ? createSceneView3D() : null;

  const saved = ctx.prepared ? decodeSave(ctx.prepared) : null;
  const optLevel = ctx.options.niveau;
  const level: LevelId = isLevelId(optLevel) ? optLevel : saved ? saved.level : 'facile';
  const roundSeed = saved ? saved.seed : (Math.floor(ctx.random() * 0x100000000) >>> 0);
  let stagePos = saved ? saved.stagePos : 0;
  let shapeState: GameShape | undefined;
  let gridChosen = saved !== null;
  let pendingNextLevel: LevelId | null = null;
  const levelForShape = (shape: GameShape | undefined): LevelId =>
    effectiveGridSize(shape, sizeForLevel(level)) === 4 ? 'facile' : level;
  let puzzle = saved ? saved.puzzle : generateStage(levelForShape(shapeState), roundSeed, stagePos);

  let layout = makeLayout(shapeState, puzzle.size, false);
  scene3d?.fit(layout);

  let values = new Int8Array(puzzle.size * puzzle.size).fill(-1);
  let without = new Uint16Array(puzzle.size * puzzle.size);
  if (saved) {
    values.set(saved.values);
    without.set(saved.without);
  }
  let undoStack: UndoEntry[] = saved ? saved.undo.slice() : [];
  let hints = saved ? saved.hints : 0;
  let helped = saved ? saved.helped : false;
  let actions = saved ? saved.actions : 0;
  let totalActions = saved ? saved.totalActions : 0;
  let totalStars = saved ? saved.totalStars : 0;

  let noteMode = false;
  let selectedCell = puzzle.whiteCells[0];
  let selectedRun = -1;
  let focusedBtn: ControlId | null = null;
  let dropCell = -1;
  let dropTimer = 0;
  let stagePause = 0;
  let winShimmer = 0;
  let time = 0;
  let lastRunsDone = countSatisfiedRuns();

  const prog = decodeProgress(ctx.progress ?? '');
  const status = signal('');
  const hintSig = signal('');
  const outcome = signal<Outcome | null>(null);
  const progress = signal(encodeProgress(prog));
  const chapter = signal<Chapter>({
    name: texts.stageNames[puzzle.nameIndex],
    count: texts.stageCount(stagePos + 1, ROUND_STAGES),
  });

  let activeHint: CrossHint | null = null;
  if (saved?.hintPending) {
    const restored = computeHint(puzzle, values, without, Math.max(0, MAX_HINTS - hints));
    if (restored.kind !== 'none') activeHint = restored;
  }

  const saves = signal(encodeSave(snapshot()));
  const projected = new Float32Array(25 * 4);

  const drawState: DrawState = {
    layout,
    puzzle,
    values,
    without,
    selectedCell,
    selectedRun,
    noteMode,
    canUndo: undoStack.length > 0,
    canHint: hints < MAX_HINTS,
    hint: activeHint,
    fault: detectFault(puzzle, values),
    focusedBtn,
    pressedBtn: null,
    winShimmer: 0,
    time: 0,
    projected,
  };

  let downTarget:
    | { kind: 'btn'; id: ControlId }
    | { kind: 'cell'; idx: number }
    | { kind: 'orbit'; x: number; y: number }
    | null = null;
  let downFinger: number | null = null;
  let draggingOrbit = false;

  function snapshot() {
    return {
      level: puzzle.level,
      seed: roundSeed,
      stagePos,
      values: Array.from(values),
      without: Array.from(without),
      hints,
      helped,
      actions,
      totalActions,
      totalStars,
      undo: undoStack,
      hintPending: activeHint !== null && activeHint.kind !== 'none',
    };
  }

  function countSatisfiedRuns(): number {
    let n = 0;
    for (let i = 0; i < puzzle.runs.length; i++) {
      if (isRunSatisfied(puzzle.runs[i], values)) n++;
    }
    return n;
  }

  function syncDrawState(): void {
    const fault = detectFault(puzzle, values);
    drawState.layout = layout;
    drawState.puzzle = puzzle;
    drawState.values = values;
    drawState.without = without;
    drawState.selectedCell = selectedCell;
    drawState.selectedRun = selectedRun;
    drawState.noteMode = noteMode;
    drawState.canUndo = undoStack.length > 0;
    drawState.canHint = hints < MAX_HINTS;
    drawState.hint = activeHint;
    drawState.fault = fault;
    drawState.focusedBtn = focusedBtn;
    drawState.pressedBtn = downTarget?.kind === 'btn' ? downTarget.id : null;
    drawState.winShimmer = winShimmer;
    chapter.value = {
      name: texts.stageNames[puzzle.nameIndex],
      count: texts.stageCount(stagePos + 1, ROUND_STAGES),
    };
    hintSig.value = activeHint
      ? activeHint.text
      : noteMode
        ? texts.hintLine.pencilOn[0]
        : texts.hintLine.pickCell[0];
  }

  function persist(): void {
    if (outcome.value || stagePause > 0) return;
    saves.value = encodeSave(snapshot());
  }

  function pushUndo(cell: number, prevVal: number, prevMask: number): void {
    undoStack.push({ cell, prevVal, prevMask });
    if (undoStack.length > MAX_UNDO) undoStack.shift();
  }

  function finishStage(): void {
    const earned = starsForStage(puzzle, actions, helped);
    totalStars += earned;
    totalActions += actions;
    if (earned > prog.stars[puzzle.index]) {
      prog.stars[puzzle.index] = earned;
      progress.value = encodeProgress(prog);
    }
    ctx.sound?.('capture');
    winShimmer = 1;
    activeHint = null;
    downTarget = null;
    downFinger = null;

    if (stagePos + 1 >= ROUND_STAGES) {
      // Publish outcome immediately and clear save so quitting during shimmer never gives a move back.
      saves.value = '';
      const msg = texts.outcomeWon(fmt(totalStars), totalStars, fmt(totalActions), totalActions);
      outcome.value = { result: 'won', message: msg };
      status.value = msg;
      syncDrawState();
      return;
    }

    // Advance saved stage right away so resuming never replays a completed stage.
    const nextPos = stagePos + 1;
    const nextLevel = levelForShape(shapeState);
    pendingNextLevel = nextLevel;
    const nextSize = sizeForLevel(nextLevel);
    const emptyN = nextSize * nextSize;
    saves.value = encodeSave({
      level: nextLevel,
      seed: roundSeed,
      stagePos: nextPos,
      values: new Array<number>(emptyN).fill(-1),
      without: new Array<number>(emptyN).fill(0),
      hints,
      helped: false,
      actions: 0,
      totalActions,
      totalStars,
      undo: [],
      hintPending: false,
    });
    status.value = texts.status.stageClear(texts.stageNames[puzzle.nameIndex]);
    stagePause = 0.35;
    syncDrawState();
  }

  function advanceStage(): void {
    stagePos++;
    const nextLevel = pendingNextLevel ?? levelForShape(shapeState);
    pendingNextLevel = null;
    puzzle = generateStage(nextLevel, roundSeed, stagePos);
    layout = makeLayout(shapeState, puzzle.size, false);
    scene3d?.fit(layout);
    values = new Int8Array(puzzle.size * puzzle.size).fill(-1);
    without = new Uint16Array(puzzle.size * puzzle.size);
    undoStack = [];
    actions = 0;
    helped = false;
    noteMode = false;
    selectedCell = puzzle.whiteCells[0];
    selectedRun = -1;
    activeHint = null;
    dropCell = -1;
    dropTimer = 0;
    stagePause = 0;
    winShimmer = 0;
    lastRunsDone = 0;
    status.value = texts.status.ready(puzzle.whiteCells.length);
    syncDrawState();
    persist();
  }

  function reportFaultOrProgress(placedDigit: number): void {
    if (isDone(puzzle, values)) {
      finishStage();
      return;
    }
    const fault = detectFault(puzzle, values);
    const runsNow = countSatisfiedRuns();
    if (fault) {
      ctx.sound?.('error');
      status.value = fault.kind === 'repeatInRun'
        ? texts.status.repeatInRun
        : fault.kind === 'runWrongSum'
          ? texts.status.runWrongSum(fault.got, fault.want)
          : texts.status.runImpossible(fault.want);
    } else if (runsNow > lastRunsDone) {
      ctx.sound?.('pop');
      status.value = texts.status.runDone;
    } else if (placedDigit >= 0) {
      status.value = texts.status.placed(placedDigit + 1, emptyWhiteCount(puzzle, values));
    }
    lastRunsDone = runsNow;
    syncDrawState();
    persist();
  }

  function applyDigit(digitIndex: number): void {
    if (selectedCell < 0 || puzzle.given[selectedCell] === 1) return;
    if (noteMode) {
      pushUndo(selectedCell, values[selectedCell], without[selectedCell]);
      if (values[selectedCell] >= 0) values[selectedCell] = -1;
      without[selectedCell] ^= 1 << digitIndex;
      actions++;
      activeHint = null;
      ctx.sound?.('tap');
      status.value = texts.status.noted(digitIndex + 1);
      syncDrawState();
      persist();
      return;
    }
    if (values[selectedCell] === digitIndex) return;
    pushUndo(selectedCell, values[selectedCell], without[selectedCell]);
    values[selectedCell] = digitIndex;
    without[selectedCell] = 0;
    actions++;
    activeHint = null;
    dropCell = selectedCell;
    dropTimer = 0.14;
    ctx.sound?.('move');
    ctx.did?.('place');
    reportFaultOrProgress(digitIndex);
  }

  function clearSelected(): void {
    if (selectedCell < 0 || puzzle.given[selectedCell] === 1) return;
    if (values[selectedCell] < 0 && without[selectedCell] === 0) return;
    pushUndo(selectedCell, values[selectedCell], without[selectedCell]);
    values[selectedCell] = -1;
    without[selectedCell] = 0;
    actions++;
    activeHint = null;
    ctx.sound?.('tap');
    lastRunsDone = countSatisfiedRuns();
    status.value = texts.status.erased;
    syncDrawState();
    persist();
  }

  function triggerUndo(): void {
    const entry = undoStack.pop();
    if (!entry) {
      status.value = texts.status.noUndo;
      return;
    }
    values[entry.cell] = entry.prevVal;
    without[entry.cell] = entry.prevMask;
    selectedCell = entry.cell;
    actions++;
    activeHint = null;
    lastRunsDone = countSatisfiedRuns();
    ctx.sound?.('move');
    ctx.did?.('undo');
    status.value = texts.status.undone;
    syncDrawState();
    persist();
  }

  function triggerHint(): void {
    if (activeHint && activeHint.kind === 'place') {
      const target = activeHint.cell;
      const digit = activeHint.digit;
      activeHint = null;
      helped = true;
      selectedCell = target;
      pushUndo(target, values[target], without[target]);
      values[target] = digit;
      without[target] = 0;
      actions++;
      dropCell = target;
      dropTimer = 0.14;
      ctx.sound?.('move');
      if (isDone(puzzle, values)) {
        finishStage();
        return;
      }
      lastRunsDone = countSatisfiedRuns();
      status.value = texts.status.hintApplied;
      syncDrawState();
      persist();
      return;
    }
    if (hints >= MAX_HINTS) {
      status.value = texts.status.hintsSpent;
      ctx.sound?.('error');
      syncDrawState();
      return;
    }
    hints++;
    helped = true;
    const h = computeHint(puzzle, values, without, Math.max(0, MAX_HINTS - hints));
    activeHint = h;
    if (h.cell >= 0) selectedCell = h.cell;
    ctx.sound?.('tap');
    ctx.did?.('hint');
    status.value = h.text;
    syncDrawState();
    persist();
  }

  function selectClue(idx: number): void {
    const n = puzzle.size;
    const dc = puzzle.downClue[idx];
    const ac = puzzle.acrossClue[idx];
    if (dc === 0 && ac === 0) return;
    const aRunId = ac > 0 ? puzzle.acrossRunOf[idx + 1] : -1;
    const dRunId = dc > 0 ? puzzle.downRunOf[idx + n] : -1;
    let pick = aRunId;
    if (aRunId >= 0 && dRunId >= 0) {
      pick = selectedRun === aRunId ? dRunId : aRunId;
    } else if (aRunId < 0) {
      pick = dRunId;
    }
    selectedRun = pick;
    const run = puzzle.runs[pick];
    const combos = remainingCombos(run, values);
    ctx.sound?.('tap');
    status.value = texts.clueCombos(run.sum, combos, combos.length);
    syncDrawState();
  }

  function selectBoardCell(idx: number): void {
    if (idx < 0 || idx >= puzzle.size * puzzle.size) return;
    if (puzzle.given[idx] === 1) {
      selectClue(idx);
      return;
    }
    selectedCell = idx;
    selectedRun = -1;
    const r = Math.floor(idx / puzzle.size) + 1;
    const c = (idx % puzzle.size) + 1;
    ctx.sound?.('tap');
    ctx.did?.('select');
    status.value = texts.status.selected(r, c);
    syncDrawState();
  }

  function triggerButton(id: ControlId): void {
    if (id === 'note') {
      noteMode = !noteMode;
      ctx.sound?.('tap');
      ctx.did?.('note');
      status.value = texts.status.pencilMode(noteMode);
      syncDrawState();
      return;
    }
    if (id === 'erase') {
      clearSelected();
      return;
    }
    if (id === 'undo') {
      triggerUndo();
      return;
    }
    if (id === 'hint') {
      triggerHint();
      return;
    }
    const digitIndex = Number(id.slice(1)) - 1;
    applyDigit(digitIndex);
  }

  function handleAction(action: Action, phase: 'down' | 'up'): void {
    if (phase !== 'down' || outcome.value) return;
    // Key press cancels any active touch gesture so its release plays nothing.
    downTarget = null;
    downFinger = null;
    draggingOrbit = false;
    if (stagePause > 0) {
      advanceStage();
      return;
    }
    if (action === 'secondary') {
      if (selectedCell >= 0 && puzzle.given[selectedCell] === 0 && (values[selectedCell] >= 0 || without[selectedCell] !== 0)) {
        clearSelected();
      } else {
        triggerUndo();
      }
      return;
    }
    if (action === 'primary') {
      if (focusedBtn) {
        triggerButton(focusedBtn);
      } else if (selectedCell >= 0) {
        if (puzzle.given[selectedCell] === 1) selectClue(selectedCell);
        else {
          // Move focus smoothly to the digit keypad so keyboard players can pick any digit.
          selectBoardCell(selectedCell);
          focusedBtn = 'd1';
          syncDrawState();
        }
      } else {
        selectedCell = puzzle.whiteCells[0];
        syncDrawState();
      }
      return;
    }

    if (focusedBtn !== null) {
      const idx = CONTROL_IDS.indexOf(focusedBtn);
      if (action === 'up' && idx === 0) {
        focusedBtn = null;
        if (selectedCell < 0) selectedCell = puzzle.whiteCells[0];
      } else if (action === 'right' || action === 'down') {
        focusedBtn = CONTROL_IDS[(idx + 1) % CONTROL_IDS.length];
      } else {
        focusedBtn = CONTROL_IDS[(idx - 1 + CONTROL_IDS.length) % CONTROL_IDS.length];
      }
      syncDrawState();
      return;
    }

    const n = puzzle.size;
    const cur = selectedCell >= 0 ? selectedCell : puzzle.whiteCells[0];
    let r = Math.floor(cur / n);
    let c = cur % n;
    if (action === 'left') c = (c + n - 1) % n;
    else if (action === 'right') c = (c + 1) % n;
    else if (action === 'up') r = (r + n - 1) % n;
    else if (action === 'down') {
      if (r === n - 1) {
        focusedBtn = 'd1';
        syncDrawState();
        return;
      }
      r++;
    }
    selectedCell = r * n + c;
    if (puzzle.given[selectedCell] === 1) selectClue(selectedCell);
    else {
      selectedRun = -1;
      status.value = texts.status.selected(r + 1, c + 1);
      syncDrawState();
    }
  }

  // Initial status message
  if (saved) status.value = texts.status.resumed;
  else if (ctx.prepared) status.value = texts.status.damaged;
  else status.value = texts.status.ready(puzzle.whiteCells.length);
  syncDrawState();

  return {
    status,
    score: signal(null),
    outcome,
    hint: hintSig,
    chapter,
    saves,
    progress,
    fit(shape: GameShape) {
      shapeState = shape;
      const wantSize = !gridChosen ? effectiveGridSize(shape, sizeForLevel(level)) : puzzle.size;
      gridChosen = true;
      if (puzzle.size !== wantSize) {
        puzzle = generateStage(levelForShape(shape), roundSeed, stagePos);
        values = new Int8Array(puzzle.size * puzzle.size).fill(-1);
        without = new Uint16Array(puzzle.size * puzzle.size);
        selectedCell = puzzle.whiteCells[0];
        selectedRun = -1;
        lastRunsDone = 0;
        status.value = texts.status.ready(puzzle.whiteCells.length);
        layout = makeLayout(shape, puzzle.size, false);
        syncDrawState();
        persist();
      } else {
        layout = makeLayout(shape, puzzle.size, false);
        drawState.layout = layout;
      }
      scene3d?.fit(layout);
    },
    field: () => layout.field,
    input(event: InputEvent) {
      if (event.type === 'swipe') return;
      if (event.type === 'action') {
        handleAction(event.action, event.phase);
        return;
      }
      if (outcome.value) return;

      const finger = event.finger ?? 0;
      if (event.phase === 'cancel') {
        if (downFinger === finger || downFinger === null) {
          downTarget = null;
          downFinger = null;
          draggingOrbit = false;
          syncDrawState();
        }
        return;
      }

      if (event.phase === 'down') {
        // Ignore a second finger while one finger already owns a control.
        if (downFinger !== null && downFinger !== finger) return;
        downFinger = finger;
        focusedBtn = null;
        if (stagePause > 0) {
          advanceStage();
          return;
        }
        const btn = pickControl(layout, event.x, event.y);
        if (btn) {
          downTarget = { kind: 'btn', id: btn };
          syncDrawState();
          return;
        }
        const idx = scene3d
          ? scene3d.pick(puzzle.size, event.x, event.y)
          : pickBoardCell(layout, event.x, event.y);
        if (idx >= 0) {
          downTarget = { kind: 'cell', idx };
        } else if (scene3d) {
          downTarget = { kind: 'orbit', x: event.x, y: event.y };
        }
        return;
      }

      if (downFinger !== finger) return;

      if (event.phase === 'move') {
        if (downTarget?.kind === 'orbit' && scene3d) {
          const dx = event.x - downTarget.x;
          const dy = event.y - downTarget.y;
          if (draggingOrbit || Math.hypot(dx, dy) > 6) {
            draggingOrbit = true;
            scene3d.orbitBy(-dx * 0.008, dy * 0.006);
            downTarget = { kind: 'orbit', x: event.x, y: event.y };
          }
        }
        return;
      }

      // Pointer up: tap counts ONLY when lifted on the same target where it began.
      const started = downTarget;
      const wasOrbit = draggingOrbit;
      downTarget = null;
      downFinger = null;
      draggingOrbit = false;
      syncDrawState();
      if (!started || wasOrbit) return;

      if (started.kind === 'btn') {
        const now = pickControl(layout, event.x, event.y);
        if (now === started.id) triggerButton(started.id);
        return;
      }
      if (started.kind === 'cell') {
        const now = scene3d
          ? scene3d.pick(puzzle.size, event.x, event.y)
          : pickBoardCell(layout, event.x, event.y);
        if (now === started.idx) selectBoardCell(now);
      }
    },
    update(dt: number) {
      time += dt;
      drawState.time = time;
      if (dropTimer > 0) dropTimer = Math.max(0, dropTimer - dt);
      if (stagePause > 0) {
        stagePause -= dt;
        winShimmer = Math.max(0, stagePause / 0.35);
        drawState.winShimmer = winShimmer;
        if (stagePause <= 0) advanceStage();
      } else if (outcome.value && winShimmer > 0) {
        winShimmer = Math.max(0, winShimmer - dt * 0.7);
        drawState.winShimmer = winShimmer;
      }
    },
    render(r) {
      if (scene3d) scene3d.projectCells(puzzle.size, projected);
      drawView2D(r, drawState, !scene3d);
    },
    render3d: scene3d
      ? (r3) => scene3d.draw(r3, puzzle, values, selectedCell, selectedRun, activeHint, drawState.fault, dropCell, dropTimer, winShimmer, 1 / 60)
      : undefined,
    dispose() {
      downTarget = null;
      downFinger = null;
      draggingOrbit = false;
    },
  };
}

const module: GameModule = {
  meta,
  create,
  scene: SceneRenderer,
  kept(raw: string): string {
    const total = totalProgressStars(decodeProgress(raw));
    return total > 0 ? texts.kept(fmt(total), total) : '';
  },
  cover: {
    box: drawBox,
    play({ wait }) {
      wait(0.1);
    },
  },
};

export default module;
