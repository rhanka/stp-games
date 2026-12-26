/**
 * La foire aux noisettes / The Hazelnut Fair: 12-turn simultaneous harvest-crate card duel.
 * Against the computer at three distinct levels (Facile / Moyen / Difficile), daily challenge,
 * or two players on one device with a privacy pass screen.
 */
import { signal } from '@preact/signals';
import type {
  Action, GameContext, GameInstance, GameMeta, GameModule, InputEvent, Outcome, Rect,
} from '../../core/contract';
import { createRandom } from '../../core/random';
import { SceneRenderer } from '../../gl3d/renderer';
import { box } from './box';
import { buttonAt, type ButtonId, cardAt, fieldOf, hitRect, layoutOf, VIEW, WIDE } from './layout';
import {
  cardBit, computeHint, confirmDuoReturn, createState, dailySeedOf, dailyStarsOf, dealDeck,
  HAND_SIZE, type HintAdvice, hintsLeft, isCardAvailable, isComplete, isLevelId,
  isModeId, layDuoSeat0, LEVEL_IDS, lockDuoSeat0, MODE_IDS, outcomeScoreOf,
  parseProgress, parseSave, playDuoSeat1, playVsComputer, recordResult,
  seedFromRandom, spendHint, type State, todayKey, undoDuoSeat0,
  writeProgress, writeSave,
} from './rules';
import { signed, texts } from './texts';
import { type CursorTarget, drawScene2D, duoResultText, type RevealAnim, type View2DState } from './view2d';
import { createView3D, REVEAL_FLIP_AT } from './view3d';

const REVEAL_DURATION = 1.1;

const LESSON_DECK = [10, 8, -4, 6, 5, -3, 7, 4, -2, 3, -1, 2];
const LESSON_START = writeSave(createState('ordinateur', 'facile', LESSON_DECK, 42, '', 9));

const cardTarget = (index: number): Rect => layoutOf(VIEW, 1).handCards[index];
const hintTarget = (): Rect => layoutOf(VIEW, 1).buttons.hint;

