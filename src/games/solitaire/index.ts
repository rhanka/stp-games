import { signal } from '@preact/signals';
import type { Action, GameContext, GameInstance, GameMeta, GameModule, GameShape, InputEvent, Outcome, Renderer3D } from '../../core/contract';
import { isSettled } from '../../gl3d/board/seat';
import { SceneRenderer } from '../../gl3d/renderer';
import { type Analysis, createAnalysis, placedBefore } from './analysis';
import { createDeal } from './deals';
import {
  buttonAt, type ButtonId, CARD, columnX, FLAT, type Placement, planOf, TABLEAU_Y, TOP_Y, UPRIGHT, VIEW, WIDE,
} from './layout';
import { capitalise, cardName, SUIT_NAMES } from './names';
import {
  bestTarget, type Card, cardsAt, COLUMNS, finishMoves, hiddenCount, isWon, type Move, placedCount, play, type Source, type State, stockMove, type Suit,
  type Target, targetsOf, usefulTargets,
} from './rules';
import { texts } from './texts';
import { type Button, drawButtons, drawScene, type Flight, type Scene } from './view';
import { createView3D, type View3D } from './view3d';

const meta: GameMeta = {
  id: 'solitaire',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: texts.rules,
  players: 1,
  hands: 'one',
  categories: ['cartes', 'reflexion'],
  // Nothing moves by itself: there is all the time needed.
  energy: 'calm',
  view: VIEW,
  wide: WIDE,
  // A pastime: there is some planning, but the deal decides much of the round.
  educational: false,
  options: [
    {
      id: 'tirage',
      label: texts.draw.label,
      choices: [{ value: 'une', label: texts.draw.one }, { value: 'trois', label: texts.draw.three }],
      default: 'une',
    },
    {
      id: 'donne',
      label: texts.deal.label,
      choices: [{ value: 'hasard', label: texts.deal.chance }, { value: 'gagnable', label: texts.deal.winnable }],
      default: 'hasard',
    },
    {
      id: 'vue',
      label: texts.view,
      choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }],
      default: '3d',
    },
  ],
};

/** A shorter drag counts as a tap. */
const TAP_SLOP = 10;
/** Positions examined per step, so that a phone spends a few milliseconds at most. */
const SEARCH = 20;
const FLIGHT = 0.22;
const SHAKE = 0.35;
/** Seconds between two moves of the automatic finish, and between two of its draws. */
const PLACE_PAUSE = 0.12;
const DRAW_PAUSE = 0.04;
const CELEBRATION = 1.3;

interface Gesture {
  startX: number;
  startY: number;
  x: number;
  y: number;
  dragging: boolean;
  stock: boolean;
  button: ButtonId | null;
  source: Source | null;
  targets: Target[];
  /** Position of the taken card when the finger came down, in the layout of the view. */
  home: { x: number; y: number };
  aimed: Target | null;
}

interface Cursor {
  /** 0 stock, waste and foundations; 1 columns; 2 buttons. */
  row: 0 | 1 | 2;
  index: number;
  /** In a column, how many cards the cursor holds from the end. */
  depth: number;
}

const BUTTON_IDS: readonly ButtonId[] = ['undo', 'middle', 'hint'];

const same = <T extends Source | Target>(a: T, b: T) => JSON.stringify(a) === JSON.stringify(b);

