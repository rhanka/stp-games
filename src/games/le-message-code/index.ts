import { signal } from '@preact/signals';
import type { Action, GameContext, GameInstance, GameModule, Outcome } from '../../core/contract';
import { language } from '../../core/i18n';
import { SceneRenderer } from '../../gl3d/renderer';
import { drawBox } from './box';
import {
  BUTTON_IDS, type ButtonId, cellMetrics, SPACE_UNIT, inside, keyAt, keyAtRowCol, keyRowCol, layoutOf, upright, VIEW, WIDE,
} from './layout';
import {
  ALPHA_SIZE, applyHint, assignLetter, checkPairs, createMessageState, dailySeed, decodeProgress, decodeSave,
  encodeSave, eraseSym, frequencyTable, type Lang, type LevelId, LEVELS, letterChar, MESSAGES_PER_ROUND,
  nextEmptySym, type PartyMode, recordBest, type RoundState, undoEdit, wrapMessage,
} from './rules';
import { texts } from './texts';
import { drawDesk2D, drawOverlay, type DrawState, type FocusZone } from './view2d';
import { deskCamera, drawDesk3D } from './view3d';

const id = 'le-message-code';
const NOTCH_STEP = (Math.PI * 2) / ALPHA_SIZE;

const parseLevel = (val: string | undefined): LevelId =>
  val === 'moyen' ? 'moyen' : val === 'difficile' ? 'difficile' : 'facile';
const parseLang = (val: string | undefined): Lang =>
  val === 'en' ? 'en' : val === 'fr' ? 'fr' : language;
const parseMode = (val: string | undefined): PartyMode =>
  val === 'jour' ? 'jour' : 'libre';

function nearestSignAt(rows: ReturnType<typeof wrapMessage>, maxRowLen: number, strip: { x: number; y: number; width: number; height: number }, x: number, y: number): number {
  const { cellW, cellH, startY } = cellMetrics(strip, rows.length, maxRowLen);
  let bestSym = -1;
  let bestDist = Infinity;
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    // The same places as the drawing: a gap between two words is narrower than a cell.
    let units = 0;
    for (const cell of row.cells) units += cell.ch === ' ' ? SPACE_UNIT : 1;
    let left = strip.x + (strip.width - units * cellW) / 2;
    const ry = startY + r * cellH;
    for (let c = 0; c < row.cells.length; c++) {
      const cell = row.cells[c];
      const cx = left + 0.5 * cellW;
      left += (cell.ch === ' ' ? SPACE_UNIT : 1) * cellW;
      if (cell.sym < 0) continue;
      const cy = ry + cellH * 0.5;
      const dx = (cx - x) / cellW;
      const dy = (cy - y) / cellH;
      // The space between two words belongs to no sign.
      if (Math.abs(dx) > 0.5) continue;
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        bestSym = cell.sym;
      }
    }
  }
  return bestDist <= 0.75 * 0.75 ? bestSym : -1;
}

