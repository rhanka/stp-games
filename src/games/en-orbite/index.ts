import { signal } from '@preact/signals';
import type { Action, GameContext, GameInstance, GameModule, Outcome } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import { drawBox } from './box';
import {
  BUTTON_IDS,
  type ButtonId,
  inside,
  layoutOf,
  screenVecToMap,
  upright,
  VIEW,
  WIDE,
} from './layout';
import { levelOf } from './levels';
import {
  ANGLE_STEP,
  type ChapterId,
  createFlightState,
  decodeProgress,
  decodeSave,
  type DiffId,
  DT,
  encodeSave,
  flight,
  type FlightState,
  FORCE_STEPS,
  HINTS_PER_ROUND,
  initFlightState,
  type Launch,
  LEVELS_PER_CHAPTER,
  LOST_PAUSE,
  MAX_STEPS,
  MIN_FORCE,
  PREVIEW_TIME,
  recordBest,
  RING_RADIUS,
  roundAngle,
  roundForce,
  roundLaunch,
  SAMPLE_EVERY,
  starsFor,
  stepFlight,
  totalStarsOf,
  WIN_PAUSE,
} from './rules';
import { texts } from './texts';
import { drawOrrery2D, drawOverlay, type DrawState } from './view2d';
import { drawOrrery3D, orreryCamera } from './view3d';

const id = 'en-orbite';
const DEFAULT_LAUNCH: Launch = { angle: 0, force: 0.55 };
const DRAG_DEAD_ZONE = 6;
const ARROW_REPEAT_WINDOW = 0.4;
const ARROW_FAST_FROM = 4;
const ARROW_FAST_MULT = 5;
const LIVE_PATH_FLOATS = (Math.floor(MAX_STEPS / SAMPLE_EVERY) + 2) * 2;

function parseChapter(raw: string | undefined): ChapterId {
  if (raw === '2') return 2;
  if (raw === '3') return 3;
  if (raw === '4') return 4;
  return 1;
}

function parseDiff(raw: string | undefined): DiffId {
  if (raw === 'moyen') return 'moyen';
  if (raw === 'difficile') return 'difficile';
  return 'facile';
}

