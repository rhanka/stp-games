import { signal } from '@preact/signals';
import type { Action, GameContext, GameInstance, GameModule, Outcome } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import { drawBox } from './box';
import { BUTTON_IDS, type ButtonId, cellAt, cellRect, inside, layoutOf, upright, VIEW, WIDE } from './layout';
import {
  areAdjacent, type Board, decodeSave, encodeSave, findHint, findWrongCells, generateBoard, isSolved, type LevelId, LEVELS, scoreFor, tutorialBoard,
} from './rules';
import { texts } from './texts';
import { drawOverlay, drawPond2D, type DrawState } from './view2d';
import { drawPond3D, pondCamera } from './view3d';

const id = 'la-suite-en-chemin';
const DIRS: Readonly<Record<Exclude<Action, 'primary' | 'secondary'>, readonly [number, number]>> = {
  up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0],
};
interface Edit { readonly cell: number; readonly prev: number }

function create(ctx: GameContext): GameInstance {
  const solid = ctx.options.vue !== '2d';
  const teaching = !!ctx.did;
  const optLevel = (ctx.options.niveau in LEVELS ? ctx.options.niveau : 'facile') as LevelId;
  const loaded = !teaching ? decodeSave(ctx.prepared) : null;
  let board: Board = teaching ? tutorialBoard() : (loaded ? loaded.board : generateBoard(optLevel, Math.floor(ctx.random() * 0x7ffffffe) + 1));
  const level: LevelId = board.level;
  const cfg = LEVELS[level];
  let cells = loaded ? loaded.saved.cells.slice() : board.givens.slice();
  if (teaching && (ctx.prepared === 'tutorial-undo' || ctx.prepared === 'tutorial-check')) cells[1] = 2;
  if (teaching && ctx.prepared === 'tutorial-check') cells[3] = 5;
  const history: Edit[][] = teaching && ctx.prepared === 'tutorial-undo' ? [[{ cell: 1, prev: 0 }]] : [];
  let dragEdits: Edit[] | null = null;
  let dragStack: number[] = [];
  let dragDir: 0 | 1 | -1 = 0;
  let dragActive = false;
  let dragDown = -1;
  let dragMoved = false;
  let pressed: ButtonId | null = null;
  let btnFocus: ButtonId | null = null;
  let wrong = new Set<number>();
  let anchor = Math.max(0, cells.indexOf(1));
  let dir: 1 | -1 = 1;
  let cursor = -1;
  let hintCell = -1;
  let eraseMode = false;
  let checksUsed = loaded?.saved.checksUsed ?? 0;
  let hintsUsed = loaded?.saved.hintsUsed ?? 0;
  let elapsedMs = loaded?.saved.elapsedMs ?? 0;
  let time = 0;
  let walking = false;
  let walkIdx = 1;
  let walkT = 0;
  let finished = false;
  let layout = upright;
  let camera = pondCamera(layout, board.size);
  const pathPos = () => {
    const p = Array<number>(board.stones + 1).fill(0);
    for (let i = 0; i < cells.length; i++) if (cells[i] > 0) p[cells[i]] = i;
    return p;
  };
  let walkPos = pathPos();
  const status = signal(loaded ? texts.resumed : texts.start);
  const score = signal<number | null>(null);
  const outcome = signal<Outcome | null>(null);
  const saves = signal('');
  const persist = () => {
    if (!teaching && !walking && !finished) saves.value = encodeSave({ level, seed: board.seed, elapsedMs, checksUsed, hintsUsed, cells });
  };
  const nextValue = (): number | null => {
    if (anchor < 0 || cells[anchor] <= 0) return null;
    const v = cells[anchor] + dir;
    return v >= 1 && v <= board.stones && !cells.includes(v) ? v : null;
  };
  const setAnchor = (cell: number, preferredDir?: 1 | -1) => {
    anchor = cell;
    const v = cells[cell];
    if (preferredDir) dir = preferredDir;
    else if (v <= 1) dir = 1;
    else if (v >= board.stones) dir = -1;
    else if (cells.includes(v + 1) && !cells.includes(v - 1)) dir = -1;
    else if (cells.includes(v - 1) && !cells.includes(v + 1)) dir = 1;
  };
  const checkWin = () => {
    if (!teaching && isSolved(board, cells)) {
      walking = true; walkIdx = 1; walkT = 0; walkPos = pathPos();
      wrong.clear(); eraseMode = false; hintCell = -1; btnFocus = null; cursor = -1;
      status.value = texts.walking;
      saves.value = '';
      ctx.sound?.('bell', 0, 5);
    }
  };
  const writeCell = (cell: number, v: number, group?: Edit[]) => {
    const prev = cells[cell];
    if (prev === v || board.givens[cell] > 0 || board.holes[cell]) return;
    if (group) group.push({ cell, prev }); else history.push([{ cell, prev }]);
    cells[cell] = v; wrong.delete(cell); hintCell = -1;
    if (v > 0) setAnchor(cell);
    status.value = v > 0 ? texts.wrote(v, nextValue()) : texts.erased(prev);
    ctx.sound?.(v > 0 ? 'step' : 'flip', 0, v > 0 ? v % 10 : 0);
    ctx.did?.('write');
    persist();
    checkWin();
  };
  const undo = () => {
    const group = history.pop();
    if (!group) { status.value = texts.nothingUndo; return; }
    for (let i = group.length - 1; i >= 0; i--) { cells[group[i].cell] = group[i].prev; wrong.delete(group[i].cell); }
    hintCell = -1;
    if (cells[anchor] <= 0) anchor = Math.max(0, cells.indexOf(1));
    status.value = texts.undone;
    ctx.sound?.('flip'); ctx.did?.('undo');
    persist();
  };
  const runCheck = () => {
    if (checksUsed >= cfg.checks) { status.value = texts.noCheck; return; }
    checksUsed++;
    wrong = new Set(findWrongCells(board, cells));
    status.value = wrong.size ? texts.wrongCount(wrong.size) : texts.allGood;
    ctx.sound?.(wrong.size ? 'error' : 'bell'); ctx.did?.('check');
    persist();
  };
  const runHint = () => {
    const h = findHint(board, cells);
    history.push([{ cell: h.cell, prev: cells[h.cell] }]);
    cells[h.cell] = h.value; wrong.delete(h.cell); hintCell = h.cell;
    setAnchor(h.cell); hintsUsed++;
    status.value = texts.reason(h.reason);
    ctx.sound?.('pickup'); ctx.did?.('hint');
    persist(); checkWin();
  };
  const pressButton = (b: ButtonId) => {
    if (b === 'undo') undo();
    else if (b === 'erase') { eraseMode = !eraseMode; status.value = eraseMode ? texts.eraseOn : texts.eraseOff; }
    else if (b === 'check') runCheck();
    else runHint();
  };
  const inferDragDir = (from: number, to: number): 1 | -1 => {
    const v = cells[from], u = cells[to];
    if (u > 0 && u < v) return -1;
    if (u > 0 && u > v) return 1;
    if (v >= board.stones) return -1;
    if (v <= 1) return 1;
    const hasNext = cells.includes(v + 1), hasPrev = cells.includes(v - 1);
    if (hasNext && !hasPrev) return -1;
    if (hasPrev && !hasNext) return 1;
    let lo = -1, hi = -1;
    for (let k = v - 1; k >= 1; k--) { const i = cells.indexOf(k); if (i >= 0) { lo = i; break; } }
    for (let k = v + 1; k <= board.stones; k++) { const i = cells.indexOf(k); if (i >= 0) { hi = i; break; } }
    const m = board.size * board.size;
    const dl = lo >= 0 ? board.dist[to * m + lo] - board.dist[from * m + lo] : 0;
    const dh = hi >= 0 ? board.dist[to * m + hi] - board.dist[from * m + hi] : 0;
    return dl < 0 && dh >= 0 ? -1 : 1;
  };
  const ds: DrawState = {
    board, cells, wrong, anchor, dir, nextVal: null, cursor, hintCell, eraseMode, pressed, btnFocus, checksLeft: cfg.checks,
    elapsedMs, frogX: 0, frogY: 0, frogZ: 0, walking: false, time: 0, canUndo: history.length > 0,
  };
  const syncDraw = () => {
    const { size } = board;
    ds.cells = cells; ds.wrong = wrong; ds.anchor = anchor; ds.dir = dir; ds.nextVal = nextValue();
    ds.cursor = cursor; ds.hintCell = hintCell; ds.eraseMode = eraseMode; ds.pressed = pressed; ds.btnFocus = btnFocus;
    ds.checksLeft = cfg.checks - checksUsed; ds.elapsedMs = elapsedMs; ds.walking = walking; ds.time = time;
    ds.canUndo = history.length > 0;
    if (walking && walkIdx < board.stones) {
      const a = walkPos[walkIdx], c = walkPos[walkIdx + 1];
      const ax = a % size, ay = Math.floor(a / size), cx = c % size, cy = Math.floor(c / size);
      ds.frogX = ax + (cx - ax) * walkT; ds.frogY = ay + (cy - ay) * walkT; ds.frogZ = Math.sin(walkT * Math.PI) * 0.4;
    } else {
      const at = walking ? walkPos[board.stones] : Math.max(0, cells.indexOf(1));
      ds.frogX = at % size; ds.frogY = Math.floor(at / size); ds.frogZ = 0;
    }
  };
  const onAction = (action: Action) => {
    if (action === 'secondary') { undo(); return; }
    if (action === 'primary') {
      if (btnFocus) { pressButton(btnFocus); return; }
      if (cursor < 0) { cursor = anchor >= 0 ? anchor : 0; return; }
      const v = cells[cursor];
      if (v > 0) {
        if (eraseMode && board.givens[cursor] === 0) writeCell(cursor, 0);
        else { setAnchor(cursor, cursor === anchor ? (dir === 1 ? -1 : 1) : undefined); status.value = texts.anchor(v, nextValue()); }
      } else {
        const nv = nextValue();
        if (nv !== null && areAdjacent(board.size, anchor, cursor)) writeCell(cursor, nv);
        else status.value = texts.badMove;
      }
      return;
    }
    if (btnFocus) {
      const idx = BUTTON_IDS.indexOf(btnFocus);
      if (layout.wide) {
        if (action === 'up') btnFocus = BUTTON_IDS[(idx + 3) % 4];
        else if (action === 'down') btnFocus = BUTTON_IDS[(idx + 1) % 4];
        else if (action === 'left') { btnFocus = null; cursor = anchor >= 0 ? anchor : 0; }
      } else {
        if (action === 'left') btnFocus = BUTTON_IDS[(idx + 3) % 4];
        else if (action === 'right') btnFocus = BUTTON_IDS[(idx + 1) % 4];
        else if (action === 'up') { btnFocus = null; cursor = anchor >= 0 ? anchor : 0; }
      }
      return;
    }
    const [dx, dy] = DIRS[action];
    if (cursor < 0) cursor = anchor >= 0 ? anchor : 0;
    else {
      let r = Math.floor(cursor / board.size) + dy, c = (cursor % board.size) + dx;
      while (r >= 0 && r < board.size && c >= 0 && c < board.size && board.holes[r * board.size + c]) { r += dy; c += dx; }
      if (r >= 0 && r < board.size && c >= 0 && c < board.size) cursor = r * board.size + c;
      else if (!layout.wide && action === 'down') btnFocus = BUTTON_IDS[Math.min(3, Math.floor(((cursor % board.size) * 4) / board.size))];
      else if (layout.wide && action === 'right') btnFocus = BUTTON_IDS[Math.min(3, Math.floor((Math.floor(cursor / board.size) * 4) / board.size))];
    }
  };
  if (loaded) persist();
  return {
    status, score, outcome, saves,
    input(event) {
      if (walking || finished || outcome.value || event.type === 'swipe') return;
      if (event.type === 'action') { if (event.phase === 'down') onAction(event.action); return; }
      const { phase, x, y } = event;
      if (phase === 'down') {
        cursor = -1; btnFocus = null;
        const btn = BUTTON_IDS.find((k) => inside(layout.buttons[k], x, y));
        if (btn) { pressed = btn; return; }
        const cell = cellAt(layout.board, board.size, x, y);
        if (cell < 0 || board.holes[cell]) return;
        dragDown = cell; dragMoved = false; dragDir = 0; dragStack = [];
        if (cells[cell] > 0 && !eraseMode) { dragActive = true; dragEdits = []; setAnchor(cell); }
        else dragActive = false;
      } else if (phase === 'move') {
        if (!dragActive || dragDown < 0) return;
        const cell = cellAt(layout.board, board.size, x, y);
        if (cell < 0 || board.holes[cell] || cell === anchor) return;
        if (!areAdjacent(board.size, anchor, cell)) return;
        dragMoved = true;
        if (dragStack.length > 0 && cell === dragStack[dragStack.length - 1] && dragEdits && dragEdits.length > 0) {
          const last = dragEdits.pop()!; cells[last.cell] = last.prev; dragStack.pop(); anchor = cell; persist(); return;
        }
        if (dragDir === 0) dragDir = inferDragDir(anchor, cell);
        dir = dragDir;
        if (cells[cell] === 0) {
          const nv = cells[anchor] + dragDir;
          if (nv >= 1 && nv <= board.stones && !cells.includes(nv)) {
            dragStack.push(anchor);
            writeCell(cell, nv, dragEdits!);
          }
        }
      } else {
        if (phase === 'up' && pressed) {
          const btn = BUTTON_IDS.find((k) => inside(layout.buttons[k], x, y));
          if (btn === pressed) pressButton(pressed);
        } else if (phase === 'up' && dragDown >= 0 && !dragMoved) {
          const c = dragDown;
          if (eraseMode) {
            if (cells[c] > 0 && board.givens[c] === 0) writeCell(c, 0);
            else if (board.givens[c] > 0) status.value = texts.locked;
          } else if (cells[c] > 0) {
            setAnchor(c); status.value = texts.anchor(cells[c], nextValue());
          } else {
            const nv = nextValue();
            if (nv !== null && areAdjacent(board.size, anchor, c)) writeCell(c, nv);
            else status.value = texts.badMove;
          }
        }
        if (dragEdits && dragEdits.length > 0) history.push(dragEdits);
        dragEdits = null; dragActive = false; dragDown = -1; pressed = null;
      }
    },
    update(dt) {
      time += dt;
      if (finished || outcome.value) return;
      if (!walking) { if (!teaching) elapsedMs += dt * 1000; return; }
      const stepSec = Math.min(0.14, 3.0 / board.stones);
      walkT += dt / stepSec;
      while (walkT >= 1 && walkIdx < board.stones) { walkT -= 1; walkIdx++; if (walkIdx % 3 === 0) ctx.sound?.('hop', 0, walkIdx % 8); }
      if (walkIdx >= board.stones) {
        finished = true;
        const total = scoreFor(level, elapsedMs, checksUsed, hintsUsed);
        score.value = total;
        outcome.value = { result: 'won', score: total, message: texts.won(elapsedMs, checksUsed, hintsUsed) };
      }
    },
    fit(shape) { layout = layoutOf(shape); camera = pondCamera(layout, board.size); },
    field: () => [layout.board.x, layout.board.y, layout.board.x + layout.board.width, layout.board.y,
      layout.board.x + layout.board.width, layout.board.y + layout.board.height, layout.board.x, layout.board.y + layout.board.height],
    render3d: solid ? (r3) => { syncDraw(); drawPond3D(r3, camera, ds); } : undefined,
    render(r) { syncDraw(); if (!solid) drawPond2D(r, layout, ds); drawOverlay(r, layout, ds, solid); },
    dispose() { dragActive = false; pressed = null; btnFocus = null; },
  };
}

