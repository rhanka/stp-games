/** Where everything lies, in logical units, and what a position touches. The game, the drawing and the tests share it. */
import { type Card, cardOf, cardsAt, type Column, COLUMNS, type Source, type State, type Suit, SUITS, type Target, usefulTargets } from './rules';

/** At 360 x 640 the width is the limit: one unit is 336 / 360 CSS px, so 13 units are the smallest text. */
export const VIEW = { width: 360, height: 520 };
export const CARD = { width: 48, height: 66 };
export const LEFT = 3;
/** From one column to the next: 47.6 CSS px at 360 x 640. */
export const PITCH = 51;
export const TOP_Y = 5;
export const TABLEAU_Y = 82;
const TABLEAU_BOTTOM = 462;
const FAN = 25;

const DOWN_STEP = { most: 12, least: 6 };
const UP_STEP = 30;

/** Reach around a card or a pile, 22 CSS px at 360 x 640: a strip of a run then has a 44 px target. */
export const AIM = 24;

export const columnX = (index: number) => LEFT + index * PITCH;
export const STOCK = { x: columnX(0), y: TOP_Y };
export const WASTE = { x: columnX(1), y: TOP_Y };
export const foundationX = (suit: Suit) => columnX(3 + suit);

export type ButtonId = 'undo' | 'middle' | 'hint';
export const BUTTON = { width: 114, height: 48, y: 468 };
export const BUTTONS: readonly ButtonId[] = ['undo', 'middle', 'hint'];
export const buttonX = (id: ButtonId) => LEFT + BUTTONS.indexOf(id) * (BUTTON.width + 6);

/** Vertical steps of a column. The longest one, six hidden cards and a run of twelve, still shows 23 units per card. */
export function stepsOf({ down, up }: Column): { down: number; up: number } {
  const room = TABLEAU_BOTTOM - TABLEAU_Y - CARD.height;
  const gaps = Math.max(0, up.length - 1);
  let downStep = DOWN_STEP.most;
  if (down.length > 0) downStep = Math.max(DOWN_STEP.least, Math.min(downStep, (room - gaps * UP_STEP) / down.length));
  const upStep = gaps > 0 ? Math.min(UP_STEP, (room - down.length * downStep) / gaps) : UP_STEP;
  return { down: downStep, up: upStep };
}

/** Top edge of the face-up card `i` of a column; one past the last is the place of the next card. */
export function upY(column: Column, i: number): number {
  const steps = stepsOf(column);
  return TABLEAU_Y + column.down.length * steps.down + i * steps.up;
}

export interface Placement {
  card: Card;
  x: number;
  y: number;
  faceUp: boolean;
  /** The card lying exactly on this one: it is hidden while that card rests there. */
  under?: Card;
  /** The next card of the fan, which leaves only the left side of this one visible. */
  beside?: Card;
  /** The next card of the column, which leaves only the top strip of this one visible. */
  below?: Card;
}

/** Visible cards in drawing order. The stock is drawn apart. */
export function placementsOf(state: State): Placement[] {
  const result: Placement[] = [];
  const fan = state.waste.slice(-state.drawCount);
  if (state.waste.length > fan.length) {
    result.push({ card: state.waste[state.waste.length - fan.length - 1], ...WASTE, faceUp: true, under: fan[0] });
  }
  fan.forEach((card, i) => result.push({ card, x: WASTE.x + i * FAN, y: WASTE.y, faceUp: true, beside: fan[i + 1] }));
  for (const suit of SUITS) {
    const count = state.foundations[suit];
    for (let rank = Math.max(1, count - 3); rank <= count; rank++) {
      result.push({ card: cardOf(suit, rank), x: foundationX(suit), y: TOP_Y, faceUp: true, under: rank < count ? cardOf(suit, rank + 1) : undefined });
    }
  }
  state.columns.forEach((column, index) => {
    const x = columnX(index);
    const { down } = stepsOf(column);
    column.down.forEach((card, i) => result.push({ card, x, y: TABLEAU_Y + i * down, faceUp: false }));
    column.up.forEach((card, i) => result.push({ card, x, y: upY(column, i), faceUp: true, below: column.up[i + 1] }));
  });
  return result;
}

