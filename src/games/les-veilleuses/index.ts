import { signal } from '@preact/signals';
import type { Action, GameContext, GameInstance, GameModule, Outcome } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import { drawBox } from './box';
import { BUTTON_IDS, type ButtonId, cellAt, cellRect, inside, layoutOf, upright, VIEW, WIDE } from './layout';
import {
  type Board, type CellMark, computeLight, decodeProgress, decodeSave, encodeSave, findConflicts, findHint,
  generateBoard, isSolved, type LevelId, LEVELS, recordBest, sampleMotif, tutorialBoard, wallStatus,
} from './rules';
import { texts } from './texts';
import { drawMuseum2D, drawOverlay, type DrawState } from './view2d';
import { drawMuseum3D, museumCamera } from './view3d';

const id = 'les-veilleuses';
const DIRS: Readonly<Record<Exclude<Action, 'primary' | 'secondary'>, readonly [number, number]>> = {
  up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0],
};
interface Edit { readonly cell: number; readonly prev: CellMark }

function buildMosaic(board: Board, sub: number): Uint8Array {
  const n = board.size * sub;
  const out = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) out[y * n + x] = sampleMotif(board.motif, (x + 0.5) / n, (y + 0.5) / n);
  return out;
}

function create(ctx: GameContext): GameInstance {
  const solid = ctx.options.vue !== '2d';
  const teaching = !!ctx.did;
  const optLevel = (ctx.options.niveau in LEVELS ? ctx.options.niveau : 'facile') as LevelId;
  const loaded = !teaching ? decodeSave(ctx.prepared) : null;
  const board: Board = teaching ? tutorialBoard() : (loaded ? loaded.board : generateBoard(optLevel, Math.floor(ctx.random() * 0x7ffffffe) + 1));
  const { size } = board;
  const m = size * size;
  const freeTotal = board.walls.filter((w) => !w).length;
  const marks: CellMark[] = loaded ? loaded.saved.marks.slice() : Array<CellMark>(m).fill(0);
  const history: Edit[][] = loaded ? loaded.saved.history.map((g) => g.slice()) : [];
  if (teaching && ctx.prepared === 'tutorial-cross') { marks[2] = 1; history.push([{ cell: 2, prev: 0 }]); }
  const litNow = new Uint8Array(m);
  const bright = new Float32Array(m);
  const waveAt = new Float32Array(m);
  const mosaic2d = buildMosaic(board, 3);
  const mosaic3d = buildMosaic(board, 2);
  let conflicts = new Set<number>();
  let conflictPairs: [number, number][] = [];
  let dragEdits: Edit[] | null = null;
  let downCell = -1;
  let dragMoved = false;
  let pressed: ButtonId | null = null;
  let cursor = -1;
  let btnFocus: ButtonId | null = null;
  let hintCell = -1;
  let hintsUsed = loaded?.saved.hintsUsed ?? 0;
  let elapsedMs = loaded?.saved.elapsedMs ?? 0;
  let time = 0;
  let won = false;
  let finished = false;
  let winWait = 0;
  let layout = upright;
  let camera = museumCamera(layout, size);
  const status = signal(loaded ? texts.resumed : texts.start);
  const score = signal<number | null>(null);
  const outcome = signal<Outcome | null>(null);
  const saves = signal('');
  const progress = signal(ctx.progress ?? '');

  const syncLight = (origin = -1, instant = false) => {
    const prev = litNow.slice();
    computeLight(board, marks, litNow);
    const cf = findConflicts(board, marks);
    conflicts = cf.cells; conflictPairs = cf.pairs;
    for (let i = 0; i < m; i++) {
      if (litNow[i] && (!prev[i] || instant)) {
        if (instant) { bright[i] = 1; waveAt[i] = -10; }
        else {
          const d = origin >= 0 ? Math.abs(Math.floor(i / size) - Math.floor(origin / size)) + Math.abs((i % size) - (origin % size)) : 0;
          waveAt[i] = time + d * 0.025;
        }
      } else if (!litNow[i]) {
        bright[i] = 0; waveAt[i] = -10;
      }
    }
  };
  syncLight(-1, true);
  const litCount = () => { let n = 0; for (let i = 0; i < m; i++) if (!board.walls[i] && litNow[i]) n++; return n; };
  const persist = () => { if (!teaching && !won) saves.value = encodeSave({ level: board.level, seed: board.seed, elapsedMs, hintsUsed, marks, history }); };
  const checkWin = () => {
    if (teaching || !isSolved(board, marks)) return;
    won = true; winWait = 0; hintCell = -1; cursor = -1; btnFocus = null; saves.value = '';
    const prevBest = decodeProgress(progress.value)[board.level];
    const isBest = !prevBest || Math.round(elapsedMs) < prevBest;
    progress.value = recordBest(progress.value, board.level, elapsedMs);
    status.value = texts.won(elapsedMs, hintsUsed, board.motif, isBest);
    ctx.sound?.('bell', 0, 6);
  };
  const announceCell = (next: CellMark) => {
    if (conflicts.size > 0 && next === 1) { status.value = texts.conflict; ctx.sound?.('error'); return; }
    for (let w = 0; w < m; w++) if (board.clues[w] >= 0 && wallStatus(board, marks, w) < 0) { status.value = texts.tooMany; ctx.sound?.('warn'); return; }
    status.value = next === 1 ? texts.placedLamp : next === 2 ? texts.placedCross : texts.clearedCell;
    ctx.sound?.(next === 1 ? 'pickup' : next === 2 ? 'step' : 'flip', 0, next === 1 ? 4 : 1);
  };
  const setCell = (cell: number, next: CellMark, group?: Edit[]) => {
    if (board.walls[cell] || marks[cell] === next) return;
    const prev = marks[cell];
    if (group) group.push({ cell, prev }); else history.push([{ cell, prev }]);
    marks[cell] = next; hintCell = -1;
    syncLight(next === 1 ? cell : -1, false);
    if (!group) announceCell(next);
    if (next === 1) ctx.did?.('lamp'); else if (next === 2) ctx.did?.('cross');
    persist(); checkWin();
  };
  const undo = () => {
    const group = history.pop();
    if (!group) { status.value = texts.nothingUndo; return; }
    for (let i = group.length - 1; i >= 0; i--) marks[group[i].cell] = group[i].prev;
    hintCell = -1; syncLight(-1, true);
    status.value = texts.undone; ctx.sound?.('flip'); ctx.did?.('undo'); persist();
  };
  const resetMarks = () => {
    const group: Edit[] = [];
    for (let i = 0; i < m; i++) if (!board.walls[i] && marks[i] !== 0) { group.push({ cell: i, prev: marks[i] }); marks[i] = 0; }
    if (group.length === 0) return;
    history.push(group); hintCell = -1; syncLight(-1, true);
    status.value = texts.emptied; ctx.sound?.('flip'); persist();
  };
  const runHint = () => {
    const h = findHint(board, marks);
    history.push([{ cell: h.cell, prev: marks[h.cell] }]);
    marks[h.cell] = h.mark; hintCell = h.cell; hintsUsed++;
    syncLight(h.mark === 1 ? h.cell : -1, false);
    status.value = texts.reason(h.reason);
    ctx.sound?.('pickup', 0, 5); ctx.did?.('hint'); persist(); checkWin();
  };
  const pressButton = (b: ButtonId) => { if (b === 'undo') undo(); else if (b === 'reset') resetMarks(); else runHint(); };
  const firstFree = () => board.walls.findIndex((w) => !w);
  const onAction = (action: Action) => {
    if (action === 'secondary') { undo(); return; }
    if (action === 'primary') {
      if (btnFocus) { pressButton(btnFocus); return; }
      if (cursor < 0) { cursor = firstFree(); return; }
      const v = marks[cursor];
      setCell(cursor, v === 0 ? 1 : v === 1 ? 2 : 0);
      return;
    }
    if (btnFocus) {
      const idx = BUTTON_IDS.indexOf(btnFocus);
      if (layout.wide) {
        if (action === 'up') btnFocus = BUTTON_IDS[(idx + 2) % 3];
        else if (action === 'down') btnFocus = BUTTON_IDS[(idx + 1) % 3];
        else if (action === 'left') { btnFocus = null; cursor = Math.max(0, firstFree()); }
      } else {
        if (action === 'left') btnFocus = BUTTON_IDS[(idx + 2) % 3];
        else if (action === 'right') btnFocus = BUTTON_IDS[(idx + 1) % 3];
        else if (action === 'up') { btnFocus = null; cursor = Math.max(0, firstFree()); }
      }
      return;
    }
    if (cursor < 0) { cursor = firstFree(); return; }
    const [dx, dy] = DIRS[action];
    let r = Math.floor(cursor / size) + dy, c = (cursor % size) + dx;
    while (r >= 0 && r < size && c >= 0 && c < size && board.walls[r * size + c]) { r += dy; c += dx; }
    if (r >= 0 && r < size && c >= 0 && c < size) cursor = r * size + c;
    else if (!layout.wide && action === 'down') btnFocus = BUTTON_IDS[Math.min(2, Math.floor(((cursor % size) * 3) / size))];
    else if (layout.wide && action === 'right') btnFocus = BUTTON_IDS[Math.min(2, Math.floor((Math.floor(cursor / size) * 3) / size))];
  };

  const ds: DrawState = {
    board, marks, litNow, bright, mosaic2d, mosaic3d, conflicts, conflictPairs, cursor, btnFocus, pressed,
    hintCell, hintsUsed, elapsedMs, litCount: litCount(), freeTotal, time, won, canUndo: history.length > 0,
  };
  const syncDraw = () => {
    ds.conflicts = conflicts; ds.conflictPairs = conflictPairs; ds.cursor = cursor; ds.btnFocus = btnFocus;
    ds.pressed = pressed; ds.hintCell = hintCell; ds.hintsUsed = hintsUsed; ds.elapsedMs = elapsedMs;
    ds.litCount = litCount(); ds.time = time; ds.won = won; ds.canUndo = history.length > 0;
  };
  if (loaded) persist();
  return {
    status, score, outcome, saves, progress,
    input(event) {
      if (won || finished || outcome.value || event.type === 'swipe') return;
      if (event.type === 'action') { if (event.phase === 'down') onAction(event.action); return; }
      const { phase, x, y } = event;
      if (phase === 'down') {
        cursor = -1; btnFocus = null;
        const btn = BUTTON_IDS.find((k) => inside(layout.buttons[k], x, y));
        if (btn) { pressed = btn; return; }
        const cell = cellAt(layout.board, size, x, y);
        if (cell >= 0 && !board.walls[cell]) { downCell = cell; dragMoved = false; dragEdits = null; }
      } else if (phase === 'move') {
        if (downCell < 0) return;
        const cell = cellAt(layout.board, size, x, y);
        if (cell < 0 || board.walls[cell] || cell === downCell) return;
        if (!dragMoved) {
          dragMoved = true; dragEdits = [];
          if (marks[downCell] === 0) setCell(downCell, 2, dragEdits);
        }
        if (marks[cell] === 0) setCell(cell, 2, dragEdits!);
      } else {
        if (phase === 'up' && pressed) {
          const btn = BUTTON_IDS.find((k) => inside(layout.buttons[k], x, y));
          if (btn === pressed) pressButton(pressed);
        } else if (phase === 'up' && downCell >= 0 && !dragMoved && cellAt(layout.board, size, x, y) === downCell) {
          const v = marks[downCell];
          setCell(downCell, v === 0 ? 1 : v === 1 ? 2 : 0);
        }
        if (dragEdits && dragEdits.length > 0) { history.push(dragEdits); status.value = texts.placedCross; ctx.sound?.('step', 0, 1); persist(); checkWin(); }
        dragEdits = null; downCell = -1; pressed = null;
      }
    },
    update(dt) {
      time += dt;
      for (let i = 0; i < m; i++) {
        if (litNow[i] && bright[i] < 1) {
          const t = (time - waveAt[i]) / 0.075;
          bright[i] = t <= 0 ? 0 : t >= 1 ? 1 : t;
        }
      }
      if (finished || outcome.value) return;
      if (!won) { if (!teaching) elapsedMs += dt * 1000; return; }
      winWait += dt;
      if (winWait >= 0.45) {
        finished = true;
        const prevBest = decodeProgress(ctx.progress)[board.level];
        const isBest = !prevBest || Math.round(elapsedMs) < prevBest;
        outcome.value = { result: 'won', message: texts.won(elapsedMs, hintsUsed, board.motif, isBest) };
      }
    },
    fit(shape) { layout = layoutOf(shape); camera = museumCamera(layout, size); },
    field: () => [layout.board.x, layout.board.y, layout.board.x + layout.board.width, layout.board.y,
      layout.board.x + layout.board.width, layout.board.y + layout.board.height, layout.board.x, layout.board.y + layout.board.height],
    render3d: solid ? (r3) => { syncDraw(); drawMuseum3D(r3, camera, ds); } : undefined,
    render(r) { syncDraw(); if (!solid) drawMuseum2D(r, layout, ds); drawOverlay(r, layout, ds, solid); },
    dispose() { dragEdits = null; downCell = -1; pressed = null; },
  };
}

const tut = texts.tutorial;
const game: GameModule = {
  scene: SceneRenderer, create,
  kept: (p) => texts.kept(decodeProgress(p)),
  cover: { box: drawBox, area: { x: 0, y: 120, size: 360 }, play: ({ wait }) => wait(0.1) },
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
      { ...tut[0], start: { prepared: 'tutorial' }, target: cellRect(upright.board, 6, 2), action: 'lamp' },
      { ...tut[1], start: { prepared: 'tutorial-cross' }, target: cellRect(upright.board, 6, 2), action: 'cross' },
      { ...tut[2], start: { prepared: 'tutorial-cross' }, target: upright.buttons.undo, action: 'undo' },
      { ...tut[3], start: { prepared: 'tutorial' }, target: upright.buttons.hint, action: 'hint' },
    ],
  },
};
export default game;