/** With its 3D view, for the tests. */
export function createGame(ctx: GameContext): GameInstance & { solid: View3D } {
  let state = createDeal(ctx.random, ctx.options.donne === 'gagnable' ? 'gagnable' : 'hasard', ctx.options.tirage === 'trois' ? 3 : 1);
  const history: State[] = [];
  /** Where the 2D table and the buttons are, in the box of the moment. */
  let plan = UPRIGHT;
  let shape: GameShape = { ...VIEW, wide: false, over: { left: 0, right: 0 } };
  let pixels = 1;
  let placements: Placement[] = plan.layout.placementsOf(state);
  const flights = new Map<Card, Flight>();
  let analysis: Analysis | null = createAnalysis(state);
  let stuck = false;
  /** The moves that would finish the game, when nothing is hidden any more. */
  let finish: Move[] | null = null;
  /** The automatic finish under way. */
  let running: Move[] | null = null;
  let pause = 0;

  let gesture: Gesture | null = null;
  const cursor: Cursor = { row: 0, index: 0, depth: 1 };
  let keyboard = false;
  /** Cards taken with the keyboard, and the target under consideration. */
  let held: { source: Source; targets: Target[]; at: number } | null = null;
  let hint: Move | null = null;
  let hintWanted = false;
  let shake: { cards: readonly Card[]; time: number } | null = null;
  let ending: { outcome: Outcome; delay: number } | null = null;
  /** Seconds since the last card reached its foundation. */
  let won: number | null = null;

  /** Told by the last frame. */
  let reducedMotion = false;
  let clock = 0;
  const solid = createView3D({
    scene: () => shownScene(),
    held: () => (gesture?.source && gesture.dragging ? { cards: cardsAt(state, gesture.source), finger: gesture } : null),
    get showsHelp() { return clock < 60 && history.length === 0; },
  });
  if (ctx.options.vue === '2d') solid.camera.show('2d', true);
  const inFlat = () => solid.camera.shown.peek() === '2d';
  const layout = () => (inFlat() ? plan.layout : solid.inside.room.layout);
  /** The point of the layout under a finger. */
  const placeOf = (x: number, y: number) => (inFlat() ? { x, y } : solid.touch(x, y));

  const status = signal(texts.start);
  const score = signal<number | null>(0);
  const outcome = signal<Outcome | null>(null);

  // The deal: cards leave the stock one by one, row after row.
  {
    let order = 0;
    const cards = state.columns.map(({ down, up }) => [...down, ...up]);
    for (let row = 0; row < COLUMNS; row++) {
      for (let index = row; index < COLUMNS; index++) {
        flights.set(cards[index][row], { ...plan.layout.STOCK, faceUp: false, time: -0.022 * order++, duration: FLIGHT });
      }
    }
  }

  // Words

  /** What a move does, without the final punctuation. */
  function describe(from: Source, to: Target): string {
    const cards = cardsAt(state, from);
    const what = cards.length === 1 ? capitalise(cardName(cards[0])) : texts.cards(cards.length);
    if (to.pile === 'foundation') return texts.toSuit(what);
    const last = state.columns[to.index].up.at(-1);
    return last === undefined ? texts.toEmpty(what) : texts.toCard(what, cardName(last));
  }

  function describeCursor(): string {
    const { row, index } = cursor;
    if (row === 2) return texts.button(buttons().find(({ id }) => id === buttonOf(index))?.label ?? '');
    if (row === 1) {
      const source = cursorSource();
      const cards = source ? cardsAt(state, source) : [];
      if (cards.length === 0) return texts.emptyColumn(index + 1);
      return texts.column(index + 1, cards.length, cardName(cards[0]));
    }
    if (index === 0) return texts.stock(state.stock.length);
    if (index === 1) return texts.waste(state.waste.length > 0 ? cardName(state.waste.at(-1)!) : null);
    return texts.suit(SUIT_NAMES[index - 2], state.foundations[index - 2]);
  }

  // Animation

  /** Where every card is seen right now, dragged and flying ones included. */
  function seen(): Map<Card, { x: number; y: number; faceUp: boolean }> {
    const result = new Map<Card, { x: number; y: number; faceUp: boolean }>();
    for (const { card, x, y, faceUp } of placements) {
      const flight = flights.get(card);
      if (!flight) {
        result.set(card, { x, y, faceUp });
        continue;
      }
      const t = 1 - (1 - Math.min(1, Math.max(0, flight.time / flight.duration))) ** 3;
      result.set(card, { x: flight.x + (x - flight.x) * t, y: flight.y + (y - flight.y) * t, faceUp: flight.time * 2 >= flight.duration ? faceUp : flight.faceUp });
    }
    const lifted = liftedRun();
    lifted?.cards.forEach((card, i) => result.set(card, { x: lifted.x, y: lifted.y + i * lifted.step, faceUp: true }));
    return result;
  }

  /** Sends every card from where it was seen to its place in the current state. */
  function fly(before: ReturnType<typeof seen>, previous: State): void {
    placements = plan.layout.placementsOf(state);
    flights.clear();
    const drawn = state.waste.slice(-state.drawCount);
    for (const { card, x, y, faceUp } of placements) {
      let from = before.get(card);
      // A card that was not visible comes out of the pile that held it.
      if (!from && previous.stock.includes(card)) from = { ...plan.layout.STOCK, faceUp: false };
      if (!from || (from.x === x && from.y === y && from.faceUp === faceUp)) continue;
      const wait = previous.stock.includes(card) ? drawn.indexOf(card) * 0.05 : 0;
      flights.set(card, { ...from, time: -Math.max(0, wait), duration: FLIGHT });
    }
  }

  // Moves

  /** Everything that depends on the position, after a move or an undo. */
  function settle(previous: State, before: ReturnType<typeof seen>): void {
    fly(before, previous);
    gesture = null;
    held = null;
    hint = null;
    hintWanted = false;
    shake = null;
    stuck = false;
    score.value = placedCount(state);
    finish = hiddenCount(state) === 0 ? finishMoves(state) : null;
    analysis = isWon(state) ? null : createAnalysis(state, placedBefore(history, state));
    if (cursor.row === 1) cursor.depth = Math.max(1, Math.min(cursor.depth, state.columns[cursor.index].up.length));
    if (cursor.row === 2 && cursor.index === 1 && !finish) cursor.index = 2;
  }

  function commit(move: Move): void {
    const next = play(state, move);
    if (!next) return;
    const text = move.type === 'move' ? `${describe(move.from, move.to)}.` : move.type === 'recycle' ? texts.recycled : null;
    const before = seen();
    const previous = state;
    const couldFinish = finish !== null;
    history.push(previous);
    state = next;
    settle(previous, before);
    // The automatic finish keeps one sentence, and one sound, instead of announcing every card.
    if (!running) {
      status.value = text ?? texts.drawn(cardName(state.waste.at(-1)!));
      ctx.sound?.(finish && !couldFinish ? 'step' : move.type === 'move' && move.to.pile === 'foundation' ? 'pickup' : 'card');
    }
    if (isWon(state)) {
      running = null;
      status.value = texts.won;
      ending = {
        outcome: { result: 'won', message: texts.wonIn(history.length) },
        delay: CELEBRATION,
      };
    } else if (finish && !running) {
      status.value = texts.ready;
    }
  }

  function undo(): void {
    const previous = history.pop();
    if (!previous) {
      ctx.sound?.('error');
      status.value = texts.nothingToUndo;
      return;
    }
    const before = seen();
    const undone = state;
    state = previous;
    settle(undone, before);
    ctx.sound?.('card');
    status.value = texts.undone;
  }

  function refuse(cards: readonly Card[]): void {
    shake = { cards, time: 0 };
    ctx.sound?.('error');
    status.value = texts.noPlace(cardName(cards[0]));
  }

  function useStock(): void {
    const move = stockMove(state);
    if (move) {
      commit(move);
      return;
    }
    ctx.sound?.('error');
    status.value = texts.noStock;
  }

  /** The hinted place when the hint is about these cards, else the best one. */
  function preferred(source: Source): Target | null {
    if (hint?.type === 'move' && same(hint.from, source)) return hint.to;
    return bestTarget(state, source);
  }

  function sendToBest(source: Source): void {
    const to = preferred(source);
    if (to) commit({ type: 'move', from: source, to });
    else refuse(cardsAt(state, source));
  }

  function showHint(): void {
    hintWanted = true;
    const advice = analysis?.advice;
    if (!advice) {
      status.value = texts.searching;
      return;
    }
    hintWanted = false;
    if (advice.kind === 'stuck') {
      status.value = texts.stuck;
      return;
    }
    // The search gave up: any draw is still a fair suggestion.
    hint = advice.kind === 'move' ? advice.move : stockMove(state);
    if (!hint) {
      status.value = texts.noIdea;
      return;
    }
    if (hint.type !== 'move') {
      status.value = texts.ideaStock;
      Object.assign(cursor, { row: 0, index: 0, depth: 1 });
      return;
    }
    const { from, to } = hint;
    status.value = texts.idea(describe(from, to));
    if (from.pile === 'column') Object.assign(cursor, { row: 1, index: from.index, depth: from.count });
    else Object.assign(cursor, { row: 0, index: from.pile === 'waste' ? 1 : 2 + from.suit, depth: 1 });
  }

  const middle = (): 'finish' | 'stop' | null => (finish && !running ? 'finish' : stuck ? 'stop' : null);

  function pressButton(id: ButtonId): void {
    if (id === 'undo') undo();
    else if (id === 'hint') showHint();
    else if (middle() === 'finish') {
      hint = null;
      held = null;
      running = [...finish!];
      pause = 0;
      ctx.sound?.('card');
      status.value = texts.tidying;
    } else if (middle() === 'stop') {
      const placed = placedCount(state);
      ending = {
        outcome: {
          result: 'finished',
          message: texts.stopped(placed),
        },
        delay: 0,
      };
      status.value = texts.thanks;
    }
  }

  function buttons(): Button[] {
    const pressed = (id: ButtonId) => gesture?.button === id && buttonAt(plan, gesture.x, gesture.y, middle() !== null) === id;
    const kind = middle();
    const result: Button[] = [{ id: 'undo', label: texts.buttons.undo, icon: 'undo', enabled: history.length > 0, strong: false, pressed: pressed('undo') }];
    if (kind) result.push({ id: 'middle', label: texts.buttons[kind], icon: kind, enabled: true, strong: true, pressed: pressed('middle') });
    if (!kind || !plan.wide) result.push({ id: 'hint', label: texts.buttons.hint, icon: 'hint', enabled: true, strong: false, pressed: pressed('hint') });
    return result;
  }

  /** Held flat, the button in the middle takes the place of the hint. */
  const buttonOf = (index: number): ButtonId => (index === 2 && plan.wide && middle() ? 'middle' : BUTTON_IDS[index]);

  // Touch and mouse

  /** Centre of the first dragged card, which picks the target. */
  const dragCentre = ({ home, x, y, startX, startY }: Gesture) => (inFlat()
    ? { x: home.x + x - startX + CARD.width / 2, y: home.y + y - startY + CARD.height / 2 } : solid.drop(home, { x, y, startX, startY }));

  function movePointer(current: Gesture, x: number, y: number): void {
    current.x = x;
    current.y = y;
    if (!current.source) return;
    if (Math.hypot(x - current.startX, y - current.startY) > TAP_SLOP) current.dragging = true;
    if (!current.dragging) return;
    const centre = dragCentre(current);
    current.aimed = layout().aimedTarget(current.source, current.targets, centre.x, centre.y);
  }

  function pointerDown(x: number, y: number): void {
    keyboard = false;
    held = null;
    const button = buttonAt(plan, x, y, middle() !== null);
    const place = placeOf(x, y);
    const source = button ? null : layout().sourceAt(state, place.x, place.y);
    const targets = source ? targetsOf(state, source) : [];
    gesture = {
      startX: x, startY: y, x, y, dragging: false, stock: !button && layout().isStock(place.x, place.y), button, source, targets,
      home: source ? layout().positionOf(state, source) : { x, y }, aimed: null,
    };
    if (source) gesture.aimed = preferred(source);
  }

  /** Cards go back to their place when they are released elsewhere. */
  function putBack(): void {
    const before = seen();
    gesture = null;
    fly(before, state);
  }

  /** A change of view during a drag: each view has its own places, so the cards are back in theirs, and the finger holds nothing any more. */
  function letGo(): void {
    if (!gesture) return;
    gesture = null;
    flights.clear();
  }

  function pointerUp(current: Gesture): void {
    const { source, button, x, y } = current;
    if (source && current.dragging) {
      const { aimed, targets } = current;
      if (aimed) {
        commit({ type: 'move', from: source, to: aimed });
        return;
      }
      putBack();
      if (targets.length === 0) {
        ctx.sound?.('error');
        status.value = texts.noPlace(cardName(cardsAt(state, source)[0]));
      }
      return;
    }
    gesture = null;
    if (source) sendToBest(source);
    else if (current.stock) {
      const place = placeOf(x, y);
      if (layout().isStock(place.x, place.y)) useStock();
    } else if (button && buttonAt(plan, x, y, middle() !== null) === button) pressButton(button);
  }

  // Keyboard

  function cursorSource(): Source | null {
    const { row, index, depth } = cursor;
    if (row === 1) return state.columns[index].up.length > 0 ? { pile: 'column', index, count: depth } : null;
    if (row === 2 || index === 0) return null;
    if (index === 1) return state.waste.length > 0 ? { pile: 'waste' } : null;
    const suit = (index - 2) as Suit;
    return state.foundations[suit] > 0 ? { pile: 'foundation', suit } : null;
  }

  /** An arrow goes where the player sees it go, however the table is turned. */
  function seenAs(direction: Action): Action {
    const { columns, rows } = solid.step(direction === 'left' ? -1 : direction === 'right' ? 1 : 0, direction === 'up' ? -1 : direction === 'down' ? 1 : 0);
    return columns ? (columns < 0 ? 'left' : 'right') : rows < 0 ? 'up' : 'down';
  }

  function moveCursor(arrow: Action): void {
    const { row, index } = cursor;
    // The buttons stay where they are.
    const direction = inFlat() || row === 2 ? arrow : seenAs(arrow);
    if (direction === 'left' || direction === 'right') {
      const step = direction === 'left' ? -1 : 1;
      const size = [6, COLUMNS, BUTTON_IDS.length][row];
      cursor.index = (index + step + size) % size;
      if (row === 2 && cursor.index === 1 && (plan.wide || !middle())) cursor.index += step;
      cursor.depth = 1;
      return;
    }
    const up = direction === 'up';
    if (row === 1) {
      const height = state.columns[index].up.length;
      if (up ? cursor.depth < height : cursor.depth > 1) cursor.depth += up ? 1 : -1;
      else if (up) Object.assign(cursor, { row: 0, index: index === 0 ? 0 : Math.max(1, index - 1), depth: 1 });
      else Object.assign(cursor, { row: 2, index: index < 3 ? 0 : index > 3 || plan.wide || !middle() ? 2 : 1, depth: 1 });
      return;
    }
    if (up === (row === 0)) {
      // Over the edge, between the top row and the buttons.
      if (row === 0) Object.assign(cursor, { row: 2, index: index < 2 ? 0 : 2 });
      else Object.assign(cursor, { row: 0, index: index === 0 ? 0 : index === 1 ? 2 : 5 });
      return;
    }
    const column = row === 0 ? (index < 2 ? index : index + 1) : [0, 3, 6][index];
    Object.assign(cursor, { row: 1, index: column, depth: row === 0 ? Math.max(1, state.columns[column].up.length) : 1 });
  }

  function pressKey(action: Action): void {
    keyboard = true;
    if (held) {
      const { source, targets } = held;
      if (action === 'secondary') {
        held = null;
        status.value = describeCursor();
      } else if (action === 'primary') {
        commit({ type: 'move', from: source, to: targets[held.at] });
      } else {
        const step = action === 'left' || action === 'up' ? -1 : 1;
        held.at = (held.at + step + targets.length) % targets.length;
        status.value = texts.idea(describe(source, targets[held.at]));
      }
      return;
    }
    if (action === 'secondary') {
      undo();
      return;
    }
    if (action !== 'primary') {
      hint = null;
      moveCursor(action);
      status.value = describeCursor();
      return;
    }
    if (cursor.row === 2) {
      pressButton(buttonOf(cursor.index));
      return;
    }
    if (cursor.row === 0 && cursor.index === 0) {
      useStock();
      return;
    }
    const source = cursorSource();
    if (!source) {
      status.value = describeCursor();
      return;
    }
    const best = preferred(source);
    const targets = usefulTargets(state, source);
    if (!best) {
      refuse(cardsAt(state, source));
      return;
    }
    held = { source, targets, at: targets.findIndex((target) => same(target, best)) };
    status.value = texts.idea(describe(source, best));
  }

  /** A drag from here turns the table: nothing there answers a finger. */
  function isFree(x: number, y: number): boolean {
    if (buttonAt(plan, x, y, middle() !== null)) return false;
    const place = solid.touch(x, y);
    return !layout().isStock(place.x, place.y) && layout().sourceAt(state, place.x, place.y) === null;
  }

  function input(event: InputEvent): void {
    // A swipe repeats a drag that the pointer events already played.
    if (outcome.value || event.type === 'swipe') return;
    if (solid.input(event, isFree)) {
      gesture = null;
      return;
    }
    const starts = event.phase === 'down';
    if (ending) return;
    if (running) {
      // Any press stops the automatic finish; the button offers it again.
      if (starts) {
        running = null;
        status.value = texts.ready;
      }
      return;
    }
    if (event.type === 'action') {
      if (starts && !gesture) pressKey(event.action);
    } else if (starts) {
      pointerDown(event.x, event.y);
    } else if (gesture) {
      if (event.phase === 'cancel') {
        putBack();
        return;
      }
      movePointer(gesture, event.x, event.y);
      if (event.phase === 'up') pointerUp(gesture);
    }
  }

  function update(dt: number): void {
    if (outcome.value) return;
    clock += dt;
    solid.update(dt, reducedMotion);
    for (const [card, flight] of flights) {
      flight.time += dt;
      if (flight.time >= flight.duration) flights.delete(card);
    }
    if (shake) {
      shake.time += dt / SHAKE;
      if (shake.time >= 1) shake = null;
    }
    if (ending) {
      if (flights.size > 0 || (won === null && solid.busy)) return;
      if (isWon(state)) won = (won ?? 0) + dt;
      ending.delay -= dt;
      // In 2D nobody sees the camera: it keeps nobody waiting.
      if (ending.delay <= 0 && (reducedMotion || !solid.busy) && isSettled(solid.camera, inFlat() ? Infinity : -ending.delay)) outcome.value = ending.outcome;
      return;
    }
    if (running) {
      pause -= dt;
      if (pause > 0) return;
      const move = running.shift()!;
      pause = move.type === 'move' ? PLACE_PAUSE : DRAW_PAUSE;
      commit(move);
      return;
    }
    if (analysis && !analysis.advice) {
      analysis.step(SEARCH);
      if (analysis.advice) learn();
    }
  }

  /** The search is over. */
  function learn(): void {
    stuck = analysis?.advice?.kind === 'stuck';
    if (hintWanted) showHint();
    else if (stuck && !finish && !gesture && !held) status.value = texts.stuck;
  }

  // Drawing

  function liftedRun(): Scene['lifted'] {
    if (!gesture?.source || !gesture.dragging) return null;
    const { source, home, x, y, startX, startY } = gesture;
    const step = plan.wide ? FLAT.open : source.pile === 'column' ? plan.layout.stepsOf(state.columns[source.index], source.index).up : 0;
    return { cards: cardsAt(state, source), x: home.x + x - startX, y: home.y + y - startY, step };
  }

  function sceneCursor(): Scene['cursor'] {
    if (!keyboard || ending || running) return null;
    const { row, index } = cursor;
    if (row === 2) return { cards: [], place: null, button: buttonOf(index) };
    const source = cursorSource();
    if (source) return { cards: cardsAt(state, source), place: null, button: null };
    const { columnX, foundationX, STOCK, WASTE } = plan.layout;
    const place = row === 1 ? { x: columnX(index), y: TABLEAU_Y } : index === 0 ? STOCK : index === 1 ? WASTE : { x: foundationX((index - 2) as Suit), y: TOP_Y };
    return { cards: [], place, button: null };
  }

  function shownScene(): Scene {
    const choice = gesture?.source
      ? { source: gesture.source, targets: gesture.targets, aimed: gesture.aimed }
      : held
        ? { source: held.source, targets: held.targets, aimed: held.targets[held.at] }
        : hint?.type === 'move'
          ? { source: hint.from, targets: [hint.to], aimed: hint.to }
          : null;
    return {
      state,
      placements,
      flights,
      lifted: liftedRun(),
      picked: choice ? cardsAt(state, choice.source) : [],
      targets: choice?.targets ?? [],
      aimed: choice?.aimed ?? null,
      stockAimed: (gesture?.stock ?? false) || (hint !== null && hint.type !== 'move'),
      cursor: sceneCursor(),
      shake,
      buttons: buttons(),
      won,
    };
  }

  /** The places of the moment, for another shape or another size of the screen. */
  function replan(): void {
    plan = planOf(shape, pixels);
    letGo();
    // The deal goes on, from the new place of the stock.
    if (history.length > 0) flights.clear();
    else for (const flight of flights.values()) Object.assign(flight, plan.layout.STOCK);
    placements = plan.layout.placementsOf(state);
    solid.fit(shape, plan, pixels);
  }

  function render(r: Parameters<GameInstance['render']>[0]): void {
    reducedMotion = r.reducedMotion;
    if (r.pixels && r.pixels !== pixels) {
      pixels = r.pixels;
      if (shape.wide) replan();
    }
    const { ink } = solid.camera;
    const scene = shownScene();
    solid.drawOver(r);
    if (ink === 1) {
      drawScene(r, scene, plan);
      return;
    }
    // While the view changes, the 2D cards appear over the scene.
    if (ink > 0) {
      r.opacity(ink);
      drawScene(r, scene, plan);
      r.opacity(1);
    }
    drawButtons(r, scene, plan);
  }

  return {
    status,
    score,
    outcome,
    view: {
      shown: solid.camera.shown,
      moved: solid.camera.moved,
      turn(event) {
        if ('key' in event && event.key === 'switch') letGo();
        solid.camera.turn(event);
      },
      show(view) {
        letGo();
        solid.camera.show(view, true);
      },
    },
    solid,
    input,
    update,
    render,
    render3d(r3: Renderer3D) {
      reducedMotion = r3.reducedMotion;
      solid.draw(r3);
    },
    fit(next) {
      shape = next;
      replan();
    },
    field() {
      if (!inFlat()) return solid.field();
      const half = 3.5 * plan.layout.pitch;
      return [plan.middle - half, 2, plan.middle + half, 2, plan.middle + half, shape.height - 3, plan.middle - half, shape.height - 3];
    },
    dispose() {
      gesture = null;
      analysis = null;
      flights.clear();
    },
  };
}

/** Five taps, on a column and at a height, that put three aces on their piles. */
const COVER_TAPS = [[2, 118], [1, 106], [3, 130], [2, 106], [2, 94]] as const;

const module: GameModule = {
  meta,
  create: createGame,
  scene: SceneRenderer,
  cover: {
    seed: 492,
    area: { x: 153, y: 0, size: 207 },
    play({ tap, wait }) {
      for (const [column, y] of COVER_TAPS) tap(columnX(column) + CARD.width / 2, y);
      wait(0.3);
    },
  },
};
export default module;
