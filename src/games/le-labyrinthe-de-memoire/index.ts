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
import { approach } from '../../gl3d/camera';
import { SceneRenderer } from '../../gl3d/renderer';
import { drawBox } from './box';
import {
  CONTROL_IDS,
  type ControlId,
  makeLayout,
  pickCell,
  pickControl,
  VIEW,
  WIDE_HEIGHT,
} from './layout';
import {
  bestStarsOf,
  CELL_COUNT,
  cellBit,
  cellIdx,
  cellX,
  cellY,
  decodeProgress,
  decodeSave,
  encodeProgress,
  encodeSave,
  GRID,
  isLevelId,
  isWallBetween,
  type LevelId,
  MAX_CHALKS,
  MAX_FLINTS,
  MAX_UNDO,
  pickRoundVaults,
  RELIGHT_SECONDS,
  ROUND_STAGES,
  type RoundPhase,
  sentryAt,
  solveVault,
  starsForVault,
  TUTORIAL_EMPTY,
  TUTORIAL_STEP1,
  type UndoEntry,
  VAULTS,
  WALL_COUNT,
  wallBitBetween,
  withBestStars,
} from './rules';
import { texts } from './texts';
import { type DrawState, drawView2D } from './view2d';
import { createSceneView3D } from './view3d';

const fmt = (n: number): string => new Intl.NumberFormat(locale()).format(n);
const cellWorldX = (idx: number): number => cellX(idx) - (GRID - 1) * 0.5;
const cellWorldZ = (idx: number): number => cellY(idx) - (GRID - 1) * 0.5;
const uprightLayout = makeLayout();
const TUTORIAL_CELL_IDX = cellIdx(1, 0);

const sameRect = (a: Rect, b: Rect): boolean =>
  a === b || (a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height);

const meta: GameMeta = {
  id: 'le-labyrinthe-de-memoire',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: texts.rules,
  players: 1,
  view: VIEW,
  wide: { height: WIDE_HEIGHT },
  categories: ['memoire'],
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
      target: uprightLayout.cellRects[TUTORIAL_CELL_IDX],
      action: 'step',
    },
    { ...texts.tutorial[1], target: uprightLayout.buttons.flint, action: 'flint' },
    { ...texts.tutorial[2], target: uprightLayout.buttons.chalk, action: 'chalk' },
    {
      ...texts.tutorial[3],
      start: { options: { vue: '2d', niveau: 'facile' }, prepared: TUTORIAL_STEP1 },
      target: uprightLayout.buttons.undo,
      action: 'undo',
    },
  ],
};

