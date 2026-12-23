/**
 * Bond par bond: a frog crosses a pond of numbered stones with cards that say how many stones she hops. The player says where
 * she will land, then sees where she does. Nothing can be lost: a card can always be taken back, and a crossing always has a way.
 */
import { computed, signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, GameModule, InputEvent, Outcome } from '../../core/contract';
import { createTouch } from '../../core/touch';
import { worded, type Words } from '../../core/words';
import { approach } from '../../gl3d/camera';
import { SceneRenderer } from '../../gl3d/renderer';
import { cardRect, firstStone, inside, RESTART, stoneAt, stoneX, UNDO, VIEW, VISIBLE } from './layout';
import {
  BANDS, berriesLeft, cardsLeft, createRound, type Crossing, hasMissed, hop, isCrossed, type Level, type Round, roundOf, startCrossing, undo,
} from './rules';
import { texts } from './texts';
import { createShown, render2d, renderOver, showsBerry, showsNumber, type Target } from './view';
import { createView3D } from './view3d';

export const HOP_TIME = 0.24;
/** The way back is one long leap. */
const BACK_TIME = 0.42;
const MARK_TIME = 1.1;
export const CHEER_TIME = 1.7;
const STRETCH_TIME = 0.6;
const GLIDE = 7;
/** Seconds without a touch before the hand shows the gesture: at the very beginning, then later. */
const FIRST_HELP = 1.3;
const LATER_HELP = 9;

