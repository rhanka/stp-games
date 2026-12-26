import { signal } from '@preact/signals';
import type { Action, GameContext, GameInstance, GameModule, Outcome } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import { drawBox } from './box';
import { CONTROL_IDS, type ControlId, inside, layoutOf, upright, VIEW, WIDE } from './layout';
import {
  type CraftState,
  createLandableSector,
  daySeedOf,
  decodeProgress,
  decodeSave,
  type DiffId,
  DT,
  encodeSave,
  envelopeOf,
  FOOT_SPAN,
  initCraft,
  LIVES_MAX,
  type ModeId,
  padCenterAt,
  recordBest,
  SECTOR_COUNT,
  SECTOR_PAUSE,
  starsForScore,
  stepSector,
  terrainClearance,
  WORLD_W,
} from './rules';
import { texts } from './texts';
import {
  type CameraState,
  clearDust,
  createDustPool,
  drawMoon2D,
  drawOverlay,
  type DrawState,
  spawnDust,
  stepDust,
} from './view2d';
import { createLunarCamera, drawMoon3D, updateLunarCamera } from './view3d';

const id = 'alunissage';
const SAVE_INTERVAL_STEPS = 120;
const STATUS_INTERVAL = 3;

function parseDiff(raw: string | undefined): DiffId {
  if (raw === 'moyen') return 'moyen';
  if (raw === 'difficile') return 'difficile';
  return 'facile';
}

function parseMode(raw: string | undefined): ModeId {
  return raw === 'jour' ? 'jour' : 'libre';
}

