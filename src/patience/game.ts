/** Makes a game of a patience: its rules, its table and its words are enough. See docs/GAME_FACTORY.md. */
import { signal } from '@preact/signals';
import type {
  Action, Category, GameContext, GameCover, GameInstance, GameMeta, GameModule, InputEvent, Outcome, Renderer3D, TutorialStep,
} from '../core/contract';
import { randomInt, createRandom, shuffled } from '../core/random';
import type { Words } from '../core/words';
import { isSettled } from '../gl3d/board/camera';
import { SceneRenderer } from '../gl3d/renderer';
import { type Card, cardOf, PACK, rankOf, type Suit, SUITS, suitOf } from './cards';
import { capitalise, cardName } from './names';
import { cardsAt, isWhole, type Move, parseState, play, readMove, type Rules, type State, type Step, targetsOf, topOf, usefulTargets, writeMove, writeState } from './rules';
import { createSearch, type Search } from './search';
import { aimedAt, buttonAt, type ButtonId, BOTTOM, CARD, cardY, PITCH, type Place, planOf, SEEN, type Spot, spotAt, stepsIn, VIEW, WIDE } from './table';
import { texts } from './texts';
import { type Button, drawButtons, drawScene, type Flight, type Look, passing, type Placement, placementsOf, RING, type Scene } from './view';
import { createView3D, type Setting, type Skin, type View3D } from './view3d';

export interface PatienceWords {
  title: string;
  summary: string;
  learning: string;
  rules: Words[];
  start: string;
  won: string;
  wonIn(moves: number, row: number): string;
  /** A card, or a number of cards, that goes to an empty place, by the name of the place. */
  to: Readonly<Record<string, (what: string) => string>>;
  /** What is said otherwise with the look of `decor`, whose 3D table has not the same things on it. True in 2D too: the player can change the view at any moment. */
  readonly real?: { readonly won: string };
  /** What the cursor says of a place that waits, by its name. */
  readonly empty?: Readonly<Record<string, string>>;
  /** Two cards that leave together, or that cannot: for a game of pairs. */
  pair?(a: string, b: string): string;
  noPair?(a: Card, b: Card): string;
  /** What to do with the first card of a pair. */
  chosen?(card: Card): string;
  /** What to look for now, after what has just been said. `row`: cards played one after the other. */
  next?(state: State, level: number, row: number): string;
  /** Why a card has no place, when the game knows better than the family. */
  noPlace?(card: Card, state: State): string;
}

export interface Patience {
  readonly id: string;
  readonly words: PatienceWords;
  readonly rules: Rules;
  readonly places: readonly Place[];
  readonly look: Look;
  readonly setting: Setting;
  /** The name of its first look, for a game with `parts/lampe.ts`: linen cards under a lamp, for grown-ups. */
  readonly decor?: string;
  readonly categories: readonly Category[];
  /** Cards leave two by two: a tap takes the first one, another tap its partner. Otherwise a tap sends a card to its best place. */
  readonly pairs?: true;
  /** One card after another makes a row, that is heard as notes that go up. A card has one place only: one key is enough. */
  readonly rows?: true;
  /** Where a tap sends a card: the place that is worth the most, the first one when they are equal. */
  worth?(state: State, step: Step): number;
  /** The deals of each level, proved in the tests: the way from each number to the next, in base 36. */
  readonly deals: readonly string[];
  /** The rules look at the suits, or at their colours: then fewer changes of suit keep a deal as it is. */
  readonly suits: 'colours' | 'free';
  readonly tutorial: TutorialStep[];
  readonly cover: GameCover;
}

export const LEVELS: readonly string[] = ['facile', 'moyen', 'difficile'];

/** A shorter drag counts as a tap. */
const TAP_SLOP = 10;
/** Positions examined per step, so that a phone spends a few milliseconds at most. */
const SEARCH = 16;
/** Positions examined before anybody asks for a hint: a phone stays cool while the player thinks. */
const QUIET = 400;
const FLIGHT = 0.22;
const SHAKE = 0.35;
/** Seconds between two moves of the automatic finish. */
const PLACE_PAUSE = 0.12;
const CELEBRATION = 1.3;

export const seedsOf = (list: string): number[] => {
  let last = 0;
  return list.split(',').map((gap) => (last += parseInt(gap, 36)));
};
export const packOf = (seed: number): Card[] => shuffled(createRandom(seed), PACK);