function createGame(ctx: GameContext): GameInstance {
  const modeOpt = ctx.options.mode;
  const levelOpt = ctx.options.niveau;
  const mode = isModeId(modeOpt) ? modeOpt : 'ordinateur';
  const level = isLevelId(levelOpt) ? levelOpt : 'facile';

  const parsed = ctx.prepared ? parseSave(ctx.prepared) : null;
  const damaged = Boolean(ctx.prepared && !ctx.did && !parsed);
  const dayKey = !parsed && !ctx.did && mode === 'jour' ? todayKey(new Date()) : '';

  let state: State = parsed ?? (
    ctx.did
      ? createState('ordinateur', 'facile', LESSON_DECK, 42, '', 9)
      : mode === 'jour'
        ? (() => {
          const rng = createRandom(dailySeedOf(dayKey));
          return createState('jour', 'difficile', dealDeck(rng), seedFromRandom(rng), dayKey);
        })()
        : createState(mode, level, dealDeck(ctx.random), seedFromRandom(ctx.random))
  );

  let progress = parseProgress(ctx.progress ?? '');
  let shape = { width: VIEW.width, height: VIEW.height, wide: false, over: { left: 0, right: 0 } };
  let pixels = 1;
  let layout = layoutOf(shape, pixels);

  const solid = ctx.options.vue === '2d' ? null : createView3D(meta.id);
  if (solid) solid.fit(shape, layout);

  let phase: 'pick' | 'pass' | 'pick1' | 'pass0' = state.mode === 'duo'
    ? (state.seat0Card > 0 ? 'pass' : state.returnToSeat0 ? 'pass0' : 'pick')
    : 'pick';
  let selectedCard = 0;
  let dragging: { card: number; x: number; y: number } | null = null;
  let downCardIndex = -1;
  let downButton: ButtonId | null = null;
  let downPass = false;
  let pointerDown = false;
  let stalePointer = false;
  let hoverCard = -1;
  let cursor: CursorTarget = phase === 'pass' || phase === 'pass0'
    ? { kind: 'pass' }
    : { kind: 'card', index: Math.max(0, firstAvailableIndex(state, phase)) };
  let keyboard = false;
  let hintLow = 0;
  let hintHigh = 0;
  const lastTurn = parsed && parsed.revealPending ? parsed.history[parsed.history.length - 1] : undefined;
  let preState: State | null = lastTurn ? stateBeforeLastTurn(state) : null;
  let reveal: RevealAnim | null = lastTurn && preState
    ? {
      card0: lastTurn.card0,
      card1: lastTurn.card1,
      crateSum: lastTurn.crateSum,
      winner: lastTurn.winner,
      t: 0,
    }
    : null;
  let revealAnnounced = !reveal || !solid;
  let endMessage = '';

  const hintMessageOf = (advice: HintAdvice): string => {
    const val = signed(advice.crateValue);
    return advice.kind === 'major'
      ? texts.hintMajor(val, advice.low, advice.high)
      : advice.kind === 'medium'
        ? texts.hintMedium(val, advice.low, advice.high)
        : advice.kind === 'small'
          ? texts.hintSmall(val, advice.low, advice.high)
          : advice.kind === 'soaked'
            ? texts.hintSoaked(val, advice.low, advice.high)
            : texts.hintNeutral(advice.low, advice.high);
  };

  const turnMessageOf = (s: State, crateSum: number, c0: number, c1: number, winner: 0 | 1 | -1, isLast: boolean): string => {
    if (s.mode === 'duo') {
      if (winner === -1) return texts.duoTie(c0, c1);
      return winner === 0 ? texts.duoWin0(c0, c1, signed(crateSum)) : texts.duoWin1(c0, c1, signed(crateSum));
    }
    if (winner === -1) return isLast ? texts.turnTieLast(c0, c1) : texts.turnTie(c0, c1);
    if (crateSum > 0) return winner === 0 ? texts.turnWon(c0, c1, signed(crateSum)) : texts.turnLost(c0, c1, signed(crateSum));
    return winner === 0 ? texts.turnSoakedYou(c0, c1, signed(crateSum)) : texts.turnSoakedBot(c0, c1, signed(crateSum));
  };

  const returnStatus = (s: State): string => {
    const last = s.history[s.history.length - 1];
    return last ? `${duoResultText(last)} ${texts.passReturnTitle}` : texts.passReturnTitle;
  };

  const status = signal(
    damaged
      ? texts.damaged
      : reveal
        ? (solid
          ? texts.revealing
          : turnMessageOf(state, reveal.crateSum, reveal.card0, reveal.card1, reveal.winner, state.turn >= HAND_SIZE))
        : state.mode === 'duo'
          ? (phase === 'pass' ? texts.passTitle : phase === 'pass0' ? returnStatus(state) : texts.startDuo0)
          : texts.start,
  );
  const score = signal<number | null>(
    state.mode === 'duo' ? null : outcomeScoreOf(solid && reveal && preState ? preState : state),
  );
  const outcome = signal<Outcome | null>(null);
  const hintSig = signal('');
  const saves = signal(parsed && (!isComplete(state) || reveal !== null) ? ctx.prepared! : '');
  const progressSig = signal(writeProgress(progress));
  const turnSig = signal<0 | 1>(phase === 'pass' || (phase === 'pass0' && reveal !== null) ? 1 : 0);

  if (!isComplete(state) && state.hintTurn === state.turn && state.mode !== 'duo') {
    const advice = computeHint(state);
    if (advice) {
      hintLow = advice.low;
      hintHigh = advice.high;
      hintSig.value = hintMessageOf(advice);
    }
  }

  const persist = () => {
    saves.value = isComplete(state) ? '' : writeSave(state);
  };
  if (damaged) persist();

  const updateScore = () => {
    score.value = state.mode === 'duo' ? null : outcomeScoreOf(state);
  };

  const finishIfDone = () => {
    if (!isComplete(state)) return;
    const margin = state.score0 - state.score1;
    let result: Outcome['result'];
    if (state.mode === 'duo') {
      if (margin === 0) {
        result = 'draw';
        endMessage = texts.draw(state.score0);
      } else {
        result = 'finished';
        endMessage = margin > 0 ? texts.duoEnd0(state.score0, state.score1) : texts.duoEnd1(state.score0, state.score1);
      }
    } else if (margin > 0) {
      result = 'won';
      if (state.mode === 'jour') {
        endMessage = texts.wonDaily(state.score0, state.score1, dailyStarsOf(margin, state.hintsUsed));
      } else {
        endMessage = texts.won(state.score0, state.score1, signed(margin));
      }
    } else if (margin < 0) {
      result = 'lost';
      endMessage = texts.lost(state.score0, signed(state.score1));
    } else {
      result = 'draw';
      endMessage = texts.draw(state.score0);
    }

    progress = recordResult(progress, state.mode, state.level, margin, state.hintsUsed);
    progressSig.value = writeProgress(progress);
    updateScore();
    hintSig.value = '';
    hintLow = 0;
    hintHigh = 0;
    status.value = endMessage;
    saves.value = '';
    outcome.value = state.mode === 'duo'
      ? { result, message: endMessage }
      : { result, score: outcomeScoreOf(state), message: endMessage };
  };

  if (isComplete(state) && !reveal) finishIfDone();

  const announceTurn = (crateSum: number, c0: number, c1: number, winner: 0 | 1 | -1, isLast: boolean) => {
    status.value = turnMessageOf(state, crateSum, c0, c1, winner, isLast);
    if (state.mode === 'duo') return;
    if (winner === -1) {
      ctx.sound?.('warn');
    } else if (crateSum > 0) {
      ctx.sound?.(winner === 0 ? 'pickup' : 'thud');
    } else {
      ctx.sound?.(winner === 0 ? 'thud' : 'pickup');
    }
  };

  const commitCard = (card: number) => {
    if (outcome.value || phase === 'pass' || phase === 'pass0' || reveal) return;
    const mask = phase === 'pick1' ? state.usedMask1 : state.usedMask0;
    if (!isCardAvailable(mask, card)) {
      status.value = texts.usedCard;
      ctx.sound?.('error');
      return;
    }

    if (state.mode === 'duo' && phase === 'pick') {
      const next = layDuoSeat0(state, card);
      if (!next) return;
      state = next;
      selectedCard = 0;
      dragging = null;
      phase = 'pass';
      turnSig.value = 1;
      cursor = { kind: 'pass' };
      status.value = texts.passTitle;
      ctx.sound?.('card');
      persist();
      return;
    }

    const next = state.mode === 'duo' ? playDuoSeat1(state, card) : playVsComputer(state, card);
    if (!next) return;
    const last = next.history[next.history.length - 1];
    preState = state;
    state = { ...next, revealPending: true };
    selectedCard = 0;
    dragging = null;
    hintLow = 0;
    hintHigh = 0;
    hintSig.value = '';
    phase = state.mode === 'duo' && !isComplete(state) ? 'pass0' : 'pick';
    if (state.mode !== 'duo' || isComplete(state)) turnSig.value = 0;
    reveal = {
      card0: last.card0,
      card1: last.card1,
      crateSum: last.crateSum,
      winner: last.winner,
      t: 0,
    };
    ctx.sound?.('card');
    ctx.did?.('play');
    if (solid) {
      revealAnnounced = false;
      status.value = texts.revealing;
    } else {
      revealAnnounced = true;
      announceTurn(last.crateSum, last.card0, last.card1, last.winner, state.turn >= HAND_SIZE);
      updateScore();
    }
    saves.value = writeSave(state);

    if (phase === 'pass0') {
      cursor = { kind: 'pass' };
    } else {
      const nextIdx = firstAvailableIndex(state, phase);
      if (nextIdx >= 0) cursor = { kind: 'card', index: nextIdx };
    }
  };

  const selectOrPlay = (card: number) => {
    if (outcome.value || phase === 'pass' || phase === 'pass0' || reveal) return;
    const mask = phase === 'pick1' ? state.usedMask1 : state.usedMask0;
    if (!isCardAvailable(mask, card)) {
      status.value = texts.usedCard;
      ctx.sound?.('error');
      return;
    }
    if (selectedCard === card) {
      commitCard(card);
    } else {
      selectedCard = card;
      status.value = state.mode === 'duo' ? texts.selectedDuo : texts.selected(card);
      ctx.sound?.('tap');
      ctx.did?.('pick');
    }
  };

  const doUndo = () => {
    if (outcome.value || reveal) return;
    if (selectedCard > 0) {
      selectedCard = 0;
      status.value = texts.cancelled;
      ctx.sound?.('tap');
      return;
    }
    if (state.mode === 'duo' && phase === 'pass' && state.seat0Card > 0 && !state.seat0Locked) {
      const next = undoDuoSeat0(state);
      if (!next) return;
      state = next;
      phase = 'pick';
      turnSig.value = 0;
      cursor = { kind: 'card', index: Math.max(0, firstAvailableIndex(state, phase)) };
      status.value = texts.cancelled;
      ctx.sound?.('card');
      persist();
      return;
    }
    status.value = texts.cannotUndo;
    ctx.sound?.('error');
  };

  const doConfirm = () => {
    if (outcome.value || reveal) return;
    if (phase === 'pass') {
      const next = lockDuoSeat0(state);
      if (next && next !== state) {
        state = next;
        persist();
      }
      phase = 'pick1';
      cursor = { kind: 'card', index: Math.max(0, firstAvailableIndex(state, phase)) };
      status.value = texts.startDuo1;
      ctx.sound?.('tap');
      return;
    }
    if (phase === 'pass0') {
      const next = confirmDuoReturn(state);
      if (next) {
        state = next;
        persist();
      }
      phase = 'pick';
      turnSig.value = 0;
      cursor = { kind: 'card', index: Math.max(0, firstAvailableIndex(state, phase)) };
      status.value = texts.startDuo0;
      ctx.sound?.('tap');
      return;
    }
    if (selectedCard > 0) {
      commitCard(selectedCard);
      return;
    }
    status.value = state.mode === 'duo' ? (phase === 'pick1' ? texts.startDuo1 : texts.startDuo0) : texts.start;
    ctx.sound?.('tap');
  };

  const doHint = () => {
    if (outcome.value || reveal) return;
    if (state.mode === 'duo') {
      status.value = texts.hintUnavailable;
      ctx.sound?.('error');
      return;
    }
    if (hintLow > 0) {
      status.value = hintSig.value;
      ctx.did?.('hint');
      return;
    }
    if (hintsLeft(state) <= 0) {
      status.value = texts.noHint;
      ctx.sound?.('error');
      return;
    }
    const advice = computeHint(state);
    const next = spendHint(state);
    if (!advice || !next) return;
    state = next;
    hintLow = advice.low;
    hintHigh = advice.high;
    const msg = hintMessageOf(advice);
    hintSig.value = msg;
    status.value = msg;
    ctx.sound?.('tap');
    ctx.did?.('hint');
    persist();
  };

  const pickCardAt = (x: number, y: number): number =>
    (solid ? solid.cardAtScreen(x, y) : cardAt(layout, x, y));

  const pressKey = (action: Action) => {
    keyboard = true;
    if (action === 'secondary') {
      doUndo();
      return;
    }
    if (action === 'primary') {
      if (cursor.kind === 'pass') doConfirm();
      else if (cursor.kind === 'button') {
        if (cursor.id === 'undo') doUndo();
        else if (cursor.id === 'confirm') doConfirm();
        else doHint();
      } else {
        selectOrPlay(cursor.index + 1);
      }
      return;
    }
    if (phase === 'pass' || (phase === 'pass0' && !reveal)) {
      if (phase === 'pass' && !state.seat0Locked && action === 'down') cursor = { kind: 'button', id: 'undo' };
      else if (action === 'up') cursor = { kind: 'pass' };
      return;
    }
    if (cursor.kind === 'button') {
      const ids: readonly ButtonId[] = ['undo', 'confirm', 'hint'];
      const pos = ids.indexOf(cursor.id);
      if (action === 'left') cursor = { kind: 'button', id: ids[Math.max(0, pos - 1)] };
      else if (action === 'right') cursor = { kind: 'button', id: ids[Math.min(2, pos + 1)] };
      else if (action === 'up') cursor = { kind: 'card', index: 6 + pos * 2 };
      return;
    }
    if (cursor.kind === 'card') {
      const r = Math.floor(cursor.index / 6);
      const c = cursor.index % 6;
      if (action === 'left') cursor = { kind: 'card', index: r * 6 + Math.max(0, c - 1) };
      else if (action === 'right') cursor = { kind: 'card', index: r * 6 + Math.min(5, c + 1) };
      else if (action === 'up') cursor = { kind: 'card', index: Math.max(0, r - 1) * 6 + c };
      else if (action === 'down') {
        if (r === 1) cursor = { kind: 'button', id: c < 2 ? 'undo' : c < 4 ? 'confirm' : 'hint' };
        else cursor = { kind: 'card', index: 6 + c };
      }
    }
  };

  const viewState = (): View2DState => ({
    state,
    phase,
    selectedCard,
    dragging,
    hoverCard,
    hintLow,
    hintHigh,
    cursor,
    keyboard,
    downButton,
    downPass,
    undoEnabled: selectedCard > 0 || (state.mode === 'duo' && phase === 'pass' && state.seat0Card > 0 && !state.seat0Locked),
    confirmEnabled: !reveal && (phase === 'pass' || phase === 'pass0' || selectedCard > 0),
    hintEnabled: !reveal && state.mode !== 'duo' && (hintsLeft(state) > 0 || hintLow > 0) && !isComplete(state),
    confirmLabel: phase === 'pass' || phase === 'pass0'
      ? texts.buttons.showHand
      : phase === 'pick1'
        ? texts.buttons.reveal
        : texts.buttons.confirm,
    hintLabel: state.mode === 'duo' ? texts.buttons.hint : `${texts.buttons.hint} (${hintsLeft(state)})`,
    preState,
    reveal,
    ended: outcome.value !== null,
    endMessage,
  });

  const clearTouch = () => {
    dragging = null;
    downCardIndex = -1;
    downButton = null;
    downPass = false;
    hoverCard = -1;
  };

  return {
    status,
    score,
    outcome,
    hint: hintSig,
    saves,
    progress: progressSig,
    turn: state.mode === 'duo' ? turnSig : undefined,
    robot: state.mode === 'duo' ? undefined : 1,
    input(event: InputEvent) {
      if (outcome.value || event.type === 'swipe') return;
      if (event.type === 'action') {
        if (event.phase === 'down' && !dragging && downCardIndex < 0 && downButton === null && !downPass) {
          pressKey(event.action);
        }
        return;
      }
      const { phase: p, x, y } = event;
      if (p === 'cancel') {
        clearTouch();
        pointerDown = false;
        stalePointer = false;
        return;
      }
      if (stalePointer && p !== 'down') {
        if (p === 'up') stalePointer = false;
        return;
      }
      keyboard = false;
      if (p === 'down') {
        pointerDown = true;
        stalePointer = false;
        if (reveal) return;
        const btn = buttonAt(layout, x, y);
        if (btn) {
          downButton = btn;
          return;
        }
        if (phase === 'pass' || phase === 'pass0') {
          if (hitRect(layout.passButton, x, y, 4)) downPass = true;
          return;
        }
        if (selectedCard > 0 && hitRect(layout.myPedestal, x, y, 4)) {
          downCardIndex = selectedCard - 1;
          return;
        }
        const idx = pickCardAt(x, y);
        if (idx >= 0) {
          downCardIndex = idx;
          hoverCard = idx;
          const card = idx + 1;
          const mask = phase === 'pick1' ? state.usedMask1 : state.usedMask0;
          if (isCardAvailable(mask, card)) dragging = { card, x, y };
        }
        return;
      }
      if (p === 'move') {
        if (dragging) {
          dragging = { card: dragging.card, x, y };
          return;
        }
        if (phase !== 'pass' && phase !== 'pass0' && !reveal) hoverCard = pickCardAt(x, y);
        return;
      }
      // Pointer up.
      pointerDown = false;
      if (downButton !== null) {
        const target = buttonAt(layout, x, y);
        const pressed = downButton;
        downButton = null;
        if (target === pressed) {
          if (pressed === 'undo') doUndo();
          else if (pressed === 'confirm') doConfirm();
          else doHint();
        }
        return;
      }
      if (downPass) {
        downPass = false;
        if ((phase === 'pass' || phase === 'pass0') && !reveal && hitRect(layout.passButton, x, y, 4)) doConfirm();
        return;
      }
      if (dragging) {
        const dragCard = dragging.card;
        dragging = null;
        const idx = pickCardAt(x, y);
        const started = downCardIndex;
        downCardIndex = -1;
        hoverCard = -1;
        if (y < layout.handCards[0].y - 6) {
          commitCard(dragCard);
        } else if (idx >= 0 && idx === started) {
          selectOrPlay(dragCard);
        }
        return;
      }
      if (downCardIndex >= 0 && selectedCard > 0 && hitRect(layout.myPedestal, x, y, 4)) {
        downCardIndex = -1;
        commitCard(selectedCard);
        return;
      }
      downCardIndex = -1;
      hoverCard = -1;
    },
    update(dt: number) {
      if (reveal) {
        reveal.t += dt;
        if (!revealAnnounced && reveal.t >= REVEAL_FLIP_AT) {
          revealAnnounced = true;
          updateScore();
          if (!outcome.value) {
            announceTurn(reveal.crateSum, reveal.card0, reveal.card1, reveal.winner, state.turn >= HAND_SIZE);
          }
        }
        if (reveal.t >= REVEAL_DURATION) {
          reveal = null;
          preState = null;
          state = { ...state, revealPending: false };
          if (isComplete(state)) {
            finishIfDone();
          } else {
            persist();
            if (state.mode === 'duo' && phase === 'pass0') {
              turnSig.value = 0;
              status.value = returnStatus(state);
              clearTouch();
              if (pointerDown) {
                stalePointer = true;
                pointerDown = false;
              }
            }
          }
        }
      }
    },
    render(r) {
      if (r.pixels && r.pixels !== pixels) {
        pixels = r.pixels;
        layout = layoutOf(shape, pixels);
        if (solid) solid.fit(shape, layout);
      }
      const vs = viewState();
      if (solid) solid.drawOver(r, layout, vs);
      else drawScene2D(r, layout, vs);
    },
    render3d: solid
      ? (r3) => {
        solid.draw(r3, viewState());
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
      dragging = null;
      reveal = null;
      preState = null;
    },
  };
}