function create(ctx: GameContext): GameInstance {
  const solid = ctx.options.vue !== '2d';
  const teaching = !!ctx.did;
  const loaded = !teaching ? decodeSave(ctx.prepared) : null;

  const mode: ModeId = loaded ? loaded.mode : parseMode(ctx.options.mode);
  const diff: DiffId = loaded ? loaded.diff : parseDiff(ctx.options.niveau);
  const baseSeed = loaded
    ? loaded.seed
    : mode === 'jour'
      ? daySeedOf(Date.now())
      : Math.floor(ctx.random() * 0xffffffff) >>> 0;

  let sectorIndex = loaded ? loaded.sectorIndex : 0;
  let lives = loaded ? loaded.lives : LIVES_MAX;
  let hullsLost = loaded ? loaded.hullsLost : 0;
  let totalScore = loaded ? loaded.score : 0;
  let sector = createLandableSector(baseSeed, diff, sectorIndex);
  const craft: CraftState = initCraft(
    { x: 0, y: 0, vx: 0, vy: 0, theta: 0, fuel: 100, time: 0, pickupTaken: false },
    sector,
  );
  if (loaded) {
    craft.x = loaded.x;
    craft.y = loaded.y;
    craft.vx = loaded.vx;
    craft.vy = loaded.vy;
    craft.theta = loaded.theta;
    craft.fuel = loaded.fuel;
    craft.time = loaded.time;
    craft.pickupTaken = loaded.pickupTaken;
  }

  let phase: DrawState['phase'] = 'play';
  let pauseTimer = 0;
  let crashAge = 0;
  let strutCompress = 0;
  let lowFuelWarned = craft.fuel <= sector.fuelMax * 0.2;
  let lastStatusAt = 0;
  let stepCount = 0;
  let dustTimer = 0;
  let finished = false;
  let time = 0;

  const fingerIds: number[] = [];
  const fingerCtrls: ControlId[] = [];
  let keyLeft = false;
  let keyRight = false;
  let keyUp = false;
  let keyPrimary = false;
  let keyDown = false;

  const fingerHolds = (cid: ControlId): boolean => {
    for (let i = 0; i < fingerCtrls.length; i++) {
      if (fingerCtrls[i] === cid) return true;
    }
    return false;
  };

  const setFinger = (fid: number, cid: ControlId | null) => {
    const idx = fingerIds.indexOf(fid);
    if (cid === null) {
      if (idx >= 0) {
        fingerIds.splice(idx, 1);
        fingerCtrls.splice(idx, 1);
      }
    } else if (idx >= 0) {
      fingerCtrls[idx] = cid;
    } else {
      fingerIds.push(fid);
      fingerCtrls.push(cid);
    }
  };

  const releaseAllControls = () => {
    fingerIds.length = 0;
    fingerCtrls.length = 0;
    keyLeft = false;
    keyRight = false;
    keyUp = false;
    keyPrimary = false;
    keyDown = false;
  };

  let layout = upright;
  const camera: CameraState = { camX: craft.x, camY: Math.max(24, craft.y - 2), halfH: 15.5 };
  const lc = createLunarCamera(layout);
  const dust = createDustPool();

  const status = signal(loaded ? texts.resumed : texts.start(sectorIndex + 1, SECTOR_COUNT));
  const score = signal<number | null>(totalScore);
  const outcome = signal<Outcome | null>(null);
  const tension = signal(0);
  const saves = signal('');
  const progress = signal(ctx.progress ?? '');

  const currentTurn = (): -1 | 0 | 1 => {
    const wantLeft = keyLeft || fingerHolds('left');
    const wantRight = keyRight || fingerHolds('right');
    if (wantLeft && !wantRight) return 1;
    if (wantRight && !wantLeft) return -1;
    return 0;
  };

  const currentThrust = (): number => {
    const full = keyUp || keyPrimary || fingerHolds('thrust');
    if (full) return 1;
    if (keyDown) return 0.5;
    return 0;
  };

  const ds: DrawState = {
    sector,
    sectorIndex,
    lives,
    score: totalScore,
    craft,
    thrust: 0,
    turn: 0,
    phase,
    crashAge,
    strutCompress,
    heldLeft: false,
    heldRight: false,
    heldThrust: false,
    camera,
    dust,
    time,
  };

  const syncDraw = () => {
    ds.sector = sector;
    ds.sectorIndex = sectorIndex;
    ds.lives = lives;
    ds.score = totalScore;
    ds.thrust = currentThrust();
    ds.turn = currentTurn();
    ds.phase = phase;
    ds.crashAge = crashAge;
    ds.strutCompress = strutCompress;
    ds.heldLeft = keyLeft || fingerHolds('left');
    ds.heldRight = keyRight || fingerHolds('right');
    ds.heldThrust = keyUp || keyPrimary || fingerHolds('thrust');
    ds.time = time;
  };

  const snapCamera = () => {
    const alt = terrainClearance(sector, craft.x, craft.y, craft.time);
    const tZoom = Math.max(0, Math.min(1, alt / 40));
    const targetHalfH = 11.5 + tZoom * 4.0;
    camera.halfH = targetHalfH;
    camera.camX = Math.max(18, Math.min(WORLD_W - 18, craft.x));
    camera.camY = Math.max(targetHalfH * 0.55, Math.min(82, craft.y - 1.5 + tZoom * 1.5));
    updateLunarCamera(lc, layout, ds);
  };

  const persist = (nextSector = sectorIndex, atEntry = false) => {
    if (teaching || finished) return;
    const sec = atEntry ? createLandableSector(baseSeed, diff, nextSector) : sector;
    saves.value = encodeSave({
      mode,
      diff,
      sectorIndex: nextSector,
      lives,
      hullsLost,
      score: totalScore,
      seed: baseSeed,
      x: atEntry ? sec.entryX : craft.x,
      y: atEntry ? sec.entryY : craft.y,
      vx: atEntry ? sec.entryVx : craft.vx,
      vy: atEntry ? sec.entryVy : craft.vy,
      theta: atEntry ? 0 : craft.theta,
      fuel: atEntry ? sec.fuelMax : craft.fuel,
      time: atEntry ? 0 : craft.time,
      pickupTaken: atEntry ? false : craft.pickupTaken,
    });
  };

  const resetToSector = (idx: number) => {
    sectorIndex = idx;
    sector = createLandableSector(baseSeed, diff, sectorIndex);
    initCraft(craft, sector);
    strutCompress = 0;
    lowFuelWarned = false;
    lastStatusAt = time;
    pauseTimer = 0;
    crashAge = 0;
    clearDust(dust);
    releaseAllControls();
    phase = 'play';
    status.value = texts.start(sectorIndex + 1, SECTOR_COUNT);
    syncDraw();
    snapCamera();
  };

  const finishRound = (won: boolean) => {
    finished = true;
    releaseAllControls();
    saves.value = '';
    if (won) {
      phase = 'won';
      const stars = starsForScore(totalScore, hullsLost);
      const prev = decodeProgress(progress.value)[diff];
      const isBest = prev === undefined || totalScore > prev;
      progress.value = recordBest(progress.value, diff, totalScore);
      outcome.value = {
        result: 'won',
        score: totalScore,
        message: texts.won(totalScore, stars, isBest),
      };
    } else {
      phase = 'lost';
      outcome.value = {
        result: sectorIndex > 0 ? 'finished' : 'lost',
        score: totalScore,
        message: texts.lost(sectorIndex + 1, SECTOR_COUNT, totalScore),
      };
    }
    syncDraw();
  };

  const handleAction = (action: Action, down: boolean) => {
    if (action === 'left') {
      keyLeft = down;
      if (down) ctx.did?.('left');
    } else if (action === 'right') {
      keyRight = down;
      if (down) ctx.did?.('right');
    } else if (action === 'up') {
      keyUp = down;
      if (down) ctx.did?.('thrust');
    } else if (action === 'primary') {
      keyPrimary = down;
      if (down) ctx.did?.('thrust');
    } else if (action === 'down') {
      keyDown = down;
    }
  };

  const controlAt = (x: number, y: number): ControlId | null => {
    for (let i = 0; i < CONTROL_IDS.length; i++) {
      const cid = CONTROL_IDS[i];
      if (inside(layout.buttons[cid], x, y)) return cid;
    }
    return null;
  };

  snapCamera();
  if (loaded) persist();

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
        handleAction(ev.action, ev.phase === 'down');
        return;
      }
      const fid = ev.finger ?? 0;
      if (ev.phase === 'down') {
        const hit = controlAt(ev.x, ev.y);
        if (!hit) return;
        setFinger(fid, hit);
        ctx.did?.(hit);
      } else if (ev.phase === 'up' || ev.phase === 'cancel') {
        setFinger(fid, null);
      }
    },
    update(dt) {
      time += dt;
      stepDust(dust, dt);
      if (finished || outcome.value) {
        updateLunarCamera(lc, layout, ds);
        return;
      }

      if (phase === 'pause') {
        pauseTimer += dt;
        strutCompress = Math.max(0, 0.28 * Math.exp(-pauseTimer * 5));
        if (pauseTimer >= SECTOR_PAUSE) {
          resetToSector(sectorIndex + 1);
          persist();
        }
        syncDraw();
        updateLunarCamera(lc, layout, ds);
        return;
      }

      if (phase === 'crash') {
        pauseTimer += dt;
        crashAge += dt;
        if (pauseTimer >= SECTOR_PAUSE * 0.85) {
          resetToSector(sectorIndex);
          persist();
        }
        syncDraw();
        updateLunarCamera(lc, layout, ds);
        return;
      }

      const turn = currentTurn();
      const thrust = currentThrust();
      if (thrust > 0 && craft.fuel > 0) {
        ctx.hold?.('wind', thrust * 0.7, 0.75 + thrust * 0.35);
      }

      const stepRes = stepSector(craft, sector, { turn, thrust }, DT);
      stepCount++;

      const alt = terrainClearance(sector, craft.x, craft.y, craft.time);
      if (thrust > 0 && craft.fuel > 0 && alt < 13) {
        dustTimer += dt;
        if (dustTimer >= 0.045) {
          dustTimer = 0;
          const side = stepCount % 2 === 0 ? 1 : -1;
          spawnDust(
            dust,
            craft.x + side * (0.4 + ctx.random() * 0.4),
            craft.y - 2.4 - alt + 0.3,
            side * (4 + (13 - alt) * 0.45),
            1.4 + (13 - alt) * 0.12,
            0.65,
          );
        }
      }

      const tZoom = Math.max(0, Math.min(1, alt / 40));
      const targetHalfH = 11.5 + tZoom * 4.0;
      const targetX = Math.max(18, Math.min(WORLD_W - 18, craft.x + craft.vx * 1.4));
      const targetY = Math.max(targetHalfH * 0.55, Math.min(82, craft.y - 1.5 + tZoom * 1.5));
      const k = 1 - Math.exp(-4.2 * dt);
      camera.halfH += (targetHalfH - camera.halfH) * k;
      camera.camX += (targetX - camera.camX) * k;
      camera.camY += (targetY - camera.camY) * k;

      tension.value = Math.max(0, Math.min(1, 1 - alt / 45 + (craft.fuel <= sector.fuelMax * 0.25 ? 0.25 : 0)));

      if (stepRes.kind === 'fly') {
        if (stepRes.pickedUp) {
          ctx.sound?.('bell', 0, 7);
          lastStatusAt = time;
          status.value = texts.pickup;
        } else if (!lowFuelWarned && craft.fuel <= sector.fuelMax * 0.2) {
          lowFuelWarned = true;
          ctx.sound?.('warn');
          lastStatusAt = time;
          status.value = texts.lowFuel;
        } else if (time - lastStatusAt >= STATUS_INTERVAL) {
          const env = envelopeOf(craft, sector);
          const pc = padCenterAt(sector, craft.time);
          const dx = pc - craft.x;
          const dist = Math.hypot(dx, sector.padY - craft.y);
          const overPad = Math.abs(dx) <= Math.max(0.5, sector.padW * 0.5 - FOOT_SPAN);
          const dir = overPad ? 'over' : dx < 0 ? 'left' : 'right';
          let advice: 'fast' | 'tilt' | 'drift' | 'safe';
          let val: number;
          if (!env.vyOk) {
            advice = 'fast';
            val = Math.abs(craft.vy);
          } else if (!env.tiltOk) {
            advice = 'tilt';
            val = Math.abs((craft.theta * 180) / Math.PI);
          } else if (!env.vxOk) {
            advice = 'drift';
            val = Math.abs(env.relVx);
          } else {
            advice = 'safe';
            val = 0;
          }
          lastStatusAt = time;
          status.value = texts.guidance(advice, val, dir, dist);
        }
        if (stepCount % SAVE_INTERVAL_STEPS === 0) persist();
      } else if (stepRes.kind === 'landed') {
        totalScore += stepRes.score;
        score.value = totalScore;
        strutCompress = 0.28;
        ctx.sound?.('thud');
        ctx.sound?.('step', 0.12, 7);
        for (let kDust = 0; kDust < 8; kDust++) {
          const side = kDust % 2 === 0 ? 1 : -1;
          spawnDust(dust, padCenterAt(sector, craft.time) + side * 0.8, sector.padY + 0.3, side * (3 + kDust * 0.7), 2.2, 0.9);
        }
        if (sectorIndex + 1 >= SECTOR_COUNT) {
          finishRound(true);
        } else {
          phase = 'pause';
          pauseTimer = 0;
          releaseAllControls();
          status.value = texts.sectorCleared(sectorIndex + 1, SECTOR_COUNT, stepRes.score, stepRes.perfect);
          persist(sectorIndex + 1, true);
        }
      } else {
        lives--;
        hullsLost++;
        crashAge = 0;
        ctx.sound?.('error');
        ctx.sound?.('thud');
        const impactY = craft.y - 2.4 - Math.min(alt, 0.5);
        for (let kDust = 0; kDust < 14; kDust++) {
          const side = kDust % 2 === 0 ? 1 : -1;
          spawnDust(
            dust,
            craft.x + side * (0.4 + ctx.random() * 1.6),
            impactY + 0.35,
            side * (2.5 + ctx.random() * 6.0),
            1.4 + ctx.random() * 3.8,
            0.85 + ctx.random() * 0.55,
          );
        }
        if (lives <= 0) {
          finishRound(false);
        } else {
          phase = 'crash';
          pauseTimer = 0;
          releaseAllControls();
          status.value = texts.crash[stepRes.reason];
          persist(sectorIndex, true);
        }
      }
      syncDraw();
      updateLunarCamera(lc, layout, ds);
    },
    fit(shape) {
      layout = layoutOf(shape);
      syncDraw();
      updateLunarCamera(lc, layout, ds);
    },
    field: () => [0, 0, layout.width, 0, layout.width, layout.height, 0, layout.height],
    render3d: solid
      ? (r3) => {
          syncDraw();
          drawMoon3D(r3, lc, ds, `${Math.round(layout.width)}x${Math.round(layout.height)}`);
        }
      : undefined,
    render(r) {
      syncDraw();
      if (!solid) drawMoon2D(r, layout, ds);
      drawOverlay(r, layout, ds);
    },
    dispose() {
      releaseAllControls();
      if (!finished && saves.value && phase === 'play') persist();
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
    area: { x: 0, y: 80, size: 360 },
    play: ({ wait }) => wait(0.2),
  },
  meta: {
    id,
    title: texts.title,
    summary: texts.summary,
    learning: texts.learning,
    rules: texts.rules,
    players: 1,
    fingers: 2,
    categories: ['adresse'],
    energy: 'lively',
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
        id: 'mode',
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
        start: { seed: 1, options: { niveau: 'facile', vue: '2d' } },
        target: upright.buttons.left,
        action: 'left',
      },
      {
        ...tut[1],
        start: { seed: 1, options: { niveau: 'facile', vue: '2d' } },
        target: upright.buttons.right,
        action: 'right',
      },
      {
        ...tut[2],
        start: { seed: 1, options: { niveau: 'facile', vue: '2d' } },
        target: upright.buttons.thrust,
        action: 'thrust',
      },
    ],
  },
};

export default game;
