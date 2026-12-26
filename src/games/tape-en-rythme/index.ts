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
  TutorialStep,
} from '../../core/contract';
import { locale } from '../../core/i18n';
import { worded } from '../../core/words';
import { SceneRenderer } from '../../gl3d/renderer';
import { drawBox } from './box';
import { ALL_TRACKS, type CueLane, LEVELS, MAIN_TRACKS } from './charts';
import { type ControlId, makeLayout, pickTarget, UPRIGHT_LAYOUT, VIEW, WIDE } from './layout';
import {
  accuracyOf,
  CALIBRATION_TAPS,
  calibratorOffsetMs,
  cancelHold,
  clearHold,
  createCalibrator,
  createPlayState,
  decodeProgress,
  decodeSave,
  encodeProgress,
  encodeSave,
  isHandsKey,
  isLevelKey,
  isTrackKey,
  judgedBeatOf,
  type JudgeEvent,
  meanErrorMs,
  OFFSET_CHOICES,
  parseOffsetMs,
  regripHold,
  releaseLane,
  resumePlayState,
  slotIndex,
  starsForAccuracy,
  startCalibrator,
  stepCalibrator,
  stepPlay,
  strike,
  tapCalibrator,
  totalBestScore,
  totalMainStars,
} from './rules';
import { texts } from './texts';
import { type DrawState, drawOverlay3D, drawView2D } from './view2d';
import { createView3D } from './view3d';

const fmt = (n: number): string => new Intl.NumberFormat(locale()).format(n);

const TUTORIAL_START = { options: { vue: '2d', morceau: 'atelier', niveau: 'facile', mains: 'deux' } };

const tutorialSteps: TutorialStep[] = [
  { ...texts.tutorial[0], start: TUTORIAL_START, target: UPRIGHT_LAYOUT.leftZone, action: 'left' },
  { ...texts.tutorial[1], target: UPRIGHT_LAYOUT.rightZone, action: 'right' },
  { ...texts.tutorial[2], target: UPRIGHT_LAYOUT.buttons.guide, action: 'guide' },
  { ...texts.tutorial[3], target: UPRIGHT_LAYOUT.buttons.calibrate, action: 'calibrate' },
];

const meta: GameMeta = {
  id: 'tape-en-rythme',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: [...texts.rules],
  players: 1,
  fingers: 2,
  educational: true,
  categories: ['adresse'],
  energy: 'lively',
  view: VIEW,
  wide: WIDE,
  options: [
    {
      id: 'niveau',
      label: texts.optionLevel,
      default: 'facile',
      choices: LEVELS.map((value) => ({ value, label: texts.levels[value] })),
    },
    {
      id: 'morceau',
      label: texts.optionTrack,
      default: 'atelier',
      choices: ALL_TRACKS.map((value) => ({ value, label: texts.tracks[value] })),
    },
    {
      id: 'decalage',
      label: texts.optionOffset,
      default: '0',
      choices: OFFSET_CHOICES.map((value) => ({ value, label: `${value} ms` })),
    },
    {
      id: 'mains',
      label: texts.optionHands,
      default: 'deux',
      choices: [
        { value: 'deux', label: texts.hands.deux },
        { value: 'une', label: texts.hands.une },
      ],
    },
    {
      id: 'vue',
      label: texts.optionView,
      default: '3d',
      choices: [
        { value: '2d', label: texts.views[0] },
        { value: '3d', label: texts.views[1] },
      ],
    },
  ],
  tutorial: tutorialSteps,
};