function create(ctx: GameContext): GameInstance {
  const is3d = ctx.options.vue !== '2d';
  const scene3d = is3d ? createSceneView3D() : null;

  const saved = ctx.prepared ? decodeSave(ctx.prepared) : null;
  const optLevel = ctx.options.niveau;
  const level: LevelId = saved ? saved.level : isLevelId(optLevel) ? optLevel : 'facile';
  const roundVaults: readonly [number, number, number] = saved
    ? saved.roundVaults
    : pickRoundVaults(level, ctx.random);

  let stagePos = saved ? saved.stagePos : 0;
  let vault = VAULTS[roundVaults[stagePos]];
  let layout = makeLayout();
  scene3d?.fit(layout);

  let pos = saved ? saved.pos : vault.start;
  let nextSwitch = saved ? saved.nextSwitch : 0;
  let sentryPhase: 0 | 1 = saved ? saved.sentryPhase : 0;
  let flintsLeft = saved ? saved.flintsLeft : MAX_FLINTS;
  let chalksLeft = saved ? saved.chalksLeft : MAX_CHALKS;
  let steps = saved ? saved.steps : 0;
  let totalSteps = saved ? saved.totalSteps : 0;
  let totalStars = saved ? saved.totalStars : 0;
  let phase: RoundPhase = saved ? saved.phase : 'flash';
  let flashLeft = saved ? saved.flashLeft : vault.flashSeconds;
  let lastFlashCheckpoint = flashLeft;
  let relight = false;
  let knownWallsLo = saved ? saved.knownWallsLo : 0;
  let knownWallsHi = saved ? saved.knownWallsHi : 0;
  let knownSentries = saved ? saved.knownSentries : 0;
  let chalksMask = saved ? saved.chalksMask : 0;
  let visitedMask = saved ? saved.visitedMask : cellBit(pos);
  let undoStack: UndoEntry[] = saved ? saved.undo.slice() : [];

  let prog = decodeProgress(ctx.progress ?? '');
  const status = signal('');
  const hintSig = signal('');
  const score = signal<number | null>(totalStars);
  const outcome = signal<Outcome | null>(null);
  const progress = signal(encodeProgress(prog));
  const chapter = signal<Chapter>({
    name: texts.stageNames[vault.nameIndex],
    count: texts.stageCount(stagePos + 1, ROUND_STAGES),
  });
  const saves = signal('');
  const projected = new Float32Array(CELL_COUNT * 4);

  let focusedBtn: ControlId | null = null;
  let focusedCell = -1;
  let hintCell = -1;
  let bumpCell = -1;
  let bumpTimer = 0;
  let rippleCell = -1;
  let rippleTimer = 0;
  let stagePause = 0;
  let time = 0;
  let pawnX = cellWorldX(pos);
  let pawnZ = cellWorldZ(pos);
  let downTarget: { kind: 'btn'; id: ControlId } | { kind: 'cell'; idx: number } | null = null;

  const drawState: DrawState = {
    layout,
    vault,
    pos,
    nextSwitch,
    sentryPhase,
    phase,
    flashLeft,
    relight,
    knownWallsLo,
    knownWallsHi,
    knownSentries,
    chalksMask,
    visitedMask,
    flintsLeft,
    chalksLeft,
    totalStars,
    canUndo: undoStack.length > 0,
    hintCell,
    focusedBtn: null,
    focusedCell: -1,
    pressedBtn: null,
    bumpCell: -1,
    bumpTimer: 0,
    rippleCell: -1,
    rippleTimer: 0,
    time: 0,
    flintText: texts.btn.flint(flintsLeft),
    chalkText: texts.btn.chalk(chalksLeft),
    badgeFlints: texts.hud.flints(flintsLeft),
    badgeChalks: texts.hud.chalks(chalksLeft),
    badgeSwitches: texts.hud.switches(nextSwitch, vault.switches.length),
    badgeStars: texts.hud.stars(totalStars),
    projected,
  };

  function syncDrawState(): void {
    drawState.layout = layout;
    drawState.vault = vault;
    drawState.pos = pos;
    drawState.nextSwitch = nextSwitch;
    drawState.sentryPhase = sentryPhase;
    drawState.phase = phase;
    drawState.flashLeft = flashLeft;
    drawState.relight = relight;
    drawState.knownWallsLo = knownWallsLo;
    drawState.knownWallsHi = knownWallsHi;
    drawState.knownSentries = knownSentries;
    drawState.chalksMask = chalksMask;
    drawState.visitedMask = visitedMask;
    drawState.flintsLeft = flintsLeft;
    drawState.chalksLeft = chalksLeft;
    drawState.totalStars = totalStars;
    drawState.canUndo = undoStack.length > 0;
    drawState.hintCell = hintCell;
    drawState.focusedBtn = focusedBtn;
    drawState.focusedCell = focusedCell;
    drawState.pressedBtn = downTarget?.kind === 'btn' ? downTarget.id : null;
    drawState.bumpCell = bumpCell;
    drawState.bumpTimer = bumpTimer;
    drawState.rippleCell = rippleCell;
    drawState.rippleTimer = rippleTimer;
    drawState.flintText = texts.btn.flint(flintsLeft);
    drawState.chalkText = texts.btn.chalk(chalksLeft);
    drawState.badgeFlints = texts.hud.flints(flintsLeft);
    drawState.badgeChalks = texts.hud.chalks(chalksLeft);
    drawState.badgeSwitches = texts.hud.switches(nextSwitch, vault.switches.length);
    drawState.badgeStars = texts.hud.stars(totalStars);
    score.value = totalStars;
    chapter.value = {
      name: texts.stageNames[vault.nameIndex],
      count: texts.stageCount(stagePos + 1, ROUND_STAGES),
    };
    if (phase === 'flash') hintSig.value = texts.hint.flash;
    else if (hintCell >= 0) hintSig.value = texts.hint.followArrow;
    else if (nextSwitch >= vault.switches.length) hintSig.value = texts.hint.exitOpen;
    else if (vault.sentries.length > 0) hintSig.value = texts.hint.waitBeat;
    else hintSig.value = texts.hint.walk;
  }

  function persist(): void {
    if (outcome.value || stagePause > 0) return;
    saves.value = encodeSave({
      level,
      roundVaults,
      stagePos,
      pos,
      nextSwitch,
      sentryPhase,
      flintsLeft,
      chalksLeft,
      steps,
      totalSteps,
      totalStars,
      phase,
      flashLeft,
      knownWallsLo,
      knownWallsHi,
      knownSentries,
      chalksMask,
      visitedMask,
      undo: undoStack,
    });
  }

  function revealWall(fromIdx: number, toIdx: number): void {
    const bit = wallBitBetween(fromIdx, toIdx);
    if (bit < 0) return;
    if (bit < WALL_COUNT) knownWallsLo |= 1 << bit;
    else knownWallsHi |= 1 << (bit - WALL_COUNT);
  }

  function advanceStage(): void {
    stagePos++;
    vault = VAULTS[roundVaults[stagePos]];
    pos = vault.start;
    nextSwitch = 0;
    sentryPhase = 0;
    flintsLeft = MAX_FLINTS;
    chalksLeft = MAX_CHALKS;
    steps = 0;
    phase = 'flash';
    flashLeft = vault.flashSeconds;
    lastFlashCheckpoint = flashLeft;
    relight = false;
    knownWallsLo = 0;
    knownWallsHi = 0;
    knownSentries = 0;
    chalksMask = 0;
    visitedMask = cellBit(pos);
    undoStack = [];
    hintCell = -1;
    bumpCell = -1;
    bumpTimer = 0;
    stagePause = 0;
    pawnX = cellWorldX(pos);
    pawnZ = cellWorldZ(pos);
    status.value = texts.status.flashStart;
    syncDrawState();
    persist();
  }

  function finishVault(): void {
    const earned = starsForVault(MAX_FLINTS - flintsLeft);
    totalStars += earned;
    totalSteps += steps;
    hintCell = -1;
    downTarget = null;
    ctx.sound?.('bell');

    if (stagePos + 1 >= ROUND_STAGES) {
      prog = withBestStars(prog, level, totalStars);
      progress.value = encodeProgress(prog);
      saves.value = '';
      // A won round is updated no more: the pawn is put on the exit before the last picture.
      pawnX = cellWorldX(pos);
      pawnZ = cellWorldZ(pos);
      outcome.value = {
        result: 'won',
        score: totalStars,
        message: texts.outcomeWon(fmt(totalStars), fmt(totalSteps)),
      };
      status.value = outcome.value.message;
      syncDrawState();
      return;
    }

    const nextVault = VAULTS[roundVaults[stagePos + 1]];
    saves.value = encodeSave({
      level,
      roundVaults,
      stagePos: stagePos + 1,
      pos: nextVault.start,
      nextSwitch: 0,
      sentryPhase: 0,
      flintsLeft: MAX_FLINTS,
      chalksLeft: MAX_CHALKS,
      steps: 0,
      totalSteps,
      totalStars,
      phase: 'flash',
      flashLeft: nextVault.flashSeconds,
      knownWallsLo: 0,
      knownWallsHi: 0,
      knownSentries: 0,
      chalksMask: 0,
      visitedMask: cellBit(nextVault.start),
      undo: [],
    });
    status.value = texts.status.stageClear(texts.stageNames[vault.nameIndex], earned);
    stagePause = 0.5;
    syncDrawState();
  }

  function tryStepTo(targetIdx: number): void {
    if (outcome.value || stagePause > 0) return;
    if (phase === 'flash') {
      phase = 'walk';
      flashLeft = 0;
      lastFlashCheckpoint = 0;
      relight = false;
    }
    rippleCell = targetIdx;
    rippleTimer = 0.28;

    const dx = cellX(targetIdx) - cellX(pos);
    const dy = cellY(targetIdx) - cellY(pos);
    const dist = Math.abs(dx) + Math.abs(dy);

    // Tapping own square lets one sentry beat pass cleanly.
    if (dist === 0) {
      const nextP = (1 - sentryPhase) as 0 | 1;
      if (sentryAt(vault, pos, nextP) >= 0) {
        knownSentries |= nextP === 0 ? 1 : 2;
        bumpCell = pos;
        bumpTimer = 0.35;
        ctx.sound?.('error');
        status.value = texts.status.beamBump;
        syncDrawState();
        persist();
        return;
      }
      undoStack.push({ pos, nextSwitch, sentryPhase, steps });
      if (undoStack.length > MAX_UNDO) undoStack.shift();
      sentryPhase = nextP;
      steps++;
      hintCell = -1;
      ctx.sound?.('tap');
      status.value = texts.status.waited;
      syncDrawState();
      persist();
      return;
    }

    // If a distant cell is tapped, step 1 square in its primary cardinal direction.
    let stepIdx = targetIdx;
    if (dist > 1) {
      const sx = cellX(pos) + (Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : 0);
      const sy = cellY(pos) + (Math.abs(dy) > Math.abs(dx) ? Math.sign(dy) : 0);
      stepIdx = cellIdx(sx, sy);
    }

    if (isWallBetween(vault, pos, stepIdx)) {
      revealWall(pos, stepIdx);
      bumpCell = stepIdx;
      bumpTimer = 0.32;
      ctx.sound?.('bump');
      status.value = dist > 1 ? texts.status.farTap : texts.status.wallBump;
      syncDrawState();
      persist();
      return;
    }

    const nextP = (1 - sentryPhase) as 0 | 1;
    if (sentryAt(vault, stepIdx, nextP) >= 0) {
      knownSentries |= nextP === 0 ? 1 : 2;
      bumpCell = stepIdx;
      bumpTimer = 0.35;
      ctx.sound?.('warn');
      status.value = texts.status.beamBump;
      syncDrawState();
      persist();
      return;
    }

    undoStack.push({ pos, nextSwitch, sentryPhase, steps });
    if (undoStack.length > MAX_UNDO) undoStack.shift();
    pos = stepIdx;
    sentryPhase = nextP;
    steps++;
    visitedMask |= cellBit(pos);
    hintCell = -1;
    ctx.did?.('step');
    ctx.sound?.('step');

    if (nextSwitch < vault.switches.length && vault.switches[nextSwitch] === pos) {
      nextSwitch++;
      ctx.sound?.('brass');
      status.value = texts.status.switchHit(nextSwitch, vault.switches.length);
      syncDrawState();
      persist();
      return;
    }
    const outOfOrder = vault.switches.indexOf(pos);
    if (outOfOrder > nextSwitch) {
      status.value = texts.status.switchOrder(nextSwitch + 1);
      syncDrawState();
      persist();
      return;
    }

    if (pos === vault.exit) {
      if (nextSwitch >= vault.switches.length) {
        finishVault();
        return;
      }
      status.value = texts.status.exitLocked(nextSwitch + 1);
      syncDrawState();
      persist();
      return;
    }

    status.value = texts.status.moved(nextSwitch, vault.switches.length);
    syncDrawState();
    persist();
  }

  function triggerFlint(): void {
    if (flintsLeft <= 0) {
      ctx.sound?.('error');
      status.value = texts.status.flintEmpty;
      syncDrawState();
      return;
    }
    flintsLeft--;
    phase = 'flash';
    relight = true;
    flashLeft = RELIGHT_SECONDS;
    lastFlashCheckpoint = flashLeft;
    ctx.did?.('flint');
    ctx.sound?.('brass');
    status.value = texts.status.flintUsed(flintsLeft);
    syncDrawState();
    persist();
  }

  function triggerChalk(): void {
    const bit = cellBit(pos);
    if ((chalksMask & bit) !== 0) {
      chalksMask &= ~bit;
      ctx.sound?.('tap');
      ctx.did?.('chalk');
      status.value = texts.status.chalkCleared;
      syncDrawState();
      persist();
      return;
    }
    if (chalksLeft <= 0) {
      ctx.sound?.('error');
      status.value = texts.status.chalkEmpty;
      syncDrawState();
      return;
    }
    chalksLeft--;
    chalksMask |= bit;
    ctx.sound?.('pickup');
    ctx.did?.('chalk');
    status.value = texts.status.chalkPlaced(chalksLeft);
    syncDrawState();
    persist();
  }

  function triggerHint(): void {
    const sol = solveVault(vault, pos, nextSwitch, sentryPhase);
    if (!sol || sol.path.length === 0) return;
    hintCell = sol.path[0];
    ctx.sound?.('high');
    status.value = texts.status.hintShown;
    syncDrawState();
  }

  function triggerUndo(): void {
    if (undoStack.length === 0) return;
    const prev = undoStack.pop()!;
    pos = prev.pos;
    nextSwitch = prev.nextSwitch;
    sentryPhase = prev.sentryPhase;
    steps = prev.steps;
    hintCell = -1;
    ctx.did?.('undo');
    ctx.sound?.('tap');
    status.value = texts.status.undone;
    syncDrawState();
    persist();
  }

  function triggerButton(id: ControlId): void {
    if (id === 'flint') triggerFlint();
    else if (id === 'chalk') triggerChalk();
    else if (id === 'hint') triggerHint();
    else triggerUndo();
  }

  function handleAction(action: Action, phaseEvt: 'down' | 'up'): void {
    if (phaseEvt !== 'down' || outcome.value) return;
    // Key cancels any active touch gesture so its release plays nothing.
    downTarget = null;
    if (stagePause > 0) {
      advanceStage();
      return;
    }
    if (action === 'secondary') {
      triggerUndo();
      return;
    }
    if (action === 'primary') {
      if (focusedBtn !== null) triggerButton(focusedBtn);
      else if (focusedCell >= 0) tryStepTo(focusedCell);
      else focusedCell = pos;
      syncDrawState();
      return;
    }

    if (focusedBtn !== null) {
      const idx = CONTROL_IDS.indexOf(focusedBtn);
      if (action === 'up' && idx === 0) {
        focusedBtn = null;
        focusedCell = pos;
      } else if (action === 'right' || action === 'down') {
        focusedBtn = CONTROL_IDS[(idx + 1) % CONTROL_IDS.length];
      } else {
        focusedBtn = CONTROL_IDS[(idx - 1 + CONTROL_IDS.length) % CONTROL_IDS.length];
      }
      syncDrawState();
      return;
    }

    if (focusedCell < 0) {
      focusedCell = pos;
    }
    const cx = cellX(focusedCell);
    const cy = cellY(focusedCell);
    if (action === 'left') focusedCell = cellIdx((cx + GRID - 1) % GRID, cy);
    else if (action === 'right') focusedCell = cellIdx((cx + 1) % GRID, cy);
    else if (action === 'up') focusedCell = cellIdx(cx, (cy + GRID - 1) % GRID);
    else if (action === 'down') {
      if (cy === GRID - 1) {
        focusedBtn = 'flint';
      } else {
        focusedCell = cellIdx(cx, cy + 1);
      }
    }
    syncDrawState();
  }

  if (saved) status.value = texts.status.resumed;
  else if (ctx.prepared) status.value = texts.status.damaged;
  else status.value = phase === 'flash' ? texts.status.flashStart : texts.status.walkStart;
  syncDrawState();
  persist();

  return {
    status,
    score,
    outcome,
    hint: hintSig,
    chapter,
    saves,
    progress,
    fit(shape: GameShape) {
      layout = makeLayout(shape);
      drawState.layout = layout;
      scene3d?.fit(layout);
    },
    field: () => layout.field,
    target3d(target: Rect): Rect | null {
      if (sameRect(target, uprightLayout.buttons.flint)) return layout.buttons.flint;
      if (sameRect(target, uprightLayout.buttons.chalk)) return layout.buttons.chalk;
      if (sameRect(target, uprightLayout.buttons.hint)) return layout.buttons.hint;
      if (sameRect(target, uprightLayout.buttons.undo)) return layout.buttons.undo;
      if (sameRect(target, uprightLayout.cellRects[TUTORIAL_CELL_IDX])) {
        return scene3d ? scene3d.cellRect(TUTORIAL_CELL_IDX) : layout.cellRects[TUTORIAL_CELL_IDX];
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
        syncDrawState();
        return;
      }
      if (event.phase === 'down') {
        focusedBtn = null;
        focusedCell = -1;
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
        const hit = scene3d
          ? scene3d.pick(event.x, event.y)
          : pickCell(layout, event.x, event.y);
        if (hit >= 0) downTarget = { kind: 'cell', idx: hit };
        return;
      }
      if (event.phase === 'move') return;

      // Pointer up: counts only if lifted on the same target where it began.
      const started = downTarget;
      downTarget = null;
      syncDrawState();
      if (!started) return;

      if (started.kind === 'btn') {
        if (pickControl(layout, event.x, event.y) === started.id) triggerButton(started.id);
        return;
      }
      const now = scene3d
        ? scene3d.pick(event.x, event.y)
        : pickCell(layout, event.x, event.y);
      if (now === started.idx) tryStepTo(started.idx);
    },
    update(dt: number) {
      if (outcome.value || !Number.isFinite(dt) || dt <= 0) return;
      time += dt;
      drawState.time = time;
      pawnX = approach(pawnX, cellWorldX(pos), 12, dt);
      pawnZ = approach(pawnZ, cellWorldZ(pos), 12, dt);
      if (bumpTimer > 0) {
        bumpTimer = Math.max(0, bumpTimer - dt);
        drawState.bumpTimer = bumpTimer;
      }
      if (rippleTimer > 0) {
        rippleTimer = Math.max(0, rippleTimer - dt);
        drawState.rippleTimer = rippleTimer;
      }
      if (stagePause > 0) {
        stagePause -= dt;
        if (stagePause <= 0) advanceStage();
        return;
      }
      if (phase === 'flash') {
        flashLeft -= dt;
        if (flashLeft <= 0) {
          phase = 'walk';
          flashLeft = 0;
          lastFlashCheckpoint = 0;
          relight = false;
          status.value = texts.status.walkStart;
          syncDrawState();
          persist();
        } else if (lastFlashCheckpoint - flashLeft >= 0.1) {
          lastFlashCheckpoint = flashLeft;
          drawState.flashLeft = flashLeft;
          persist();
        }
      }
    },
    render(r) {
      if (scene3d) scene3d.projectCells(projected);
      drawView2D(r, drawState, !scene3d);
    },
    render3d: scene3d
      ? (r3) =>
          scene3d.draw(
            r3,
            vault,
            pos,
            nextSwitch,
            sentryPhase,
            phase,
            knownWallsLo,
            knownWallsHi,
            knownSentries,
            chalksMask,
            visitedMask,
            hintCell,
            focusedCell,
            bumpCell,
            bumpTimer,
            pawnX,
            pawnZ,
          )
      : undefined,
    dispose() {
      if (phase === 'flash' && !outcome.value && stagePause <= 0 && flashLeft < lastFlashCheckpoint) {
        lastFlashCheckpoint = flashLeft;
        persist();
      }
      downTarget = null;
    },
  };
}

const gameModule: GameModule = {
  meta,
  create,
  scene: SceneRenderer,
  kept(raw: string): string {
    const best = bestStarsOf(decodeProgress(raw));
    return best > 0 ? texts.kept(fmt(best)) : '';
  },
  cover: {
    box: drawBox,
    play({ wait }) {
      wait(0.2);
    },
  },
};

export default gameModule;
