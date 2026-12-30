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
  Rect,
} from '../../core/contract';
import { locale } from '../../core/i18n';
import { SceneRenderer } from '../../gl3d/renderer';
import { drawBox } from './box';
import {
  type BlueprintId,
  CONTROL_IDS,
  type ControlId,
  makeLayout,
  pickBlueprint,
  pickBoardCell,
  pickControl,
  VIEW,
} from './layout';
import {
  createProjections,
  decodeProgress,
  decodeSave,
  encodeProgress,
  encodeSave,
  floatingMask,
  hasBlock,
  hasOrthogonalNeighbour,
  type HintAction,
  hintFor,
  isDone,
  isLevelId,
  type LevelId,
  MAX_HINTS,
  MAX_UNDO,
  N,
  offendingMask,
  pickRoundStages,
  popCount,
  ROUND_STAGES,
  STAGES,
  starsForStage,
  type ToolMode,
  topEmptyY,
  topFilledY,
  totalProgressStars,
  TUTORIAL_EMPTY,
  TUTORIAL_ONE,
  vBit,
  writeProjections,
} from './rules';
import { texts } from './texts';
import { type DrawState, drawView2D } from './view2d';
import { createSceneView3D, projectWorldPoint, SCULPTURE_POINTS } from './view3d';

const fmt = (n: number): string => new Intl.NumberFormat(locale()).format(n);
const uprightLayout = makeLayout();

const meta: GameMeta = {
  id: 'vu-d-en-haut',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: texts.rules,
  players: 1,
  view: VIEW,
  wide: { height: VIEW.height },
  upright: { width: VIEW.width, height: 360 },
  categories: ['grilles'],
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
      start: { options: { vue: '2d', niveau: 'facile' }, prepared: TUTORIAL_EMPTY },
      target: uprightLayout.cellRects[0],
      action: 'place',
    },
    { ...texts.tutorial[1], target: uprightLayout.buttons.remove, action: 'mode' },
    { ...texts.tutorial[2], target: uprightLayout.buttons.hint, action: 'hint' },
    {
      ...texts.tutorial[3],
      start: { options: { vue: '2d', niveau: 'facile' }, prepared: TUTORIAL_ONE },
      target: uprightLayout.buttons.undo,
      action: 'undo',
    },
  ],
};

function screensMatch(
  stage: typeof STAGES[number],
  proj: ReturnType<typeof createProjections>,
): { top: boolean; front: boolean; side: boolean } {
  let top = proj.top === stage.top;
  let front = proj.front === stage.front;
  let side = proj.right === stage.right;
  for (let i = 0; i < 9; i++) {
    if (top && stage.topCounts[i] >= 0 && proj.topCounts[i] !== stage.topCounts[i]) top = false;
    if (front && stage.frontCounts[i] >= 0 && proj.frontCounts[i] !== stage.frontCounts[i]) front = false;
    if (side && stage.rightCounts[i] >= 0 && proj.rightCounts[i] !== stage.rightCounts[i]) side = false;
  }
  return { top, front, side };
}

