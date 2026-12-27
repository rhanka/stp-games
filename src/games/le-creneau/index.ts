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
import { worded } from '../../core/words';
import { SceneRenderer } from '../../gl3d/renderer';
import { drawBox } from './box';
import { CONTROL_ORDER, type ControlId, makeLayout, pickControl, VIEW } from './layout';
import {
  checkpointOf,
  type Checkpoint,
  createCarState,
  decodeProgress,
  decodeSave,
  DT,
  encodeProgress,
  encodeSave,
  isLevelId,
  isParked,
  type LevelId,
  pickRoundStages,
  resetControls,
  restoreCheckpoint,
  ROUND_STAGES,
  STAGES,
  starsForStage,
  stepCar,
  tapDrive,
  tapSteer,
  totalProgressStars,
} from './rules';
import { texts } from './texts';
import { type DrawState, drawOverlay } from './view2d';
import { createSceneView3D } from './view3d';

const fmt = (n: number) => new Intl.NumberFormat(locale()).format(n);

const LIVE_SAVE_DIST_SQ = 0.01 * 0.01;
const LIVE_SAVE_ANGLE = 0.05;
const LIVE_SAVE_INTERVAL = 0.02;

const uprightLayout = makeLayout();

const meta: GameMeta = {
  id: 'le-creneau',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: texts.rules,
  players: 1,
  view: VIEW,
  wide: { height: VIEW.height },
  categories: ['adresse'],
  educational: true,
  energy: 'calm',
  fingers: 2,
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
    { ...texts.tutorial[0], target: uprightLayout.buttons.right, action: 'steer' },
    { ...texts.tutorial[1], target: uprightLayout.buttons.forward, action: 'forward' },
    { ...texts.tutorial[2], target: uprightLayout.buttons.reverse, action: 'reverse' },
    { ...texts.tutorial[3], target: uprightLayout.buttons.undo, action: 'undo' },
  ],
};