const meta: GameMeta = {
  id: 'bond-par-bond',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: [...texts.rules],
  players: 1,
  hands: 'one',
  view: VIEW,
  categories: ['calcul'],
  // Pointing at the landing stone is counting on from a number: no other way leads to the flag.
  educational: true,
  // Nothing moves on by itself: the frog waits for a card, for as long as it takes.
  energy: 'calm',
  options: [
    {
      id: 'niveau',
      label: texts.optionLevel,
      choices: (['a', 'b', 'c'] as const).map((value) => ({ value, label: texts.levels[value] })),
      default: 'a',
    },
    { id: 'vue', label: texts.optionView, choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' },
  ],
  tutorial: [
    {
      ...texts.tutorial[0], start: { options: { niveau: 'b' }, prepared: '10|2,3,1,4|5|0|' },
      target: cardRect(1, 4), action: 'card',
    },
    {
      ...texts.tutorial[1], start: { options: { niveau: 'b' }, prepared: '10|2,3,1,4|5|0|1' },
      target: { x: stoneX(5, 2) - 23, y: 130, width: 46, height: 160 }, action: 'land',
    },
    {
      ...texts.tutorial[2], start: { options: { niveau: 'b' }, prepared: '10|2,3,1,4|5|0,1|' },
      target: cardRect(2, 4),
    },
  ],
};

const parseLevel = (value: string | undefined): Level => (value === 'b' || value === 'c' ? value : 'a');

/** A position of the tutorial: "length|hand|berries|cards played|card chosen". */
export function prepare(text: string, level: Level): { round: Round; chosen: number } {
  const [length, hand, berries, played, chosen] = text.split('|').map((list) => (list === '' ? [] : list.split(',').map(Number)));
  const crossing: Crossing = { length: length[0], hand, berries };
  const round = roundOf(level, BANDS[level].map(() => crossing));
  for (const card of played) round.state = hop(round.state, card, round.state.at + hand[card]).state;
  round.state = { ...round.state, help: level === 'a' ? 2 : 1, streak: 0 };
  return { round, chosen: chosen[0] ?? -1 };
}

function create(ctx: GameContext): GameInstance {
  const level = parseLevel(ctx.options.niveau);
  const prepared = ctx.prepared ? prepare(ctx.prepared, level) : null;
  const round = prepared?.round ?? createRound(ctx.random, level);
  const shown = createShown(round);
  shown.chosen = prepared?.chosen ?? -1;
  shown.frogAt = round.state.at;
  shown.scroll = shown.base = firstStone(round.state.at, round.state.crossing.length);

  // A step of the tutorial has its own sentence, and can start with every berry eaten.
  const said = signal<Words>(shown.chosen >= 0 ? texts.chosen(round.state.crossing.hand[shown.chosen]) : prepared ? texts.start : texts.goal);
  const status = computed(() => worded(said.value));
  /** What to touch is said with the goal, and leaves with it. */
  const hint = computed(() => (said.value === texts.goal ? texts.first[level] : ''));
  const outcome = signal<Outcome | null>(null);
  const score = signal(0);

  /** Movement of the frog: hops from stone to stone, or one leap back. */
  let duration = 0;
  let onLanding: (() => void) | null = null;
  let idle = 0;
  /** Seconds left of the joy at the end of a crossing, or -1. */
  let cheer = -1;
  let backs = 0;
  let slips = 0;
  let choseOnce = false;
  let landedOnce = false;

  const hand = () => round.state.crossing.hand;
  const left = () => cardsLeft(round.state);
  const goal = () => {
    const { at } = round.state;
    if (duration > 0 || shown.steps > 0) return shown.base;
    shown.base = firstStone(at, round.state.crossing.length, shown.chosen >= 0 && hand()[shown.chosen] < 0);
    return shown.base;
  };

  /** One sound for the whole way: the eye counts the hops. */
  const travel = (path: readonly number[], time: number, then: () => void) => {
    ctx.sound?.('hop');
    shown.path.length = 0;
    shown.path.push(shown.frogAt, ...path);
    shown.travelled = 0;
    duration = time;
    onLanding = then;
  };
  const mark = (kind: typeof shown.mark, stone: number) => {
    shown.mark = kind;
    shown.markStone = stone;
    shown.markTime = 0;
  };

  const finishCrossing = () => {
    round.tally.crossed++;
    score.value = round.tally.crossed;
    if (backs === 0) round.tally.straight++;
    cheer = CHEER_TIME;
    shown.cheer = 0;
  };
  const nextCrossing = () => {
    cheer = -1;
    shown.cheer = -1;
    if (round.index + 1 === round.crossings.length) {
      outcome.value = { result: 'won', message: texts.won(round.crossings.length) };
      return;
    }
    round.index++;
    round.state = startCrossing(round.crossings[round.index], round.state.help, round.state.streak);
    backs = 0;
    shown.frogAt = 0;
    shown.scroll = -VISIBLE;
    shown.base = 0;
    if (shown.focus !== null) shown.focus = `card:${left()[0]}`;
    said.value = texts.crossing(round.index + 1, round.crossings.length);
  };

  /** The frog is on her stone: says what happened, and lights what can be done. */
  const land = (exact: boolean, ate: boolean) => {
    const { state } = round;
    if (exact) {
      said.value = ate ? `${texts.exact(state.at)} ${texts.berry}` : texts.exact(state.at);
      shown.spark = 0;
      shown.sparkStone = state.at;
      if (!landedOnce) landedOnce = true;
      ctx.did?.('land');
    } else if (ate) {
      shown.spark = 0;
      shown.sparkStone = state.at;
    }
    if (isCrossed(state)) finishCrossing();
    else callBack();
    ctx.sound?.(isCrossed(state) ? 'step' : (exact || ate) && !shown.called ? 'pickup' : 'tap');
  };

  /** Calls "go back" as long as a berry is out of reach, after a hop as after a step back. */
  const callBack = () => {
    shown.called = hasMissed(round.state);
    if (shown.called) said.value = texts.missed(berriesLeft(round.state).length);
  };

  const count = (exact: boolean) => {
    round.tally.landings++;
    if (exact) round.tally.exact++;
    round.tally.help += round.state.help;
  };

  /** The frog stretches to where she cannot go. */
  const reach = (side: number) => {
    ctx.sound?.('tap');
    shown.stretch = 0;
    shown.stretchSide = side;
  };

  const point = (stone: number) => {
    const { state } = round;
    const card = shown.chosen;
    if (stone > state.crossing.length) {
      // Beyond the flag, the answer is the same at every level, even in the middle of a hop. The card stays chosen.
      if (level === 'a') {
        slips++;
        mark('rise', state.at + shown.steps + 1);
      }
      reach(1);
      said.value = texts.beyond;
      return;
    }
    if (level === 'a') {
      const here = state.at + shown.steps;
      if (stone !== here + 1) {
        slips++;
        mark('rise', here + 1);
        ctx.sound?.('tap');
        said.value = texts.nextStone(here);
        return;
      }
      shown.steps++;
      const last = shown.steps === hand()[card];
      if (!last) said.value = texts.stepByStep;
      travel([stone], HOP_TIME, () => {
        if (!last) return;
        const before = round.state;
        const exact = slips === 0;
        count(exact);
        round.state = { ...hop(before, card, stone).state, help: 2, streak: 0 };
        release();
        land(true, round.state.eaten.length > before.eaten.length);
      });
      return;
    }
    const result = hop(state, card, stone);
    if (result.kind === 'too-far') {
      reach(Math.sign(hand()[card]));
      said.value = texts.tooFar;
      release();
      return;
    }
    count(result.exact);
    const ate = result.state.eaten.length > state.eaten.length;
    if (result.kind === 'start-counted') {
      mark('sink', state.at);
      said.value = texts.startCounted(state.at);
    } else if (result.kind === 'other') {
      mark('ripple', stone);
      said.value = texts.off(result.state.at);
    }
    shown.counts = state.help === 2;
    round.state = result.state;
    shown.arriving = ate ? result.state.at : -1;
    release();
    travel(result.path, HOP_TIME * result.path.length, () => land(result.exact, ate));
  };

  /** Puts the chosen card down, played or not. */
  const release = () => {
    shown.chosen = -1;
    shown.steps = 0;
    slips = 0;
    if (shown.focus !== null) shown.focus = `card:${left()[0] ?? 0}`;
  };

  const choose = (card: number) => {
    if (round.state.played.includes(card)) {
      said.value = texts.start;
      return;
    }
    const same = shown.chosen === card;
    if (shown.steps > 0) goBack(false);
    else ctx.sound?.('card');
    release();
    if (same) {
      said.value = texts.start;
      return;
    }
    shown.chosen = card;
    choseOnce = true;
    said.value = level === 'a' ? texts.stepByStep : texts.chosen(hand()[card]);
    ctx.did?.('card');
  };

  const goBack = (all: boolean) => {
    shown.mark = 'none';
    const midway = shown.steps > 0;
    if (all) round.state = startCrossing(round.state.crossing, round.state.help, round.state.streak);
    else if (!midway) round.state = undo(round.state);
    const { at } = round.state;
    if (at !== shown.frogAt) backs++;
    release();
    if (at !== shown.frogAt) travel([at], BACK_TIME, () => {});
    said.value = shown.path.length > 0 && duration > 0 ? texts.undone(at) : texts.start;
    callBack();
  };

  const act = (target: Target) => {
    const [kind, value] = target.split(':');
    if (kind === 'card') choose(Number(value));
    else if (kind === 'undo') goBack(false);
    else if (kind === 'restart') goBack(true);
    else if (shown.chosen >= 0) point(Number(value));
    else if (!shown.called) said.value = texts.start;
  };

  /** Ends what moves. Returns true when a stone may have changed its place under the finger. */
  const settle = (): boolean => {
    const { scroll } = shown;
    if (cheer >= 0) {
      if (cheer > CHEER_TIME - 0.6) return true;
      nextCrossing();
    }
    if (duration > 0) arrive();
    shown.scroll = goal();
    return Math.abs(shown.scroll - scroll) > 0.3;
  };
  const arrive = () => {
    duration = 0;
    shown.frogAt = shown.path[shown.path.length - 1];
    shown.path.length = 0;
    shown.travelled = 0;
    shown.arriving = -1;
    shown.counts = false;
    const then = onLanding;
    onLanding = null;
    then?.();
  };

  let ignoreStones = false;
  const hit = (x: number, y: number): Target | null => {
    if (inside(UNDO, x, y, 3)) return 'undo';
    if (inside(RESTART, x, y, 3)) return 'restart';
    const cards = hand().length;
    for (let card = 0; card < cards; card++) if (inside(cardRect(card, cards), x, y, 3)) return `card:${card}`;
    const stone = stoneAt(x, y, shown.scroll);
    if (stone === null || ignoreStones) return null;
    // The shore behind the flag is one place, and so is the bank.
    return `stone:${Math.max(0, Math.min(round.state.crossing.length + 1, stone))}`;
  };
  const touch = createTouch<Target>(hit);

  const moveFocus = (action: 'up' | 'down' | 'left' | 'right') => {
    const cards = left();
    const side = action === 'left' ? -1 : action === 'right' ? 1 : 0;
    const [kind, value] = (shown.focus ?? '').split(':');
    if (shown.focus === null || (kind === 'stone' && shown.chosen < 0)) {
      shown.focus = shown.chosen >= 0 ? `stone:${round.state.at + shown.steps}` : `card:${cards[0] ?? 0}`;
      if (kind !== 'stone' && shown.chosen < 0) return;
    }
    if (kind === 'undo' || kind === 'restart') {
      if (side) shown.focus = side < 0 ? 'undo' : 'restart';
      else if (action === 'up') shown.focus = shown.chosen >= 0 ? `stone:${round.state.at + shown.steps}` : `card:${cards[0] ?? 0}`;
    } else if (kind === 'stone' && shown.chosen >= 0) {
      const first = Math.max(0, goal());
      if (side) shown.focus = `stone:${Math.min(Math.min(first + VISIBLE - 1, round.state.crossing.length), Math.max(first, Number(value) + side))}`;
      else if (action === 'down') shown.focus = `card:${shown.chosen}`;
    } else if (kind === 'card') {
      if (side && cards.length > 0) {
        const at = cards.indexOf(Number(value));
        shown.focus = `card:${cards[(Math.max(0, at) + side + cards.length) % cards.length]}`;
      } else if (action === 'down') shown.focus = 'undo';
      else if (action === 'up' && shown.chosen >= 0) shown.focus = `stone:${round.state.at + shown.steps}`;
    }
  };

  /** Says what the arrows point at, and what they pointed at `before`. Only the keyboard comes here: a finger sees what it touches. */
  const tellFocus = (before: string | null) => {
    const [kind, value] = (shown.focus ?? '').split(':');
    const place = Number(value);
    if (kind === 'card') {
      const cards = left();
      // Its place too: two cards can have the same number, and a status that stays the same is not read again.
      if (cards.includes(place)) said.value = texts.atCard(hand()[place], cards.indexOf(place) + 1, cards.length);
    } else if (kind === 'stone') {
      const holds = showsBerry(shown, place) ? 'berry' : place === round.state.crossing.length ? 'flag' : 'nothing';
      if (showsNumber(shown, place)) said.value = texts.atStone(place, place === round.state.at + shown.steps ? 'frog' : holds);
      else if (shown.focus !== before) { // at the end of the row, the arrows went nowhere
        // The side is the way really gone, whatever the key: from the last stone, or from the frog when no stone was pointed at.
        const from = before?.startsWith('stone:') ? Number(before.slice(6)) : round.state.at + shown.steps;
        const side = place < from ? -1 : 1;
        const first = texts.atBlank(side, holds, false);
        said.value = first === said.value ? texts.atBlank(side, holds, true) : first;
      }
    } else if (kind === 'undo' || kind === 'restart') said.value = texts.atButton(texts[kind]);
  };

  const input = (event: InputEvent) => {
    if (outcome.value || event.type === 'swipe') return;
    if (event.type === 'action' || event.phase === 'down') shown.handShows = false;
    if (event.type === 'action') {
      if (event.phase === 'up') return;
      idle = 0;
      settle();
      if (cheer >= 0) return;
      if (event.action === 'primary') {
        if (shown.focus === null) moveFocus('right');
        const target = shown.focus as Target | null;
        if (!target) return;
        act(target);
        if (shown.chosen >= 0) shown.focus = `stone:${round.state.at + shown.steps}`;
        else if (shown.called) shown.focus = 'undo';
      } else if (event.action === 'secondary') {
        if (shown.chosen >= 0 && shown.steps === 0) {
          release();
          said.value = texts.start;
        } else goBack(false);
      } else {
        const before = shown.focus;
        moveFocus(event.action);
        tellFocus(before);
      }
      return;
    }
    if (event.phase === 'down') {
      idle = 0;
      shown.focus = null;
      ignoreStones = settle();
      if (cheer < 0) touch.down(event.x, event.y);
    } else if (event.phase === 'move') touch.move(event.x, event.y);
    else if (event.phase === 'cancel') touch.cancel();
    else {
      const target = touch.up(event.x, event.y);
      if (target) act(target);
    }
    shown.pressed = touch.target;
  };

  /** Shows the gesture to a child who cannot read: a hand on what can be touched now. */
  const showHand = () => {
    const first = shown.chosen < 0 ? !choseOnce : !landedOnce;
    const wait = shown.called ? 0.8 : first && round.index === 0 ? FIRST_HELP : LATER_HELP;
    shown.handShows = !ctx.prepared && cheer < 0 && duration === 0 && touch.target === null && shown.focus === null && idle > wait;
    if (!shown.handShows) return;
    const t = (idle - wait) % 2;
    shown.handPress = t < 0.7 ? Math.max(0, (t - 0.3) / 0.4) : t < 1.1 ? 1 : Math.max(0, 1 - (t - 1.1) / 0.4);
    if (shown.called) {
      shown.handX = UNDO.x + UNDO.width - 26;
      shown.handY = UNDO.y + 10;
    } else if (shown.chosen < 0) {
      const rect = cardRect(left()[0] ?? 0, hand().length);
      shown.handX = rect.x + rect.width * 0.62;
      shown.handY = rect.y + rect.height * 0.62;
    } else if (level === 'a') {
      shown.handX = stoneX(round.state.at + shown.steps + 1, shown.scroll);
      shown.handY = 222;
    } else {
      // Goes over the stones without choosing one: where to land is the question.
      const way = 0.5 - 0.5 * Math.cos((idle - wait) * 1.3);
      shown.handX = 76 + way * 230;
      shown.handY = 222;
      shown.handPress = 0.35;
    }
  };

  const update = (dt: number) => {
    if (outcome.value) return;
    shown.time += dt;
    idle += dt;
    if (shown.mark !== 'none' && (shown.markTime += dt / MARK_TIME) >= 1) shown.mark = 'none';
    if (shown.spark >= 0 && (shown.spark += dt / 0.7) >= 1) shown.spark = -1;
    if (shown.stretch >= 0 && (shown.stretch += dt / STRETCH_TIME) >= 1) shown.stretch = -1;
    if (duration > 0) {
      shown.travelled = Math.min(1, shown.travelled + dt / duration);
      const way = shown.travelled * (shown.path.length - 1);
      const from = Math.min(shown.path.length - 2, Math.floor(way));
      shown.hopTime = way - from;
      shown.frogAt = shown.path[from] + (shown.path[from + 1] - shown.path[from]) * shown.hopTime;
      if (shown.travelled >= 1) arrive();
    }
    if (cheer >= 0) {
      cheer -= dt;
      shown.cheer = 1 - Math.max(0, cheer) / CHEER_TIME;
      if (cheer < 0) nextCrossing();
    }
    if (touch.target === null) {
      const to = goal();
      shown.scroll = Math.abs(to - shown.scroll) < 0.004 ? to : approach(shown.scroll, to, GLIDE, dt);
    }
    showHand();
  };

  const view3d = ctx.options.vue === '3d' ? createView3D(shown) : null;
  return {
    status,
    // Ponds crossed: it never goes down, even when a card is taken back.
    score,
    outcome,
    hint,
    input,
    update,
    render: view3d ? (r) => renderOver(r, shown, view3d) : (r) => render2d(r, shown),
    render3d: view3d ? (r3) => view3d.draw(r3) : undefined,
    dispose: () => touch.cancel(),
  };
}

const module: GameModule = {
  scene: SceneRenderer,
  meta,
  create,
  cover: {
    options: { niveau: 'b' },
    seed: 5,
    area: { x: 0, y: 118, size: 190 },
    play({ press, wait }) {
      press('right');
      press('primary');
      for (let i = 0; i < 3; i++) press('right');
      press('primary');
      wait(0.32);
    },
  },
};
export default module;