function create(ctx: GameContext): GameInstance {
  const is3d = ctx.options.vue !== '2d';
  const scene3d = is3d ? createSceneView3D() : null;
  let layout = makeLayout();
  let shapeNow: GameShape | undefined;
  scene3d?.fit(layout);

  const saved = ctx.prepared ? decodeSave(ctx.prepared) : null;
  const optLevel = ctx.options.niveau;
  const level: LevelId = saved ? saved.level : isLevelId(optLevel) ? optLevel : 'facile';
  const roundStages = saved ? saved.roundStages : pickRoundStages(level, Math.floor(ctx.random() * 1_000_000));
  let stagePos = saved ? saved.stagePos : 0;
  let stage = STAGES[roundStages[stagePos]];
  layout = makeLayout(undefined, stage.overhangs && !scene3d);
  scene3d?.fit(layout);
  let mask = saved ? saved.mask : 0;
  let tool: ToolMode = saved ? saved.tool : 'place';
  let layer = saved ? saved.layer : 0;
  let actions = saved ? saved.actions : 0;
  let hints = saved ? saved.hints : 0;
  let helped = saved ? saved.helped : false;
  let totalActions = saved ? saved.totalActions : 0;
  let totalStars = saved ? saved.totalStars : 0;
  let undoStack: number[] = saved ? saved.undo.slice() : [];

  const prog = decodeProgress(ctx.progress ?? '');
  const status = signal('');
  const hintSig = signal('');
  const outcome = signal<Outcome | null>(null);
  const progress = signal(encodeProgress(prog));
  const chapter = signal<Chapter>({
    name: texts.stageNames[stage.nameIndex],
    count: texts.stageCount(stagePos + 1, ROUND_STAGES),
  });

  const proj = createProjections();
  writeProjections(mask, proj);
  let prevOk = screensMatch(stage, proj);

  const restoredHint = saved?.hintPending ? hintFor(stage, mask) : null;
  let activeHint: HintAction | null = restoredHint && restoredHint.kind !== 'none' ? restoredHint : null;
  if (activeHint && stage.overhangs) layer = activeHint.y;
  let keyboardActive = false;

  const saves = signal(encodeSave({
    level,
    roundStages,
    stagePos,
    mask,
    tool,
    layer,
    actions,
    hints,
    helped,
    totalActions,
    totalStars,
    undo: undoStack,
    hintPending: activeHint !== null,
  }));
  let stagePause = 0;
  let dropBit = 0;
  let dropTimer = 0;
  let winSweep = 0;
  let time = 0;

  let focusedBtn: ControlId | null = null;
  let focusedCell: { x: number; z: number } | null = null;

  // Pointer ownership tracking (one finger owns one target until lift).
  let downTarget:
    | { kind: 'btn'; id: ControlId }
    | { kind: 'bp'; id: BlueprintId }
    | { kind: 'cell2d'; x: number; z: number }
    | { kind: 'scene'; hit: NonNullable<ReturnType<NonNullable<typeof scene3d>['pick']>> }
    | { kind: 'orbit'; x: number; y: number }
    | null = null;
  let draggingOrbit = false;

  const drawState: DrawState = {
    layout,
    stage,
    mask,
    proj,
    tool,
    layer,
    canUndo: undoStack.length > 0,
    canHint: hints < MAX_HINTS,
    hint: activeHint,
    focusedBtn: null,
    focusedCell: null,
    pressed: null,
    budgetText: texts.budgetLabel(popCount(mask), stage.budget),
    screenOk: prevOk,
    winSweep: 0,
    time: 0,
  };

  function syncDrawState(): void {
    writeProjections(mask, proj);
    const nextOk = screensMatch(stage, proj);
    // Sound cue whenever a new projection screen locks to 100% match.
    if ((!prevOk.top && nextOk.top) || (!prevOk.front && nextOk.front) || (!prevOk.side && nextOk.side)) {
      ctx.sound?.('brass');
    }
    prevOk = nextOk;

    drawState.stage = stage;
    drawState.mask = mask;
    drawState.tool = tool;
    drawState.layer = layer;
    drawState.canUndo = undoStack.length > 0;
    drawState.canHint = hints < MAX_HINTS;
    drawState.hint = activeHint;
    drawState.focusedBtn = focusedBtn;
    drawState.focusedCell = focusedCell;
    drawState.pressed = downTarget?.kind === 'btn' ? downTarget.id : null;
    drawState.budgetText = texts.budgetLabel(popCount(mask), stage.budget);
    drawState.screenOk = nextOk;
    drawState.winSweep = winSweep;
    chapter.value = {
      name: texts.stageNames[stage.nameIndex],
      count: texts.stageCount(stagePos + 1, ROUND_STAGES),
    };
    hintSig.value = stage.overhangs ? texts.hintLine.arch : texts.hintLine.base;
  }

  function layersVisible(): boolean {
    return stage.overhangs && (!scene3d || keyboardActive);
  }

  /** The layout for the shape now, with the layer row reserved only when its buttons are shown. */
  function relayout(): void {
    layout = makeLayout(shapeNow, layersVisible());
    drawState.layout = layout;
    scene3d?.fit(layout);
  }

  function persist(): void {
    if (outcome.value || stagePause > 0) return;
    saves.value = encodeSave({
      level,
      roundStages,
      stagePos,
      mask,
      tool,
      layer,
      actions,
      hints,
      helped,
      totalActions,
      totalStars,
      undo: undoStack,
      hintPending: activeHint !== null && activeHint.kind !== 'none',
    });
  }

  function pushUndo(prevMask: number): void {
    undoStack.push(prevMask);
    if (undoStack.length > MAX_UNDO) undoStack.shift();
  }

  function finishStage(): void {
    const earned = starsForStage(stage, actions, helped);
    totalStars += earned;
    totalActions += actions;
    if (earned > prog.stars[stage.index]) {
      prog.stars[stage.index] = earned;
      progress.value = encodeProgress(prog);
    }
    ctx.sound?.('step');
    winSweep = 1;
    activeHint = null;
    downTarget = null;

    if (stagePos + 1 >= ROUND_STAGES) {
      // Publish outcome immediately and clear save so quitting never gives a move back.
      saves.value = '';
      outcome.value = {
        result: 'won',
        message: texts.outcomeWon(fmt(totalStars), fmt(totalActions)),
      };
      status.value = outcome.value.message;
      syncDrawState();
      return;
    }

    const nextPos = stagePos + 1;
    saves.value = encodeSave({
      level,
      roundStages,
      stagePos: nextPos,
      mask: 0,
      tool: 'place',
      layer: 0,
      actions: 0,
      hints,
      helped: false,
      totalActions,
      totalStars,
      undo: [],
      hintPending: false,
    });
    status.value = texts.status.stageClear(texts.stageNames[stage.nameIndex]);
    stagePause = 0.45;
    syncDrawState();
  }

  function advanceStage(): void {
    stagePos++;
    stage = STAGES[roundStages[stagePos]];
    relayout();
    mask = 0;
    tool = 'place';
    layer = 0;
    actions = 0;
    helped = false;
    undoStack = [];
    activeHint = null;
    winSweep = 0;
    stagePause = 0;
    dropBit = 0;
    dropTimer = 0;
    prevOk = { top: false, front: false, side: false };
    status.value = texts.status.ready(stage.budget);
    syncDrawState();
    persist();
  }

  function reportAfterEdit(placed: boolean): void {
    if (isDone(stage, mask)) {
      finishStage();
      return;
    }
    const floats = stage.overhangs && floatingMask(mask) !== 0;
    const bad = offendingMask(stage, mask) !== 0;
    if (floats) status.value = texts.status.floating;
    else if (bad) status.value = texts.status.overBuilt;
    else if (placed) status.value = texts.status.placed(popCount(mask), stage.budget);
    else status.value = texts.status.removed(popCount(mask), stage.budget);
    syncDrawState();
    persist();
  }

  function placeAt(x: number, y: number, z: number): boolean {
    if (x < 0 || x >= N || y < 0 || y >= N || z < 0 || z >= N) return false;
    if (hasBlock(mask, x, y, z)) return false;
    if (!stage.overhangs && y > 0 && !hasBlock(mask, x, y - 1, z)) {
      status.value = texts.status.needSupport;
      ctx.sound?.('error');
      return false;
    }
    if (stage.overhangs && !hasOrthogonalNeighbour(mask, x, y, z)) {
      status.value = texts.status.needSupport;
      ctx.sound?.('error');
      return false;
    }
    pushUndo(mask);
    const bit = vBit(x, y, z);
    mask |= bit;
    actions++;
    activeHint = null;
    dropBit = bit;
    dropTimer = 0.14;
    ctx.sound?.('wood');
    ctx.did?.('place');
    reportAfterEdit(true);
    return true;
  }

  function removeAt(x: number, y: number, z: number): boolean {
    if (!hasBlock(mask, x, y, z)) return false;
    if (!stage.overhangs && y + 1 < N && hasBlock(mask, x, y + 1, z)) {
      status.value = texts.status.cantRemoveSupport;
      ctx.sound?.('error');
      return false;
    }
    pushUndo(mask);
    mask &= ~vBit(x, y, z);
    actions++;
    activeHint = null;
    ctx.sound?.('tap');
    reportAfterEdit(false);
    return true;
  }

  function actOnColumn(x: number, z: number, forceRemove = false): void {
    const removing = forceRemove || tool === 'remove';
    if (stage.overhangs) {
      if (removing) removeAt(x, layer, z);
      else placeAt(x, layer, z);
      return;
    }
    if (removing) {
      const topY = topFilledY(mask, x, z);
      if (topY >= 0) removeAt(x, topY, z);
    } else {
      const empY = topEmptyY(mask, x, z);
      if (empY < 0) {
        status.value = texts.status.fullColumn;
        ctx.sound?.('error');
        return;
      }
      placeAt(x, empY, z);
    }
  }

  function triggerUndo(): void {
    if (undoStack.length === 0) return;
    mask = undoStack.pop()!;
    actions++;
    activeHint = null;
    status.value = texts.status.undone;
    ctx.sound?.('tap');
    ctx.did?.('undo');
    syncDrawState();
    persist();
  }

  function triggerClear(): void {
    if (mask === 0) return;
    pushUndo(mask);
    mask = 0;
    actions++;
    activeHint = null;
    status.value = texts.status.cleared;
    ctx.sound?.('tap');
    syncDrawState();
    persist();
  }

  function triggerHint(): void {
    if (activeHint && activeHint.kind !== 'none') {
      // Second tap applies the solver's exact move directly.
      const h = activeHint;
      activeHint = null;
      helped = true;
      if (h.kind === 'add') {
        if (stage.overhangs) layer = h.y;
        placeAt(h.x, h.y, h.z);
      } else {
        if (stage.overhangs) layer = h.y;
        removeAt(h.x, h.y, h.z);
      }
      if (!outcome.value && stagePause <= 0) status.value = texts.status.hintApplied;
      return;
    }
    if (hints >= MAX_HINTS) {
      status.value = texts.status.hintsSpent;
      ctx.sound?.('error');
      syncDrawState();
      return;
    }
    const next = hintFor(stage, mask);
    activeHint = next;
    hints++;
    helped = true;
    ctx.sound?.('brass');
    ctx.did?.('hint');
    if (next.kind === 'add') {
      if (stage.overhangs) layer = next.y;
      status.value = texts.status.hintAdd;
    } else if (next.kind === 'remove') {
      if (stage.overhangs) layer = next.y;
      status.value = texts.status.hintRemove;
    } else {
      status.value = texts.status.hintNone;
    }
    syncDrawState();
    persist();
  }

  function triggerButton(id: ControlId): void {
    if (id === 'place') {
      tool = 'place';
      status.value = texts.status.modePlace;
      ctx.sound?.('tap');
    } else if (id === 'remove') {
      tool = 'remove';
      status.value = texts.status.modeRemove;
      ctx.sound?.('tap');
      ctx.did?.('mode');
    } else if (id === 'undo') {
      triggerUndo();
      return;
    } else if (id === 'hint') {
      triggerHint();
      return;
    } else if (id === 'clear') {
      triggerClear();
      return;
    } else if (id === 'layer0' || id === 'layer1' || id === 'layer2') {
      layer = id === 'layer0' ? 0 : id === 'layer1' ? 1 : 2;
      status.value = texts.status.layerChanged(layer);
      ctx.sound?.('tap');
    }
    syncDrawState();
    persist();
  }

  function handleAction(action: Action, phase: 'down' | 'up'): void {
    if (phase !== 'down' || outcome.value) return;
    if (!keyboardActive) {
      keyboardActive = true;
      // The layer buttons come into sight: their row is reserved from then on, on an upright stage in 3D.
      if (scene3d && stage.overhangs && shapeNow?.upright) relayout();
    }
    // Key cancels any active touch gesture so its release plays nothing.
    downTarget = null;
    draggingOrbit = false;
    if (stagePause > 0) {
      advanceStage();
      return;
    }
    if (action === 'secondary') {
      if (focusedCell) actOnColumn(focusedCell.x, focusedCell.z, true);
      else triggerUndo();
      syncDrawState();
      return;
    }
    if (action === 'primary') {
      if (focusedBtn) {
        triggerButton(focusedBtn);
      } else if (focusedCell) {
        actOnColumn(focusedCell.x, focusedCell.z);
      } else {
        focusedCell = { x: 1, z: 1 };
      }
      syncDrawState();
      return;
    }

    // Arrow navigation seamlessly covers both the 3x3 plinth and all control buttons.
    const btnList: readonly ControlId[] = layersVisible()
      ? [...CONTROL_IDS, 'layer0', 'layer1', 'layer2']
      : CONTROL_IDS;
    if (focusedBtn !== null) {
      const idx = btnList.indexOf(focusedBtn);
      if (action === 'up' && idx === 0) {
        focusedBtn = null;
        focusedCell = { x: 1, z: 2 };
      } else if (action === 'right' || action === 'down') {
        focusedBtn = btnList[(idx + 1) % btnList.length];
      } else {
        focusedBtn = btnList[(idx - 1 + btnList.length) % btnList.length];
      }
      syncDrawState();
      return;
    }
    if (focusedCell === null) {
      focusedCell = { x: 1, z: 1 };
      syncDrawState();
      return;
    }
    if (action === 'left') focusedCell = { x: (focusedCell.x + N - 1) % N, z: focusedCell.z };
    else if (action === 'right') focusedCell = { x: (focusedCell.x + 1) % N, z: focusedCell.z };
    else if (action === 'up') focusedCell = { x: focusedCell.x, z: (focusedCell.z + N - 1) % N };
    else if (action === 'down') {
      if (focusedCell.z === N - 1) {
        focusedCell = null;
        focusedBtn = 'place';
      } else {
        focusedCell = { x: focusedCell.x, z: focusedCell.z + 1 };
      }
    }
    syncDrawState();
  }

  // Initial status message
  if (saved) status.value = texts.status.resumed;
  else if (ctx.prepared) status.value = texts.status.damaged;
  else status.value = texts.status.ready(stage.budget);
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
      shapeNow = shape;
      relayout();
    },
    field: () => {
      // Upright, the real outline: the board with its frame in 2D (`layout.field`), and in 3D the sculpture with
      // its panels as the eye frames it — not the padded stage rectangle, and not the scenery around it.
      if (layout.upright && scene3d) {
        const out: [number, number, number] = [0, 0, 0];
        let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
        for (const p of SCULPTURE_POINTS) {
          if (!projectWorldPoint(scene3d.camera, p[0], p[1], p[2], out)) return layout.field;
          minX = Math.min(minX, out[0]); maxX = Math.max(maxX, out[0]);
          minY = Math.min(minY, out[1]); maxY = Math.max(maxY, out[1]);
        }
        return [minX, minY, maxX, minY, maxX, maxY, minX, maxY];
      }
      return layout.field;
    },
    target3d(target: Rect) {
      // The tutorial targets are written for the box of `meta.view`: in another shape, point at the same thing there.
      const same = (a: Rect, b: Rect) => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
      if (same(target, uprightLayout.cellRects[0])) return { ...layout.cellRects[0] };
      for (const id of ['remove', 'hint', 'undo'] as const) {
        if (same(target, uprightLayout.buttons[id])) return { ...layout.buttons[id] };
      }
      return null;
    },
    input(event: InputEvent) {
      if (event.type === 'swipe') return;
      if (event.type === 'action') {
        handleAction(event.action, event.phase);
        return;
      }
      if (outcome.value) return;

      if (event.phase === 'cancel') {
        downTarget = null;
        draggingOrbit = false;
        syncDrawState();
        return;
      }

      if (event.phase === 'down') {
        focusedBtn = null;
        focusedCell = null;
        if (stagePause > 0) {
          advanceStage();
          return;
        }
        const btn = pickControl(layout, event.x, event.y, layersVisible());
        if (btn) {
          downTarget = { kind: 'btn', id: btn };
          syncDrawState();
          return;
        }
        const bp = pickBlueprint(layout, event.x, event.y);
        if (bp) {
          downTarget = { kind: 'bp', id: bp };
          return;
        }
        if (scene3d) {
          const hit = scene3d.pick(mask, event.x, event.y);
          if (hit) downTarget = { kind: 'scene', hit };
          else downTarget = { kind: 'orbit', x: event.x, y: event.y };
        } else {
          const cell = pickBoardCell(layout, event.x, event.y);
          if (cell) downTarget = { kind: 'cell2d', x: cell.x, z: cell.z };
        }
        return;
      }

      if (event.phase === 'move') {
        if (downTarget && downTarget.kind === 'orbit' && scene3d) {
          const dx = event.x - downTarget.x;
          const dy = event.y - downTarget.y;
          if (draggingOrbit || Math.hypot(dx, dy) > 6) {
            draggingOrbit = true;
            scene3d.orbitBy(-dx * 0.011, dy * 0.008);
            downTarget = { kind: 'orbit', x: event.x, y: event.y };
          }
        }
        return;
      }

      // Pointer up: tap counts ONLY when lifted on the same target where it began.
      const started = downTarget;
      const wasOrbit = draggingOrbit;
      downTarget = null;
      draggingOrbit = false;
      syncDrawState();
      if (!started || wasOrbit) return;

      if (started.kind === 'btn') {
        const now = pickControl(layout, event.x, event.y, layersVisible());
        if (now === started.id) triggerButton(started.id);
        return;
      }
      if (started.kind === 'bp') {
        const now = pickBlueprint(layout, event.x, event.y);
        if (now === started.id && scene3d) scene3d.alignToBlueprint(started.id);
        return;
      }
      if (started.kind === 'cell2d') {
        const now = pickBoardCell(layout, event.x, event.y);
        if (now && now.x === started.x && now.z === started.z) actOnColumn(now.x, now.z);
        return;
      }
      if (started.kind === 'scene' && scene3d) {
        const now = scene3d.pick(mask, event.x, event.y);
        if (!now) return;
        if (started.hit.kind === 'block' && now.kind === 'block') {
          if (now.x === started.hit.x && now.y === started.hit.y && now.z === started.hit.z) {
            if (tool === 'remove') {
              removeAt(now.x, now.y, now.z);
            } else {
              placeAt(now.x + now.nx, now.y + now.ny, now.z + now.nz);
            }
          }
        } else if (started.hit.kind === 'plinth' && now.kind === 'plinth') {
          if (now.x === started.hit.x && now.z === started.hit.z) {
            if (stage.overhangs) {
              if (tool === 'remove') removeAt(now.x, 0, now.z);
              else placeAt(now.x, 0, now.z);
            } else {
              actOnColumn(now.x, now.z);
            }
          }
        }
      }
    },
    update(dt: number) {
      time += dt;
      drawState.time = time;
      if (dropTimer > 0) dropTimer = Math.max(0, dropTimer - dt);
      if (stagePause > 0) {
        stagePause -= dt;
        winSweep = Math.max(0, stagePause / 0.45);
        drawState.winSweep = winSweep;
        if (stagePause <= 0) advanceStage();
      } else if (outcome.value && winSweep > 0) {
        winSweep = Math.max(0, winSweep - dt * 0.7);
        drawState.winSweep = winSweep;
      }
    },
    render(r) {
      drawView2D(r, drawState, !scene3d, layersVisible());
    },
    render3d: scene3d
      ? (r3) => scene3d.draw(r3, stage, mask, proj, prevOk, activeHint, focusedCell, dropBit, dropTimer, winSweep, 1 / 60)
      : undefined,
    dispose() {
      downTarget = null;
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
    return total > 0 ? texts.kept(fmt(total)) : '';
  },
  cover: {
    box: drawBox,
    play({ wait }) {
      wait(0.1);
    },
  },
};

export default module;
