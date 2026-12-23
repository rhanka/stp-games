import { signal } from '@preact/signals';
import type { Action, GameContext, GameInstance, GameMeta, GameModule, InputEvent, Outcome } from '../../core/contract';
import { type Analysis, createAnalysis, placedBefore } from './analysis';
import { createDeal } from './deals';
import {
  aimedTarget, buttonAt, type ButtonId, CARD, columnX, foundationX, isStock, type Placement, placementsOf, positionOf, sourceAt, STOCK, stepsOf,
  TABLEAU_Y, TOP_Y, VIEW, WASTE,
} from './layout';
import { capitalise, cardName, SUIT_NAMES } from './names';
import {
  bestTarget, type Card, cardsAt, COLUMNS, finishMoves, hiddenCount, isWon, type Move, placedCount, play, type Source, type State, stockMove, type Suit,
  type Target, targetsOf, usefulTargets,
} from './rules';
import { type Button, drawScene, type Flight, type Scene } from './view';

const meta: GameMeta = {
  id: 'solitaire',
  title: 'Solitaire',
  summary: 'Range les cinquante-deux cartes par famille, de l’as au roi, à ton rythme.',
  learning: 'Ordonner les nombres, repérer les familles, anticiper plusieurs coups et revenir sur un choix.',
  rules: [
    'Range chaque famille sur sa pile, de l’as (A) au roi (R). V est le valet et D la dame.',
    'Dans les colonnes, pose les cartes en descendant : une rouge sur une noire, une noire sur une rouge.',
    'Seul un roi, avec sa suite, peut aller sur une colonne vide.',
    'Touche une carte pour l’envoyer à sa meilleure place, ou fais-la glisser où tu veux.',
    'Touche la pioche pour retourner des cartes. Quand elle est vide, touche-la pour la refaire.',
    'Annuler revient en arrière autant de fois que tu veux, et Indice propose un coup.',
    ['', 'Au clavier : flèches et Entrée pour prendre une carte, choisir sa place et la poser ; X pour annuler.'],
  ],
  players: 1,
  hands: 'one',
  categories: ['cartes', 'reflexion'],
  // Nothing moves by itself: there is all the time needed.
  energy: 'calm',
  view: VIEW,
  // A pastime: there is some planning, but the deal decides much of the round.
  educational: false,
  options: [
    {
      id: 'tirage',
      label: 'Pioche',
      choices: [{ value: 'une', label: 'Une carte' }, { value: 'trois', label: 'Trois cartes' }],
      default: 'une',
    },
    {
      id: 'donne',
      label: 'Donne',
      choices: [{ value: 'hasard', label: 'Au hasard' }, { value: 'gagnable', label: 'Toujours gagnable' }],
      default: 'hasard',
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
  /** Position of the taken card when the finger came down. */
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

// Every status fits on one line at 360 px: 38 characters at most.
const STUCK = 'Plus de coup utile. Annule ou arrête.';
const READY = 'Tout est visible : touche « Ranger ».';

const sameSource = (a: Source, b: Source) => JSON.stringify(a) === JSON.stringify(b);
const sameTarget = (a: Target, b: Target) => JSON.stringify(a) === JSON.stringify(b);

function create(ctx: GameContext): GameInstance {
  let state = createDeal(ctx.random, ctx.options.donne === 'gagnable' ? 'gagnable' : 'hasard', ctx.options.tirage === 'trois' ? 3 : 1);
  const history: State[] = [];
  let placements: Placement[] = placementsOf(state);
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

  const status = signal('Touche une carte ou la pioche.');
  const score = signal<number | null>(0);
  const outcome = signal<Outcome | null>(null);

  // The deal: cards leave the stock one by one, row after row.
  {
    let order = 0;
    const cards = state.columns.map(({ down, up }) => [...down, ...up]);
    for (let row = 0; row < COLUMNS; row++) {
      for (let index = row; index < COLUMNS; index++) {
        flights.set(cards[index][row], { ...STOCK, faceUp: false, time: -0.022 * order++, duration: FLIGHT });
      }
    }
  }

  // Words

  /** What a move does, without the final punctuation. */
  function describe(from: Source, to: Target): string {
    const cards = cardsAt(state, from);
    const what = cards.length === 1 ? capitalise(cardName(cards[0])) : `${cards.length} cartes`;
    if (to.pile === 'foundation') return `${what} vers sa famille`;
    const last = state.columns[to.index].up.at(-1);
    return last === undefined ? `${what} sur la colonne vide` : `${what} sur ${cardName(last)}`;
  }

  function describeCursor(): string {
    const { row, index } = cursor;
    if (row === 2) return `Bouton ${buttons().find(({ id }) => id === BUTTON_IDS[index])?.label ?? ''}`;
    if (row === 1) {
      const source = cursorSource();
      const cards = source ? cardsAt(state, source) : [];
      if (cards.length === 0) return `Colonne ${index + 1} : vide`;
      const count = cards.length > 1 ? `, ${cards.length} cartes` : '';
      return `Colonne ${index + 1}${count} : ${cardName(cards[0])}`;
    }
    if (index === 0) return state.stock.length > 0 ? `Pioche : ${state.stock.length} carte${state.stock.length > 1 ? 's' : ''}` : 'Pioche vide';
    if (index === 1) return state.waste.length > 0 ? `Carte retournée : ${cardName(state.waste.at(-1)!)}` : 'Aucune carte retournée';
    const count = state.foundations[index - 2];
    return `Famille de ${SUIT_NAMES[(index - 2) as Suit]} : ${count} carte${count > 1 ? 's' : ''}`;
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
    placements = placementsOf(state);
    flights.clear();
    const drawn = state.waste.slice(-state.drawCount);
    for (const { card, x, y, faceUp } of placements) {
      let from = before.get(card);
      // A card that was not visible comes out of the pile that held it.
      if (!from && previous.stock.includes(card)) from = { ...STOCK, faceUp: false };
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
    const text = move.type === 'move' ? `${describe(move.from, move.to)}.` : move.type === 'recycle' ? 'La pioche est refaite.' : null;
    const before = seen();
    const previous = state;
    const couldFinish = finish !== null;
    history.push(previous);
    state = next;
    settle(previous, before);
    // The automatic finish keeps one sentence, and one sound, instead of announcing every card.
    if (!running) {
      status.value = text ?? `Pioche : ${cardName(state.waste.at(-1)!)}`;
      ctx.sound?.(finish && !couldFinish ? 'step' : move.type === 'move' && move.to.pile === 'foundation' ? 'pickup' : 'card');
    }
    if (isWon(state)) {
      running = null;
      status.value = 'Toutes les familles sont rangées !';
      ending = {
        outcome: { result: 'won', message: `Bravo, les quatre familles sont rangées en ${history.length} coups.` },
        delay: CELEBRATION,
      };
    } else if (finish && !running) {
      status.value = READY;
    }
  }

  function undo(): void {
    const previous = history.pop();
    if (!previous) {
      ctx.sound?.('error');
      status.value = 'Rien à annuler.';
      return;
    }
    const before = seen();
    const undone = state;
    state = previous;
    settle(undone, before);
    ctx.sound?.('card');
    status.value = 'Coup annulé.';
  }

  function refuse(cards: readonly Card[]): void {
    shake = { cards, time: 0 };
    ctx.sound?.('error');
    status.value = `Pas de place pour : ${cardName(cards[0])}`;
  }

  function useStock(): void {
    const move = stockMove(state);
    if (move) {
      commit(move);
      return;
    }
    ctx.sound?.('error');
    status.value = 'La pioche est vide.';
  }

  /** The hinted place when the hint is about these cards, else the best one. */
  function preferred(source: Source): Target | null {
    if (hint?.type === 'move' && sameSource(hint.from, source)) return hint.to;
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
      status.value = 'Je cherche une idée…';
      return;
    }
    hintWanted = false;
    if (advice.kind === 'stuck') {
      status.value = STUCK;
      return;
    }
    // The search gave up: any draw is still a fair suggestion.
    hint = advice.kind === 'move' ? advice.move : stockMove(state);
    if (!hint) {
      status.value = 'Pas d’idée ici : essaie « Annuler ».';
      return;
    }
    if (hint.type !== 'move') {
      status.value = 'Idée : touche la pioche.';
      Object.assign(cursor, { row: 0, index: 0, depth: 1 });
      return;
    }
    const { from, to } = hint;
    status.value = `${describe(from, to)} ?`;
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
      status.value = 'Les cartes se rangent toutes seules.';
    } else if (middle() === 'stop') {
      const placed = placedCount(state);
      ending = {
        outcome: {
          result: 'finished',
          message: `Cette donne était coincée, cela arrive souvent. Cartes rangées : ${placed}.`,
        },
        delay: 0,
      };
      status.value = 'Merci pour cette partie !';
    }
  }

  function buttons(): Button[] {
    const pressed = (id: ButtonId) => gesture?.button === id && buttonAt(gesture.x, gesture.y, true) === id;
    const kind = middle();
    const result: Button[] = [{ id: 'undo', label: 'Annuler', icon: 'undo', enabled: history.length > 0, strong: false, pressed: pressed('undo') }];
    if (kind) result.push({ id: 'middle', label: kind === 'finish' ? 'Ranger' : 'Arrêter', icon: kind, enabled: true, strong: true, pressed: pressed('middle') });
    result.push({ id: 'hint', label: 'Indice', icon: 'hint', enabled: true, strong: false, pressed: pressed('hint') });
    return result;
  }

  // Touch and mouse

  /** Centre of the first dragged card, which picks the target. */
  const dragCentre = ({ home, x, y, startX, startY }: Gesture) =>
    ({ x: home.x + x - startX + CARD.width / 2, y: home.y + y - startY + CARD.height / 2 });

  function movePointer(current: Gesture, x: number, y: number): void {
    current.x = x;
    current.y = y;
    if (!current.source) return;
    if (Math.hypot(x - current.startX, y - current.startY) > TAP_SLOP) current.dragging = true;
    if (!current.dragging) return;
    const centre = dragCentre(current);
    current.aimed = aimedTarget(current.source, current.targets, centre.x, centre.y);
  }

  function pointerDown(x: number, y: number): void {
    keyboard = false;
    held = null;
    const source = sourceAt(state, x, y);
    const targets = source ? targetsOf(state, source) : [];
    gesture = {
      startX: x, startY: y, x, y, dragging: false, stock: isStock(x, y), button: buttonAt(x, y, middle() !== null), source, targets,
      home: source ? positionOf(state, source) : { x, y }, aimed: null,
    };
    if (source) gesture.aimed = preferred(source);
  }

  /** Cards go back to their place when they are released elsewhere. */
  function putBack(): void {
    const before = seen();
    gesture = null;
    fly(before, state);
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
        status.value = `Pas de place pour : ${cardName(cardsAt(state, source)[0])}`;
      }
      return;
    }
    gesture = null;
    if (source) sendToBest(source);
    else if (current.stock) {
      if (isStock(x, y)) useStock();
    } else if (button && buttonAt(x, y, middle() !== null) === button) pressButton(button);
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

  function moveCursor(direction: Action): void {
    const { row, index } = cursor;
    if (direction === 'left' || direction === 'right') {
      const step = direction === 'left' ? -1 : 1;
      const size = [6, COLUMNS, BUTTON_IDS.length][row];
      cursor.index = (index + step + size) % size;
      if (row === 2 && cursor.index === 1 && !middle()) cursor.index += step;
      cursor.depth = 1;
      return;
    }
    const up = direction === 'up';
    if (row === 1) {
      const height = state.columns[index].up.length;
      if (up ? cursor.depth < height : cursor.depth > 1) cursor.depth += up ? 1 : -1;
      else if (up) Object.assign(cursor, { row: 0, index: index === 0 ? 0 : Math.max(1, index - 1), depth: 1 });
      else Object.assign(cursor, { row: 2, index: index < 3 ? 0 : index > 3 || !middle() ? 2 : 1, depth: 1 });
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
        status.value = `${describe(source, targets[held.at])} ?`;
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
      pressButton(BUTTON_IDS[cursor.index]);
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
    held = { source, targets, at: targets.findIndex((target) => sameTarget(target, best)) };
    status.value = `${describe(source, best)} ?`;
  }

  function input(event: InputEvent): void {
    // A swipe repeats a drag that the pointer events already played.
    if (outcome.value || event.type === 'swipe') return;
    const starts = event.phase === 'down';
    if (ending) return;
    if (running) {
      // Any press stops the automatic finish; the button offers it again.
      if (starts) {
        running = null;
        status.value = READY;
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
    for (const [card, flight] of flights) {
      flight.time += dt;
      if (flight.time >= flight.duration) flights.delete(card);
    }
    if (shake) {
      shake.time += dt / SHAKE;
      if (shake.time >= 1) shake = null;
    }
    if (ending) {
      if (flights.size > 0) return;
      if (isWon(state)) won = (won ?? 0) + dt;
      ending.delay -= dt;
      if (ending.delay <= 0) outcome.value = ending.outcome;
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
    else if (stuck && !finish && !gesture && !held) status.value = STUCK;
  }

  // Drawing

  function liftedRun(): Scene['lifted'] {
    if (!gesture?.source || !gesture.dragging) return null;
    const { source, home, x, y, startX, startY } = gesture;
    const step = source.pile === 'column' ? stepsOf(state.columns[source.index]).up : 0;
    return { cards: cardsAt(state, source), x: home.x + x - startX, y: home.y + y - startY, step };
  }

  function sceneCursor(): Scene['cursor'] {
    if (!keyboard || ending || running) return null;
    const { row, index } = cursor;
    if (row === 2) return { cards: [], place: null, button: BUTTON_IDS[index] };
    const source = cursorSource();
    if (source) return { cards: cardsAt(state, source), place: null, button: null };
    const place = row === 1 ? { x: columnX(index), y: TABLEAU_Y } : index === 0 ? STOCK : index === 1 ? WASTE : { x: foundationX((index - 2) as Suit), y: TOP_Y };
    return { cards: [], place, button: null };
  }

  function render(r: Parameters<GameInstance['render']>[0]): void {
    const choice = gesture?.source
      ? { source: gesture.source, targets: gesture.targets, aimed: gesture.aimed }
      : held
        ? { source: held.source, targets: held.targets, aimed: held.targets[held.at] }
        : hint?.type === 'move'
          ? { source: hint.from, targets: [hint.to], aimed: hint.to }
          : null;
    drawScene(r, {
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
    });
  }

  return {
    status,
    score,
    outcome,
    input,
    update,
    render,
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
  create,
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
