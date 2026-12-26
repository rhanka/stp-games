/**
 * Cinq fois cinq / Five by Five: 25 cards from a 52-card pack placed into a 5 x 5 grid.
 * Reuses the patience family's cards, lamp, room and sounds with its own game loop.
 */
import { signal } from '@preact/signals';
import type {
  Action, GameContext, GameInstance, GameMeta, GameModule, InputEvent, Outcome, Rect,
} from '../../core/contract';
import { createRandom } from '../../core/random';
import { SceneRenderer } from '../../gl3d/renderer';
import { type Card, parseCards } from '../../patience/cards';
import { capitalise, cardName } from '../../patience/names';
import { box } from './box';
import { buttonAt, type ButtonId, fieldOf, hitRect, layoutOf, squareAt, VIEW, WIDE } from './layout';
import {
  bestSquare, canUndoNow, CELLS, colOf, createState, currentCard, dailySeedOf, dealDeck,
  GRID, hintsLeft, isComplete, isLevelId, isModeId, LEVEL_CONFIG, LEVEL_IDS,
  linePreview, type LineScore, MODE_IDS, parseProgress, parseSave, placeCard, rowOf,
  scoreAllLines, spendHint, type State, todayKey, undoLast, undosLeft, withBest,
  writeProgress, writeSave,
} from './rules';
import { texts } from './texts';
import { drawScene2D, type Flight2D, type View2DState, type Wave2D } from './view2d';
import { createView3D } from './view3d';

const FLIGHT_TIME = 0.26;
const WAVE_DURATION = 0.8;

const totalOf = (scores: readonly LineScore[]): number =>
  scores.reduce((sum, s) => (s.complete ? sum + s.points : sum), 0);

/** Fixed tutorial deck starting with two 7s so step 2 makes a pair in row 1. */
const LESSON_DECK = parseCards(
  '7H 7S KH 2D 5C 9S AD 3H 4C 8D JH 6S TC 2H 5S 9D AS 3C 4D 8H JS 6D TD 2C 5H',
);
const LESSON_STEP2 = writeSave(placeCard(createState('facile', 'libre', LESSON_DECK), 0)!);

const sqTarget = (sq: number): Rect => layoutOf(VIEW, 1).squares[sq];
const hintTarget = (): Rect => layoutOf(VIEW, 1).buttons.hint;

