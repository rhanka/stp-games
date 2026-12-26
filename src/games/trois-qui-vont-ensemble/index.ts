import { signal } from '@preact/signals';
import type { Action, GameContext, GameInstance, GameModule, Outcome } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import { drawBox } from './box';
import { gridDims, inside, layoutOf, type MutableRect, nestAt, slotAt, slotRect, slotRectInto, upright, VIEW, WIDE } from './layout';
import {
  dailySeed, dealInitialTray, dealReplacement, decodeProgress, decodeSave, encodeSave, findTrios, firstMismatch,
  isLevelId, isPlayMode, isTrio, type LevelId, LEVELS, MAX_HINTS, mulberry32, pickHintTrio, type PlayMode,
  pointsForStreak, recordBest, todayKey, tutorialSetup, type HintState,
} from './rules';
import { texts } from './texts';
import { type AnimPhase, type DrawState, drawOverlay, drawTray2D, easeOut, type Flight } from './view2d';
import { drawTray3D, trayCamera } from './view3d';

const id = 'trois-qui-vont-ensemble';
const FLIGHT_SEC = 0.25;
const GOOD_SEC = 0.45;
const BAD_SEC = 0.85;
const REFILL_SEC = 0.28;

type DownTarget =
  | { readonly kind: 'slot'; readonly slot: number }
  | { readonly kind: 'nest'; readonly nest: number }
  | { readonly kind: 'hint' };

function sameTarget(a: DownTarget, b: DownTarget): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'slot' && b.kind === 'slot') return a.slot === b.slot;
  if (a.kind === 'nest' && b.kind === 'nest') return a.nest === b.nest;
  return true;
}

