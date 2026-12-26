import { signal } from '@preact/signals';
import type { Action, GameContext, GameInstance, GameModule, Outcome } from '../../core/contract';
import { worded } from '../../core/words';
import { SceneRenderer } from '../../gl3d/renderer';
import { drawBox } from './box';
import { boardOutline, layoutOf, rectAtWorld, screenToTable, tableCamera, upright, VIEW, WIDE } from './layout';
import {
  advanceMatch, applyTutorialScene, clearTrail, createMatch, decodeMatch, decodeProgress, encodeMatch, encodeProgress,
  HL, HW, type LevelId, LEVELS, MALLET_R, resetRally, type Side, type StepEvents, type TableId, TABLES, WIN_SCORE,
} from './rules';
import { texts } from './texts';
import { drawOverlay, drawTable2D } from './view2d';
import { drawTable3D } from './view3d';

const id = 'le-palet-glissant';
const MAX_SOUNDS_PER_SEC = 12;

function create(ctx: GameContext): GameInstance {
  const solid = ctx.options.vue !== '2d';
  const teaching = !!ctx.did;
  const loaded = !teaching ? decodeMatch(ctx.prepared) : null;
  const players: 1 | 2 = loaded ? loaded.players : (ctx.options.joueurs === '2' ? 2 : 1);
  const optLevel: LevelId = Object.hasOwn(LEVELS, ctx.options.niveau) ? (ctx.options.niveau as LevelId) : 'facile';
  const optTable: TableId = Object.hasOwn(TABLES, ctx.options.table) ? (ctx.options.table as TableId) : 'glace';
  const level: LevelId = loaded ? loaded.level : optLevel;
  const table: TableId = loaded ? loaded.table : optTable;
  const seed = loaded ? loaded.rng : Math.floor(ctx.random() * 0x7ffffffe) + 1;
  const match = createMatch(players, level, table, seed, teaching);
  if (loaded) {
    match.score0 = loaded.score0; match.score1 = loaded.score1;
    match.server = loaded.server; match.longestRally = loaded.longestRally;
    if (loaded.live) {
      const lv = loaded.live;
      match.px = lv.px; match.pz = lv.pz; match.pvx = lv.pvx; match.pvz = lv.pvz;
      match.m[0].x = lv.m0x; match.m[0].z = lv.m0z; match.m[0].vx = lv.m0vx; match.m[0].vz = lv.m0vz;
      match.m[1].x = lv.m1x; match.m[1].z = lv.m1z; match.m[1].vx = lv.m1vx; match.m[1].vz = lv.m1vz;
      match.goalPause = lv.goalPause;
      match.heat = lv.heat;
      match.rallyHits = lv.rallyHits;
      match.t[0].active = false; match.t[1].active = false;
      clearTrail(match);
    } else {
      resetRally(match, match.server);
    }
  } else if (teaching && ctx.prepared) {
    applyTutorialScene(match, ctx.prepared);
  }

  let layout = upright;
  let camera = tableCamera(layout);
  let finished = false;
  let glideTimer = 0;
  let glideX = 0;
  let glideZ = 0.7;
  let saveTimer = 0;
  let started = Boolean(loaded);
  const keys = { left: false, right: false, up: false, down: false };
  const owner: [-1 | 0 | 1, -1 | 0 | 1] = [-1, -1];
  const downPos: [[number, number], [number, number]] = [[0, 0], [0, 0]];
  const fingerPos: [[number, number], [number, number]] = [[0, 0], [0, 0]];
  const soundLog: number[] = [];
  const ev: StepEvents = { hitForce: 0, railForce: 0, railX: 0, railZ: 0, goal: -1, hotUp: false };

  const status = signal(loaded ? texts.resumed : (players === 2 ? worded(texts.startDuo) : texts.start));
  const score = signal<number | null>(players === 1 ? match.score0 : null);
  const outcome = signal<Outcome | null>(null);
  const saves = signal('');
  const progress = signal(ctx.progress ?? '');

  const emitSound = (effect: 'wood' | 'brass' | 'glass' | 'bump' | 'bell', note?: number, force?: number) => {
    while (soundLog.length > 0 && match.time - soundLog[0] >= 1) soundLog.shift();
    if (soundLog.length >= MAX_SOUNDS_PER_SEC) return;
    soundLog.push(match.time);
    ctx.sound?.(effect, 0, note, force);
  };
  const tableSound = () => (match.table === 'glace' ? 'glass' : match.table === 'laiton' ? 'brass' : 'wood');
  const persist = () => {
    if (!teaching && !finished) saves.value = encodeMatch(match);
  };
  const setKey = (action: Action, down: boolean) => {
    if (action === 'left') keys.left = down;
    else if (action === 'right') keys.right = down;
    else if (action === 'up') keys.up = down;
    else if (action === 'down') keys.down = down;
    else if (action === 'primary' && down) {
      glideTimer = 0.24;
      glideX = match.px;
      glideZ = Math.max(MALLET_R + 0.01, Math.min(0.8, match.pz - 0.04));
      match.t[0].active = true; match.t[0].x = glideX; match.t[0].z = glideZ;
      ctx.did?.('move');
    }
  };

  if (loaded) persist();
  return {
    status, score, outcome, saves, progress,
    input(event) {
      if (finished || outcome.value || event.type === 'swipe') return;
      if (event.type === 'action') { setKey(event.action, event.phase === 'down'); return; }
      const f = event.finger ?? 0;
      const [wx, wz] = screenToTable(layout, event.x, event.y, solid);
      if (event.phase === 'down') {
        const valid = players === 2
          ? Math.abs(wx) <= HW && Math.abs(wz) <= HL
          : Math.abs(wx) <= HW && wz >= 0 && wz <= HL;
        if (!valid) { owner[f] = -1; return; }
        const side: Side = players === 2 && wz < 0 ? 1 : 0;
        if (owner[1 - f] === side) { owner[f] = -1; return; }
        owner[f] = side;
        downPos[f][0] = wx; downPos[f][1] = wz;
        fingerPos[f][0] = wx; fingerPos[f][1] = wz;
        if (side === 0) glideTimer = 0;
        match.t[side].active = true; match.t[side].x = wx; match.t[side].z = wz;
      } else if (event.phase === 'move') {
        const side = owner[f] as Side | -1;
        if (side === -1) return;
        fingerPos[f][0] = wx; fingerPos[f][1] = wz;
        match.t[side].active = true; match.t[side].x = wx; match.t[side].z = wz;
        if (Math.hypot(wx - downPos[f][0], wz - downPos[f][1]) > 0.03) ctx.did?.('move');
      } else {
        const side = owner[f] as Side | -1;
        owner[f] = -1;
        if (side === -1) return;
        if (event.phase === 'up' && Math.hypot(wx - downPos[f][0], wz - downPos[f][1]) > 0.05) {
          if (side === 0) { glideTimer = 0.35; glideX = wx; glideZ = wz; }
          match.t[side].active = true; match.t[side].x = wx; match.t[side].z = wz;
        } else {
          match.t[side].active = false;
        }
      }
    },
    update(dt) {
      if (finished || outcome.value) return;
      if (!started && players === 2) {
        const duo = worded(texts.startDuo);
        if (status.value !== duo) status.value = duo;
      }
      const sx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      const sy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
      const kx = layout.wide ? sy : sx;
      const kz = layout.wide ? -sx : sy;
      if (kx !== 0 || kz !== 0) {
        glideTimer = 0;
        match.t[0].active = true;
        match.t[0].x = match.m[0].x + kx * 0.25;
        match.t[0].z = match.m[0].z + kz * 0.25;
        ctx.did?.('move');
      } else if (glideTimer > 0) {
        glideTimer -= dt;
        match.t[0].active = true; match.t[0].x = glideX; match.t[0].z = glideZ;
        if (glideTimer <= 0 && owner[0] !== 0 && owner[1] !== 0) match.t[0].active = false;
      } else if (owner[0] !== 0 && owner[1] !== 0) {
        match.t[0].active = false;
      }
      const wasPaused = match.goalPause > 0;
      advanceMatch(match, dt, ev);
      if (wasPaused && match.goalPause === 0) {
        for (let f = 0; f < 2; f++) {
          const side = owner[f] as Side | -1;
          if (side !== -1) {
            match.t[side].active = true;
            match.t[side].x = fingerPos[f][0];
            match.t[side].z = fingerPos[f][1];
          }
        }
        saveTimer = 0;
        persist();
      }
      if (ev.hitForce > 0) {
        emitSound(tableSound(), 2 + Math.min(8, match.heat), ev.hitForce);
        ctx.did?.('hit');
      } else if (ev.railForce > 0.08) {
        emitSound('bump', undefined, ev.railForce * 0.85);
      }
      if (ev.hotUp) { started = true; status.value = texts.hot(match.heat); }
      if (ev.goal !== -1) {
        if (ev.goal === 0) ctx.did?.('goal');
        if (players === 1) score.value = match.score0;
        if (teaching) return;
        started = true;
        glideTimer = 0;
        status.value = players === 1
          ? (ev.goal === 0 ? texts.goalYou(match.score0, match.score1) : texts.goalAi(match.score0, match.score1))
          : texts.goalSide(ev.goal + 1, match.score0, match.score1);
        emitSound('bell', ev.goal === 0 ? 5 : 2, 0.9);
        if (match.score0 >= WIN_SCORE || match.score1 >= WIN_SCORE) {
          finished = true; saves.value = '';
          const won = match.score0 >= WIN_SCORE;
          if (players === 1) {
            const st = decodeProgress(progress.value);
            if (won) st.wins++; else st.losses++;
            if (match.longestRally > st.bestRally) st.bestRally = match.longestRally;
            progress.value = encodeProgress(st);
          }
          emitSound('bell', 7, 1);
          outcome.value = players === 1
            ? { result: won ? 'won' : 'lost', score: match.score0, message: won
              ? texts.won(match.score0, match.score1, match.longestRally)
              : texts.lost(match.score0, match.score1, match.longestRally) }
            : { result: 'finished', message: texts.wonSide(won ? 1 : 2, match.score0, match.score1, match.longestRally) };
        } else {
          saveTimer = 0;
          persist();
        }
      } else if (!finished) {
        saveTimer += dt;
        if (saveTimer >= 0.5) { saveTimer = 0; persist(); }
      }
    },
    fit(shape) { layout = layoutOf(shape); camera = tableCamera(layout); },
    field: () => boardOutline(layout, solid),
    target3d: (target) => (solid ? rectAtWorld(layout, 0, 0.70, MALLET_R * 1.4, true) : target),
    render3d: solid ? (r3) => drawTable3D(r3, camera, match) : undefined,
    render(r) { if (!solid) drawTable2D(r, layout, match); drawOverlay(r, layout, match, solid); },
    dispose() {
      owner[0] = -1; owner[1] = -1; keys.left = keys.right = keys.up = keys.down = false;
    },
  };
}