function create(ctx: GameContext): GameInstance {
  const is3d = ctx.options.vue !== '2d';
  const scene3d = is3d ? createSceneView3D() : null;
  let layout = makeLayout();
  scene3d?.fit(layout);

  const saved = ctx.prepared ? decodeSave(ctx.prepared) : null;
  const optLevel = ctx.options.niveau;
  const level: LevelId = saved ? saved.level : isLevelId(optLevel) ? optLevel : 'facile';
  const roundStages = saved ? saved.roundStages : pickRoundStages(level, Math.floor(ctx.random() * 1000));
  let stagePos = saved ? saved.stagePos : 0;
  let stage = STAGES[roundStages[stagePos]];
  const car = createCarState(stage.start);
  let undoStack: Checkpoint[] = saved ? saved.undo : [];
  let hints = saved ? saved.hints : 0;
  let helped = saved ? saved.helped : false;
  let totalMoves = saved ? saved.totalMoves : 0;
  let totalScrapes = saved ? saved.totalScrapes : 0;
  let totalStars = saved ? saved.totalStars : 0;

  if (saved) {
    car.x = saved.x;
    car.z = saved.z;
    car.theta = saved.theta;
    car.v = 0; // Always resume with controls released and stopped safely
    car.delta = saved.delta;
    car.targetDelta = saved.targetDelta;
    car.manoeuvres = saved.manoeuvres;
    car.scrapes = saved.scrapes;
    car.gearDir = saved.gearDir;
    car.gearDist = saved.gearDist;
    car.bumpedStrict = stage.level === 'difficile' && saved.scrapes > 0;
    resetControls(car);
  }

  const prog = decodeProgress(ctx.progress ?? '');
  const status = signal('');
  const hint = signal('');
  const outcome = signal<Outcome | null>(null);
  const saves = signal('');
  const progress = signal(encodeProgress(prog));
  const chapter = signal<Chapter>({ name: texts.stageNames[stage.nameIndex], count: texts.hud.stageWord(stagePos + 1, ROUND_STAGES) });

  let showHint = false;
  let stagePause = 0;
  let time = 0;
  let lastDt = DT;
  let focused: ControlId | null = null;
  const owners = new Map<number, ControlId>();

  // Cached draw strings (rebuilt only on state change, never inside render)
  const drawState: DrawState = {
    layout,
    stage,
    car,
    canUndo: undoStack.length > 0,
    showHint: false,
    focused: null,
    pressed: null,
    hudText: '',
    gearText: texts.hud.neutralMark,
    movesText: '',
    scrapesText: '',
    lockGlow: 0,
    time: 0,
  };

  function refreshHud(): void {
    drawState.stage = stage;
    drawState.canUndo = undoStack.length > 0;
    drawState.showHint = showHint;
    drawState.focused = focused;
    let pressedId: ControlId | null = null;
    for (const id of owners.values()) {
      pressedId = id;
      break;
    }
    drawState.pressed = pressedId;
    drawState.movesText = texts.hud.movesWord(car.manoeuvres);
    drawState.scrapesText = texts.hud.scrapesWord(car.scrapes);
    drawState.gearText =
      car.gearDir < 0 || car.heldDrive < 0 || car.pulseDir < 0
        ? texts.hud.reverseMark
        : car.gearDir > 0 || car.heldDrive > 0 || car.pulseDir > 0
          ? texts.hud.driveMark
          : texts.hud.neutralMark;
    chapter.value = { name: texts.stageNames[stage.nameIndex], count: texts.hud.stageWord(stagePos + 1, ROUND_STAGES) };
    hint.value = stage.level === 'difficile' ? texts.hintMsg.strict : texts.hintMsg.guide(stage.berth.orientation === 'exact');
  }

  let savedX = car.x;
  let savedZ = car.z;
  let savedTheta = car.theta;
  let liveSaveTimer = 0;

  function persist(): void {
    if (outcome.value || stagePause > 0) return;
    savedX = car.x;
    savedZ = car.z;
    savedTheta = car.theta;
    liveSaveTimer = 0;
    saves.value = encodeSave({
      level,
      roundStages,
      stagePos,
      x: car.x,
      z: car.z,
      theta: car.theta,
      v: car.v,
      delta: car.delta,
      targetDelta: car.targetDelta,
      manoeuvres: car.manoeuvres,
      scrapes: car.scrapes,
      hints,
      helped,
      gearDir: car.gearDir,
      gearDist: car.gearDist,
      totalMoves,
      totalScrapes,
      totalStars,
      undo: undoStack,
    });
  }

  function saveLive(): void {
    if (car.v !== 0) persist();
  }

  const doc = typeof document !== 'undefined' ? document : null;
  const win = typeof window !== 'undefined' ? window : null;
  const onHidden = (): void => {
    if (doc?.hidden) saveLive();
  };
  const onKeyPause = (event: KeyboardEvent): void => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'Escape' || event.code === 'KeyP') saveLive();
  };
  const onFocusOut = (event: FocusEvent): void => {
    if (typeof HTMLCanvasElement !== 'undefined' && event.target instanceof HTMLCanvasElement) saveLive();
  };
  if (doc) {
    doc.addEventListener('visibilitychange', onHidden);
    doc.addEventListener('freeze', saveLive);
    doc.addEventListener('focusout', onFocusOut);
  }
  if (win) {
    win.addEventListener('pagehide', saveLive);
    win.addEventListener('blur', saveLive);
    win.addEventListener('keydown', onKeyPause);
  }

  function vehicleName(): string {
    return texts.vehicles[stage.vehicle];
  }

  function setStatusReady(): void {
    status.value = texts.status.ready(vehicleName(), stage.berth.orientation === 'exact');
  }

  function syncHeldControls(): void {
    let steer: -1 | 0 | 1 = 0;
    let drive: -1 | 0 | 1 = 0;
    for (const id of owners.values()) {
      if (id === 'left') steer = -1;
      else if (id === 'right') steer = 1;
      else if (id === 'reverse') drive = -1;
      else if (id === 'forward') drive = 1;
    }
    car.heldSteer = steer;
    car.heldDrive = drive;
  }

  function releaseAll(): void {
    owners.clear();
    syncHeldControls();
  }

  function undoLeg(): void {
    if (undoStack.length === 0) {
      ctx.did?.('undo');
      return;
    }
    const cp = undoStack.pop()!;
    restoreCheckpoint(car, cp);
    releaseAll();
    status.value = texts.status.undone;
    ctx.sound?.('move');
    ctx.did?.('undo');
    refreshHud();
    persist();
  }

  function resetStage(): void {
    const fresh = createCarState(stage.start);
    Object.assign(car, fresh);
    undoStack = [];
    showHint = false;
    stagePause = 0;
    releaseAll();
    setStatusReady();
    ctx.sound?.('move');
    refreshHud();
    persist();
  }

  function triggerControlDown(id: ControlId): void {
    if (id === 'left') {
      tapSteer(car, -1);
      ctx.sound?.('crank');
    } else if (id === 'right') {
      tapSteer(car, 1);
      ctx.sound?.('crank');
      ctx.did?.('steer');
    } else if (id === 'reverse') {
      tapDrive(car, -1);
      ctx.sound?.('tap');
      ctx.did?.('reverse');
    } else if (id === 'forward') {
      tapDrive(car, 1);
      ctx.sound?.('tap');
      ctx.did?.('forward');
    } else if (id === 'undo') {
      undoLeg();
    } else if (id === 'hint') {
      showHint = !showHint;
      if (showHint) {
        hints++;
        helped = true;
        status.value = texts.status.hintShown;
      } else {
        setStatusReady();
      }
      ctx.sound?.('pickup');
    } else if (id === 'reset') {
      resetStage();
    }
    refreshHud();
  }

  function completeStage(): void {
    const earned = starsForStage(stage, car.scrapes, car.manoeuvres, helped);
    totalStars += earned;
    totalMoves += car.manoeuvres;
    totalScrapes += car.scrapes;
    if (earned > prog.stars[stage.index]) {
      prog.stars[stage.index] = earned;
      progress.value = encodeProgress(prog);
    }
    ctx.sound?.('pickup');

    if (stagePos + 1 >= ROUND_STAGES) {
      // Publish outcome immediately so quitting never gives a move back.
      saves.value = '';
      releaseAll();
      car.pulseTicks = 0;
      car.pulseDir = 0;
      car.v = 0;
      outcome.value = {
        result: 'won',
        message: texts.outcomeWon(fmt(totalStars), fmt(totalMoves), fmt(totalScrapes)),
      };
      status.value = outcome.value.message;
      refreshHud();
      return;
    }

    const nextPos = stagePos + 1;
    const nextStage = STAGES[roundStages[nextPos]];
    saves.value = encodeSave({
      level,
      roundStages,
      stagePos: nextPos,
      x: nextStage.start.x,
      z: nextStage.start.z,
      theta: nextStage.start.theta,
      v: 0,
      delta: 0,
      targetDelta: 0,
      manoeuvres: 0,
      scrapes: 0,
      hints,
      helped: false,
      gearDir: 0,
      gearDist: 0,
      totalMoves,
      totalScrapes,
      totalStars,
      undo: [],
    });

    status.value = texts.status.stageClear(texts.stageNames[stage.nameIndex]);
    stagePause = 0.55;
    refreshHud();
  }

  function advanceStage(): void {
    stagePos++;
    stage = STAGES[roundStages[stagePos]];
    const fresh = createCarState(stage.start);
    Object.assign(car, fresh);
    undoStack = [];
    showHint = false;
    helped = false;
    stagePause = 0;
    releaseAll();
    setStatusReady();
    refreshHud();
    persist();
  }

  // Initial status & save message
  if (saved) {
    status.value = car.bumpedStrict ? texts.status.bumpStrict : texts.status.resumed;
  } else if (ctx.prepared) {
    status.value = texts.status.damaged;
  } else {
    setStatusReady();
  }
  refreshHud();

  function handleAction(action: Action, phase: 'down' | 'up'): void {
    if (outcome.value) return;
    if (phase === 'up') {
      if (action === 'left') owners.delete(-1);
      else if (action === 'right') owners.delete(-2);
      else if (action === 'up') owners.delete(-3);
      else if (action === 'down') owners.delete(-4);
      syncHeldControls();
      saveLive();
      refreshHud();
      return;
    }
    if (stagePause > 0) {
      advanceStage();
      return;
    }
    for (const key of owners.keys()) {
      if (key >= 0) owners.delete(key);
    }
    syncHeldControls();
    if (action === 'left') {
      focused = 'left';
      owners.delete(-1);
      owners.set(-1, 'left');
      triggerControlDown('left');
      syncHeldControls();
    } else if (action === 'right') {
      focused = 'right';
      owners.delete(-2);
      owners.set(-2, 'right');
      triggerControlDown('right');
      syncHeldControls();
    } else if (action === 'up') {
      focused = 'forward';
      owners.delete(-3);
      owners.set(-3, 'forward');
      triggerControlDown('forward');
      syncHeldControls();
    } else if (action === 'down') {
      focused = 'reverse';
      owners.delete(-4);
      owners.set(-4, 'reverse');
      triggerControlDown('reverse');
      syncHeldControls();
    } else if (action === 'secondary') {
      undoLeg();
    } else if (action === 'primary') {
      if (focused) {
        triggerControlDown(focused);
      } else {
        const wasMoving = car.v !== 0;
        car.v = 0;
        car.pulseTicks = 0;
        car.pulseDir = 0;
        if (wasMoving) persist();
        const idx = CONTROL_ORDER.indexOf('right');
        focused = CONTROL_ORDER[idx];
      }
    }
    refreshHud();
  }

  return {
    status,
    score: signal(null),
    outcome,
    hint,
    chapter,
    saves,
    progress,
    fit(shape: GameShape) {
      layout = makeLayout(shape);
      drawState.layout = layout;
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
        owners.delete(finger);
        syncHeldControls();
        saveLive();
        refreshHud();
        return;
      }
      if (event.phase === 'up') {
        const owned = owners.get(finger);
        owners.delete(finger);
        syncHeldControls();
        saveLive();
        if (owned && pickControl(layout, event.x, event.y) === owned) {
          // Released on same target: clean end of press.
          refreshHud();
          return;
        }
        refreshHud();
        return;
      }
      if (event.phase === 'down') {
        if (stagePause > 0) {
          advanceStage();
          return;
        }
        const hit = pickControl(layout, event.x, event.y);
        if (!hit) return;
        // One finger owns one control until lift; ignore second finger on same control.
        for (const [other, id] of owners.entries()) {
          if (other !== finger && id === hit) return;
        }
        focused = null;
        owners.set(finger, hit);
        triggerControlDown(hit);
        syncHeldControls();
        refreshHud();
      }
    },
    update(dt: number) {
      lastDt = dt;
      time += dt;
      drawState.time = time;
      if (outcome.value) {
        drawState.lockGlow = 1;
        return;
      }
      if (stagePause > 0) {
        stagePause -= dt;
        drawState.lockGlow = Math.min(1, stagePause * 2);
        if (stagePause <= 0) advanceStage();
        return;
      }

      const prevManoeuvres = car.manoeuvres;
      const prevScrapes = car.scrapes;
      const prevGear = car.gearDir;
      const prevV = car.v;
      stepCar(car, stage, dt, () => {
        undoStack.push(checkpointOf(car));
        if (undoStack.length > 40) undoStack.shift();
      });

      const motorLevel = Math.abs(car.v) > 0.05 ? 0.14 + 0.34 * (Math.abs(car.v) / 5.2) : 0;
      if (motorLevel > 0) ctx.hold?.('motor', motorLevel, 0.8 + 0.35 * (Math.abs(car.v) / 5.2));

      drawState.lockGlow = isParked(car, stage) ? Math.min(1, car.parkTimer / 0.45) : 0;

      let needPersist = false;
      if (car.lastEvent === 'kerb') {
        status.value = texts.status.kerbBrush;
        ctx.sound?.('rubber');
        needPersist = true;
      } else if (car.lastEvent === 'bump') {
        status.value = stage.level === 'difficile' ? texts.status.bumpStrict : texts.status.bumpFree;
        ctx.sound?.('bump');
        needPersist = true;
      } else if (car.lastEvent === 'parked') {
        completeStage();
        return;
      } else if (isParked(car, stage) && car.parkTimer > 0.05) {
        status.value = texts.status.locking;
      }

      if (prevManoeuvres !== car.manoeuvres || prevScrapes !== car.scrapes || prevGear !== car.gearDir) {
        refreshHud();
        needPersist = true;
      } else if (prevV !== 0 && car.v === 0) {
        needPersist = true;
      }
      if (!needPersist && car.v !== 0) {
        liveSaveTimer += dt;
        const dx = car.x - savedX;
        const dz = car.z - savedZ;
        if (
          dx * dx + dz * dz >= LIVE_SAVE_DIST_SQ ||
          Math.abs(car.theta - savedTheta) >= LIVE_SAVE_ANGLE ||
          liveSaveTimer >= LIVE_SAVE_INTERVAL
        ) {
          needPersist = true;
        }
      }
      if (needPersist) persist();
      void worded;
    },
    render(r) {
      drawOverlay(r, drawState, !is3d);
    },
    render3d: scene3d
      ? (r3) => scene3d.draw(r3, stage, car, showHint, drawState.lockGlow, time, lastDt)
      : undefined,
    dispose() {
      releaseAll();
      if (doc) {
        doc.removeEventListener('visibilitychange', onHidden);
        doc.removeEventListener('freeze', saveLive);
        doc.removeEventListener('focusout', onFocusOut);
      }
      if (win) {
        win.removeEventListener('pagehide', saveLive);
        win.removeEventListener('blur', saveLive);
        win.removeEventListener('keydown', onKeyPause);
      }
    },
  };
}

const module: GameModule = {
  meta,
  create,
  scene: SceneRenderer,
  kept(raw: string): string {
    const data = decodeProgress(raw);
    const total = totalProgressStars(data);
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