function createGame(ctx: GameContext): GameInstance {
  const optLevel = ctx.options.niveau;
  const optMode = ctx.options.mode;
  const level = isLevelId(optLevel) ? optLevel : 'facile';
  const mode = isModeId(optMode) ? optMode : 'libre';

  const parsedPrepared = ctx.prepared ? parseSave(ctx.prepared) : null;
  const damaged = Boolean(ctx.prepared && !ctx.did && !parsedPrepared);

  const dayKey = !parsedPrepared && !ctx.did && mode === 'jour' ? todayKey(new Date()) : '';
  let state: State = parsedPrepared ?? (
    ctx.did
      ? createState('facile', 'libre', LESSON_DECK)
      : createState(
        level,
        mode,
        mode === 'jour' ? dealDeck(createRandom(dailySeedOf(dayKey))) : dealDeck(ctx.random),
        dayKey,
      )
  );
  let lineScores: readonly LineScore[] = scoreAllLines(state.grid);
  let total = totalOf(lineScores);
  let progress = parseProgress(ctx.progress ?? '');

  let shape = { width: VIEW.width, height: VIEW.height, wide: false, over: { left: 0, right: 0 } };
  let pixels = 1;
  let layout = layoutOf(shape, pixels);
  let reducedMotion = false;

  const solid = ctx.options.vue === '2d' ? null : createView3D(meta.id, state);
  if (solid) solid.fit(shape, layout);

  const status = signal(damaged ? texts.damaged : isComplete(state) ? '' : texts.start);
  const score = signal<number | null>(total);
  const outcome = signal<Outcome | null>(null);
  const saves = signal(parsedPrepared && !isComplete(state) ? ctx.prepared! : '');
  const progressSig = signal(writeProgress(progress));
  const hintSig = signal('');

  let hoverSquare = -1;
  let cursorSquare = state.hintSquare >= 0 ? state.hintSquare : Math.max(0, state.grid.findIndex((c) => c < 0));
  let cursorButton: ButtonId | null = null;
  let keyboard = false;
  let downSquare = -1;
  let downButton: ButtonId | null = null;
  let draggingHand: { card: Card; x: number; y: number } | null = null;
  let flight: Flight2D | null = null;
  let waves: Wave2D[] = [];
  let won = false;

  const keep = () => {
    saves.value = isComplete(state) ? '' : writeSave(state);
  };
  if (damaged) keep();

  const announceSquare = (sq: number) => {
    const existing = state.grid[sq];
    const r = rowOf(sq);
    const c = colOf(sq);
    if (existing >= 0) {
      status.value = texts.occupied(capitalise(cardName(existing)), r, c);
      hintSig.value = '';
      return;
    }
    const hand = currentCard(state);
    if (hand === null) return;
    const rp = linePreview(state, r, hand);
    const cp = linePreview(state, GRID + c, hand);
    const rt = texts.previewPair(texts.figures[rp.now], texts.figures[rp.best]);
    const ct = texts.previewPair(texts.figures[cp.now], texts.figures[cp.best]);
    hintSig.value = texts.squareInfo(r, c, rt, ct);
    status.value = `${texts.squareInfo(r, c, rt, ct)}.`;
  };

  const finishIfDone = (nowState: State) => {
    if (!isComplete(nowState)) return;
    const target = LEVEL_CONFIG[nowState.level].target;
    won = total >= target;
    progress = withBest(progress, nowState.level, total);
    progressSig.value = writeProgress(progress);
    const message = won ? texts.won(total, target) : texts.finished(total, target);
    flight = null;
    waves = [];
    status.value = message;
    hintSig.value = '';
    saves.value = '';
    outcome.value = { result: won ? 'won' : 'finished', score: total, message };
  };

  if (isComplete(state)) finishIfDone(state);

  const commitPlace = (sq: number) => {
    if (outcome.value || sq < 0 || sq >= CELLS) return;
    const hand = currentCard(state);
    if (hand === null) return;
    if (state.grid[sq] >= 0) {
      announceSquare(sq);
      ctx.sound?.('error');
      return;
    }
    const next = placeCard(state, sq);
    if (!next) return;
    const from = layout.hand;
    state = next;
    lineScores = scoreAllLines(state.grid);
    total = totalOf(lineScores);
    score.value = total;
    hoverSquare = -1;
    downSquare = -1;
    draggingHand = null;
    flight = { card: hand, square: sq, fromX: from.x, fromY: from.y, t: 0 };

    const r = rowOf(sq);
    const c = colOf(sq);
    const rowScore = lineScores[r];
    const colScore = lineScores[GRID + c];
    const made: string[] = [];
    const name = capitalise(cardName(hand));
    if (rowScore.complete && rowScore.points > 0) {
      waves.push({ line: r, t: 0 });
      made.push(texts.madeLine(name, texts.rowName(r), texts.figures[rowScore.figure], rowScore.points));
      ctx.did?.(rowScore.figure);
    }
    if (colScore.complete && colScore.points > 0) {
      waves.push({ line: GRID + c, t: 0 });
      made.push(texts.madeLine(name, texts.colName(c), texts.figures[colScore.figure], colScore.points));
      ctx.did?.(colScore.figure);
    }
    if (rowScore.figure === 'pair' || colScore.figure === 'pair') ctx.did?.('pair');
    ctx.did?.('placed');

    if (made.length > 0) {
      ctx.sound?.('brass', 0, 2, 0.55);
      for (let i = 0; i < GRID; i++) ctx.sound?.('card', i * 0.06, Math.min(8, i + 1), 0.35);
      status.value = made.join(' ');
    } else {
      ctx.sound?.('card');
      const left = CELLS - state.placed;
      const upcoming = currentCard(state);
      status.value = upcoming !== null
        ? texts.nextCard(capitalise(cardName(upcoming)), left)
        : texts.placed(name, r, c);
    }
    hintSig.value = '';
    keep();

    const free = state.grid.findIndex((card) => card < 0);
    if (free >= 0 && state.grid[cursorSquare] >= 0) cursorSquare = free;

    finishIfDone(state);
  };

  const doUndo = () => {
    if (outcome.value) return;
    const rule = LEVEL_CONFIG[state.level];
    if (rule.undoLimit === 0) {
      status.value = texts.noUndo;
      ctx.sound?.('error');
      return;
    }
    if (state.undoUsed >= rule.undoLimit) {
      status.value = texts.undoLimit;
      ctx.sound?.('error');
      return;
    }
    if (!canUndoNow(state)) {
      status.value = state.placed === 0 ? texts.nothingToUndo : texts.undoOnce;
      ctx.sound?.('error');
      return;
    }
    const next = undoLast(state);
    if (!next) return;
    cursorSquare = state.lastSquare;
    state = next;
    flight = null;
    waves = [];
    lineScores = scoreAllLines(state.grid);
    total = totalOf(lineScores);
    score.value = total;
    status.value = texts.undone(undosLeft(state));
    hintSig.value = '';
    ctx.sound?.('card');
    keep();
  };

  const doHint = () => {
    if (outcome.value) return;
    const hand = currentCard(state);
    if (hand === null) return;
    if (state.hintSquare >= 0 && state.grid[state.hintSquare] < 0) {
      cursorButton = null;
      cursorSquare = state.hintSquare;
      status.value = texts.hintAt(rowOf(state.hintSquare), colOf(state.hintSquare), hintsLeft(state));
      ctx.did?.('hint');
      return;
    }
    if (hintsLeft(state) <= 0) {
      status.value = texts.noHint;
      ctx.sound?.('error');
      return;
    }
    const sq = bestSquare(state);
    if (sq < 0) return;
    const next = spendHint(state, sq);
    if (!next) return;
    state = next;
    cursorButton = null;
    cursorSquare = sq;
    status.value = texts.hintAt(rowOf(sq), colOf(sq), hintsLeft(state));
    ctx.sound?.('tap');
    ctx.did?.('hint');
    keep();
  };

  const squareFromScreen = (x: number, y: number): number =>
    (solid ? solid.squareAtScreen(x, y) : squareAt(layout, x, y));

  const handFromScreen = (x: number, y: number): boolean =>
    (solid ? solid.isHandAtScreen(x, y) : hitRect(layout.hand, x, y, 4));

  const pressKey = (action: Action) => {
    keyboard = true;
    if (action === 'secondary') {
      doUndo();
      return;
    }
    if (action === 'primary') {
      if (cursorButton === 'undo') doUndo();
      else if (cursorButton === 'hint') doHint();
      else commitPlace(cursorSquare);
      return;
    }
    const dir: Action = action;
    if (cursorButton !== null) {
      if (dir === 'left' || dir === 'right') cursorButton = cursorButton === 'undo' ? 'hint' : 'undo';
      else if (dir === 'up') {
        cursorSquare = cursorButton === 'undo' ? 4 * GRID + 1 : 4 * GRID + 3;
        cursorButton = null;
        announceSquare(cursorSquare);
      }
      return;
    }
    const r = rowOf(cursorSquare);
    const c = colOf(cursorSquare);
    if (dir === 'left') cursorSquare = r * GRID + Math.max(0, c - 1);
    else if (dir === 'right') cursorSquare = r * GRID + Math.min(GRID - 1, c + 1);
    else if (dir === 'up') cursorSquare = Math.max(0, r - 1) * GRID + c;
    else if (dir === 'down') {
      if (r === GRID - 1) {
        cursorButton = c < 3 ? 'undo' : 'hint';
        hintSig.value = '';
        status.value = cursorButton === 'undo' ? texts.buttons.undo : texts.buttons.hint;
        return;
      }
      cursorSquare = (r + 1) * GRID + c;
    }
    announceSquare(cursorSquare);
  };

  const currentViewState = (): View2DState => ({
    state,
    lineScores,
    total,
    hoverSquare,
    hintSquare: state.hintSquare,
    cursorSquare,
    cursorButton,
    keyboard,
    dragging: draggingHand,
    undoEnabled: canUndoNow(state),
    hintEnabled: (hintsLeft(state) > 0 || (state.hintSquare >= 0 && state.grid[state.hintSquare] < 0)) && !isComplete(state),
    undoPressed: downButton === 'undo',
    hintPressed: downButton === 'hint',
    undoLabel: LEVEL_CONFIG[state.level].undoLimit > 0
      ? `${texts.buttons.undo} (${undosLeft(state)})`
      : texts.buttons.undo,
    hintLabel: `${texts.buttons.hint} (${hintsLeft(state)})`,
    flight,
    waves,
    ended: outcome.value !== null,
    won,
  });

  return {
    status,
    score,
    outcome,
    hint: hintSig,
    saves,
    progress: progressSig,
    input(event: InputEvent) {
      if (outcome.value || event.type === 'swipe') return;
      if (event.type === 'action') {
        if (event.phase === 'down' && !draggingHand && downSquare < 0 && downButton === null) pressKey(event.action);
        return;
      }
      keyboard = false;
      const { phase, x, y } = event;
      if (phase === 'cancel') {
        draggingHand = null;
        downSquare = -1;
        downButton = null;
        hoverSquare = -1;
        return;
      }
      if (phase === 'down') {
        const btn = buttonAt(layout, x, y);
        if (btn) {
          downButton = btn;
          return;
        }
        const hand = currentCard(state);
        if (hand !== null && handFromScreen(x, y)) {
          draggingHand = { card: hand, x, y };
          return;
        }
        const sq = squareFromScreen(x, y);
        downSquare = sq;
        hoverSquare = sq;
        if (sq >= 0) announceSquare(sq);
        return;
      }
      if (phase === 'move') {
        if (draggingHand) {
          draggingHand = { ...draggingHand, x, y };
          const sq = squareFromScreen(x, y);
          if (sq !== hoverSquare) {
            hoverSquare = sq;
            if (sq >= 0) announceSquare(sq);
          }
          return;
        }
        const sq = squareFromScreen(x, y);
        if (sq !== hoverSquare) {
          hoverSquare = sq;
          if (sq >= 0 && state.grid[sq] < 0) announceSquare(sq);
        }
        return;
      }
      if (downButton !== null) {
        const target = buttonAt(layout, x, y);
        const pressed = downButton;
        downButton = null;
        if (target === pressed) {
          if (pressed === 'undo') doUndo();
          else doHint();
        }
        return;
      }
      if (draggingHand) {
        const sq = squareFromScreen(x, y);
        draggingHand = null;
        if (sq >= 0 && state.grid[sq] < 0) commitPlace(sq);
        hoverSquare = -1;
        return;
      }
      const sq = squareFromScreen(x, y);
      const started = downSquare;
      downSquare = -1;
      hoverSquare = -1;
      if (sq >= 0 && sq === started) commitPlace(sq);
    },
    update(dt: number) {
      if (outcome.value) return;
      if (solid) solid.update(dt, reducedMotion, state);
      if (flight) {
        flight.t += dt / FLIGHT_TIME;
        if (flight.t >= 1) flight = null;
      }
      for (let i = waves.length - 1; i >= 0; i--) {
        waves[i].t += dt;
        if (waves[i].t >= WAVE_DURATION) waves.splice(i, 1);
      }
    },
    render(r) {
      reducedMotion = r.reducedMotion;
      if (r.pixels && r.pixels !== pixels) {
        pixels = r.pixels;
        layout = layoutOf(shape, pixels);
        if (solid) solid.fit(shape, layout);
      }
      const vs = currentViewState();
      if (solid) solid.drawOver(r, layout, vs);
      else drawScene2D(r, layout, vs);
    },
    render3d: solid
      ? (r3) => {
        reducedMotion = r3.reducedMotion;
        solid.draw(r3, currentViewState());
      }
      : undefined,
    target3d(target) {
      return target;
    },
    fit(next) {
      shape = next;
      layout = layoutOf(shape, pixels);
      if (solid) solid.fit(shape, layout);
    },
    field() {
      return solid ? solid.field() : fieldOf(layout);
    },
    dispose() {
      draggingHand = null;
      flight = null;
      waves = [];
    },
  };
}

