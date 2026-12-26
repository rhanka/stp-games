import { signal } from '@preact/signals';
import type { Action, GameContext, GameInstance, GameModule, Outcome } from '../../core/contract';
import { language } from '../../core/i18n';
import { SceneRenderer } from '../../gl3d/renderer';
import { drawBox } from './box';
import {
  BUTTON_IDS, type ButtonId, inside, layoutOf, plaqueSlotAt, slotRect, upright, VIEW, WIDE,
} from './layout';
import {
  applyHint, BOARDS_PER_ROUND, createBoardState, currentBoardStars, dailySeed, decodeProgress,
  decodeSave, encodeSave, FAMILIES_PER_BOARD, type Lang, type LevelId, MAX_SEALS,
  mulberry32, type PartyMode, recordBoardStars, remainingWordIndices, type RoundState,
  shuffleRemaining, submitSelection, summarizeProgress, toggleWord, undoSelection,
  WORDS_PER_FAMILY,
} from './rules';
import { texts } from './texts';
import { drawDesk2D, drawOverlay, type DrawState, type FocusZone } from './view2d';
import { deskCamera, drawDesk3D } from './view3d';

const id = 'quatre-familles-de-mots';

const parseLevel = (val: string | undefined): LevelId =>
  val === 'moyen' ? 'moyen' : val === 'difficile' ? 'difficile' : 'facile';
const parseLang = (val: string | undefined): Lang =>
  val === 'en' ? 'en' : val === 'fr' ? 'fr' : language;
const parseMode = (val: string | undefined): PartyMode =>
  val === 'jour' ? 'jour' : 'libre';

function formatBannerWords(round: RoundState, famIdx: number): string {
  const words = round.board.families[famIdx].words;
  return `${words[0].text} · ${words[1].text} · ${words[2].text} · ${words[3].text}`;
}