/** Top left corner of a card that joins a target. */
export function landingOf(state: State, target: Target, card: Card): { x: number; y: number } {
  if (target.pile === 'foundation') return { x: foundationX(Math.floor(card / 13) as Suit), y: TOP_Y };
  const column = state.columns[target.index];
  return { x: columnX(target.index), y: upY(column, column.up.length) };
}

interface Box { x: number; y: number; width: number; height: number }

/** 0 inside the box. */
function distance(box: Box, x: number, y: number): number {
  return Math.hypot(Math.max(box.x - x, 0, x - box.x - box.width), Math.max(box.y - y, 0, y - box.y - box.height));
}

const slot = (index: number, count = 1): Box => ({ x: columnX(index) - 1.5, y: 0, width: count * PITCH, height: TOP_Y + CARD.height + 5 });
const columnBox = (index: number): Box => ({ x: columnX(index) - 1.5, y: TABLEAU_Y - 6, width: PITCH, height: TABLEAU_BOTTOM - TABLEAU_Y + 6 });

/** The button under a position. The one in the middle is not always there. */
export function buttonAt(x: number, y: number, middle: boolean): ButtonId | null {
  return BUTTONS.find((id) => (id !== 'middle' || middle) && distance({ x: buttonX(id), ...BUTTON }, x, y) === 0) ?? null;
}

export const isStock = (x: number, y: number) => distance(slot(0), x, y) === 0;

/**
 * The cards that a press takes: the strip under the finger, else the nearest one within reach that has a legal place.
 * A strip without any legal place is still taken when no other is in reach, so that the game can say why.
 */
export function sourceAt(state: State, x: number, y: number): Source | null {
  if (distance(slot(1, 2), x, y) === 0) return state.waste.length > 0 ? { pile: 'waste' } : null;
  for (const suit of SUITS) {
    if (distance(slot(3 + suit), x, y) === 0) return state.foundations[suit] > 0 ? { pile: 'foundation', suit } : null;
  }
  for (let index = 0; index < COLUMNS; index++) {
    if (distance(columnBox(index), x, y) > 0) continue;
    const column = state.columns[index];
    const near = column.up
      .map((_, i) => {
        const top = upY(column, i);
        const height = i === column.up.length - 1 ? CARD.height : upY(column, i + 1) - top;
        const from: Source = { pile: 'column', index, count: column.up.length - i };
        return { from, away: distance({ x, y: top, width: 0, height }, x, y) };
      })
      .filter(({ away }) => away <= AIM)
      .sort((a, b) => a.away - b.away);
    return (near.find(({ from }) => usefulTargets(state, from).length > 0) ?? near[0])?.from ?? null;
  }
  return null;
}

/** The legal target nearest to the centre of the dragged card, or null when it is still at home or far from all of them. */
export function aimedTarget(from: Source, targets: readonly Target[], x: number, y: number): Target | null {
  const home = from.pile === 'column' ? columnBox(from.index) : from.pile === 'waste' ? slot(1, 2) : slot(3 + from.suit);
  if (distance(home, x, y) === 0) return null;
  let best: Target | null = null;
  let nearest = AIM + 1;
  for (const target of targets) {
    // Any foundation will do: the card finds its own.
    const away = distance(target.pile === 'foundation' ? slot(3, 4) : columnBox(target.index), x, y);
    if (away < nearest) {
      best = target;
      nearest = away;
    }
  }
  return best;
}

/** Top left corner of the first card of a source. */
export function positionOf(state: State, from: Source): { x: number; y: number } {
  const [card] = cardsAt(state, from);
  const { x, y } = placementsOf(state).find((placement) => placement.card === card)!;
  return { x, y };
}