const tut = texts.tutorial;
const game: GameModule = {
  scene: SceneRenderer, create,
  cover: { box: drawBox, area: { x: 0, y: 60, size: 360 }, play: ({ wait }) => wait(0.1) },
  meta: {
    id, title: texts.title, summary: texts.summary, learning: texts.learning, rules: texts.rules,
    players: 1, hands: 'one', educational: true, categories: ['grilles'], energy: 'calm',
    view: VIEW, wide: WIDE, around: true,
    options: [
      { id: 'niveau', label: texts.level.label, choices: [
        { value: 'facile', label: texts.level.facile },
        { value: 'moyen', label: texts.level.moyen },
        { value: 'difficile', label: texts.level.difficile },
      ], default: 'facile' },
      { id: 'vue', label: texts.view, choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' },
    ],
    tutorial: [
      { ...tut[0], start: { prepared: 'tutorial' }, target: cellRect(upright.board, 5, 1), action: 'write' },
      { ...tut[1], start: { prepared: 'tutorial-undo' }, target: upright.buttons.undo, action: 'undo' },
      { ...tut[2], start: { prepared: 'tutorial-check' }, target: upright.buttons.check, action: 'check' },
      { ...tut[3], start: { prepared: 'tutorial-hint' }, target: upright.buttons.hint, action: 'hint' },
    ],
  },
};
export default game;