function firstAvailableIndex(state: State, phase: 'pick' | 'pass' | 'pick1' | 'pass0'): number {
  const mask = phase === 'pick1' ? state.usedMask1 : state.usedMask0;
  for (let i = 0; i < HAND_SIZE; i++) {
    if (isCardAvailable(mask, i + 1)) return i;
  }
  return -1;
}

function stateBeforeLastTurn(state: State): State | null {
  const count = state.history.length;
  if (count === 0) return null;
  let usedMask0 = 0;
  let usedMask1 = 0;
  let score0 = 0;
  let score1 = 0;
  let rollover: number[] = [];
  for (let i = 0; i < count - 1; i++) {
    const h = state.history[i];
    usedMask0 |= cardBit(h.card0);
    usedMask1 |= cardBit(h.card1);
    if (h.winner === 0) {
      score0 += h.crateSum;
      rollover = [];
    } else if (h.winner === 1) {
      score1 += h.crateSum;
      rollover = [];
    } else {
      rollover = [...rollover, h.crate];
    }
  }
  return {
    ...state,
    turn: count - 1,
    usedMask0,
    usedMask1,
    rollover,
    score0,
    score1,
    history: state.history.slice(0, -1),
    pendingAiCard: 0,
    seat0Card: 0,
    hintTurn: -1,
    seat0Locked: false,
    returnToSeat0: false,
    revealPending: false,
  };
}

