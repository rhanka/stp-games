import { signal } from '@preact/signals';
import type { Action, GameContext, GameInstance, GameModule, Outcome, Rect } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import { drawBox } from './box';
import { BUTTON_IDS, type ButtonId, cameraFor, inside, layoutFor, pickTile, tileRect2d, UPRIGHT } from './layout';
import {
  applySlide, encodeBest, encodeSave, formatTime, isSolved, LEVEL_SPEC, type LevelId, LEVELS, type ModeId, nextHint, parseBest, parseSave,
  type PicId, shuffle, slideByDir, type SlideResult, starsFor,
} from './rules';
import { texts } from './texts';
import { draw2d, draw3d, drawOverlay, type SlideAnim, warmMeshes } from './view';

const SLIDE_TIME = 0.12;
const UPRIGHT_LAYOUT = layoutFor(UPRIGHT);
const TUT_BOARD = 'easy|image|phare|1,2,3,0,4,6,7,5,8|0|0|';
const TUT_AFTER = 'easy|image|phare|1,2,3,4,6,0,7,5,8|1|0|3';
const reduced = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

function create(ctx: GameContext): GameInstance {
  const solid = ctx.options.vue !== '2d';
  const teaching = !!ctx.did;
  const saved = !teaching ? parseSave(ctx.prepared) : null;
  const tutSave = teaching ? parseSave(ctx.prepared) : null;
  const loaded = saved ?? tutSave;
  let level: LevelId = loaded ? loaded.level : ((LEVELS as readonly string[]).includes(ctx.options.niveau) ? ctx.options.niveau as LevelId : 'easy');
  let mode: ModeId = loaded ? loaded.mode : (ctx.options.mode === 'nombres' ? 'nombres' : 'image');
  let pic: PicId = loaded ? loaded.pic : ((['phare', 'ballon', 'jardin', 'train'] as const).includes(ctx.options.tableau as PicId) ? ctx.options.tableau as PicId : 'phare');
  let n = LEVEL_SPEC[level].n;
  let board = loaded ? loaded.board : shuffle(ctx.random, level);
  let moves = loaded ? loaded.moves : 0;
  let elapsed = loaded ? loaded.tenths / 10 : 0;
  let undoStack = loaded ? loaded.undo : [];
  let undosUsed = 0;
  let hintTile = -1;
  let peeking = false;
  let layout = UPRIGHT_LAYOUT;
  let cam = cameraFor(layout, n);
  let pressed: ButtonId | null = null;
  let focus: ButtonId | null = null;
  let drag: { tile: number; x: number; y: number; done: boolean } | null = null;
  let anim: { moved: number[]; from: number[]; to: number[]; age: number } | null = null;
  const queue: (number | Action)[] = [];
  const best = parseBest(ctx.progress);
  const status = signal(mode === 'image' ? texts.startImage : texts.startNumbers);
  const score = signal<number | null>(moves);
  const outcome = signal<Outcome | null>(null);
  const saves = signal('');
  const progress = signal(encodeBest(best));
  if (solid && mode === 'image') warmMeshes(pic, n);

  const undoCap = () => LEVEL_SPEC[level].undo;
  const undoLeft = () => (Number.isFinite(undoCap()) ? Math.max(0, undoCap() - undosUsed) : null);
  const writeSave = () => {
    if (teaching || isSolved(board, n)) { saves.value = ''; return; }
    saves.value = encodeSave({ level, mode, pic, board, moves, tenths: Math.round(elapsed * 10), undo: undoStack });
  };
  if (saved) writeSave();

  function finishSlide(res: SlideResult, countMove: boolean): void {
    board = res.board;
    if (countMove) { moves++; score.value = moves; undoStack.push(res.prevEmpty); }
    hintTile = -1;
    ctx.sound?.('wood', 0, res.moved.length > 1 ? 5 : 3);
    status.value = res.moved.length === 1 ? texts.slidOne(res.moved[0]) : texts.slidMany(res.moved.length);
    if (!reduced()) anim = { moved: res.moved, from: res.from, to: res.to, age: 0 };
    writeSave();
    ctx.did?.('slide');
  }

  function runMove(target: number | Action): boolean {
    const res = typeof target === 'number' ? applySlide(board, n, target) : target === 'up' || target === 'down' || target === 'left' || target === 'right'
      ? slideByDir(board, n, target) : null;
    if (!res) { if (typeof target === 'number') status.value = texts.blocked; return false; }
    finishSlide(res, true);
    return true;
  }

  function playInput(target: number | Action): void {
    if (outcome.value) return;
    if (anim) { queue.push(target); return; }
    runMove(target);
    checkWin();
  }

  function undo(): void {
    if (!undoStack.length) { status.value = texts.noUndo; return; }
    const left = undoLeft();
    if (left !== null && left <= 0) { status.value = texts.undoCap; return; }
    const prevEmpty = undoStack.pop()!;
    const res = applySlide(board, n, prevEmpty);
    if (!res) return;
    board = res.board;
    if (moves > 0) { moves--; score.value = moves; }
    if (Number.isFinite(undoCap())) undosUsed++;
    hintTile = -1;
    anim = !reduced() ? { moved: res.moved, from: res.from, to: res.to, age: 0 } : null;
    ctx.sound?.('flip');
    status.value = texts.undone(undoLeft());
    writeSave();
    ctx.did?.('undo');
  }

  function doHint(): void {
    if (hintTile >= 0) { playInput(hintTile); return; }
    const next = nextHint(board, n);
    if (next < 0) return;
    hintTile = next;
    status.value = texts.hint(board[next]);
    ctx.did?.('hint');
  }

  function reset(): void {
    board = shuffle(ctx.random, level);
    moves = 0; elapsed = 0; undoStack = []; undosUsed = 0; hintTile = -1; anim = null; queue.length = 0;
    score.value = 0; status.value = texts.reset;
    ctx.sound?.('flip');
    writeSave();
  }

  function checkWin(): void {
    if (!isSolved(board, n) || anim || teaching || outcome.value) return;
    const stars = starsFor(level, moves);
    best[level] = best[level] === undefined ? moves : Math.min(best[level]!, moves);
    progress.value = encodeBest(best);
    saves.value = '';
    ctx.sound?.('bell', 0, 3);
    const message = texts.won(moves, formatTime(elapsed), stars);
    status.value = message;
    outcome.value = { result: 'won', score: moves, message };
  }

  function pressButton(id: ButtonId): void {
    if (id === 'undo') undo();
    else if (id === 'hint') doHint();
    else if (id === 'reset') reset();
  }

  function handleAction(action: Action): void {
    if (action === 'secondary') { undo(); return; }
    if (action === 'primary') {
      if (focus) { if (focus !== 'peek') pressButton(focus); }
      else if (hintTile >= 0) playInput(hintTile);
      return;
    }
    if (focus) {
      if (action === 'left' || action === 'right') focus = BUTTON_IDS[(BUTTON_IDS.indexOf(focus) + (action === 'right' ? 1 : 3)) % 4];
      else if (action === 'up') focus = null;
      return;
    }
    playInput(action);
  }

  const hitButton = (x: number, y: number): ButtonId | null => BUTTON_IDS.find(id => inside(layout.buttons[id], x, y, 2)) ?? null;
  const viewState = () => ({
    board, n, mode, pic, moves, elapsed, undoLeft: undoLeft(), hintTile, peek: peeking, pressed, focus,
    anim: anim ? { moved: anim.moved, from: anim.from, to: anim.to, t: Math.min(1, anim.age / SLIDE_TIME) } as SlideAnim : null,
    stars: starsFor(level, moves),
  });

  return {
    status, score, outcome, saves, progress,
    fit(shape) { layout = layoutFor(shape); cam = cameraFor(layout, n); },
    field: () => { const t = layout.tray; return [t.x, t.y, t.x + t.width, t.y, t.x + t.width, t.y + t.height, t.x, t.y + t.height]; },
    target3d(target: Rect): Rect | null {
      const btn = BUTTON_IDS.find(id => UPRIGHT_LAYOUT.buttons[id].x === target.x && UPRIGHT_LAYOUT.buttons[id].y === target.y);
      if (btn) return layout.buttons[btn];
      const tile = pickTile(UPRIGHT_LAYOUT, cam.pose, false, n, target.x + target.width / 2, target.y + target.height / 2);
      return tile < 0 ? null : tileRect2d(layout, n, tile);
    },
    input(event) {
      if (outcome.value || event.type === 'swipe') return;
      if (event.type === 'action') { if (event.phase === 'down') handleAction(event.action); return; }
      const { phase, x, y } = event;
      if (phase === 'down') {
        focus = null;
        const btn = hitButton(x, y);
        if (btn) {
          pressed = btn;
          if (btn === 'peek') { peeking = true; status.value = texts.peeking; ctx.did?.('peek'); }
          return;
        }
        const tile = pickTile(layout, cam.pose, solid, n, x, y);
        if (tile >= 0) drag = { tile, x, y, done: false };
      } else if (phase === 'move') {
        if (pressed === 'peek' && hitButton(x, y) !== 'peek') { peeking = false; pressed = null; }
        else if (pressed && hitButton(x, y) !== pressed) pressed = null;
        if (drag && !drag.done && Math.hypot(x - drag.x, y - drag.y) >= 12) {
          const empty = board.indexOf(0), tr = Math.floor(drag.tile / n), tc = drag.tile % n;
          const er = Math.floor(empty / n), ec = empty % n, dx = x - drag.x, dy = y - drag.y;
          if ((tr === er && Math.sign(dx) === Math.sign(ec - tc) && Math.abs(dx) >= Math.abs(dy))
            || (tc === ec && Math.sign(dy) === Math.sign(er - tr) && Math.abs(dy) >= Math.abs(dx))) {
            drag.done = true; playInput(drag.tile);
          }
        }
      } else {
        if (phase === 'up') {
          if (pressed && pressed !== 'peek' && hitButton(x, y) === pressed) pressButton(pressed);
          else if (drag && !drag.done) playInput(drag.tile);
        }
        peeking = false; pressed = null; drag = null;
      }
    },
    update(dt) {
      if (outcome.value) return;
      if (!teaching) elapsed += dt;
      if (anim) {
        anim.age += dt;
        if (anim.age >= SLIDE_TIME || reduced()) {
          anim = null;
          while (queue.length && !anim) { const next = queue.shift()!; runMove(next); }
          checkWin();
        }
      }
    },
    render3d: solid ? r3 => draw3d(r3, cam.camera, viewState()) : undefined,
    render(r) { const st = viewState(); if (!solid) draw2d(r, layout, st); drawOverlay(r, layout, cam.pose, solid, st); },
    dispose() { queue.length = 0; drag = null; pressed = null; peeking = false; },
  };
}