function create(ctx: GameContext): GameInstance {
  const solid = ctx.options.vue !== '2d';
  const teaching = !!ctx.did;
  const loaded = !teaching ? decodeSave(ctx.prepared) : null;

  const chapter: ChapterId = loaded ? loaded.chapter : parseChapter(ctx.options.chapitre);
  const diff: DiffId = loaded ? loaded.diff : parseDiff(ctx.options.niveau);
  const ringRadius = RING_RADIUS[diff];
  const previewSteps = Math.round(PREVIEW_TIME[diff] / DT);

  let levelIndex = loaded ? loaded.levelIndex : 0;
  let level = levelOf(chapter, levelIndex);
  let tries = loaded ? loaded.tries : 0;
  let chapterTries = loaded ? (loaded.chapterTries ?? loaded.tries) : 0;
  const stars = loaded ? loaded.stars.slice() : Array<number>(LEVELS_PER_CHAPTER).fill(0);
  let hintsLeft = loaded ? loaded.hintsLeft : HINTS_PER_ROUND;
  let lastLaunch: Launch | null = loaded ? loaded.lastLaunch : null;
  let lastPath: number[] =
    lastLaunch &&
    (!loaded?.live ||
      lastLaunch.angle !== loaded.live.launch.angle ||
      lastLaunch.force !== loaded.live.launch.force)
      ? flight(level, lastLaunch, { ringRadius }).path
      : [];

  let phase: 'aim' | 'fly' | 'lost' | 'won' = 'aim';
  let aimLaunch: Launch = DEFAULT_LAUNCH;
  let previewPath: number[] = flight(level, aimLaunch, { maxSteps: previewSteps, ringRadius }).path;
  let hintShown = Boolean(loaded?.hintShown);
  let finished = false;
  let pauseTimer = 0;

  // Live flight state: one reusable simulation state and one typed trail buffer.
  let liveLaunch: Launch | null = null;
  let liveSteps = 0;
  let liveAcc = 0;
  let craftX = level.launch.x;
  let craftY = level.launch.y;
  let craftVx = 0;
  let craftVy = 0;
  let collectedMask = 0;
  let collectedCount = 0;
  let hitDust = false;
  const liveSim: FlightState = createFlightState(level, DEFAULT_LAUNCH, ringRadius);
  const livePath = new Float64Array(LIVE_PATH_FLOATS);
  let liveSampledLen = 0;
  let livePathLen = 0;

  // Controls state.
  let pointerActive = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragStartAim: Launch = DEFAULT_LAUNCH;
  let dragMoved = false;
  let hadPulled = false;
  let lastArrow: Action | null = null;
  let lastArrowTime = -Infinity;
  let arrowStreak = 0;
  let btnFocus: ButtonId | null = null;
  let pressed: ButtonId | null = null;

  let layout = upright;
  let camera = orreryCamera(layout);
  let time = 0;

  const status = signal(loaded ? texts.resumed : texts.start);
  const score = signal<number | null>(totalStarsOf(stars));
  const outcome = signal<Outcome | null>(null);
  const tension = signal(0);
  const saves = signal('');
  const progress = signal(ctx.progress ?? '');

  const persist = () => {
    if (teaching || finished) return;
    const wonWait = phase === 'won' && levelIndex + 1 < LEVELS_PER_CHAPTER;
    saves.value = encodeSave({
      chapter,
      levelIndex: wonWait ? levelIndex + 1 : levelIndex,
      diff,
      tries: wonWait ? 0 : tries,
      stars,
      hintsLeft,
      lastLaunch: wonWait ? null : lastLaunch,
      live: phase === 'fly' && liveLaunch ? { launch: liveLaunch, steps: liveSteps } : null,
      hintShown: wonWait ? false : hintShown,
      chapterTries,
    });
  };

  const refreshPreview = () => {
    previewPath = flight(level, aimLaunch, { maxSteps: previewSteps, ringRadius }).path;
  };

  const beginLiveSim = (launch: Launch) => {
    initFlightState(liveSim, level, launch, ringRadius);
    craftX = liveSim.x;
    craftY = liveSim.y;
    craftVx = liveSim.vx;
    craftVy = liveSim.vy;
    collectedMask = 0;
    collectedCount = 0;
    hitDust = false;
    liveSteps = 0;
    liveAcc = 0;
    livePath[0] = liveSim.x;
    livePath[1] = liveSim.y;
    liveSampledLen = 2;
    livePathLen = 2;
  };

  const resetCraftToLaunch = () => {
    craftX = level.launch.x;
    craftY = level.launch.y;
    craftVx = 0;
    craftVy = 0;
    collectedMask = 0;
    collectedCount = 0;
    hitDust = false;
    liveSampledLen = 0;
    livePathLen = 0;
    liveSteps = 0;
    liveAcc = 0;
    liveLaunch = null;
    tension.value = 0;
  };

  const startLevel = (idx: number, resetHistory: boolean) => {
    levelIndex = idx;
    level = levelOf(chapter, levelIndex);
    tries = resetHistory ? 0 : tries;
    if (resetHistory) {
      lastLaunch = null;
      lastPath = [];
      hintShown = false;
    }
    phase = 'aim';
    aimLaunch = DEFAULT_LAUNCH;
    lastArrow = null;
    arrowStreak = 0;
    resetCraftToLaunch();
    refreshPreview();
  };

  const finishFlight = (won: boolean, reason: 'ring' | 'body' | 'out' | 'time' | 'none') => {
    // The launch that a reload draws as the attempt before: only once its flight has ended.
    if (liveLaunch) lastLaunch = liveLaunch;
    lastPath.length = livePathLen;
    for (let i = 0; i < livePathLen; i++) lastPath[i] = livePath[i];
    if (won) {
      phase = 'won';
      pauseTimer = 0;
      const allBeacons = collectedCount === level.beacons.length;
      const earned = starsFor(true, allBeacons, tries, level.par);
      if (earned > stars[levelIndex]) stars[levelIndex] = earned;
      score.value = totalStarsOf(stars);
      tension.value = 1;
      ctx.sound?.('bell', 0, 4);
      ctx.sound?.('bell', 0.12, 7);
      ctx.sound?.('bell', 0.24, 10);
      status.value = texts.levelWon(earned, levelIndex + 1, LEVELS_PER_CHAPTER);
      if (levelIndex + 1 >= LEVELS_PER_CHAPTER) {
        const total = totalStarsOf(stars);
        const maxStars = LEVELS_PER_CHAPTER * 3;
        const prev = decodeProgress(progress.value)[chapter]?.[diff];
        const isBest = prev === undefined || total > prev;
        progress.value = recordBest(progress.value, chapter, diff, total);
        saves.value = '';
        finished = true;
        outcome.value = {
          result: 'won',
          score: total,
          message: texts.won(chapter, total, maxStars, chapterTries, isBest),
        };
      } else {
        persist();
      }
    } else {
      phase = 'lost';
      pauseTimer = 0;
      tension.value = 0;
      ctx.sound?.(reason === 'body' ? 'thud' : 'low');
      status.value = reason === 'body' ? texts.lostBody : reason === 'out' ? texts.lostOut : texts.lostTime;
      persist();
    }
  };

  const stepLiveFlight = (targetSteps: number, silent: boolean) => {
    if (!liveLaunch) return;
    const prevMask = collectedMask;
    const prevDust = hitDust;
    const capped = Math.min(MAX_STEPS, Math.max(liveSteps, Math.floor(targetSteps)));
    while (liveSim.steps < capped && liveSim.status === 'partial') {
      stepFlight(level, liveSim);
      if (liveSim.steps % SAMPLE_EVERY === 0 && liveSampledLen + 2 <= livePath.length) {
        livePath[liveSampledLen++] = liveSim.x;
        livePath[liveSampledLen++] = liveSim.y;
      }
    }
    craftX = liveSim.x;
    craftY = liveSim.y;
    craftVx = liveSim.vx;
    craftVy = liveSim.vy;
    liveSteps = liveSim.steps;
    collectedMask = liveSim.collectedMask;
    collectedCount = liveSim.collectedCount;
    livePathLen = liveSampledLen;
    if (
      (livePathLen < 2 || livePath[livePathLen - 2] !== liveSim.x || livePath[livePathLen - 1] !== liveSim.y) &&
      livePathLen + 2 <= livePath.length
    ) {
      livePath[livePathLen] = liveSim.x;
      livePath[livePathLen + 1] = liveSim.y;
      livePathLen += 2;
    }
    const d = Math.hypot(level.target.x - craftX, level.target.y - craftY);
    tension.value = Math.max(0, Math.min(1, 1 - d / 11));

    if (!silent) {
      if (collectedMask !== prevMask) {
        ctx.sound?.('bell', 0, 2 + collectedCount * 2);
      }
      if (liveSim.hitDustStep >= 0 && !prevDust) {
        hitDust = true;
        ctx.sound?.('puff');
      }
    } else {
      hitDust = liveSim.hitDustStep >= 0;
    }

    if (liveSim.status === 'won') {
      finishFlight(true, 'ring');
    } else if (liveSim.status === 'lost') {
      finishFlight(false, liveSim.reason);
    }
  };

  const doLaunch = (raw: Launch) => {
    if (phase !== 'aim' || finished || outcome.value) return;
    const q = roundLaunch(raw);
    aimLaunch = q;
    tries++;
    chapterTries++;
    liveLaunch = q;
    beginLiveSim(q);
    lastArrow = null;
    arrowStreak = 0;
    phase = 'fly';
    status.value = texts.flying;
    ctx.sound?.('brass');
    ctx.did?.('launch');
    persist();
  };

  const doHint = () => {
    if (phase === 'won' || finished || outcome.value) return;
    if (hintShown) {
      status.value = texts.hintShown(hintsLeft);
      ctx.sound?.('glass', 0, 5);
      ctx.did?.('hint');
      return;
    }
    if (hintsLeft <= 0) {
      status.value = texts.noHint;
      ctx.sound?.('warn');
      return;
    }
    hintsLeft--;
    hintShown = true;
    status.value = texts.hintShown(hintsLeft);
    ctx.sound?.('glass', 0, 5);
    ctx.did?.('hint');
    persist();
  };

  const doReset = () => {
    if (phase === 'won' || finished || outcome.value) return;
    phase = 'aim';
    pauseTimer = 0;
    lastArrow = null;
    arrowStreak = 0;
    resetCraftToLaunch();
    refreshPreview();
    status.value = texts.restarted;
    ctx.sound?.('flip');
    ctx.did?.('reset');
    persist();
  };

  const pressButton = (b: ButtonId) => {
    if (b === 'hint') doHint();
    else doReset();
  };

  const onAction = (action: Action) => {
    // Any key press cancels an active touch gesture.
    if (pointerActive) {
      pointerActive = false;
      dragMoved = false;
      hadPulled = false;
      aimLaunch = dragStartAim;
      refreshPreview();
    }
    if (action === 'secondary') {
      doReset();
      return;
    }
    if (btnFocus) {
      lastArrow = null;
      arrowStreak = 0;
      const idx = BUTTON_IDS.indexOf(btnFocus);
      if (action === 'left' || action === 'right') {
        btnFocus = BUTTON_IDS[(idx + 1) % BUTTON_IDS.length];
      } else if (action === 'up') {
        btnFocus = null;
      } else if (action === 'primary') {
        pressButton(btnFocus);
      }
      return;
    }
    if (action === 'primary') {
      lastArrow = null;
      arrowStreak = 0;
      if (phase === 'aim') doLaunch(aimLaunch);
      return;
    }
    if (phase !== 'aim') return;
    const isArrow = action === 'left' || action === 'right' || action === 'up' || action === 'down';
    if (isArrow && action === lastArrow && time - lastArrowTime < ARROW_REPEAT_WINDOW) {
      arrowStreak++;
    } else {
      arrowStreak = isArrow ? 1 : 0;
    }
    lastArrow = isArrow ? action : null;
    lastArrowTime = time;
    const mult = arrowStreak >= ARROW_FAST_FROM ? ARROW_FAST_MULT : 1;
    const angleStep = ANGLE_STEP * mult;
    const forceStep = mult / FORCE_STEPS;
    if (action === 'left') {
      aimLaunch = roundLaunch({ angle: aimLaunch.angle - angleStep, force: aimLaunch.force });
      refreshPreview();
    } else if (action === 'right') {
      aimLaunch = roundLaunch({ angle: aimLaunch.angle + angleStep, force: aimLaunch.force });
      refreshPreview();
    } else if (action === 'up') {
      aimLaunch = roundLaunch({ angle: aimLaunch.angle, force: aimLaunch.force + forceStep });
      refreshPreview();
    } else if (action === 'down') {
      if (aimLaunch.force <= MIN_FORCE + 1e-6) {
        lastArrow = null;
        arrowStreak = 0;
        btnFocus = 'hint';
      } else {
        aimLaunch = roundLaunch({ angle: aimLaunch.angle, force: aimLaunch.force - forceStep });
        refreshPreview();
      }
    }
  };

  // Restore live flight immediately when resuming a saved mid-flight round.
  if (loaded?.live) {
    phase = 'fly';
    liveLaunch = loaded.live.launch;
    beginLiveSim(liveLaunch);
    stepLiveFlight(loaded.live.steps, true);
  }
  if (loaded && !finished) persist();

  const ds: DrawState = {
    level,
    chapter,
    levelIndex,
    tries,
    starsEarned: totalStarsOf(stars),
    hintsLeft,
    ringRadius,
    phase,
    aiming: pointerActive,
    aimLaunch,
    lastLaunch,
    lastPath,
    previewPath,
    hintShown,
    craftX,
    craftY,
    craftVx,
    craftVy,
    flightTime: liveSteps * DT,
    collectedMask,
    livePath,
    livePathLen,
    btnFocus,
    pressed,
    time,
  };

  const syncDraw = () => {
    ds.level = level;
    ds.chapter = chapter;
    ds.levelIndex = levelIndex;
    ds.tries = tries;
    ds.starsEarned = totalStarsOf(stars);
    ds.hintsLeft = hintsLeft;
    ds.ringRadius = ringRadius;
    ds.phase = phase;
    ds.aiming = pointerActive;
    ds.aimLaunch = aimLaunch;
    ds.lastLaunch = lastLaunch;
    ds.lastPath = lastPath;
    ds.previewPath = previewPath;
    ds.hintShown = hintShown;
    ds.craftX = craftX;
    ds.craftY = craftY;
    ds.craftVx = craftVx;
    ds.craftVy = craftVy;
    ds.flightTime = liveSteps * DT;
    ds.collectedMask = collectedMask;
    ds.livePath = livePath;
    ds.livePathLen = livePathLen;
    ds.btnFocus = btnFocus;
    ds.pressed = pressed;
    ds.time = time;
  };

  const mapVec = { x: 0, y: 0 };

  return {
    status,
    score,
    outcome,
    tension,
    saves,
    progress,
    input(ev) {
      if (finished || outcome.value || ev.type === 'swipe') return;
      if (ev.type === 'action') {
        if (ev.phase === 'down') onAction(ev.action);
        return;
      }
      const { phase: ph, x, y } = ev;
      if (ph === 'down') {
        btnFocus = null;
        lastArrow = null;
        arrowStreak = 0;
        const btn = BUTTON_IDS.find((k) => inside(layout.buttons[k], x, y));
        if (btn) {
          pressed = btn;
          return;
        }
        if (phase === 'aim' && inside(layout.board, x, y)) {
          pointerActive = true;
          dragStartX = x;
          dragStartY = y;
          dragStartAim = aimLaunch;
          dragMoved = false;
          hadPulled = false;
        }
      } else if (ph === 'move') {
        if (!pointerActive || phase !== 'aim') return;
        const sdx = dragStartX - x;
        const sdy = dragStartY - y;
        if (Math.hypot(sdx, sdy) < DRAG_DEAD_ZONE) {
          if (dragMoved) {
            dragMoved = false;
            aimLaunch = dragStartAim;
            refreshPreview();
            status.value = texts.pullCancelled;
          }
          return;
        }
        dragMoved = true;
        hadPulled = true;
        screenVecToMap(layout, sdx, sdy, mapVec);
        const angle = roundAngle((Math.atan2(mapVec.x, -mapVec.y) * 180) / Math.PI);
        const force = roundForce(Math.hypot(mapVec.x, mapVec.y) / 95);
        aimLaunch = { angle, force };
        status.value = texts.aiming;
        refreshPreview();
      } else {
        if (ph === 'up' && pressed) {
          const hit = BUTTON_IDS.find((k) => inside(layout.buttons[k], x, y));
          if (hit === pressed) pressButton(pressed);
        } else if (ph === 'up' && pointerActive && phase === 'aim') {
          const sdx = dragStartX - x;
          const sdy = dragStartY - y;
          if (Math.hypot(sdx, sdy) >= DRAG_DEAD_ZONE && (dragMoved || hadPulled)) {
            screenVecToMap(layout, sdx, sdy, mapVec);
            const angle = roundAngle((Math.atan2(mapVec.x, -mapVec.y) * 180) / Math.PI);
            const force = roundForce(Math.hypot(mapVec.x, mapVec.y) / 95);
            doLaunch({ angle, force });
          } else if (dragMoved || hadPulled) {
            aimLaunch = dragStartAim;
            refreshPreview();
            status.value = texts.pullCancelled;
          }
        } else if (ph === 'cancel' && pointerActive && phase === 'aim' && (dragMoved || hadPulled)) {
          aimLaunch = dragStartAim;
          refreshPreview();
          status.value = texts.pullCancelled;
        }
        pointerActive = false;
        dragMoved = false;
        hadPulled = false;
        pressed = null;
      }
    },
    update(dt) {
      time += dt;
      if (finished || outcome.value) return;
      if (phase === 'fly' && liveLaunch) {
        liveAcc += dt;
        const addSteps = Math.floor(liveAcc / DT);
        if (addSteps > 0) {
          liveAcc -= addSteps * DT;
          stepLiveFlight(liveSteps + addSteps, false);
          if (phase === 'fly' && liveSteps % 15 === 0) persist();
        }
      } else if (phase === 'lost') {
        pauseTimer += dt;
        if (pauseTimer >= LOST_PAUSE) {
          phase = 'aim';
          resetCraftToLaunch();
          refreshPreview();
          status.value = texts.start;
          persist();
        }
      } else if (phase === 'won') {
        pauseTimer += dt;
        if (pauseTimer >= WIN_PAUSE && levelIndex + 1 < LEVELS_PER_CHAPTER) {
          startLevel(levelIndex + 1, true);
          status.value = texts.start;
          persist();
        }
      }
    },
    fit(shape) {
      layout = layoutOf(shape);
      camera = orreryCamera(layout);
    },
    field: () => [
      layout.board.x,
      layout.board.y,
      layout.board.x + layout.board.width,
      layout.board.y,
      layout.board.x + layout.board.width,
      layout.board.y + layout.board.height,
      layout.board.x,
      layout.board.y + layout.board.height,
    ],
    render3d: solid
      ? (r3) => {
          syncDraw();
          drawOrrery3D(
            r3,
            camera,
            ds,
            layout.wide,
            `${Math.round(layout.board.x)},${Math.round(layout.board.y)},${Math.round(layout.board.width)},${Math.round(layout.board.height)}`,
          );
        }
      : undefined,
    render(r) {
      syncDraw();
      if (!solid) drawOrrery2D(r, layout, ds);
      drawOverlay(r, layout, ds);
    },
    dispose() {
      if (!finished && saves.value) persist();
      pointerActive = false;
      pressed = null;
    },
  };
}

