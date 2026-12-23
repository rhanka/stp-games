/**
 * Where everything lies, in logical units, and what a position touches. The game, the drawing and the tests share it. The table of the 3D view is
 * longer: it has the same places, with its own numbers.
 */
import { type Card, cardOf, cardsAt, type Column, COLUMNS, type Source, type State, type Suit, SUITS, type Target, usefulTargets } from './rules';

/** No higher than what leaves its line to the message, over the buttons of the view, at 360 x 640. There the width is the limit: one unit is 336 / 360 CSS px, so 13 units are the smallest text. */
export const VIEW = { width: 360, height: 486 };
export const CARD = { width: 48, height: 66 };
export const TOP_Y = 5;
export const TABLEAU_Y = 78;
/** What differs from one view to the other. */
export interface Spacing {
  /** Left edge of the first column, and from one column to the next. */
  readonly left: number;
  readonly pitch: number;
  /** Top edge of the columns. */
  readonly tableau: number;
  /** No column goes further down. */
  readonly bottom: number;
  /** Of a card face up, and of a hidden one: what is seen of it when another one covers it. */
  readonly open: number;
  readonly hidden: { readonly most: number; readonly least: number };
  /** The same for the cards that are drawn by three. */
  readonly beside: number;
}
/** From one column to the next: 47.6 CSS px at 360 x 640. */
export const FLAT: Spacing = { left: 3, pitch: 51, tableau: TABLEAU_Y, bottom: 431, open: 30, hidden: { most: 12, least: 5.6 }, beside: 25 };
/** 48 units are one metre. The lip of the shelf hides what is just before it. */
export const SOLID: Spacing = { left: -6, pitch: 54, tableau: 87, bottom: 500, open: 38, hidden: { most: 17, least: 9.6 }, beside: 24.4 };

/** Reach around a card or a pile, 22 CSS px at 360 x 640: a strip of a run then has a 44 px target. */
export const AIM = 24;

export type ButtonId = 'undo' | 'middle' | 'hint';
export const BUTTON = { width: 114, height: 48, y: 435 };
export const BUTTONS: readonly ButtonId[] = ['undo', 'middle', 'hint'];
export const buttonX = (id: ButtonId) => FLAT.left + BUTTONS.indexOf(id) * (BUTTON.width + 6);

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

interface Box { x: number; y: number; width: number; height: number }

/** 0 inside the box. */
function distance(box: Box, x: number, y: number): number {
  return Math.hypot(Math.max(box.x - x, 0, x - box.x - box.width), Math.max(box.y - y, 0, y - box.y - box.height));
}

/** The button under a position. The one in the middle is not always there. */
export function buttonAt(x: number, y: number, middle: boolean): ButtonId | null {
  return BUTTONS.find((id) => (id !== 'middle' || middle) && distance({ x: buttonX(id), ...BUTTON }, x, y) === 0) ?? null;
}

export function createLayout({ left, pitch, tableau, bottom, open, hidden, beside }: Spacing) {
  const columnX = (index: number) => left + index * pitch;
  const STOCK = { x: columnX(0), y: TOP_Y };
  const WASTE = { x: columnX(1), y: TOP_Y };
  const foundationX = (suit: Suit) => columnX(3 + suit);

  /** Vertical steps of a column. The longest one, six hidden cards and a run of twelve, still shows 23 units per card. */
  function stepsOf({ down, up }: Column): { down: number; up: number } {
    const room = bottom - tableau - CARD.height;
    const gaps = Math.max(0, up.length - 1);
    let downStep = hidden.most;
    if (down.length > 0) downStep = Math.max(hidden.least, Math.min(downStep, (room - gaps * open) / down.length));
    const upStep = gaps > 0 ? Math.min(open, (room - down.length * downStep) / gaps) : open;
    return { down: downStep, up: upStep };
  }

  /** Top edge of the face-up card `i` of a column; one past the last is the place of the next card. */
  function upY(column: Column, i: number): number {
    const steps = stepsOf(column);
    return tableau + column.down.length * steps.down + i * steps.up;
  }

  /** Visible cards in drawing order. The stock is drawn apart. */
  function placementsOf(state: State): Placement[] {
    const result: Placement[] = [];
    const fan = state.waste.slice(-state.drawCount);
    if (state.waste.length > fan.length) {
      result.push({ card: state.waste[state.waste.length - fan.length - 1], ...WASTE, faceUp: true, under: fan[0] });
    }
    fan.forEach((card, i) => result.push({ card, x: WASTE.x + i * beside, y: WASTE.y, faceUp: true, beside: fan[i + 1] }));
    for (const suit of SUITS) {
      const count = state.foundations[suit];
      for (let rank = Math.max(1, count - 3); rank <= count; rank++) {
        result.push({ card: cardOf(suit, rank), x: foundationX(suit), y: TOP_Y, faceUp: true, under: rank < count ? cardOf(suit, rank + 1) : undefined });
      }
    }
    state.columns.forEach((column, index) => {
      const x = columnX(index);
      const { down } = stepsOf(column);
      column.down.forEach((card, i) => result.push({ card, x, y: tableau + i * down, faceUp: false }));
      column.up.forEach((card, i) => result.push({ card, x, y: upY(column, i), faceUp: true, below: column.up[i + 1] }));
    });
    return result;
  }

  /** Top left corner of a card that joins a target. */
  function landingOf(state: State, target: Target, card: Card): { x: number; y: number } {
    if (target.pile === 'foundation') return { x: foundationX(Math.floor(card / 13) as Suit), y: TOP_Y };
    const column = state.columns[target.index];
    return { x: columnX(target.index), y: upY(column, column.up.length) };
  }

  const slot = (index: number, count = 1): Box => ({ x: columnX(index) - 1.5, y: 0, width: count * pitch, height: TOP_Y + CARD.height + 1 });
  const columnBox = (index: number): Box => ({ x: columnX(index) - 1.5, y: tableau - 6, width: pitch, height: bottom - tableau + 6 });

  const isStock = (x: number, y: number) => distance(slot(0), x, y) === 0;

  /**
   * The cards that a press takes: the strip under the finger, else the nearest one within reach that has a legal place.
   * A strip without any legal place is still taken when no other is in reach, so that the game can say why.
   */
  function sourceAt(state: State, x: number, y: number): Source | null {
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
  function aimedTarget(from: Source, targets: readonly Target[], x: number, y: number): Target | null {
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
  function positionOf(state: State, from: Source): { x: number; y: number } {
    const [card] = cardsAt(state, from);
    const { x, y } = placementsOf(state).find((placement) => placement.card === card)!;
    return { x, y };
  }

  return { columnX, foundationX, STOCK, WASTE, stepsOf, upY, placementsOf, landingOf, isStock, sourceAt, aimedTarget, positionOf };
}
export type Layout = ReturnType<typeof createLayout>;

/** The 2D view. */
export const flat = createLayout(FLAT);
export const PITCH = FLAT.pitch;
export const { columnX, foundationX, STOCK, WASTE, stepsOf, upY, placementsOf, landingOf, positionOf } = flat;