function create(ctx: GameContext): GameInstance {
  const solid = ctx.options.vue !== '2d';
  const teaching = !!ctx.did;
  const optLevel = parseLevel(ctx.options.niveau);
  const optLang = parseLang(ctx.options.langue);
  const optMode = parseMode(ctx.options.partie);
  const baseSeed = optMode === 'jour' ? dailySeed() : Math.floor(ctx.random() * 0x7ffffffe) + 1;
  const loaded = !teaching ? decodeSave(ctx.prepared) : null;
  let round: RoundState = loaded ?? createMessageState(optMode, optLang, optLevel, teaching ? 7 : baseSeed, 0, 0);
  if (teaching) {
    round = createMessageState('libre', optLang, 'facile', 7, 0, 0);
  }
  let shapeNow = { width: VIEW.width, height: VIEW.height, wide: false, over: { left: 0, right: 0 } };
  let layout = layoutOf(shapeNow, round.level === 'difficile');
  let camera = deskCamera(layout);

  let rows = wrapMessage(round.message.cells, layout.cols);
  let maxRowLen = rows.reduce((m, rw) => Math.max(m, rw.cells.length), 1);
  let freq = frequencyTable(round.message);

  let selectedSym = nextEmptySym(round);
  let focusZone: FocusZone = 'msg';
  let msgCursor = selectedSym;
  let keyCursor = 0;
  let btnCursor = 0;
  let pressedKey = -1;
  let pressedBtn: ButtonId | null = null;
  let pressedNext = false;
  let downTarget: { kind: 'msg' | 'key' | 'btn' | 'next'; index: number } | null = null;
  let wheelAngle = round.wheelNotches * NOTCH_STEP;
  let targetWheel = wheelAngle;
  let glideT = 1;
  let elapsedMs = round.elapsedMs;
  let keptMs = elapsedMs;
  let finished = false;

  const status = signal(loaded ? texts.resumed : texts.start);
  const score = signal<number | null>(round.score);
  const outcome = signal<Outcome | null>(null);
  const saves = signal('');
  const progress = signal(ctx.progress ?? '');

  const rebuildGeometry = () => {
    layout = layoutOf(shapeNow, round.level === 'difficile');
    camera = deskCamera(layout);
    rows = wrapMessage(round.message.cells, layout.cols);
    maxRowLen = rows.reduce((m, rw) => Math.max(m, rw.cells.length), 1);
    freq = frequencyTable(round.message);
  };

  const persist = () => {
    if (teaching || finished) return;
    round.elapsedMs = Math.max(0, Math.round(elapsedMs));
    keptMs = elapsedMs;
    saves.value = encodeSave(round);
  };

  const onMessageWon = () => {
    glideT = 0;
    score.value = round.score;
    ctx.sound?.('bell', 0.08, 4);
    ctx.sound?.('bell', 0.2, 7);
    ctx.sound?.('bell', 0.34, 10);
    if (round.msgIndex + 1 >= MESSAGES_PER_ROUND && !teaching) {
      finished = true;
      saves.value = '';
      const prev = decodeProgress(progress.value)[round.level];
      const best = !prev || round.score > prev;
      progress.value = recordBest(progress.value, round.level, round.score);
      const msg = texts.won(round.score, round.message.sentence, round.message.comment, best);
      status.value = texts.msgSolved(round.msgIndex + 1, MESSAGES_PER_ROUND);
      outcome.value = { result: 'won', score: round.score, message: msg };
    } else {
      if (!teaching) {
        round.elapsedMs = Math.max(0, Math.round(elapsedMs));
        saves.value = encodeSave(round);
      } else {
        saves.value = '';
      }
      status.value = texts.msgSolved(round.msgIndex + 1, MESSAGES_PER_ROUND);
    }
  };

  const selectSym = (sym: number) => {
    if (sym < 0 || !round.message.usedSyms.includes(sym)) return;
    selectedSym = sym;
    msgCursor = sym;
    ctx.sound?.('tap');
    ctx.did?.('select');
    status.value = round.locked[sym] ? texts.lockedSym : texts.signChosen;
  };

  const tryAssign = (letter: number) => {
    if (round.msgWon) return;
    if (selectedSym < 0) {
      const next = nextEmptySym(round);
      if (next >= 0) selectedSym = next;
      else { status.value = texts.pickSign; return; }
    }
    if (round.locked[selectedSym]) {
      status.value = texts.lockedSym;
      ctx.sound?.('warn');
      return;
    }
    const res = assignLetter(round, selectedSym, letter);
    const ch = letterChar(letter);
    if (res.kind === 'locked-letter') { status.value = texts.lockedLetter(ch); ctx.sound?.('warn'); return; }
    if (res.kind === 'locked-sym') { status.value = texts.lockedSym; ctx.sound?.('warn'); return; }
    if (res.kind === 'same' || res.kind === 'ignored') { ctx.sound?.('tap'); return; }
    targetWheel = round.wheelNotches * NOTCH_STEP;
    ctx.sound?.(res.right === false ? 'error' : 'brass', 0, res.right === true ? 6 : 3);
    ctx.did?.('letter');
    if (res.solved) { onMessageWon(); return; }
    if (res.right === false) {
      status.value = res.movedFrom >= 0 ? texts.movedWrong(ch) : texts.placedWrong(ch);
    } else if (res.right === true) {
      status.value = res.movedFrom >= 0 ? texts.movedRight(ch) : texts.placedRight(ch);
      selectedSym = nextEmptySym(round, selectedSym);
      msgCursor = selectedSym;
    } else {
      status.value = res.movedFrom >= 0 ? texts.moved(ch) : texts.placed(ch);
      selectedSym = nextEmptySym(round, selectedSym);
      msgCursor = selectedSym;
    }
    persist();
  };

  const pressButton = (btn: ButtonId) => {
    if (round.msgWon) return;
    if (btn === 'erase') {
      if (eraseSym(round, selectedSym)) {
        status.value = texts.erased;
        ctx.sound?.('flip');
        persist();
      } else {
        status.value = texts.nothingErase;
        ctx.sound?.('warn');
      }
      return;
    }
    if (btn === 'undo') {
      const sym = undoEdit(round);
      ctx.did?.('undo');
      if (sym >= 0) {
        selectedSym = sym;
        msgCursor = sym;
        status.value = texts.undone;
        ctx.sound?.('flip');
        persist();
      } else {
        status.value = texts.nothingUndo;
        ctx.sound?.('warn');
      }
      return;
    }
    if (btn === 'hint') {
      const h = applyHint(round);
      if (!h) { status.value = texts.noHints; ctx.sound?.('warn'); return; }
      targetWheel = round.wheelNotches * NOTCH_STEP;
      status.value = texts.hintUsed(letterChar(h.letter));
      ctx.sound?.('glass', 0, 5);
      ctx.did?.('hint');
      if (h.solved) { onMessageWon(); return; }
      selectedSym = nextEmptySym(round, h.sym);
      msgCursor = selectedSym;
      persist();
      return;
    }
    const wrongs = checkPairs(round);
    if (wrongs < 0) {
      status.value = wrongs === -2 ? texts.nothingCheck : texts.noChecks;
      ctx.sound?.('warn');
      return;
    }
    status.value = wrongs === 0 ? texts.checkOk : texts.checkWrong(wrongs);
    ctx.sound?.(wrongs === 0 ? 'bell' : 'error', 0, wrongs === 0 ? 5 : 1);
    persist();
  };

  const nextMessage = () => {
    if (!round.msgWon || round.msgIndex + 1 >= MESSAGES_PER_ROUND) return;
    round = createMessageState(round.mode, round.lang, round.level, round.seed, round.msgIndex + 1, round.score, Math.max(0, Math.round(elapsedMs)));
    rebuildGeometry();
    selectedSym = nextEmptySym(round);
    msgCursor = selectedSym;
    focusZone = 'msg';
    glideT = 1;
    wheelAngle = 0;
    targetWheel = 0;
    status.value = texts.start;
    ctx.sound?.('card');
    persist();
  };

  const onAction = (action: Action) => {
    if (action === 'secondary') { pressButton('undo'); return; }
    if (round.msgWon) {
      if (action === 'primary' && round.msgIndex + 1 < MESSAGES_PER_ROUND) nextMessage();
      return;
    }
    if (action === 'primary') {
      if (focusZone === 'msg') {
        selectSym(msgCursor >= 0 ? msgCursor : selectedSym);
        focusZone = 'key';
      } else if (focusZone === 'key') {
        tryAssign(keyCursor);
      } else {
        pressButton(BUTTON_IDS[btnCursor]);
      }
      return;
    }
    if (focusZone === 'msg') {
      const list = round.message.usedSyms;
      const curIdx = Math.max(0, list.indexOf(msgCursor >= 0 ? msgCursor : selectedSym));
      if (action === 'left') msgCursor = list[(curIdx + list.length - 1) % list.length];
      else if (action === 'right') msgCursor = list[(curIdx + 1) % list.length];
      else if (action === 'down') focusZone = 'key';
      else if (action === 'up') focusZone = 'btn';
      selectedSym = msgCursor;
      return;
    }
    if (focusZone === 'key') {
      const { row, col } = keyRowCol(keyCursor);
      if (action === 'left') keyCursor = keyAtRowCol(row, col - 1);
      else if (action === 'right') keyCursor = keyAtRowCol(row, col + 1);
      else if (action === 'up') {
        if (row === 0) focusZone = 'msg';
        else keyCursor = keyAtRowCol(row - 1, col);
      } else if (row === 3 || (row === 2 && col >= 5)) focusZone = 'btn';
      else keyCursor = keyAtRowCol(row + 1, col);
      return;
    }
    if (action === 'left') btnCursor = (btnCursor + 3) % 4;
    else if (action === 'right') btnCursor = (btnCursor + 1) % 4;
    else if (action === 'up') focusZone = 'key';
    else if (action === 'down') focusZone = 'msg';
  };

  const targetAt = (x: number, y: number): { kind: 'msg' | 'key' | 'btn' | 'next'; index: number } | null => {
    if (round.msgWon) {
      if (round.msgIndex + 1 < MESSAGES_PER_ROUND && inside(layout.nextBtn, x, y)) return { kind: 'next', index: 0 };
      return null;
    }
    for (let i = 0; i < BUTTON_IDS.length; i++) {
      if (inside(layout.buttons[BUTTON_IDS[i]], x, y)) return { kind: 'btn', index: i };
    }
    const k = keyAt(layout, x, y);
    if (k >= 0) return { kind: 'key', index: k };
    if (inside(layout.strip, x, y)) {
      const sym = nearestSignAt(rows, maxRowLen, layout.strip, x, y);
      if (sym >= 0) return { kind: 'msg', index: sym };
    }
    if (layout.freq && inside(layout.freq, x, y)) {
      const perRow = Math.min(9, Math.max(1, Math.ceil(freq.length / 2)));
      const rowsF = freq.length > perRow ? 2 : 1;
      const cI = Math.min(perRow - 1, Math.max(0, Math.floor(((x - layout.freq.x - 5) / (layout.freq.width - 10)) * perRow)));
      const rI = Math.min(rowsF - 1, Math.max(0, Math.floor(((y - layout.freq.y - 2) / (layout.freq.height - 4)) * rowsF)));
      const fi = rI * perRow + cI;
      if (fi < freq.length) return { kind: 'msg', index: freq[fi].sym };
    }
    return null;
  };

  const ds: DrawState = {
    round, rows, maxRowLen, freq, selectedSym, focusZone, msgCursor, keyCursor, btnCursor,
    pressedKey, pressedBtn, pressedNext, wheelAngle, glideT, elapsedMs, canUndo: false,
  };
  const sync = () => {
    ds.round = round;
    ds.rows = rows;
    ds.maxRowLen = maxRowLen;
    ds.freq = freq;
    ds.selectedSym = selectedSym;
    ds.focusZone = focusZone;
    ds.msgCursor = msgCursor;
    ds.keyCursor = keyCursor;
    ds.btnCursor = btnCursor;
    ds.pressedKey = pressedKey;
    ds.pressedBtn = pressedBtn;
    ds.pressedNext = pressedNext;
    ds.wheelAngle = wheelAngle;
    ds.glideT = glideT;
    ds.elapsedMs = elapsedMs;
    ds.canUndo = round.history.length > 0;
  };

  if (loaded) {
    if (round.msgWon) onMessageWon();
    else persist();
  }

  return {
    status,
    score,
    outcome,
    saves,
    progress,
    input(ev) {
      if (finished || outcome.value || ev.type === 'swipe') return;
      if (ev.type === 'action') {
        if (ev.phase === 'down') {
          downTarget = null;
          pressedKey = -1;
          pressedBtn = null;
          pressedNext = false;
          onAction(ev.action);
        }
        return;
      }
      if (ev.phase === 'down') {
        const hit = targetAt(ev.x, ev.y);
        downTarget = hit;
        pressedKey = hit?.kind === 'key' ? hit.index : -1;
        pressedBtn = hit?.kind === 'btn' ? BUTTON_IDS[hit.index] : null;
        pressedNext = hit?.kind === 'next';
      } else if (ev.phase === 'cancel') {
        downTarget = null;
        pressedKey = -1;
        pressedBtn = null;
        pressedNext = false;
      } else if (ev.phase === 'up') {
        const hit = targetAt(ev.x, ev.y);
        if (downTarget && hit && downTarget.kind === hit.kind && downTarget.index === hit.index) {
          if (hit.kind === 'msg') {
            focusZone = 'msg';
            selectSym(hit.index);
          } else if (hit.kind === 'key') {
            focusZone = 'key';
            keyCursor = hit.index;
            tryAssign(hit.index);
          } else if (hit.kind === 'btn') {
            focusZone = 'btn';
            btnCursor = hit.index;
            pressButton(BUTTON_IDS[hit.index]);
          } else {
            nextMessage();
          }
        }
        downTarget = null;
        pressedKey = -1;
        pressedBtn = null;
        pressedNext = false;
      }
    },
    update(dt) {
      if (!teaching && !finished && !round.msgWon) {
        elapsedMs += dt * 1000;
        round.elapsedMs = Math.round(elapsedMs);
        // A closed page keeps the time played, to ten seconds.
        if (saves.value && elapsedMs - keptMs >= 10_000) persist();
      }
      if (glideT < 1) glideT = Math.min(1, glideT + dt / 0.9);
      const diff = targetWheel - wheelAngle;
      if (Math.abs(diff) > 0.002) wheelAngle += diff * Math.min(1, dt * 11);
      else wheelAngle = targetWheel;
    },
    fit(shape) {
      shapeNow = { width: shape.width, height: shape.height, wide: shape.wide, over: shape.over };
      rebuildGeometry();
    },
    field: () => layout.field,
    render3d: solid ? (r3) => { sync(); drawDesk3D(r3, camera, layout, ds); } : undefined,
    render(r) {
      sync();
      if (!solid) drawDesk2D(r, layout, ds);
      drawOverlay(r, layout, ds, solid);
    },
    dispose() {
      if (!finished && !round.msgWon && saves.value) persist();
      downTarget = null;
      pressedKey = -1;
      pressedBtn = null;
      pressedNext = false;
    },
  };
}