const tut = texts.tutorial;
const game: GameModule = {
  scene: SceneRenderer,
  create,
  kept: (p) => texts.kept(decodeProgress(p)),
  cover: {
    box: drawBox,
    area: { x: 0, y: 120, size: 360 },
    play: ({ wait }) => wait(0.1),
  },
  meta: {
    id,
    title: texts.title,
    summary: texts.summary,
    learning: texts.learning,
    rules: texts.rules,
    players: 1,
    hands: 'one',
    educational: true,
    categories: ['adresse', 'reflexion'],
    energy: 'calm',
    view: VIEW,
    wide: WIDE,
    around: true,
    options: [
      {
        id: 'chapitre',
        label: texts.chapter.label,
        choices: [
          { value: '1', label: '1' },
          { value: '2', label: '2' },
          { value: '3', label: '3' },
          { value: '4', label: '4' },
        ],
        default: '1',
      },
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
        id: 'vue',
        label: texts.view,
        choices: [
          { value: '2d', label: '2D' },
          { value: '3d', label: '3D' },
        ],
        default: '3d',
      },
    ],
    tutorial: [
      {
        ...tut[0],
        start: { prepared: 'tut' },
        target: { x: 148, y: 399, width: 64, height: 64 },
        action: 'launch',
      },
      {
        ...tut[1],
        start: { prepared: 'tut' },
        target: upright.buttons.hint,
        action: 'hint',
      },
      {
        ...tut[2],
        start: { prepared: 'tut' },
        target: upright.buttons.reset,
        action: 'reset',
      },
    ],
  },
};

export default game;