export const meta: GameMeta = {
  id: 'la-foire-aux-noisettes',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: texts.rules,
  players: '1-2',
  hands: 'one',
  categories: ['cartes'],
  energy: 'calm',
  view: VIEW,
  wide: WIDE,
  around: true,
  educational: false,
  options: [
    {
      id: 'mode',
      label: texts.mode.label,
      choices: [
        { value: MODE_IDS[0], label: texts.mode.ai },
        { value: MODE_IDS[1], label: texts.mode.duo },
        { value: MODE_IDS[2], label: texts.mode.daily },
      ],
      default: MODE_IDS[0],
    },
    {
      id: 'niveau',
      label: texts.level.label,
      when: { option: 'mode', value: 'ordinateur' },
      choices: texts.level.names.map((label, i) => ({ value: LEVEL_IDS[i], label })),
      default: LEVEL_IDS[0],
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
      start: { seed: 1, options: { vue: '2d', mode: 'ordinateur', niveau: 'facile' }, prepared: LESSON_START },
      target: cardTarget(5),
      action: 'pick',
    },
    {
      text: texts.tutorial[1][0],
      keys: texts.tutorial[1][1],
      start: { seed: 1, options: { vue: '2d', mode: 'ordinateur', niveau: 'facile' }, prepared: LESSON_START },
      target: cardTarget(5),
      action: 'play',
    },
    {
      text: texts.tutorial[2][0],
      keys: texts.tutorial[2][1],
      start: { seed: 1, options: { vue: '2d', mode: 'ordinateur', niveau: 'facile' }, prepared: LESSON_START },
      target: hintTarget(),
      action: 'hint',
    },
  ],
};

export const laFoireAuxNoisettes: GameModule = {
  meta,
  create: createGame,
  scene: SceneRenderer,
  kept(progress) {
    const p = parseProgress(progress);
    return texts.kept(p.facile.wins, p.moyen.wins, p.difficile.wins, p.dailyStars);
  },
  cover: {
    box,
    seed: 7,
    area: { x: 0, y: 112, size: 360 },
    play({ tap, wait }) {
      const l = layoutOf(VIEW, 1);
      const c = l.handCards[9];
      tap(c.x + c.width / 2, c.y + c.height / 2);
      tap(c.x + c.width / 2, c.y + c.height / 2);
      wait(0.25);
    },
  },
};

export default laFoireAuxNoisettes;