const tut = texts.tutorial;
const malletTarget = rectAtWorld(upright, 0, 0.70, MALLET_R * 1.4, false);
const game: GameModule = {
  scene: SceneRenderer, create,
  kept: (p) => { const st = decodeProgress(p); return texts.kept(st.wins, st.losses, st.bestRally); },
  cover: { box: drawBox, area: { x: 0, y: 79, size: 336 }, play: ({ wait }) => wait(0.1) },
  meta: {
    id, title: texts.title, summary: texts.summary, learning: texts.learning, rules: texts.rules,
    players: '1-2', fingers: 2, categories: ['adresse'], energy: 'lively',
    view: VIEW, wide: WIDE, around: true,
    options: [
      { id: 'joueurs', label: texts.players.label, choices: [{ value: '1', label: texts.players.solo }, { value: '2', label: texts.players.duo }], default: '1' },
      { id: 'niveau', label: texts.level.label, when: { option: 'joueurs', value: '1' }, choices: [
        { value: 'facile', label: texts.level.facile },
        { value: 'moyen', label: texts.level.moyen },
        { value: 'difficile', label: texts.level.difficile },
      ], default: 'facile' },
      { id: 'table', label: texts.table.label, choices: [
        { value: 'glace', label: texts.table.glace },
        { value: 'laiton', label: texts.table.laiton },
        { value: 'neon', label: texts.table.neon },
      ], default: 'glace' },
      { id: 'vue', label: texts.view, choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' },
    ],
    tutorial: [
      { ...tut[0], start: { prepared: 'tut-move' }, target: malletTarget, action: 'move' },
      { ...tut[1], start: { prepared: 'tut-hit' }, target: malletTarget, action: 'hit' },
      { ...tut[2], start: { prepared: 'tut-goal' }, target: malletTarget, action: 'goal' },
    ],
  },
};
export default game;