const tutOpts = { niveau: 'easy', mode: 'image', tableau: 'phare', vue: '2d' };
const t = texts.tutorial;
const game: GameModule = {
  scene: SceneRenderer,
  create,
  cover: { box: drawBox, area: { x: 0, y: 40, size: 360 }, play: ({ wait }) => wait(0.1) },
  kept(progress) {
    const b = parseBest(progress);
    const parts = LEVELS.filter(l => b[l] !== undefined).map(l => `${texts.keptNames[l]} ${b[l]}`);
    return parts.length ? texts.kept(parts.join(', ')) : '';
  },
  meta: {
    id: 'taquin', title: texts.title, summary: texts.summary, learning: texts.learning, rules: texts.rules,
    players: 1, hands: 'one', educational: true, categories: ['pousser'], energy: 'calm',
    view: { width: UPRIGHT.width, height: UPRIGHT.height }, wide: { height: 500 }, around: true,
    options: [
      { id: 'niveau', label: texts.level.label, choices: LEVELS.map(v => ({ value: v, label: texts.level[v] })), default: 'easy', rungs: true },
      { id: 'mode', label: texts.mode.label, choices: [{ value: 'image', label: texts.mode.image }, { value: 'nombres', label: texts.mode.nombres }], default: 'image' },
      { id: 'tableau', label: texts.pic.label, when: { option: 'mode', value: 'image' },
        choices: (['phare', 'ballon', 'jardin', 'train'] as const).map(v => ({ value: v, label: texts.pic[v] })), default: 'phare' },
      { id: 'vue', label: texts.view, choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' },
    ],
    tutorial: [
      { ...t[0], start: { options: tutOpts, prepared: TUT_BOARD }, target: tileRect2d(UPRIGHT_LAYOUT, 3, 5), action: 'slide' },
      { ...t[1], start: { options: tutOpts, prepared: TUT_AFTER }, target: UPRIGHT_LAYOUT.buttons.undo, action: 'undo' },
      { ...t[2], start: { options: tutOpts, prepared: TUT_AFTER }, target: UPRIGHT_LAYOUT.buttons.hint, action: 'hint' },
      { ...t[3], start: { options: tutOpts, prepared: TUT_AFTER }, target: UPRIGHT_LAYOUT.buttons.peek, action: 'peek' },
    ],
  },
};
export default game;