function create(ctx: GameContext): GameInstance {
  const prog = decodeProgress(ctx.progress ?? '');
  const saved = ctx.prepared ? decodeSave(ctx.prepared) : null;
  const optTrack = ctx.options.morceau;
  const optLevel = ctx.options.niveau;
  const optHands = ctx.options.mains;
  const optOffset = ctx.options.decalage;

  const track = saved ? saved.track : isTrackKey(optTrack) ? optTrack : 'atelier';
  const level = saved ? saved.level : isLevelKey(optLevel) ? optLevel : 'facile';
  const mains = saved ? saved.mains : isHandsKey(optHands) ? optHands : 'deux';
  const chosenOffset = optOffset && optOffset !== '0' ? parseOffsetMs(optOffset) : prog.offsetMs;
  const dayIndex = saved ? saved.dayIndex : Math.floor(ctx.random() * 30);

  const play = saved ? resumePlayState(saved) : createPlayState(track, level, chosenOffset, mains, dayIndex);
  const cal = createCalibrator(play.chart.tempo);

  const is3d = ctx.options.vue !== '2d';
  let layout = makeLayout();
  const view3d = is3d ? createView3D(layout) : null;

  const status = signal(
    saved
      ? texts.statusResumed(texts.tracks[play.chart.track])
      : ctx.prepared
        ? texts.statusDamaged
        : texts.statusReady(texts.tracks[play.chart.track]),
  );
  const score = signal<number | null>(play.score);
  const outcome = signal<Outcome | null>(null);
  const hint = signal(worded(mains === 'une' ? texts.hintOneHand : texts.hintPlay));
  const chapter = signal<Chapter>({
    name: texts.tracks[play.chart.track],
    count: `${Math.min(play.chart.bars, Math.floor(play.beat / play.chart.barBeats) + 1)}/${play.chart.bars}`,
  });
  const tension = signal(0);
  const saves = signal(saved ? encodeSave(play) : '');
  const progress = signal(encodeProgress(prog));

  let guideOn = false;
  let lastBarSaved = saved ? saved.barIndex : 0;
  let lastScoreShown = play.score;
  let lastComboShown = play.combo;
  let lastBarShown = -1;
  let lastJudgeShown: string | null = null;
  let lastCalShown = -1;

  // Fixed 2-finger ownership slots (zero allocations).
  let downBtn: ControlId | null = null;
  let downBtnFinger = -1;
  const fingerLane: [number, number] = [-1, -1];
  const keyDown: [boolean, boolean] = [false, false];
  const events: JudgeEvent[] = [];

  const ds: DrawState = {
    layout,
    play,
    cal,
    guideOn: false,
    pressedBtn: null,
    downL: false,
    downR: false,
    timeSec: 0,
    aheadSec: 0,
    hudPointsText: `${texts.hudPoints} ${fmt(play.score)}`,
    hudStreakText: `${texts.hudStreak} ${play.combo}`,
    hudJudgeText: '',
    hudCalText: texts.hudCalibrating(0, CALIBRATION_TAPS),
  };

  function syncHud(): void {
    if (play.score !== lastScoreShown) {
      lastScoreShown = play.score;
      score.value = play.score;
      ds.hudPointsText = `${texts.hudPoints} ${fmt(play.score)}`;
    }
    if (play.combo !== lastComboShown) {
      lastComboShown = play.combo;
      ds.hudStreakText = `${texts.hudStreak} ${play.combo}`;
    }
    const bar = Math.min(play.chart.bars, Math.floor(play.beat / play.chart.barBeats) + 1);
    if (bar !== lastBarShown) {
      lastBarShown = bar;
      chapter.value = { name: texts.tracks[play.chart.track], count: `${bar}/${play.chart.bars}` };
      tension.value = Math.max(0, Math.min(1, play.beat / play.chart.totalBeats));
      if (!outcome.value && play.cadenceLeft < 0 && bar > lastBarSaved && bar < play.chart.bars) {
        lastBarSaved = bar;
        saves.value = encodeSave(play);
      }
    }
    const jKey = play.lastJudge ?? '';
    if (jKey !== lastJudgeShown) {
      lastJudgeShown = jKey;
      ds.hudJudgeText =
        play.lastJudge === 'exact' ? texts.judgeExact
          : play.lastJudge === 'early' ? texts.judgeCloseEarly
            : play.lastJudge === 'late' ? texts.judgeCloseLate
              : play.lastJudge === 'miss' ? texts.judgeMissed
                : play.lastJudge === 'mash' ? texts.judgeMash
                  : play.lastJudge === 'hold' ? texts.judgeHoldOk
                    : '';
    }
    if (cal.active && cal.taps !== lastCalShown) {
      lastCalShown = cal.taps;
      ds.hudCalText = texts.hudCalibrating(cal.taps, CALIBRATION_TAPS);
    }
    ds.guideOn = guideOn;
    ds.pressedBtn = downBtn;
    ds.downL = fingerLane[0] === 0 || fingerLane[1] === 0 || keyDown[0];
    ds.downR = fingerLane[0] === 1 || fingerLane[1] === 1 || keyDown[1];
    hint.value = cal.active
      ? texts.hintCalibrate
      : guideOn
        ? worded(texts.hintGuide)
        : worded(play.mains === 'une' ? texts.hintOneHand : texts.hintPlay);
  }

  function playEvents(): void {
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.kind === 'mash') {
        ctx.sound?.('wood', 0, 0, 0.45);
      } else if (ev.kind === 'miss') {
        // Non-punitive: accompaniment keeps flowing; silent accent miss avoids harsh buzzers.
      } else if (ev.kind === 'hold') {
        ctx.sound?.('glass', 0, ev.note, 0.55);
      } else {
        const force = ev.kind === 'exact' ? 0.92 : 0.68;
        if (ev.lane === 0) ctx.sound?.('brass', 0, ev.note, force);
        else if (ev.lane === 1) ctx.sound?.('glass', 0, ev.note, force);
        else {
          ctx.sound?.('brass', 0, Math.min(4, ev.note), force);
          ctx.sound?.('glass', 0, Math.min(10, ev.note + 3), force);
        }
      }
    }
  }

  function toggleGuide(): void {
    guideOn = !guideOn;
    status.value = guideOn ? texts.statusGuideOn : texts.statusGuideOff;
    ctx.sound?.('tap', 0, 5, 0.4);
    ctx.did?.('guide');
    syncHud();
  }

  function toggleCalibrate(): void {
    if (cal.active) {
      cal.active = false;
      status.value = texts.statusCalCancel;
      ctx.sound?.('tap', 0, 3, 0.35);
    } else {
      startCalibrator(cal, play.chart.tempo);
      if (play.holdL?.needsRegrip) clearHold(play, 0);
      if (play.holdR?.needsRegrip) clearHold(play, 1);
      ds.aheadSec = 0;
      lastCalShown = -1;
      status.value = texts.statusCalStart;
      ctx.sound?.('tap', 0, 7, 0.5);
      ctx.did?.('calibrate');
    }
    syncHud();
  }

  function doStrike(lane: CueLane): void {
    if (outcome.value) return;
    if (cal.active) {
      const beforeTaps = cal.taps;
      tapCalibrator(cal);
      if (cal.taps > beforeTaps) {
        ctx.sound?.('wood', 0, 5, 0.55);
      }
      syncHud();
      return;
    }
    // Re-gripping a hold preserved across pause/cancel restores grip without triggering anti-mash.
    if (lane === 0 && regripHold(play, 0)) {
      syncHud();
      return;
    }
    if (lane === 1 && regripHold(play, 1)) {
      syncHud();
      return;
    }
    if (lane === 2) {
      const regrippedL = regripHold(play, 0);
      const regrippedR = regripHold(play, 1);
      if (regrippedL || regrippedR) {
        syncHud();
        return;
      }
    }
    strike(play, lane, events);
    playEvents();
    if (lane === 0 || lane === 2) ctx.did?.('left');
    if (lane === 1 || lane === 2) ctx.did?.('right');
    syncHud();
  }

  function doRelease(lane: 0 | 1): void {
    if (outcome.value) return;
    const stillHeld = fingerLane[0] === lane || fingerLane[1] === lane || keyDown[lane];
    if (stillHeld) return;
    if (cal.active) {
      clearHold(play, lane);
      return;
    }
    releaseLane(play, lane, events);
    playEvents();
  }

  function finishRound(): void {
    ds.aheadSec = 0;
    saves.value = '';
    const acc = accuracyOf(play);
    const pct = Math.round(acc * 100);
    const stars = starsForAccuracy(acc);
    const slot = slotIndex(play.chart.track, play.chart.level);
    let dirty = false;
    if (stars > prog.stars[slot]) {
      prog.stars[slot] = stars;
      dirty = true;
    }
    if (play.score > prog.best[slot]) {
      prog.best[slot] = play.score;
      dirty = true;
    }
    if (dirty) progress.value = encodeProgress(prog);
    const mean = meanErrorMs(play);
    const scoreStr = fmt(play.score);
    if (stars >= 1) {
      const msg = texts.outcomeWon(scoreStr, pct, stars);
      outcome.value = { result: 'won', score: play.score, message: msg };
      status.value = msg;
    } else {
      const tip = mean <= -18 ? texts.tipEarly(Math.abs(mean)) : mean >= 18 ? texts.tipLate(mean) : texts.tipSteady;
      const msg = texts.outcomeLost(scoreStr, pct, tip);
      outcome.value = { result: 'lost', score: play.score, message: msg };
      status.value = msg;
    }
  }

  function handleAction(action: Action, phase: 'down' | 'up'): void {
    if (outcome.value) return;
    if (phase === 'down') {
      // Any key cancels a pending button drag so release cannot trigger it accidentally.
      downBtn = null;
      downBtnFinger = -1;
    }
    if (action === 'left') {
      if (phase === 'down') {
        if (keyDown[0]) return;
        keyDown[0] = true;
        doStrike(0);
      } else {
        keyDown[0] = false;
        doRelease(0);
      }
      syncHud();
    } else if (action === 'right') {
      if (phase === 'down') {
        if (keyDown[1]) return;
        keyDown[1] = true;
        doStrike(1);
      } else {
        keyDown[1] = false;
        doRelease(1);
      }
      syncHud();
    } else if (action === 'up' || action === 'primary') {
      if (phase === 'down') {
        if (keyDown[0] && keyDown[1]) return;
        keyDown[0] = true;
        keyDown[1] = true;
        doStrike(2);
      } else {
        keyDown[0] = false;
        keyDown[1] = false;
        doRelease(0);
        doRelease(1);
      }
      syncHud();
    } else if ((action === 'down' || action === 'secondary') && phase === 'down') {
      if (cal.active) toggleCalibrate();
      else toggleGuide();
    }
  }

  syncHud();

  return {
    status,
    score,
    outcome,
    hint,
    chapter,
    tension,
    saves,
    progress,
    place: play.chart.place,
    pulse: {
      tempo: play.chart.tempo,
      now: () => judgedBeatOf(play),
    },
    fit(shape: GameShape) {
      layout = makeLayout(shape);
      ds.layout = layout;
      view3d?.fit(layout);
    },
    field: () => layout.field,
    input(event: InputEvent) {
      if (event.type === 'swipe') return;
      if (event.type === 'action') {
        handleAction(event.action, event.phase);
        return;
      }
      if (outcome.value) return;
      const f = event.finger ?? 0;

      if (event.phase === 'cancel') {
        if (downBtnFinger === f) {
          downBtn = null;
          downBtnFinger = -1;
        }
        const prev = fingerLane[f];
        fingerLane[f] = -1;
        if (prev === 0 && play.holdL && fingerLane[0] !== 0 && fingerLane[1] !== 0 && !keyDown[0]) {
          if (cal.active) clearHold(play, 0);
          else cancelHold(play, 0);
        } else if (prev === 1 && play.holdR && fingerLane[0] !== 1 && fingerLane[1] !== 1 && !keyDown[1]) {
          if (cal.active) clearHold(play, 1);
          else cancelHold(play, 1);
        }
        syncHud();
        return;
      }

      if (event.phase === 'down') {
        const hit = pickTarget(layout, event.x, event.y);
        if (!hit) return;
        if (hit.kind === 'button') {
          if (downBtn === null) {
            downBtn = hit.id;
            downBtnFinger = f;
            syncHud();
          }
          return;
        }
        fingerLane[f] = hit.lane;
        doStrike(hit.lane);
        return;
      }

      if (event.phase === 'up') {
        if (downBtn !== null && downBtnFinger === f) {
          const started = downBtn;
          downBtn = null;
          downBtnFinger = -1;
          const hit = pickTarget(layout, event.x, event.y);
          if (hit && hit.kind === 'button' && hit.id === started) {
            if (started === 'guide') toggleGuide();
            else toggleCalibrate();
          } else {
            syncHud();
          }
          return;
        }
        const prev = fingerLane[f];
        fingerLane[f] = -1;
        if (prev === 0 || prev === 1) doRelease(prev);
        syncHud();
      }
    },
    between(ahead: number) {
      ds.aheadSec = !outcome.value && !cal.active && Number.isFinite(ahead) ? Math.max(0, Math.min(1 / 60, ahead)) : 0;
    },
    update(dt: number) {
      ds.aheadSec = 0;
      ds.timeSec += dt;
      if (outcome.value) return;
      if (cal.active) {
        if (stepCalibrator(cal, dt)) ctx.sound?.('wood', 0, 4, 0.5);
        if (!cal.active && cal.taps >= CALIBRATION_TAPS) {
          const doneOffset = calibratorOffsetMs(cal);
          play.offsetMs = doneOffset;
          prog.offsetMs = doneOffset;
          progress.value = encodeProgress(prog);
          status.value = texts.statusCalDone(doneOffset);
        }
        syncHud();
        return;
      }
      const prevRec = play.recoveryBeats;
      stepPlay(play, dt, events);
      playEvents();
      if (prevRec <= 0 && play.recoveryBeats > 0) status.value = texts.statusRecovery;
      if (play.finished) {
        finishRound();
        return;
      }
      syncHud();
    },
    render(r) {
      if (view3d) drawOverlay3D(r, ds);
      else drawView2D(r, ds);
    },
    render3d: view3d ? (r3) => view3d.draw(r3, ds) : undefined,
    dispose() {
      ds.aheadSec = 0;
      downBtn = null;
      downBtnFinger = -1;
      fingerLane[0] = -1;
      fingerLane[1] = -1;
      keyDown[0] = false;
      keyDown[1] = false;
    },
  };
}

const module: GameModule = {
  meta,
  create,
  scene: SceneRenderer,
  kept(raw: string): string {
    const prog = decodeProgress(raw);
    const stars = totalMainStars(prog);
    const best = totalBestScore(prog);
    if (stars === 0 && best === 0 && prog.offsetMs === 0) return '';
    return texts.kept(fmt(best), stars, MAIN_TRACKS.length * LEVELS.length * 3, prog.offsetMs);
  },
  cover: {
    box: drawBox,
    options: { vue: '2d', morceau: 'atelier', niveau: 'facile' },
    play({ wait }) {
      wait(3.8);
    },
  },
};

export default module;