function create(ctx: GameContext): GameInstance {
  const solid = ctx.options.vue !== '2d';
  const teaching = !!ctx.did;
  const optLevel: LevelId = isLevelId(ctx.options.niveau) ? ctx.options.niveau : 'facile';
  const optMode: PlayMode = isPlayMode(ctx.options.mode) ? ctx.options.mode : 'libre';
  const loaded = !teaching ? decodeSave(ctx.prepared) : null;
  const tut = teaching ? tutorialSetup(ctx.prepared) : null;

  const level: LevelId = teaching ? 'facile' : (loaded ? loaded.level : optLevel);
  const mode: PlayMode = teaching ? 'libre' : (loaded ? loaded.mode : optMode);
  const cfg = LEVELS[level];
  const seed = teaching ? 1 : loaded ? loaded.seed : mode === 'jour' ? dailySeed(level, todayKey()) : Math.floor(ctx.random() * 0x7ffffffe) + 1;
  const rng = mulberry32(seed + (loaded ? loaded.found * 97 : 0) + 13);

  const tray: number[] = tut ? tut.tray.slice() : loaded ? loaded.tray.slice() : dealInitialTray(level, seed);
  let selected: number[] = tut ? tut.selected.slice() : loaded ? loaded.selected.slice() : [];
  let found = loaded?.found ?? 0;
  let points = loaded?.score ?? 0;
  let streak = loaded?.streak ?? 0;
  let hintsLeft = loaded?.hintsLeft ?? MAX_HINTS;
  let hint: HintState | null = loaded?.hint ?? null;
  let phase: AnimPhase = 'idle';
  let phaseT = 0;
  let phaseClock = 0;
  let refillSlots: number[] = [];
  let pendingNext: [number, number, number] | null = null;
  const tmpRect: MutableRect = { x: 0, y: 0, width: 0, height: 0 };
  const hintLitBuf: number[] = [];
  const flights: Flight[] = [];
  let cursor = -1;
  let downTarget: DownTarget | null = null;
  let reducedMotion = false;
  let time = 0;
  let won = false;
  let layout = upright;
  let cam = trayCamera(layout, cfg.traySize);

  const status = signal(loaded ? texts.resumed : mode === 'jour' ? texts.startDaily : texts.start);
  const score = signal<number | null>(points);
  const outcome = signal<Outcome | null>(null);
  const saves = signal('');
  const progress = signal(ctx.progress ?? '');

  const saveNow = (nextTray: number[], nextSelected: number[]) => {
    if (teaching || won) return;
    saves.value = encodeSave({ level, mode, seed, found, score: points, streak, hintsLeft, tray: nextTray, selected: nextSelected, hint });
  };
  const persist = () => {
    if (phase === 'good' || phase === 'bad') return;
    saveNow(tray, selected);
  };
  const isSlotFlying = (slot: number): boolean => {
    for (let i = 0; i < flights.length; i++) if (flights[i].slot === slot) return true;
    return false;
  };
  const isNestFlying = (nest: number): boolean => {
    for (let i = 0; i < flights.length; i++) if (flights[i].nest === nest) return true;
    return false;
  };
  const flightHit = (x: number, y: number): boolean => {
    if (reducedMotion) return false;
    for (let i = 0; i < flights.length; i++) {
      const fl = flights[i];
      const sr = slotRectInto(layout, cfg.traySize, fl.slot, tmpRect);
      const n = layout.nests[fl.nest];
      const ax = sr.x + sr.width / 2, ay = sr.y + sr.height / 2;
      const bx = n.x + n.width / 2, by = n.y + n.height / 2;
      const ar = Math.min(sr.width, sr.height) * (cfg.features === 4 ? 0.36 : 0.41);
      const br = Math.min(n.width, n.height) * (cfg.features === 4 ? 0.34 : 0.38);
      const k = easeOut(fl.t);
      const u = fl.toNest ? k : 1 - k;
      const lift = Math.sin(k * Math.PI);
      const rad = (ar + (br - ar) * u) * (1 + lift * 0.08);
      const px = ax + (bx - ax) * u;
      const py = ay + (by - ay) * u + (cfg.features === 4 ? rad * 0.14 : 0) - lift * 5;
      const hr = rad * 1.1;
      if ((x - px) * (x - px) + (y - py) * (y - py) <= hr * hr) return true;
    }
    return false;
  };
  const clearFlightsFor = (slot: number) => {
    for (let i = flights.length - 1; i >= 0; i--) if (flights[i].slot === slot) flights.splice(i, 1);
  };
  const finishBadReturn = () => {
    for (let i = 0; i < selected.length; i++) clearFlightsFor(selected[i]);
    selected = [];
    phase = 'idle';
    phaseT = 0;
    phaseClock = 0;
    persist();
  };
  const deselectNest = (nestIdx: number) => {
    if (nestIdx < 0 || nestIdx >= selected.length || isNestFlying(nestIdx)) return;
    const slot = selected[nestIdx];
    selected.splice(nestIdx, 1);
    clearFlightsFor(slot);
    if (!reducedMotion) flights.push({ slot, nest: nestIdx, toNest: false, t: 0 });
    status.value = texts.returned;
    ctx.sound?.('flip', 0, 1);
    persist();
  };
  const evaluateSelected = () => {
    const a = tray[selected[0]], b = tray[selected[1]], c = tray[selected[2]];
    if (isTrio(a, b, c, cfg.features)) {
      if (teaching) {
        if (ctx.prepared === 'tut-2') ctx.did?.('different');
        else ctx.did?.('alike');
      }
      streak++;
      const gained = pointsForStreak(streak);
      points += gained;
      found++;
      score.value = points;
      hint = null;
      phase = 'good';
      phaseT = 0;
      phaseClock = 0;
      status.value = texts.goodTrio(found, cfg.target, gained, streak);
      ctx.sound?.('bell', 0, Math.min(8, 3 + streak));
      if (!teaching && found >= cfg.target) {
        won = true;
        flights.length = 0;
        saves.value = '';
        const prev = decodeProgress(progress.value)[level];
        const isBest = !prev || points > prev;
        progress.value = recordBest(progress.value, level, points);
        outcome.value = { result: 'won', score: points, message: texts.won(points, MAX_HINTS - hintsLeft, isBest) };
      } else if (!teaching) {
        const next = dealReplacement(tray, [selected[0], selected[1], selected[2]], level, rng);
        pendingNext = next;
        const after = tray.slice();
        for (let i = 0; i < 3; i++) after[selected[i]] = next[i];
        saveNow(after, []);
      }
    } else {
      if (teaching && ctx.prepared === 'tut-3') ctx.did?.('wrong');
      streak = 0;
      const mis = firstMismatch(a, b, c, cfg.features);
      phase = 'bad';
      phaseT = 0;
      phaseClock = 0;
      status.value = mis ? texts.mismatch(mis) : texts.start;
      ctx.sound?.('error');
      saveNow(tray, []);
    }
  };
  const selectSlot = (slot: number) => {
    if (slot < 0 || slot >= cfg.traySize || won) return;
    if (phase === 'good' || phase === 'refill') return;
    if (isSlotFlying(slot)) return;
    if (phase === 'bad') finishBadReturn();
    const existing = selected.indexOf(slot);
    if (existing >= 0) { deselectNest(existing); return; }
    if (selected.length >= 3) return;
    const nestIdx = selected.length;
    selected.push(slot);
    clearFlightsFor(slot);
    if (!reducedMotion) flights.push({ slot, nest: nestIdx, toNest: true, t: 0 });
    ctx.sound?.('pickup', 0, 2 + nestIdx * 2);
    if (selected.length === 3) evaluateSelected();
    else {
      status.value = texts.progress(found, cfg.target, streak);
      persist();
    }
  };
  const nextUnchosen = (trio: readonly [number, number, number], shown: number): [number, number, number] | null => {
    for (let i = shown; i < 3; i++) {
      if (!selected.includes(trio[i])) {
        const out: [number, number, number] = [trio[0], trio[1], trio[2]];
        if (i !== shown) { const tmp = out[shown]; out[shown] = out[i]; out[i] = tmp; }
        return out;
      }
    }
    return null;
  };
  const runHint = () => {
    if (won || phase === 'good' || phase === 'refill') return;
    if (phase === 'bad') finishBadReturn();
    if (hintsLeft <= 0) { status.value = texts.noHints; ctx.sound?.('warn'); return; }
    if (!hint || !isTrio(tray[hint.trio[0]], tray[hint.trio[1]], tray[hint.trio[2]], cfg.features)) {
      hint = { trio: pickHintTrio(tray, cfg.features, selected), shown: 1 };
    } else if (hint.shown < 3) {
      const next = nextUnchosen(hint.trio, hint.shown);
      if (!next) { ctx.sound?.('warn'); return; }
      hint = { trio: next, shown: (hint.shown + 1) as 1 | 2 | 3 };
    } else {
      ctx.sound?.('warn');
      return;
    }
    hintsLeft--;
    status.value = texts.hintStep(hint.shown, hintsLeft);
    ctx.sound?.('brass', 0, 5);
    ctx.did?.('hint');
    persist();
  };
  const targetAt = (x: number, y: number): DownTarget | null => {
    if (inside(layout.buttons.hint, x, y)) return { kind: 'hint' };
    if (flightHit(x, y)) return null;
    const ni = nestAt(layout, x, y);
    if (ni >= 0) return isNestFlying(ni) ? null : { kind: 'nest', nest: ni };
    const sl = slotAt(layout, cfg.traySize, x, y);
    if (sl >= 0) return isSlotFlying(sl) ? null : { kind: 'slot', slot: sl };
    return null;
  };
  const activateTarget = (t: DownTarget) => {
    if (t.kind === 'hint') runHint();
    else if (t.kind === 'nest') {
      if (phase === 'bad') finishBadReturn();
      else if (phase === 'idle') deselectNest(t.nest);
    } else selectSlot(t.slot);
  };
  const moveCursor = (action: Exclude<Action, 'primary' | 'secondary'>) => {
    const n = cfg.traySize;
    const { cols, rows } = gridDims(layout.wide, n);
    if (cursor < 0) { cursor = 0; return; }
    if (cursor < n) {
      const r = Math.floor(cursor / cols), c = cursor % cols;
      if (action === 'left') cursor = c > 0 ? cursor - 1 : layout.wide ? n + Math.min(2, r) : cursor;
      else if (action === 'right') cursor = c < cols - 1 ? cursor + 1 : layout.wide ? n + 3 : cursor;
      else if (action === 'up') cursor = r > 0 ? cursor - cols : cursor;
      else cursor = r < rows - 1 ? cursor + cols : layout.wide ? cursor : n + Math.min(2, c);
    } else if (cursor < n + 3) {
      const ni = cursor - n;
      if (layout.wide) {
        if (action === 'up') cursor = n + (ni + 2) % 3;
        else if (action === 'down') cursor = n + (ni + 1) % 3;
        else if (action === 'right') cursor = Math.min(rows - 1, ni) * cols;
      } else {
        if (action === 'left') cursor = ni > 0 ? cursor - 1 : cursor;
        else if (action === 'right') cursor = ni < 2 ? cursor + 1 : n + 3;
        else if (action === 'up') cursor = (rows - 1) * cols + ni;
      }
    } else {
      if (action === 'left') cursor = layout.wide ? Math.min(rows - 1, 1) * cols + cols - 1 : n + 2;
      else if (action === 'up') cursor = layout.wide ? cursor : n - 1;
    }
  };
  const onAction = (action: Action) => {
    if (won || outcome.value) return;
    if (action === 'secondary') {
      if (phase === 'bad') finishBadReturn();
      else if (phase === 'idle' && selected.length > 0) deselectNest(selected.length - 1);
      return;
    }
    if (action === 'primary') {
      if (cursor < 0) { cursor = 0; return; }
      if (cursor < cfg.traySize) selectSlot(cursor);
      else if (cursor < cfg.traySize + 3) {
        if (phase === 'bad') finishBadReturn();
        else if (phase === 'idle') deselectNest(cursor - cfg.traySize);
      } else runHint();
      return;
    }
    moveCursor(action);
  };

  const syncHintLit = () => {
    hintLitBuf.length = 0;
    if (hint) for (let i = 0; i < hint.shown; i++) hintLitBuf.push(hint.trio[i]);
  };
  syncHintLit();
  const ds: DrawState = {
    tray, traySize: cfg.traySize, features: cfg.features, selected, hintLit: hintLitBuf, hintsLeft,
    cursor, pressed: null, phase, phaseT, flights, refillSlots, time, won,
  };
  const syncDraw = () => {
    syncHintLit();
    ds.selected = selected; ds.hintsLeft = hintsLeft; ds.cursor = cursor;
    ds.pressed = downTarget?.kind === 'hint' ? 'hint' : null; ds.phase = phase; ds.phaseT = phaseT;
    ds.refillSlots = refillSlots; ds.time = time; ds.won = won;
  };
  if (loaded) persist();
  return {
    status, score, outcome, saves, progress,
    input(event) {
      if (won || outcome.value || event.type === 'swipe') return;
      if (event.type === 'action') {
        if (event.phase === 'down') { downTarget = null; onAction(event.action); }
        return;
      }
      const { phase: pPhase, x, y } = event;
      if (pPhase === 'down') {
        cursor = -1;
        downTarget = targetAt(x, y);
      } else if (pPhase === 'up') {
        const up = targetAt(x, y);
        if (downTarget && up && sameTarget(downTarget, up)) activateTarget(downTarget);
        downTarget = null;
      } else if (pPhase === 'cancel') {
        downTarget = null;
      }
    },
    update(dt) {
      time += dt;
      for (let i = flights.length - 1; i >= 0; i--) {
        flights[i].t += dt / FLIGHT_SEC;
        if (flights[i].t >= 1) flights.splice(i, 1);
      }
      if (won || phase === 'idle') return;
      phaseClock += dt;
      if (phase === 'good') {
        phaseT = Math.min(1, phaseClock / GOOD_SEC);
        if (phaseClock >= GOOD_SEC) {
          if (teaching) { selected = []; phase = 'idle'; phaseT = 0; phaseClock = 0; return; }
          const trioSlots: [number, number, number] = [selected[0], selected[1], selected[2]];
          const next = pendingNext ?? dealReplacement(tray, trioSlots, level, rng);
          pendingNext = null;
          for (let i = 0; i < 3; i++) tray[trioSlots[i]] = next[i];
          refillSlots = trioSlots.slice();
          selected = [];
          phase = 'refill';
          phaseT = 0;
          phaseClock = 0;
          // Guarantee invariants on refill.
          if (findTrios(tray, cfg.features).length === 0) status.value = texts.start;
          persist();
        }
      } else if (phase === 'bad') {
        phaseT = Math.min(1, phaseClock / BAD_SEC);
        if (phaseClock >= BAD_SEC) finishBadReturn();
      } else if (phase === 'refill') {
        phaseT = Math.min(1, phaseClock / REFILL_SEC);
        if (phaseClock >= REFILL_SEC) { phase = 'idle'; phaseT = 0; phaseClock = 0; refillSlots = []; }
      }
    },
    fit(shape) { layout = layoutOf(shape); cam = trayCamera(layout, cfg.traySize); },
    field: () => [
      layout.tray.x, layout.tray.y,
      layout.tray.x + layout.tray.width, layout.tray.y,
      layout.tray.x + layout.tray.width, layout.tray.y + layout.tray.height,
      layout.tray.x, layout.tray.y + layout.tray.height,
    ],
    render3d: solid ? (r3) => { reducedMotion = !!r3.reducedMotion; if (reducedMotion) flights.length = 0; syncDraw(); drawTray3D(r3, cam, layout, ds); } : undefined,
    render(r) { reducedMotion = !!r.reducedMotion; if (reducedMotion) flights.length = 0; syncDraw(); if (!solid) drawTray2D(r, layout, ds); drawOverlay(r, layout, ds, solid); },
    dispose() { downTarget = null; flights.length = 0; },
  };
}

