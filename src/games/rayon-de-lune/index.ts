import { signal } from '@preact/signals';
import type { Action, GameContext, GameInstance, GameModule, Outcome } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import { drawBox } from './box';
import { BUTTON_IDS, type ButtonId, cellAt, cellRect, inside, layoutOf, upright, VIEW, WIDE } from './layout';
import {
  type Board, BOARDS_PER_ROUND, decodeProgress, decodeSave, encodeSave, findHint, generateBoard, isSolved,
  type LevelId, LEVELS, mirrorsUsed, type MirrorVal, recordBest, type SavedEdit, traceLight, tutorialBoard,
} from './rules';
import { texts } from './texts';
import { drawGarden2D, drawOverlay, type DrawState } from './view2d';
import { drawGarden3D, gardenCamera } from './view3d';

const id = 'rayon-de-lune';
const DIRS: Readonly<Record<Exclude<Action, 'primary' | 'secondary'>, readonly [number, number]>> = {
  up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0],
};
const CHORD = [0, 2, 4, 7, 9, 10] as const;

function create(ctx: GameContext): GameInstance {
  const solid = ctx.options.vue !== '2d';
  const teaching = !!ctx.did;
  const optLevel: LevelId = Object.hasOwn(LEVELS, ctx.options.niveau) ? (ctx.options.niveau as LevelId) : 'facile';
  const seed = Math.floor(ctx.random() * 0x7ffffffe) + 1;
  const loaded = !teaching ? decodeSave(ctx.prepared) : null;
  let boardIndex = loaded?.saved.boardIndex ?? 0;
  let board: Board = teaching ? tutorialBoard() : (loaded ? loaded.board : generateBoard(optLevel, seed, boardIndex));
  let mirrors: MirrorVal[] = loaded ? loaded.saved.mirrors.slice() : Array<MirrorVal>(board.size * board.size).fill(0);
  const history: SavedEdit[][] = loaded ? loaded.saved.history.map((g) => g.slice()) : [];
  if (teaching && ctx.prepared === 'tut-turn') { mirrors[12] = 1; history.push([{ cell: 12, prev: 0 }]); }
  let trace = traceLight(board, mirrors, true);
  const bloom = new Float32Array(7 * 7);
  for (let i = 0; i < board.flowers.length; i++) if (trace.flowerTime[board.flowers[i]] >= 0) bloom[board.flowers[i]] = 1;
  let animT = 1, openT = 0, time = 0, boardWon = false, winWait = 0, finished = false;
  let cursor = teaching && ctx.prepared === 'tut-turn' ? 12 : -1, btnFocus: ButtonId | null = null, pressed: ButtonId | null = null;
  let downBase = -1, dragMoved = false, dragOver = -1, dragX = 0, dragY = 0;
  let hintCell = -1, hintsUsed = loaded?.saved.hintsUsed ?? 0, elapsedMs = loaded?.saved.elapsedMs ?? 0, savedSec = Math.floor(elapsedMs / 1000);
  let layout = upright, camera = gardenCamera(layout, board.size);
  const status = signal(loaded ? texts.resumed : texts.start);
  const score = signal<number | null>(null);
  const outcome = signal<Outcome | null>(null);
  const saves = signal('');
  const progress = signal(ctx.progress ?? '');

  const persist = () => {
    if (teaching || finished) return;
    savedSec = Math.floor(elapsedMs / 1000);
    saves.value = encodeSave({ level: board.level, seed: board.seed, boardIndex, elapsedMs, hintsUsed, mirrors, history });
  };
  const retray = (instant = false) => {
    const prevWoken = trace.woken;
    trace = traceLight(board, mirrors, true);
    animT = instant ? 1 : 0;
    if (instant) {
      for (let i = 0; i < board.flowers.length; i++) {
        const idx = board.flowers[i];
        bloom[idx] = trace.flowerTime[idx] >= 0 ? 1 : 0;
      }
    }
    if (trace.woken > prevWoken) {
      for (let k = prevWoken; k < trace.woken; k++) ctx.sound?.('bell', (k - prevWoken) * 0.08, CHORD[k % CHORD.length]);
    }
  };
  const checkBoardWin = () => {
    if (teaching || boardWon || !isSolved(board, mirrors)) return;
    boardWon = true; winWait = 0; hintCell = -1; cursor = -1; btnFocus = null;
    status.value = texts.boardWon(boardIndex + 1, BOARDS_PER_ROUND);
    ctx.sound?.('bell', 0.14, 7); ctx.sound?.('bell', 0.28, 10);
    if (boardIndex + 1 >= BOARDS_PER_ROUND) {
      saves.value = '';
      const prev = decodeProgress(progress.value)[board.level];
      const best = !prev || Math.round(elapsedMs) < prev;
      progress.value = recordBest(progress.value, board.level, elapsedMs);
      status.value = texts.won(BOARDS_PER_ROUND, hintsUsed, elapsedMs, best);
    }
  };
  const applyEdit = (edits: SavedEdit[], nextMirrors: MirrorVal[], msg: string, didName?: string) => {
    history.push(edits); mirrors = nextMirrors; hintCell = -1;
    retray(false); status.value = msg;
    if (didName) ctx.did?.(didName);
    persist(); checkBoardWin();
  };
  const cycleBase = (cell: number) => {
    const cur = mirrors[cell], left = board.mirrorsTotal - mirrorsUsed(mirrors);
    if (cur === 0 && left <= 0) { status.value = texts.noMirror; ctx.sound?.('warn'); return; }
    const next: MirrorVal = cur === 0 ? 1 : cur === 1 ? 2 : 0;
    const copy = mirrors.slice(); copy[cell] = next;
    ctx.sound?.(next === 0 ? 'brass' : 'glass', 0, next === 1 ? 4 : next === 2 ? 6 : 2);
    applyEdit([{ cell, prev: cur }], copy, next === 1 ? texts.placed : next === 2 ? texts.turned : texts.removed, next === 1 ? 'place' : next === 2 ? 'turn' : undefined);
  };
  const undo = () => {
    const g = history.pop();
    if (!g) { status.value = texts.nothingUndo; return; }
    const copy = mirrors.slice();
    for (let i = g.length - 1; i >= 0; i--) copy[g[i].cell] = g[i].prev;
    mirrors = copy; hintCell = -1; retray(true);
    status.value = texts.undone; ctx.sound?.('flip'); ctx.did?.('undo'); persist();
  };
  const resetMirrors = () => {
    const edits: SavedEdit[] = []; const copy = mirrors.slice();
    for (const b of board.bases) if (copy[b] !== 0) { edits.push({ cell: b, prev: copy[b] }); copy[b] = 0; }
    if (!edits.length) return;
    ctx.sound?.('flip'); applyEdit(edits, copy, texts.emptied);
  };
  const runHint = () => {
    if (boardWon) return;
    const h = findHint(board, mirrors);
    const copy = mirrors.slice(); copy[h.cell] = h.val;
    hintsUsed++; history.push([{ cell: h.cell, prev: mirrors[h.cell] }]);
    mirrors = copy; hintCell = h.cell; retray(false);
    status.value = texts.reason(h.reason);
    ctx.sound?.('glass', 0, 5); ctx.did?.('hint'); persist(); checkBoardWin();
  };
  const pressBtn = (b: ButtonId) => { if (b === 'undo') undo(); else if (b === 'reset') resetMirrors(); else runHint(); };
  const onAction = (action: Action) => {
    if (action === 'secondary') { undo(); return; }
    if (action === 'primary') {
      if (btnFocus) { pressBtn(btnFocus); return; }
      if (cursor < 0) { cursor = board.bases[0] ?? 0; return; }
      if (board.cells[cursor] === 1) cycleBase(cursor);
      return;
    }
    const btnCol = layout.buttons.undo.x === layout.buttons.hint.x;
    if (btnFocus) {
      const idx = BUTTON_IDS.indexOf(btnFocus);
      if (btnCol) {
        if (action === 'up') btnFocus = BUTTON_IDS[(idx + 2) % 3];
        else if (action === 'down') btnFocus = BUTTON_IDS[(idx + 1) % 3];
        else if (action === 'left') { btnFocus = null; cursor = board.bases[0] ?? 0; }
      } else {
        if (action === 'left') btnFocus = BUTTON_IDS[(idx + 2) % 3];
        else if (action === 'right') btnFocus = BUTTON_IDS[(idx + 1) % 3];
        else if (action === 'up') { btnFocus = null; cursor = board.bases[0] ?? 0; }
      }
      return;
    }
    if (cursor < 0) { cursor = board.bases[0] ?? 0; return; }
    const [dx, dy] = DIRS[action];
    const r = Math.floor(cursor / board.size) + dy, c = (cursor % board.size) + dx;
    if (r >= 0 && r < board.size && c >= 0 && c < board.size) cursor = r * board.size + c;
    else if (!btnCol && action === 'down') btnFocus = BUTTON_IDS[Math.min(2, Math.floor(((cursor % board.size) * 3) / board.size))];
    else if (btnCol && action === 'right') btnFocus = BUTTON_IDS[Math.min(2, Math.floor((Math.floor(cursor / board.size) * 3) / board.size))];
  };
  const nextBoard = () => {
    boardIndex++; board = generateBoard(board.level, board.seed, boardIndex);
    mirrors = Array<MirrorVal>(board.size * board.size).fill(0); history.length = 0;
    bloom.fill(0); boardWon = false; winWait = 0; openT = 0; hintCell = -1;
    camera = gardenCamera(layout, board.size); retray(false); status.value = texts.start; persist();
  };
  const ds: DrawState = {
    board, mirrors, trace, mirrorsLeft: board.mirrorsTotal - mirrorsUsed(mirrors), cursor, btnFocus, pressed,
    dragFrom: -1, dragOver: -1, dragX: 0, dragY: 0, hintCell, hintsUsed, elapsedMs, bloom, animT, openT, time, won: false, canUndo: history.length > 0,
  };
  const sync = () => {
    ds.board = board; ds.mirrors = mirrors; ds.trace = trace; ds.mirrorsLeft = board.mirrorsTotal - mirrorsUsed(mirrors);
    ds.cursor = cursor; ds.btnFocus = btnFocus; ds.pressed = pressed; ds.dragFrom = dragMoved ? downBase : -1;
    ds.dragOver = dragOver; ds.dragX = dragX; ds.dragY = dragY; ds.hintCell = hintCell;
    ds.hintsUsed = hintsUsed; ds.elapsedMs = elapsedMs; ds.animT = animT; ds.openT = openT; ds.time = time; ds.won = boardWon; ds.canUndo = history.length > 0;
  };
  if (loaded) { persist(); checkBoardWin(); }
  return {
    status, score, outcome, saves, progress,
    input(ev) {
      if (boardWon || finished || outcome.value || ev.type === 'swipe') return;
      if (ev.type === 'action') { if (ev.phase === 'down') onAction(ev.action); return; }
      const { phase, x, y } = ev;
      if (phase === 'down') {
        cursor = -1; btnFocus = null;
        const btn = BUTTON_IDS.find((k) => inside(layout.buttons[k], x, y));
        if (btn) { pressed = btn; return; }
        const cell = cellAt(layout.board, board.size, x, y);
        if (cell >= 0 && board.cells[cell] === 1) { downBase = cell; dragMoved = false; dragOver = -1; dragX = x; dragY = y; }
      } else if (phase === 'move') {
        if (downBase < 0 || mirrors[downBase] === 0) return;
        const cell = cellAt(layout.board, board.size, x, y);
        dragX = x; dragY = y;
        if (cell !== downBase) dragMoved = true;
        dragOver = dragMoved && cell >= 0 && board.cells[cell] === 1 && mirrors[cell] === 0 ? cell : -1;
      } else {
        if (phase === 'up' && pressed && BUTTON_IDS.find((k) => inside(layout.buttons[k], x, y)) === pressed) pressBtn(pressed);
        else if (phase === 'up' && downBase >= 0) {
          const cell = cellAt(layout.board, board.size, x, y);
          if (dragMoved) {
            if (cell >= 0 && cell !== downBase && board.cells[cell] === 1 && mirrors[cell] === 0) {
              const copy = mirrors.slice(); copy[cell] = copy[downBase]; copy[downBase] = 0;
              ctx.sound?.('glass', 0, 5);
              applyEdit([{ cell: downBase, prev: mirrors[downBase] }, { cell, prev: 0 }], copy, texts.moved);
            }
          } else if (cell === downBase) cycleBase(downBase);
        }
        downBase = -1; dragMoved = false; dragOver = -1; pressed = null;
      }
    },
    update(dt) {
      time += dt;
      if (animT < 1) animT = Math.min(1, animT + dt / 0.3);
      const reached = animT * trace.maxDist;
      for (let i = 0; i < board.flowers.length; i++) {
        const idx = board.flowers[i], ft = trace.flowerTime[idx];
        const lit = ft >= 0 && ft <= reached;
        bloom[idx] = lit ? Math.min(1, bloom[idx] + dt / 0.5) : Math.max(0, bloom[idx] - dt / 0.25);
      }
      if (finished || outcome.value) return;
      if (!boardWon) {
        if (!teaching) {
          elapsedMs += dt * 1000;
          if (saves.value && Math.floor(elapsedMs / 1000) !== savedSec) persist();
        }
        return;
      }
      openT = Math.min(1, openT + dt / 0.65); winWait += dt;
      if (winWait >= 0.8) {
        if (boardIndex + 1 < BOARDS_PER_ROUND) nextBoard();
        else {
          finished = true;
          const prev = decodeProgress(ctx.progress)[board.level];
          outcome.value = { result: 'won', message: texts.won(BOARDS_PER_ROUND, hintsUsed, elapsedMs, !prev || Math.round(elapsedMs) < prev) };
        }
      }
    },
    fit(shape) { layout = layoutOf(shape); camera = gardenCamera(layout, board.size); },
    field: () => [layout.board.x, layout.board.y, layout.board.x + layout.board.width, layout.board.y,
      layout.board.x + layout.board.width, layout.board.y + layout.board.height, layout.board.x, layout.board.y + layout.board.height],
    render3d: solid ? (r3) => { sync(); drawGarden3D(r3, camera, ds); } : undefined,
    render(r) { sync(); if (!solid) drawGarden2D(r, layout, ds); drawOverlay(r, layout, ds, solid); },
    dispose() { if (!boardWon && saves.value) persist(); downBase = -1; pressed = null; },
  };
}

