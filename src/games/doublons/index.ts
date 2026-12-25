import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameModule, Outcome } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import { drawBox } from './box';
import { buttonAt, type ButtonId, layoutFor, UPRIGHT, VIEW, WIDE } from './layout';
import {
  bestDirection, type Dir, encodeSave, LEVELS, type LevelId, newRound, parseRoundSave, parseSave,
  type RoundState, stepRound, type TileAnim,
} from './rules';
import { texts } from './texts';
import { drawBoard2d, drawOverlay } from './view2d';
import { createTray3d } from './view3d';

const ANIM_TIME = 0.15;
const SWIPE_PX = 24;

function create(ctx: GameContext): GameInstance {
  const solid = ctx.options.vue !== '2d';
  const teaching = !!ctx.did;
  const chosenLevel: LevelId = ctx.options.niveau in LEVELS ? ctx.options.niveau as LevelId : 'moyen';
  const reduced = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const resumed = !teaching ? parseRoundSave(ctx.prepared) : null;
  let round: RoundState;
  const history: RoundState[] = [];
  if (teaching && ctx.prepared === 'undo') {
    const base = parseSave('v1/moyen/4/0/3/0/104/0110000000000000') ?? newRound('moyen', 104);
    history.push(base);
    round = stepRound(base, 'left')?.state ?? base;
  } else if (resumed) {
    if (resumed.history.length > 0) {
      round = resumed.state;
      history.push(...resumed.history);
    } else {
      // Legacy saves lack undo history; show zero remaining undos so the button matches reality.
      round = { ...resumed.state, undosLeft: 0 };
    }
  } else {
    const tutorialStart = teaching ? parseSave(ctx.prepared) : null;
    round = tutorialStart ?? newRound(chosenLevel, Math.floor(ctx.random() * 4294967296) >>> 0);
  }

  let layout = layoutFor({ width: VIEW.width, height: VIEW.height, wide: false, over: { left: 0, right: 0 } }, round.reached);
  let tray = createTray3d(layout, round.size);
  let anim: { anims: readonly TileAnim[]; time: number } | null = null;
  const queue: Dir[] = [];
  let hintDir: Dir | null = null;
  let ignoreSwipe = false;
  const pointer = { active: false, x: 0, y: 0, button: null as ButtonId | null, swiped: false };

  const status = signal(resumed ? texts.resumed : texts.start);
  const score = signal<number | null>(round.score);
  const outcome = signal<Outcome | null>(null);
  const saves = signal(resumed ? encodeSave(round, history) : '');
  const persist = () => { if (!teaching && !outcome.value) saves.value = encodeSave(round, history); };

  function finish(won: boolean): void {
    saves.value = '';
    outcome.value = { result: won ? 'won' : 'lost', score: round.score, message: won ? texts.won(round.score) : texts.lost(round.score) };
    status.value = outcome.value.message;
    queue.length = 0;
    anim = null;
  }

  function applyMove(dir: Dir): void {
    if (outcome.value) return;
    const res = stepRound(round, dir);
    if (!res) {
      queue.length = 0;
      status.value = texts.blocked;
      ctx.sound?.('error');
      return;
    }
    const maxHistory = LEVELS[round.level].undos;
    if (maxHistory > 0) {
      history.push(round);
      if (history.length > maxHistory) history.shift();
    }
    round = res.state;
    hintDir = null;
    score.value = round.score;
    layout = layoutFor(layout, round.reached);
    persist();
    if (!reduced()) anim = { anims: res.anims, time: 0 };
    if (res.merges.length > 0) {
      const top = Math.max(...res.merges);
      ctx.sound?.('glass', reduced() ? 0 : 0.08, Math.min(10, Math.max(0, top - 2)));
      status.value = texts.merged(top, res.merges.length - 1);
      ctx.did?.('merge');
    } else {
      ctx.sound?.('move');
      status.value = texts.slid;
    }
    ctx.did?.('slide');
    if (res.newlyReached) {
      ctx.sound?.('bell', 0.12, 8);
      status.value = texts.goal(round.target);
    }
    if (res.stuck) finish(round.reached);
  }

  function enqueue(dir: Dir): void {
    if (outcome.value) return;
    if (anim && !reduced()) {
      if (queue.length < 2) queue.push(dir);
      return;
    }
    applyMove(dir);
  }

  function undo(): void {
    if (outcome.value) return;
    if (LEVELS[round.level].undos === 0) {
      status.value = texts.noUndoLevel;
      ctx.sound?.('error');
      return;
    }
    const prev = history.pop();
    if (!prev || round.undosLeft <= 0) {
      status.value = texts.noUndo;
      ctx.sound?.('error');
      return;
    }
    round = { ...prev, undosLeft: round.undosLeft - 1 };
    anim = null;
    queue.length = 0;
    hintDir = null;
    score.value = round.score;
    layout = layoutFor(layout, round.reached);
    persist();
    status.value = texts.undone;
    ctx.sound?.('flip');
    ctx.did?.('undo');
  }

  function askHint(): void {
    if (outcome.value) return;
    const best = bestDirection(round.cells, round.size);
    if (!best) return;
    hintDir = best;
    status.value = texts.hint(best);
    ctx.sound?.('tap');
    ctx.did?.('hint');
  }

  function activate(id: ButtonId): void {
    if (id === 'undo') undo();
    else if (id === 'hint') askHint();
    else if (id === 'finish' && round.reached) finish(true);
  }

  function cancelPointer(): void {
    pointer.active = false;
    pointer.button = null;
    pointer.swiped = false;
  }

  return {
    status, score, outcome, saves,
    input(event) {
      if (outcome.value) return;
      if (event.type === 'action') {
        if (event.phase !== 'down') return;
        cancelPointer();
        if (event.action === 'secondary') undo();
        else if (event.action === 'primary') { if (round.reached) finish(true); else askHint(); }
        else enqueue(event.action);
        return;
      }
      if (event.type === 'swipe') {
        if (ignoreSwipe) { ignoreSwipe = false; return; }
        enqueue(event.direction);
        return;
      }
      const { phase, x, y } = event;
      if (phase === 'down') {
        ignoreSwipe = false;
        pointer.active = true;
        pointer.x = x;
        pointer.y = y;
        pointer.swiped = false;
        pointer.button = buttonAt(layout, x, y, round.reached);
      } else if (phase === 'move') {
        if (!pointer.active) return;
        if (pointer.button) {
          if (buttonAt(layout, x, y, round.reached) !== pointer.button) pointer.button = null;
          return;
        }
        if (pointer.swiped) return;
        const dx = x - pointer.x;
        const dy = y - pointer.y;
        if (Math.hypot(dx, dy) >= SWIPE_PX) {
          pointer.swiped = true;
          ignoreSwipe = true;
          enqueue(Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
        }
      } else if (phase === 'up') {
        const hit = pointer.button;
        cancelPointer();
        if (hit && buttonAt(layout, x, y, round.reached) === hit) activate(hit);
      } else {
        cancelPointer();
      }
    },
    update(dt) {
      if (outcome.value || !anim) return;
      anim.time += dt;
      if (reduced() || anim.time >= ANIM_TIME) {
        anim = null;
        const next = queue.shift();
        if (next) applyMove(next);
      }
    },
    fit(shape) {
      cancelPointer();
      layout = layoutFor(shape, round.reached);
      tray = createTray3d(layout, round.size);
    },
    field: () => {
      const { x, y, width, height } = layout.board;
      return [x, y, x + width, y, x + width, y + height, x, y + height];
    },
    target3d(target) {
      if (target.x === UPRIGHT.buttons.hint.x && target.y === UPRIGHT.buttons.hint.y) return layout.buttons.hint;
      if (target.x === UPRIGHT.buttons.undo.x && target.y === UPRIGHT.buttons.undo.y) return layout.buttons.undo;
      return layout.board;
    },
    render3d: solid ? (r3) => tray.draw(r3, round, anim?.anims ?? null, anim ? Math.min(1, anim.time / ANIM_TIME) : 1) : undefined,
    render(r) {
      const progress = anim ? Math.min(1, anim.time / ANIM_TIME) : 1;
      if (solid) tray.drawLabels(r, round, anim?.anims ?? null, progress);
      else drawBoard2d(r, layout, round, anim?.anims ?? null, progress);
      drawOverlay(r, layout, round, hintDir, pointer.button, history.length > 0 && round.undosLeft > 0);
    },
    dispose() {
      cancelPointer();
      queue.length = 0;
    },
  };
}

const t = texts.tutorial;
const game: GameModule = {
  scene: SceneRenderer, create,
  cover: {
    box: drawBox, area: { x: 0, y: 60, size: 360 },
    play: ({ press, wait }) => { press('right'); wait(0.25); press('down'); wait(0.25); },
  },
  meta: {
    id: 'doublons', title: texts.title, summary: texts.summary, learning: texts.learning, rules: texts.rules,
    players: 1, hands: 'one', educational: true, categories: ['pousser'], energy: 'calm',
    view: VIEW, wide: WIDE,
    options: [
      {
        id: 'niveau', label: texts.level.label, rungs: true, default: 'moyen',
        choices: [
          { value: 'facile', label: texts.level.easy },
          { value: 'moyen', label: texts.level.medium },
          { value: 'difficile', label: texts.level.hard },
        ],
      },
      {
        id: 'vue', label: texts.view.label, default: '3d',
        choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }],
      },
    ],
    tutorial: [
      { ...t[0], start: { options: { niveau: 'moyen' }, prepared: 'v1/moyen/4/0/3/0/101/0000010000000000' }, target: UPRIGHT.board, action: 'slide' },
      { ...t[1], start: { options: { niveau: 'moyen' }, prepared: 'v1/moyen/4/0/3/0/102/0000011000000000' }, target: UPRIGHT.board, action: 'merge' },
      { ...t[2], start: { options: { niveau: 'moyen' }, prepared: 'v1/moyen/4/4/3/0/103/0200011000000000' }, target: UPRIGHT.buttons.hint, action: 'hint' },
      { ...t[3], start: { options: { niveau: 'moyen' }, prepared: 'undo' }, target: UPRIGHT.buttons.undo, action: 'undo' },
    ],
  },
};
export default game;