const tut = texts.tutorial;
const game: GameModule = {
  scene: SceneRenderer, create,
  kept: (p) => texts.kept(decodeProgress(p)),
  cover: { box: drawBox, area: { x: 0, y: 0, size: 336 }, play: ({ wait }) => wait(0.1) },
  meta: {
    id, title: texts.title, summary: texts.summary, learning: texts.learning, rules: texts.rules,
    players: 1, hands: 'one', educational: true, categories: ['grilles', 'reflexion'], energy: 'calm',
    view: VIEW, wide: WIDE, around: true,
    options: [
      { id: 'niveau', label: texts.level.label, choices: [
        { value: 'facile', label: texts.level.facile },
        { value: 'moyen', label: texts.level.moyen },
        { value: 'difficile', label: texts.level.difficile },
      ], default: 'facile' },
      { id: 'mode', label: texts.mode.label, choices: [
        { value: 'libre', label: texts.mode.libre },
        { value: 'jour', label: texts.mode.jour },
      ], default: 'libre' },
      { id: 'vue', label: texts.view, choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' },
    ],
    tutorial: [
      { ...tut[0], start: { prepared: 'tut-1' }, target: slotRect(upright, 9, 2), action: 'alike' },
      { ...tut[1], start: { prepared: 'tut-2' }, target: slotRect(upright, 9, 5), action: 'different' },
      { ...tut[2], start: { prepared: 'tut-3' }, target: slotRect(upright, 9, 4), action: 'wrong' },
      { ...tut[3], start: { prepared: 'tut-4' }, target: upright.buttons.hint, action: 'hint' },
    ],
  },
};
export default game;