const tut = texts.tutorial;
const game: GameModule = {
  scene: SceneRenderer, create, kept: (p) => texts.kept(decodeProgress(p)),
  cover: { box: drawBox, area: { x: 0, y: 120, size: 360 }, play: ({ wait }) => wait(0.1) },
  meta: {
    id, title: texts.title, summary: texts.summary, learning: texts.learning, rules: texts.rules,
    players: 1, hands: 'one', educational: true, categories: ['grilles'], energy: 'calm',
    view: VIEW, wide: WIDE, around: true,
    options: [
      { id: 'niveau', label: texts.level.label, choices: [
        { value: 'facile', label: texts.level.facile }, { value: 'moyen', label: texts.level.moyen }, { value: 'difficile', label: texts.level.difficile },
      ], default: 'facile' },
      { id: 'vue', label: texts.view, choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' },
    ],
    tutorial: [
      { ...tut[0], start: { prepared: 'tut' }, target: cellRect(upright.board, 5, 12), action: 'place' },
      { ...tut[1], start: { prepared: 'tut-turn' }, target: cellRect(upright.board, 5, 12), action: 'turn' },
      { ...tut[2], start: { prepared: 'tut-turn' }, target: upright.buttons.undo, action: 'undo' },
      { ...tut[3], start: { prepared: 'tut' }, target: upright.buttons.hint, action: 'hint' },
    ],
  },
};
export default game;