function dealOf({ rules, deals, suits }: Pick<Patience, 'rules' | 'deals' | 'suits'>, random: () => number, level: number): State {
  const seeds = seedsOf(deals[level]);
  const cards = packOf(seeds[randomInt(random, seeds.length)]);
  // Other suits make another deal of it, with the same way to its end. Where colours count, both suits of a colour stay together.
  const [swap, black, red] = [0, 1, 2].map(() => randomInt(random, 2));
  const to = suits === 'free' ? shuffled(random, SUITS) : SUITS.map((suit) => ((((suit >> 1) ^ (suit % 2 ? red : black)) << 1) | ((suit % 2) ^ swap)) as Suit);
  return rules.deal(cards.map((card) => cardOf(to[suitOf(card)], rankOf(card))), level);
}

interface Gesture {
  startX: number;
  startY: number;
  x: number;
  y: number;
  dragging: boolean;
  button: ButtonId | null;
  spot: Spot | null;
  /** The cards that this press can move. */
  source: { from: number; count: number } | null;
  targets: number[];
  /** Position of the first card when the finger came down, in the 2D plan. */
  home: { x: number; y: number };
  aimed: number | null;
}

interface Cursor { pile: number; count: number; button: ButtonId | null }

type Seen = Map<Card, { x: number; y: number; faceUp: boolean }>;

/** With its state and its 3D view, for the tests. */
export type PatienceInstance = GameInstance & { readonly solid: View3D; readonly state: State };