function create(ctx: GameContext): GameInstance {
  const solid = ctx.options.vue !== '2d';
  const teaching = !!ctx.did;
  const optLevel = parseLevel(ctx.options.niveau);
  const optLang = parseLang(ctx.options.langue);
  const optMode = parseMode(ctx.options.partie);
  const baseSeed = optMode === 'jour' ? dailySeed() : Math.floor(ctx.random() * 0x7ffffffe) + 1;
  const loaded = !teaching ? decodeSave(ctx.prepared) : null;
  let round: RoundState = loaded
    ? loaded
    : createBoardState(optMode, optLang, teaching ? 'facile' : optLevel, teaching ? 7 : baseSeed, 0, 0);

  let shapeNow = { width: VIEW.width, height: VIEW.height, wide: false, over: { left: 0, right: 0 } };
  let layout = layoutOf(shapeNow);
  let camera = deskCamera(layout);

  let remaining: number[] = remainingWordIndices(round);
  let bannerWords: string[] = [];
  let bannerTitles: string[] = [];
  let boardTag = texts.boardTag(round.boardIndex + 1, BOARDS_PER_ROUND);
  let submitLabel = texts.buttons.submit;
  let hintLabel = texts.buttons.hint;

  let focusZone: FocusZone = 'grid';
  let gridCursor = 0;
  let btnCursor = 1;
  let pressedSlot = -1;
  let pressedBtn: ButtonId | null = null;
  let pressedNext = false;
  let downTarget: { kind: 'slot' | 'btn' | 'next'; index: number } | null = null;
  let shakeT = 0;
  let barShakeT = 0;
  let shakenSet: number[] = [];
  let claspT = 1;
  let lastClaspFam = -1;
  let elapsedMs = round.elapsedMs;
  let keptMs = elapsedMs;
  let shuffleCount = 0;
  let finished = false;

  const status = signal(loaded ? texts.resumed : texts.start);
  const score = signal<number | null>(null);
  const outcome = signal<Outcome | null>(null);
  const saves = signal('');
  const progress = signal(ctx.progress ?? '');

  const rebuildTextCaches = () => {
    remaining = remainingWordIndices(round);
    if (gridCursor >= remaining.length) gridCursor = Math.max(0, remaining.length - 1);
    boardTag = texts.boardTag(round.boardIndex + 1, BOARDS_PER_ROUND);
    const selCount = round.selected.length;
    submitLabel = selCount > 0 ? `${texts.buttons.submit} (${selCount})` : texts.buttons.submit;
    const stars = currentBoardStars(round.sealsLeft, round.hintsUsed);
    hintLabel = stars > 0 ? `${texts.buttons.hint} (-1)` : texts.buttons.hint;
    bannerTitles = round.solvedOrder.map((f) => round.board.families[f].title);
    bannerWords = round.solvedOrder.map((f) => formatBannerWords(round, f));
  };

  rebuildTextCaches();

  const persist = () => {
    if (teaching || finished) return;
    round.elapsedMs = Math.max(0, Math.round(elapsedMs));
    keptMs = elapsedMs;
    saves.value = encodeSave(round);
  };

  const revealAllAndLose = () => {
    for (let f = 0; f < FAMILIES_PER_BOARD; f++) {
      if ((round.solvedMask & (1 << f)) === 0) {
        round.solvedMask |= 1 << f;
        round.solvedOrder.push(f);
      }
    }
    rebuildTextCaches();
    finished = true;
    saves.value = '';
    const lastTitle = round.board.families[round.solvedOrder[round.solvedOrder.length - 1]].title;
    outcome.value = { result: 'lost', message: texts.lost(lastTitle) };
  };

  const finishBoardWin = () => {
    const starsNow = currentBoardStars(round.sealsLeft, round.hintsUsed);
    if (!teaching) {
      progress.value = recordBoardStars(progress.value, round.lang, round.level, round.boardLocalIdx, starsNow);
    }
    if (round.boardIndex + 1 >= BOARDS_PER_ROUND && !teaching) {
      finished = true;
      saves.value = '';
      const roundStars = Math.round((round.board0Stars + starsNow) * 0.5);
      const mistakes = MAX_SEALS - round.sealsLeft;
      const lastTitle = round.board.families[round.solvedOrder[round.solvedOrder.length - 1]].title;
      status.value = texts.boardSolved(round.boardIndex + 1, BOARDS_PER_ROUND);
      outcome.value = { result: 'won', message: texts.won(roundStars, mistakes, lastTitle) };
    } else {
      round.board0Stars = starsNow;
      status.value = texts.boardSolved(round.boardIndex + 1, BOARDS_PER_ROUND);
      persist();
    }
  };

  const onToggleSlot = (slotIdx: number) => {
    if (round.boardWon || round.boardLost) return;
    if (slotIdx < 0 || slotIdx >= remaining.length) return;
    const wIdx = remaining[slotIdx];
    const res = toggleWord(round, wIdx);
    if (res.kind === 'full') {
      barShakeT = 1;
      ctx.sound?.('tap');
      status.value = texts.limitFour;
      return;
    }
    if (res.kind === 'picked') {
      ctx.sound?.('tap');
      ctx.did?.('pick');
      status.value = texts.pickedWord(res.word, res.count);
    } else if (res.kind === 'unpicked') {
      ctx.sound?.('tap');
      status.value = texts.unpickedWord(res.word, res.count);
    }
    rebuildTextCaches();
    persist();
  };

  const onPressButton = (btn: ButtonId) => {
    if (round.boardWon || round.boardLost) return;
    if (btn === 'undo') {
      const removed = undoSelection(round);
      if (removed) {
        ctx.sound?.('flip');
        status.value = texts.undone(removed);
        rebuildTextCaches();
        persist();
      } else {
        ctx.sound?.('warn');
        status.value = texts.nothingUndo;
      }
      return;
    }
    if (btn === 'shuffle') {
      shuffleCount++;
      const mix = (Math.imul(round.seed, 0x9e3779b1) ^ Math.imul(shuffleCount, 0x85ebca6b)) | 0;
      shuffleRemaining(round, mulberry32(mix || 1));
      ctx.sound?.('card');
      ctx.did?.('shuffle');
      status.value = texts.shuffled;
      rebuildTextCaches();
      persist();
      return;
    }
    if (btn === 'hint') {
      const h = applyHint(round);
      if (h.kind === 'no-star') {
        ctx.sound?.('warn');
        status.value = texts.hintNoStar;
        return;
      }
      if (h.kind === 'none') {
        ctx.sound?.('warn');
        status.value = texts.hintNone;
        return;
      }
      ctx.sound?.('glass', 0, 5);
      ctx.did?.('hint');
      status.value = texts.hintLinked(h.words[0], h.words[1]);
      rebuildTextCaches();
      persist();
      return;
    }
    // Submit / Validate 4-word selection.
    const res = submitSelection(round);
    if (res.kind === 'need-four') {
      ctx.sound?.('warn');
      barShakeT = 1;
      status.value = texts.needFour;
      return;
    }
    if (res.kind === 'duplicate') {
      ctx.sound?.('warn');
      barShakeT = 1;
      status.value = texts.duplicate;
      return;
    }
    if (res.kind === 'solved') {
      lastClaspFam = res.family;
      claspT = 0;
      shakenSet = [];
      ctx.sound?.('pickup', 0, 4);
      ctx.sound?.('step', 0.14, 7);
      rebuildTextCaches();
      if (res.boardWon) {
        finishBoardWin();
      } else {
        status.value = texts.foundFamily(round.board.families[res.family].title);
        persist();
      }
      return;
    }
    shakenSet = res.shaken.slice();
    shakeT = 1;
    rebuildTextCaches();
    if (res.kind === 'one-away') {
      ctx.sound?.('warn');
      status.value = texts.oneAway;
    } else {
      ctx.sound?.('error');
      status.value = texts.miss;
    }
    if (res.lost) {
      revealAllAndLose();
      return;
    }
    persist();
  };

  const onNextBoard = () => {
    if (!round.boardWon || round.boardIndex + 1 >= BOARDS_PER_ROUND) return;
    round = createBoardState(
      round.mode, round.lang, round.level, round.seed, 1, round.board0Stars, Math.max(0, Math.round(elapsedMs)),
    );
    focusZone = 'grid';
    gridCursor = 0;
    shakenSet = [];
    shakeT = 0;
    barShakeT = 0;
    claspT = 1;
    lastClaspFam = -1;
    status.value = texts.start;
    ctx.sound?.('card');
    rebuildTextCaches();
    persist();
  };

  const onAction = (action: Action) => {
    if (action === 'secondary') {
      onPressButton('undo');
      return;
    }
    if (round.boardWon) {
      if (action === 'primary' && round.boardIndex + 1 < BOARDS_PER_ROUND) onNextBoard();
      return;
    }
    if (action === 'primary') {
      if (focusZone === 'grid') onToggleSlot(gridCursor);
      else onPressButton(BUTTON_IDS[btnCursor]);
      return;
    }
    if (focusZone === 'grid') {
      const total = remaining.length;
      if (total === 0) {
        focusZone = 'btn';
        return;
      }
      const rIdx = Math.floor(gridCursor / WORDS_PER_FAMILY);
      const cIdx = gridCursor % WORDS_PER_FAMILY;
      const maxRow = Math.floor((total - 1) / WORDS_PER_FAMILY);
      if (action === 'left') gridCursor = (gridCursor + total - 1) % total;
      else if (action === 'right') gridCursor = (gridCursor + 1) % total;
      else if (action === 'up') {
        if (rIdx === 0) focusZone = 'btn';
        else gridCursor = Math.max(0, (rIdx - 1) * WORDS_PER_FAMILY + cIdx);
      } else if (action === 'down') {
        if (rIdx >= maxRow) focusZone = 'btn';
        else gridCursor = Math.min(total - 1, (rIdx + 1) * WORDS_PER_FAMILY + cIdx);
      }
      return;
    }
    if (action === 'left') btnCursor = (btnCursor + BUTTON_IDS.length - 1) % BUTTON_IDS.length;
    else if (action === 'right') btnCursor = (btnCursor + 1) % BUTTON_IDS.length;
    else if (action === 'up' || action === 'down') focusZone = 'grid';
  };

  const targetAt = (x: number, y: number): { kind: 'slot' | 'btn' | 'next'; index: number } | null => {
    if (round.boardWon && round.boardIndex + 1 < BOARDS_PER_ROUND) {
      if (inside(layout.nextBtn, x, y)) return { kind: 'next', index: 0 };
      return null;
    }
    for (let i = 0; i < BUTTON_IDS.length; i++) {
      if (inside(layout.buttons[BUTTON_IDS[i]], x, y)) return { kind: 'btn', index: i };
    }
    if (!round.boardWon && !round.boardLost) {
      const slot = plaqueSlotAt(layout, round.solvedOrder.length, remaining.length, x, y);
      if (slot >= 0) return { kind: 'slot', index: slot };
    }
    return null;
  };

  const ds: DrawState = {
    round, remaining, solvedOrder: round.solvedOrder, boardTag, submitLabel, hintLabel,
    bannerWords, bannerTitles, focusZone, gridCursor, btnCursor, pressedSlot, pressedBtn,
    pressedNext, shakeT, barShakeT, shakenSet, claspT, lastClaspFam,
  };
  const sync = () => {
    ds.round = round;
    ds.remaining = remaining;
    ds.solvedOrder = round.solvedOrder;
    ds.boardTag = boardTag;
    ds.submitLabel = submitLabel;
    ds.hintLabel = hintLabel;
    ds.bannerWords = bannerWords;
    ds.bannerTitles = bannerTitles;
    ds.focusZone = focusZone;
    ds.gridCursor = gridCursor;
    ds.btnCursor = btnCursor;
    ds.pressedSlot = pressedSlot;
    ds.pressedBtn = pressedBtn;
    ds.pressedNext = pressedNext;
    ds.shakeT = shakeT;
    ds.barShakeT = barShakeT;
    ds.shakenSet = shakenSet;
    ds.claspT = claspT;
    ds.lastClaspFam = lastClaspFam;
  };

  if (loaded) {
    if (round.boardWon) finishBoardWin();
    else if (round.boardLost) revealAllAndLose();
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
          pressedSlot = -1;
          pressedBtn = null;
          pressedNext = false;
          onAction(ev.action);
        }
        return;
      }
      if (ev.phase === 'down') {
        const hit = targetAt(ev.x, ev.y);
        downTarget = hit;
        pressedSlot = hit?.kind === 'slot' ? hit.index : -1;
        pressedBtn = hit?.kind === 'btn' ? BUTTON_IDS[hit.index] : null;
        pressedNext = hit?.kind === 'next';
      } else if (ev.phase === 'cancel') {
        downTarget = null;
        pressedSlot = -1;
        pressedBtn = null;
        pressedNext = false;
      } else if (ev.phase === 'up') {
        const hit = targetAt(ev.x, ev.y);
        if (downTarget && hit && downTarget.kind === hit.kind && downTarget.index === hit.index) {
          if (hit.kind === 'slot') {
            focusZone = 'grid';
            gridCursor = hit.index;
            onToggleSlot(hit.index);
          } else if (hit.kind === 'btn') {
            focusZone = 'btn';
            btnCursor = hit.index;
            onPressButton(BUTTON_IDS[hit.index]);
          } else {
            onNextBoard();
          }
        }
        downTarget = null;
        pressedSlot = -1;
        pressedBtn = null;
        pressedNext = false;
      }
    },
    update(dt) {
      if (!teaching && !finished && !round.boardWon && !round.boardLost) {
        elapsedMs += dt * 1000;
        round.elapsedMs = Math.round(elapsedMs);
        if (saves.value && elapsedMs - keptMs >= 10_000) persist();
      }
      if (shakeT > 0) {
        shakeT = Math.max(0, shakeT - dt / 0.36);
        if (shakeT === 0) shakenSet = [];
      }
      if (barShakeT > 0) barShakeT = Math.max(0, barShakeT - dt / 0.28);
      if (claspT < 1) claspT = Math.min(1, claspT + dt / 0.35);
    },
    fit(shape) {
      shapeNow = { width: shape.width, height: shape.height, wide: shape.wide, over: shape.over };
      layout = layoutOf(shapeNow);
      camera = deskCamera(layout);
    },
    field: () => layout.field,
    render3d: solid ? (r3) => { sync(); drawDesk3D(r3, camera, layout, ds); } : undefined,
    render(r) {
      sync();
      if (!solid) drawDesk2D(r, layout, ds);
      drawOverlay(r, layout, ds, solid);
    },
    dispose() {
      if (!finished && !round.boardWon && !round.boardLost && saves.value) persist();
      downTarget = null;
      pressedSlot = -1;
      pressedBtn = null;
      pressedNext = false;
    },
  };
}

const tut = texts.tutorial;
const game: GameModule = {
  scene: SceneRenderer,
  create,
  kept: (p) => {
    const s = summarizeProgress(decodeProgress(p), language);
    return texts.kept(s.cleared, s.total, s.stars);
  },
  cover: { box: drawBox, area: { x: 0, y: 92, size: 360 }, play: ({ wait }) => wait(0.1) },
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
      { ...tut[0], target: slotRect(upright, 0, 0), action: 'pick' },
      { ...tut[1], target: upright.buttons.shuffle, action: 'shuffle' },
      { ...tut[2], target: upright.buttons.hint, action: 'hint' },
    ],
  },
};

export default game;