const tut = texts.tutorial;
/** The letter of the lesson: the first one that its message does not give. */
const lesson = createMessageState('libre', language, 'facile', 7, 0, 0);
const lessonKey = lesson.message.plainOf[nextEmptySym(lesson)];
const game: GameModule = {
  scene: SceneRenderer,
  create,
  kept: (p) => texts.kept(decodeProgress(p)),
  cover: { box: drawBox, area: { x: 0, y: 120, size: 360 }, play: ({ wait }) => wait(0.1) },
  meta: {
    id,
    title: texts.title,
    summary: texts.summary,
    learning: texts.learning,
    rules: texts.rules,
    players: 1,
    hands: 'one',
    educational: true,
    categories: ['grilles'],
    energy: 'calm',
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
        id: 'langue',
        label: texts.lang.label,
        choices: [
          { value: 'fr', label: texts.lang.fr },
          { value: 'en', label: texts.lang.en },
        ],
        default: language,
      },
      {
        id: 'partie',
        label: texts.party.label,
        choices: [
          { value: 'libre', label: texts.party.libre },
          { value: 'jour', label: texts.party.jour },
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
      { ...tut[0], target: upright.strip, action: 'select' },
      { ...tut[1], target: upright.keys[lessonKey], action: 'letter' },
      { ...tut[2], target: upright.buttons.undo, action: 'undo' },
      { ...tut[3], target: upright.buttons.hint, action: 'hint' },
    ],
  },
};

export default game;