export function createPatience(patience: Patience, ctx: GameContext): PatienceInstance {
  const { rules, places, words, look, pairs = false } = patience;
  let shape: Parameters<typeof planOf>[1] = { ...VIEW, wide: false };
  /** CSS pixels of a unit, told by the last frame. */
  let pixels = 1;
  let plan = planOf(places, shape);
  const stock = look.stock ?? -1;
  /** A round that was left: its deal, then its moves, and a point at the end that says that none is missing. A lesson has a position only. */
  const [prepared, played = ctx.did ? '.' : ''] = ctx.prepared?.split('|') ?? [''];
  const level = LEVELS.indexOf(ctx.options.niveau);
  const isSound = prepared !== '' && (ctx.did !== undefined || (isWhole(prepared, places.length) && (rules.begins?.(parseState(prepared)) ?? true)));
  let state = isSound ? parseState(prepared) : dealOf(patience, ctx.random, level);
  const history: { state: State; way: Search['answer'] }[] = [];
  const first = writeState(state);
  /** The moves of the round, one after the other: they give the position again, and all that can be taken back. */
  let moves = '';
  /** The rows of cards between two touches of the stock. */
  const row = () => {
    const rows = moves.split('s').map((part) => part.split(' ').filter(Boolean).length);
    return { now: rows.at(-1)!, best: Math.max(...rows) };
  };
  /** What to say of a round that was damaged. */
  let repaired = ctx.prepared && !isSound ? texts.damaged : '';
  if (isSound) {
    const list = played.replace(/\.$/, '').split(' ').filter(Boolean);
    // The last one of a text that was cut may be a part of another one.
    if (!played.endsWith('.')) {
      list.pop();
      repaired = texts.earlier;
    }
    for (const text of list) {
      const move = readMove(text);
      const next = move && (move === 'stock' || state.piles[move.from]) && play(rules, state, move);
      if (!next) {
        repaired = texts.earlier;
        break;
      }
      history.push({ state, way: undefined });
      state = next;
      moves += ` ${text}`;
    }
  }
  let placements: Placement[] = placementsOf(plan.places, state);
  const flights = new Map<Card, Flight>();
  const wonResult: Outcome | null = rules.isWon(state) ? { result: 'won', message: words.wonIn(history.length, row().best) } : null;
  let search: Search | null = wonResult ? null : createSearch(rules, state);
  /** The way to the end from here, as the search gives it: `null` when there is none, `undefined` when not known. */
  let way: Search['answer'];
  let finish: Step[] | null = rules.finish?.(state) ?? null;
  /** The automatic finish under way. */
  let running: Step[] | null = null;
  let pause = 0;

  let gesture: Gesture | null = null;
  const cursor: Cursor = { pile: Math.max(0, state.piles.findLastIndex((_, pile) => state.piles[pile].length > 0 && rules.takes(state, pile, 1))), count: 1, button: null };
  let keyboard = false;
  /** Cards taken with the keyboard or with a first tap, and the place under consideration. */
  let held: { from: number; count: number; targets: number[]; at: number } | null = null;
  let hint: Move | null = null;
  let hintWanted = false;
  let shake: { cards: readonly Card[]; time: number } | null = null;
  /** Cards refused at the last press: they stay framed until the next one, so the answer is still there to see once the shake is over. */
  let refused: readonly Card[] | null = null;
  let ending: { outcome: Outcome; delay: number } | null = null;
  /** Seconds since the end was won. */
  let won: number | null = wonResult ? 0 : null;

  let time = 0;
  /** Told by the last frame. */
  let reducedMotion = false;
  const solid = createView3D({
    id: patience.id, places, look, setting: patience.setting,
    scene: () => shownScene(),
    held: () => (gesture?.source && gesture.dragging ? { cards: cardsAt(state, gesture.source), finger: gesture } : null),
  }, ctx.skin as Skin | undefined);
  if (ctx.options.vue === '2d') solid.camera.show('2d', true);
  const inFlat = () => solid.camera.shown.peek() === '2d';
  /** The 3D view keeps the plan of the upright box, and turns a finger into a point of it. */
  const layout = () => (inFlat() ? plan.places : places);

  const status = signal(wonResult ? (ctx.skin && words.real ? words.real.won : words.won) : repaired || words.start);
  const score = signal<number | null>(rules.placed(state));
  const outcome = signal<Outcome | null>(wonResult);
  const saves = signal('');
  const keep = () => { saves.value = `${first}|${moves}.`; };
  // The next opening finds a sound text, and says nothing.
  if (repaired) keep();

  // The deal: the cards leave the pack one by one, row after row.
  if (!isSound) {
    const from = stock >= 0 ? places[stock] : { x: 156, y: 300 };
    placements.filter(({ pile }) => pile !== stock).sort((a, b) => a.y - b.y || a.x - b.x)
      .forEach(({ card }, order) => flights.set(card, { x: from.x, y: from.y, faceUp: false, time: -0.016 * order, duration: FLIGHT }));
  }

  // Words

  /** What a step does, without the final punctuation. */
  function describe({ from, count, to }: Step): string {
    const cards = cardsAt(state, { from, count });
    const what = cards.length === 1 ? capitalise(cardName(cards[0])) : texts.cards(cards.length);
    const last = topOf(state, to);
    const { name } = places[to];
    if (last === undefined || places[to].exit) return words.to[name](what);
    return pairs ? words.pair!(what, cardName(last)) : texts.onCard(what, cardName(last));
  }
  function describeCursor(): string {
    const { pile, count, button } = cursor;
    if (button) return texts.button(buttons().find(({ id }) => id === button)?.label ?? '');
    if (pile === stock) return texts.stock(state.piles[stock].length, state.again > 0 && state.piles[stock + 1].length > 0);
    const cards = cardsAt(state, { from: pile, count });
    const { name, home } = places[pile];
    if (cards.length !== 1) return cards.length ? texts.cards(cards.length) : words.empty?.[name] ?? words.to[name]('…');
    const card = capitalise(cardName(cards[0]));
    return home ? texts.home(card) : isCovered(pile) ? texts.under(card) : card;
  }

  // Animation

  /** Where every card is seen right now, dragged and flying ones included. */
  function seen(): Seen {
    const result: Seen = new Map();
    for (const placement of placements) {
      const flight = flights.get(placement.card);
      result.set(placement.card, flight ? passing(placement, flight) : placement);
    }
    const lifted = liftedCards();
    lifted?.cards.forEach((card, i) => result.set(card, { x: lifted.x, y: lifted.y + i * lifted.step, faceUp: true }));
    return result;
  }
  /** Sends every card from where it was seen to its place in the current state. */
  function fly(before: Seen): void {
    placements = placementsOf(plan.places, state);
    flights.clear();
    for (const { card, x, y, faceUp } of placements) {
      const from = before.get(card);
      if (from && (from.x !== x || from.y !== y || from.faceUp !== faceUp)) flights.set(card, { ...from, time: 0, duration: FLIGHT });
    }
  }

  // Moves

  /** Everything that depends on the position, after a move or an undo. */
  function settle(before: Seen, known: Search['answer']): void {
    fly(before);
    gesture = null;
    held = null;
    hint = null;
    hintWanted = false;
    shake = null;
    refused = null;
    score.value = rules.placed(state);
    finish = rules.finish?.(state) ?? null;
    way = known;
    search = known !== undefined || rules.isWon(state) ? null : createSearch(rules, state);
    cursor.count = 1;
    // Its card has left, and nothing waits there: it goes to the nearest place where it can be.
    const old = cursor.pile;
    const { x, y } = middleOf(old);
    const far = (stop: { x: number; y: number }) => Math.abs(stop.x - x) + Math.abs(stop.y - y);
    cursor.pile = stops().filter((stop) => !isCovered(stop.pile)).sort((a, b) => far(a) - far(b))[0]?.pile ?? old;
  }
  const sameMove = (a: Move, b: Move) => a === b || (a !== 'stock' && b !== 'stock' && a.from === b.from && a.to === b.to && a.count === b.count);

  function commit(move: Move): void {
    const next = play(rules, state, move);
    if (!next) return;
    const text = move !== 'stock' ? `${describe(move)}.` : null;
    const recycles = move === 'stock' && state.piles[stock].length === 0;
    const before = seen();
    const could = finish !== null;
    // Once there is no way left, no move brings one back.
    const known = way && (sameMove(way[0], move) ? way.slice(1) : undefined);
    history.push({ state, way });
    moves += ` ${writeMove(move)}`;
    state = next;
    keep();
    settle(before, known);
    // The automatic finish keeps one sentence, and one sound, instead of announcing every card.
    if (!running) {
      const { now } = row();
      const more = words.next?.(state, level, now);
      status.value = (text ?? (recycles ? texts.recycled : texts.drawn(cardName(topOf(state, stock + 1)!)))) + (more ? `${text ? '' : '.'} ${more}` : '');
      if (patience.rows && now) ctx.sound?.('low', 0, now - 1);
      else ctx.sound?.(finish && !could ? 'step' : pairs && move !== 'stock' ? 'pickup' : 'card');
    }
    ctx.did?.(move === 'stock' ? 'stock' : `to-${places[move.to].name}`);
    if (rules.isWon(state)) {
      running = null;
      status.value = ctx.skin && words.real ? words.real.won : words.won;
      ending = { outcome: { result: 'won', message: words.wonIn(history.length, row().best) }, delay: CELEBRATION };
    } else if (finish && !running) {
      status.value = texts.ready;
    }
  }

  function refuse(cards: readonly Card[], text: string): void {
    shake = { cards, time: 0 };
    refused = cards.length ? cards : null;
    ctx.sound?.('error');
    status.value = text;
  }
  /** These cards have nowhere to go. */
  function refuseMove(source: { from: number; count: number }): void {
    const cards = cardsAt(state, source);
    refuse(cards, words.noPlace?.(cards[0], state) ?? texts.noPlace(cardName(cards[0])));
  }
  function undo(): void {
    const previous = history.pop();
    if (!previous) {
      refuse([], texts.nothingToUndo);
      return;
    }
    const before = seen();
    state = previous.state;
    moves = moves.slice(0, moves.lastIndexOf(' '));
    keep();
    settle(before, previous.way);
    ctx.sound?.('card');
    status.value = texts.undone;
    ctx.did?.('undo');
  }
  function useStock(): void {
    if (play(rules, state, 'stock')) commit('stock');
    else refuse([], texts.noStock);
  }

  /** The hinted place when the hint is about these cards, else the one that is worth the most. */
  function preferred(from: number, count: number): number | null {
    if (hint && hint !== 'stock' && hint.from === from && hint.count === count) return hint.to;
    let best: number | null = null;
    let most = -Infinity;
    for (const to of usefulTargets(rules, state, from, count)) {
      const worth = patience.worth?.(state, { from, count, to }) ?? 0;
      if (worth > most) [best, most] = [to, worth];
    }
    return best;
  }
  const hold = (from: number, count: number) => {
    const targets = usefulTargets(rules, state, from, count);
    held = { from, count, targets, at: Math.max(0, targets.indexOf(preferred(from, count) ?? -1)) };
  };

  /** Cards leave by pairs: the first card waits for the second one. */
  function tapPair(pile: number): void {
    const card = topOf(state, pile);
    if (held) {
      const { from } = held;
      const first = topOf(state, from)!;
      if (from === pile) {
        held = null;
        status.value = words.start;
        return;
      }
      const step = { from, count: 1, to: pile };
      if (play(rules, state, step)) {
        commit(step);
        return;
      }
      if (card !== undefined && rules.takes(state, pile, 1)) {
        hold(pile, 1);
        refuse([first, card], words.noPair!(first, card));
        return;
      }
    }
    if (card === undefined) return;
    if (!rules.takes(state, pile, 1)) {
      refuse([card], texts.covered);
      return;
    }
    // A card that leaves alone needs no partner.
    const alone = usefulTargets(rules, state, pile, 1).find((to) => places[to].exit);
    if (alone !== undefined) {
      commit({ from: pile, count: 1, to: alone });
      return;
    }
    hold(pile, 1);
    // The partner that a hint has shown stays in sight.
    if (hint === 'stock' || hint?.from !== pile) hint = null;
    else cursor.pile = hint.to;
    ctx.sound?.('card');
    status.value = words.chosen!(card);
    ctx.did?.('chosen');
  }

  function showHint(): void {
    hintWanted = search?.over === false;
    if (hintWanted) {
      status.value = texts.searching;
      return;
    }
    held = null;
    hint = way?.[0] ?? null;
    if (!hint) {
      status.value = way === null ? texts.stuck : texts.noIdea;
      return;
    }
    cursor.button = null;
    if (hint === 'stock') {
      status.value = texts.ideaStock;
      cursor.pile = stock;
    } else {
      status.value = texts.idea(describe(hint));
      Object.assign(cursor, { pile: hint.from, count: hint.count });
    }
    ctx.did?.('hint');
  }

  const middle = (): 'finish' | 'stop' | null => (finish && !running ? 'finish' : way === null ? 'stop' : null);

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
      ending = { outcome: { result: 'finished', message: texts.stopped(rules.placed(state)) }, delay: 0 };
    }
  }
  function buttons(): Button[] {
    const button = (id: ButtonId, label: string, enabled = true): Button =>
      ({ id, label, enabled, strong: id === 'middle', pressed: gesture?.button === id && buttonAt(plan, gesture.x, gesture.y, true) === id });
    const kind = middle();
    const result = [button('undo', texts.buttons.undo, history.length > 0)];
    if (kind) result.push(button('middle', texts.buttons[kind]));
    if (!kind || !plan.swaps) result.push(button('hint', texts.buttons.hint));
    return result;
  }

  // Touch and mouse

  /** What is under a finger, in the view that is shown. */
  function spotOf(x: number, y: number): Spot | null {
    if (inFlat()) return spotAt(plan.places, state, x, y);
    const found = solid.touch(x, y);
    return 'pile' in found ? found : spotAt(places, state, found.x, found.y);
  }
  /** The cards that a press takes: from the one that is touched, or (unless `rules.exact`) from its neighbour when only that one has a place to go. */
  function sourceAt({ pile, index }: Spot): Gesture['source'] {
    const { length } = state.piles[pile];
    if (index < 0 || pile === stock) return null;
    const near = (rules.exact ? [index] : [index, index + 1, index - 1]).filter((i) => i >= 0 && i < length).map((i) => ({ from: pile, count: length - i }));
    const free = near.filter(({ count }) => count <= length - state.down[pile] && rules.takes(state, pile, count));
    return free.find(({ from, count }) => usefulTargets(rules, state, from, count).length > 0) ?? free[0] ?? null;
  }
  const homeOf = ({ from, count }: { from: number; count: number }) => {
    const pile = state.piles[from];
    return { x: layout()[from].x, y: cardY(places[from], pile, pile.length - count, inFlat() ? SEEN.flat : SEEN.solid) };
  };

  function movePointer(current: Gesture, x: number, y: number): void {
    current.x = x;
    current.y = y;
    const { source, home, startX, startY } = current;
    if (!source) return;
    if (Math.hypot(x - startX, y - startY) > TAP_SLOP) current.dragging = true;
    if (!current.dragging) return;
    const centre = inFlat() ? { x: home.x + x - startX + CARD.width / 2, y: home.y + y - startY + CARD.height / 2 } : solid.drop(home, current);
    current.aimed = aimedAt(layout(), source.from, current.targets, centre.x, centre.y);
  }
  function pointerDown(x: number, y: number): void {
    keyboard = false;
    refused = null;
    const button = buttonAt(plan, x, y, middle() !== null);
    const spot = button ? null : spotOf(x, y);
    const source = spot && sourceAt(spot);
    if (!pairs) held = null;
    gesture = {
      startX: x, startY: y, x, y, dragging: false, button, spot, source, targets: source ? targetsOf(rules, state, source.from, source.count) : [],
      home: source ? homeOf(source) : { x, y }, aimed: source && !pairs ? preferred(source.from, source.count) : null,
    };
  }
  /** Cards go back to their place when they are released elsewhere. */
  function putBack(): void {
    const before = seen();
    gesture = null;
    fly(before);
  }
  /** A change of view during a drag: each view has its own places, so the cards are back in theirs, and the finger holds nothing any more. */
  function letGo(): void {
    if (gesture) flights.clear();
    gesture = null;
  }
  function pointerUp(current: Gesture): void {
    const { source, spot, button, x, y, aimed, targets } = current;
    if (source && current.dragging) {
      if (aimed !== null) {
        commit({ ...source, to: aimed });
        return;
      }
      putBack();
      if (targets.length === 0) refuseMove(source);
      return;
    }
    gesture = null;
    if (button) {
      if (buttonAt(plan, x, y, middle() !== null) === button) pressButton(button);
    }
    // A swipe that starts on a card nothing can take has nowhere to go either: it answers like a tap on it.
    else if (spot && !pairs && !source && spot.pile !== stock && spot.index >= 0) tapSpot(spot, source);
    else if (Math.hypot(x - current.startX, y - current.startY) <= TAP_SLOP && spot) tapSpot(spot, source);
  }
  function tapSpot({ pile, index }: Spot, source: Gesture['source']): void {
    if (pile === stock) useStock();
    else if (pairs) tapPair(pile);
    else if (source) {
      const to = preferred(source.from, source.count);
      if (to === null) refuseMove(source);
      else commit({ ...source, to });
    } else if (index >= 0 && places[pile].home) status.value = texts.home(capitalise(cardName(topOf(state, pile)!)));
    else if (index >= 0) refuse([state.piles[pile][index]], texts.covered);
  }

  // Keyboard

  /** An arrow goes where the player sees it go, however the table is turned. */
  function seenAs(direction: Action): Action {
    const { columns, rows } = solid.step(direction === 'left' ? -1 : direction === 'right' ? 1 : 0, direction === 'up' ? -1 : direction === 'down' ? 1 : 0);
    return columns ? (columns < 0 ? 'left' : 'right') : rows < 0 ? 'up' : 'down';
  }
  /** The middle of the last card of a pile, or of its place. */
  function middleOf(pile: number): { pile: number; x: number; y: number } {
    const { length } = state.piles[pile];
    return { pile, x: places[pile].x + CARD.width / 2, y: cardY(places[pile], state.piles[pile], length - 1) + CARD.height / 2 };
  }
  /** A card that another one covers: it is seen and heard, and cannot be taken. */
  const isCovered = (pile: number) => state.piles[pile].length > 0 && pile !== stock && !rules.takes(state, pile, 1);
  /** Where the cursor can be: the cards, the stock, and the places that wait. */
  const stops = () => places.flatMap((place, pile) => (pile !== stock && (place.exit || (place.bare && state.piles[pile].length === 0)) ? [] : [middleOf(pile)]));
  function moveCursor(arrow: Action): void {
    const { button } = cursor;
    if (button) {
      if (arrow === 'left' || arrow === 'right') {
        const shown = buttons().map(({ id }) => id);
        cursor.button = shown[(shown.indexOf(button) + (arrow === 'left' ? -1 : 1) + shown.length) % shown.length];
        return;
      }
      const x = button === 'undo' ? 0 : VIEW.width;
      const over = stops().sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x) || (arrow === 'up' ? b.y - a.y : a.y - b.y))[0];
      Object.assign(cursor, { button: null, pile: over.pile, count: 1 });
      return;
    }
    const direction = inFlat() ? arrow : seenAs(arrow);
    const [dx, dy] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[direction as 'left'];
    const { pile, count } = cursor;
    if (places[pile].column && dy !== 0) {
      const wanted = count - dy;
      if (wanted >= 1 && wanted <= state.piles[pile].length && rules.takes(state, pile, wanted)) {
        cursor.count = wanted;
        return;
      }
    }
    const all = stops();
    const here = middleOf(pile);
    let best: number | null = null;
    let nearest = Infinity;
    for (const { pile: other, x, y } of all) {
      const along = (x - here.x) * dx + (y - here.y) * dy;
      const across = Math.abs((x - here.x) * dy) + Math.abs((y - here.y) * dx);
      if (other === pile || along < 12) continue;
      // The columns are neighbours, however long they are.
      const score = along + across * (dx !== 0 && places[pile].column && places[other].column ? 0 : 2);
      if (score < nearest) [best, nearest] = [other, score];
    }
    if (best !== null) Object.assign(cursor, { pile: best, count: 1 });
    else if (direction === 'down') cursor.button = here.x < VIEW.width / 2 ? 'undo' : middle() && plan.swaps ? 'middle' : 'hint';
  }

  /** Where the cards in hand would go. */
  const sayHeld = () => { status.value = texts.idea(describe({ ...held!, to: held!.targets[held!.at] })); };
  function pressKey(action: Action): void {
    keyboard = true;
    refused = null;
    if (held && !pairs) {
      const { from, count, targets } = held;
      if (action === 'secondary') {
        held = null;
        status.value = describeCursor();
      } else if (action === 'primary') {
        commit({ from, count, to: targets[held.at] });
      } else {
        held.at = (held.at + (action === 'left' || action === 'up' ? -1 : 1) + targets.length) % targets.length;
        sayHeld();
      }
      return;
    }
    if (action === 'secondary') {
      if (held) held = null;
      else undo();
      return;
    }
    if (action !== 'primary') {
      hint = null;
      moveCursor(action);
      status.value = describeCursor();
      return;
    }
    const { button, pile, count } = cursor;
    if (button) pressButton(button);
    else if (pile === stock) useStock();
    else if (pairs) tapPair(pile);
    else if (state.piles[pile].length === 0 || places[pile].home) status.value = describeCursor();
    else {
      const to = preferred(pile, count);
      if (to === null) refuseMove({ from: pile, count });
      else if (patience.rows) commit({ from: pile, count, to });
      else {
        hold(pile, count);
        sayHeld();
      }
    }
  }

  /** A drag from here turns the table: nothing there answers a finger. */
  const isFree = (x: number, y: number) => !buttonAt(plan, x, y, middle() !== null) && spotOf(x, y) === null;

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
    time += dt;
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
      if (rules.isWon(state)) won = (won ?? 0) + dt;
      ending.delay -= dt;
      // In 2D nobody sees the camera: it keeps nobody waiting.
      if (ending.delay <= 0 && (reducedMotion || !solid.busy) && isSettled(solid.camera, inFlat() ? Infinity : -ending.delay)) outcome.value = ending.outcome;
      return;
    }
    if (running) {
      pause -= dt;
      if (pause > 0) return;
      pause = PLACE_PAUSE;
      commit(running.shift()!);
      return;
    }
    // Not while cards fly: somebody who plays fast needs no search between two moves.
    if (search && !search.over && (hintWanted || (!flights.size && search.seen < QUIET))) {
      search.step(SEARCH);
      if (search.over) learn(search);
    }
  }
  /** The search is over. */
  function learn({ answer }: Search): void {
    // A position of the tutorial is only a part of a round: it has no end to look for.
    way = answer === null && ctx.did ? undefined : answer;
    if (hintWanted) showHint();
    else if (way === null && !finish && !gesture && !held && status.value !== texts.earlier) status.value = texts.stuck;
  }

  // Drawing

  function liftedCards(): Scene['lifted'] {
    if (!gesture?.source || !gesture.dragging) return null;
    const { source, home, x, y, startX, startY } = gesture;
    return { cards: cardsAt(state, source), x: home.x + x - startX, y: home.y + y - startY, step: Math.max(SEEN.flat, stepsIn(places[source.from], state.piles[source.from]).at(-source.count)!) };
  }
  function sceneCursor(): Scene['cursor'] {
    if (!keyboard || ending || running) return null;
    const { pile, count, button } = cursor;
    if (button) return { cards: [], pile: null, button };
    return pile === stock || state.piles[pile].length === 0 ? { cards: [], pile, button: null } : { cards: cardsAt(state, { from: pile, count }), pile: null, button: null };
  }
  function shownScene(): Scene {
    let picked: readonly Card[] = [];
    let targets: readonly number[] = [];
    let aimed: number | null = null;
    if (hint && hint !== 'stock' && !gesture) {
      picked = cardsAt(state, hint);
      targets = [aimed = hint.to].filter((to) => !places[to].bare || state.piles[to].length > 0);
    }
    if (held) {
      picked = cardsAt(state, held);
      // In a game of pairs, finding the partner is the game: only the empty places are shown.
      targets = pairs ? held.targets.filter((to) => state.piles[to].length === 0 && !places[to].bare) : held.targets;
      aimed = pairs ? null : held.targets[held.at];
      if (pairs && hint && hint !== 'stock') targets = [aimed = hint.to];
    }
    if (gesture?.source && (!pairs || gesture.dragging)) {
      picked = cardsAt(state, gesture.source);
      targets = pairs ? gesture.targets.filter((to) => to === gesture!.aimed) : gesture.targets;
      aimed = gesture.aimed;
    }
    if (picked.length === 0 && refused) picked = refused;
    return {
      state, placements, flights, lifted: liftedCards(), picked, targets, aimed,
      stockAimed: (gesture?.spot?.pile === stock && stock >= 0) || hint === 'stock', cursor: sceneCursor(), shake, buttons: buttons(), won, time, row: row(), level,
    };
  }

  /** The places of the moment, for another shape or another size of the screen. */
  function replan(): void {
    const { middle, stretch } = plan;
    plan = planOf(places, shape, pixels);
    letGo();
    for (const flight of flights.values()) flight.x = plan.middle + ((flight.x + CARD.width / 2 - middle) / stretch) * plan.stretch - CARD.width / 2;
    placements = placementsOf(plan.places, state);
    solid.fit(shape, plan, pixels);
  }
  function render(r: Parameters<GameInstance['render']>[0]): void {
    reducedMotion = r.reducedMotion;
    if (r.pixels && r.pixels !== pixels) {
      pixels = r.pixels;
      replan();
    }
    const { ink } = solid.camera;
    const scene = shownScene();
    solid.drawOver(r);
    // While the view changes, the 2D cards appear over the scene.
    if (ink > 0) {
      r.opacity(ink);
      drawScene(r, plan, look, scene);
      r.opacity(1);
    }
    if (ink < 1) drawButtons(r, plan, scene);
  }

  return {
    status, score, outcome, saves, solid, input, update, render,
    get state() { return state; },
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
    render3d(r3: Renderer3D) {
      reducedMotion = r3.reducedMotion;
      solid.draw(r3);
    },
    /** A step of the tutorial names a place of the upright plan. */
    target3d(target) {
      const pile = places.findLastIndex(({ x, y }) => x === target.x && y === target.y);
      if (pile < 0) return null;
      if (!inFlat()) {
        const spot = target.height < CARD.height ? spotAt(places, state, target.x + target.width / 2, target.y + target.height / 2) : null;
        return solid.frame(pile, spot?.pile === pile && spot.index >= 0 ? spot.index : undefined);
      }
      if (target.height < CARD.height) {
        return { x: plan.places[pile].x - RING, y: target.y - RING, width: target.width + 2 * RING, height: target.height + 2 * RING };
      }
      return {
        x: plan.places[pile].x - RING, y: cardY(places[pile], state.piles[pile], state.piles[pile].length - 1) - RING,
        width: CARD.width + 2 * RING, height: CARD.height + 2 * RING,
      };
    },
    fit(next) {
      shape = next;
      replan();
    },
    field() {
      if (!inFlat()) return solid.field();
      const half = (3.5 * PITCH) * plan.stretch;
      return [plan.middle - half, 2, plan.middle + half, 2, plan.middle + half, BOTTOM + 2, plan.middle - half, BOTTOM + 2];
    },
    dispose() {
      gesture = null;
      search = null;
      flights.clear();
    },
  };
}