export const meta: GameMeta = {
  id: 'cinq-fois-cinq',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: texts.rules,
  players: 1,
  hands: 'one',
  categories: ['cartes', 'reflexion'],
  energy: 'calm',
  view: VIEW,
  wide: WIDE,
  around: true,
  educational: false,
  options: [
    {
      id: 'niveau',
      label: texts.level.label,
      choices: texts.level.names.map((label, i) => ({ value: LEVEL_IDS[i], label })),
      default: LEVEL_IDS[0],
    },
    {
      id: 'mode',
      label: texts.mode.label,
      choices: [
        { value: MODE_IDS[0], label: texts.mode.free },
        { value: MODE_IDS[1], label: texts.mode.daily },
      ],
      default: MODE_IDS[0],
    },
    {
      id: 'vue',
      label: texts.view,
      choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }],
      default: '3d',
    },
  ],
  tutorial: [
    {
      text: texts.tutorial[0][0],
      keys: texts.tutorial[0][1],
      start: { seed: 1, options: { vue: '2d', niveau: 'facile' } },
      target: sqTarget(0),
      action: 'placed',
    },
    {
      text: texts.tutorial[1][0],
      keys: texts.tutorial[1][1],
      start: { seed: 1, options: { vue: '2d', niveau: 'facile' }, prepared: LESSON_STEP2 },
      target: sqTarget(1),
      action: 'pair',
    },
    {
      text: texts.tutorial[2][0],
      keys: texts.tutorial[2][1],
      start: { seed: 1, options: { vue: '2d', niveau: 'facile' } },
      target: hintTarget(),
      action: 'hint',
    },
  ],
};

export const cinqFoisCinq: GameModule = {
  meta,
  create: createGame,
  scene: SceneRenderer,
  kept(progress) {
    const p = parseProgress(progress);
    return texts.kept(p.facile, p.moyen, p.difficile);
  },
  cover: {
    box,
    seed: 7,
    area: { x: 0, y: 76, size: 336 },
    play({ tap, wait }) {
      const l = layoutOf(VIEW, 1);
      tap(l.squares[0].x + l.squares[0].width / 2, l.squares[0].y + l.squares[0].height / 2);
      tap(l.squares[1].x + l.squares[1].width / 2, l.squares[1].y + l.squares[1].height / 2);
      tap(l.squares[6].x + l.squares[6].width / 2, l.squares[6].y + l.squares[6].height / 2);
      wait(0.8);
    },
  },
};

export default cinqFoisCinq;