export function patienceGame(patience: Patience): GameModule {
  const { id, places, words, tutorial, cover, categories, decor } = patience;
  // The lowest card of the lessons, and one more on it.
  const lesson = Math.max(...tutorial.map(({ start }) => Math.max(...placementsOf(places, parseState(start!.prepared!)).map(({ y }) => y)))) + CARD.height + 34;
  const meta: GameMeta = {
    id, title: words.title, summary: words.summary, learning: words.learning, rules: [...words.rules, ...texts.rules], players: 1, hands: 'one',
    categories, energy: 'calm', view: VIEW, wide: { ...WIDE, lesson }, around: true, educational: false,
    ...(decor && { skins: { option: 'decor', only: ['lampe'] } }),
    options: [
      { id: 'niveau', label: texts.level.label, choices: texts.level.names.map((label, i) => ({ value: LEVELS[i], label })), default: LEVELS[0] },
      ...(decor ? [{ id: 'decor', label: texts.set, choices: [{ value: 'classique', label: decor }, { value: 'lampe', label: texts.lamp, ages: ['15'] as const }], default: 'classique' }] : []),
      { id: 'vue', label: texts.view, choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' },
    ],
    tutorial,
  };
  return { meta, create: (ctx) => createPatience(patience, ctx), scene: SceneRenderer, cover };
}
