/** Draws the table in 2D: the places, the cards at rest, those that move, the ones in hand and the buttons. */
import { mix, withAlpha } from '../gl/color';
import { readable } from '../gl/readable';
import { drawButton, drawUndo, inkOf } from '../gl/ivory';
import type { Color, Renderer } from '../gl/types';
import { drawInset, woodsOf } from '../gl/wood';
import type { Card } from './cards';
import { drawAgain } from './figures';
import { type Back, drawBack, drawFace, type FaceOptions, type Frame, RADIUS } from './face';
import { type State, topOf } from './rules';
import { type ButtonId, CARD, cardY, PITCH, type Place, type Plan, stepsIn, VIEW } from './table';

/** From a card to the frame that a lesson puts around it: the rank stays in sight. */
export const RING = 7;

/** A card on its way to its place. */
export interface Flight {
  x: number;
  y: number;
  faceUp: boolean;
  /** Seconds since the start; negative while the card waits for its turn. */
  time: number;
  duration: number;
}

export interface Placement {
  readonly card: Card;
  readonly pile: number;
  readonly x: number;
  readonly y: number;
  readonly faceUp: boolean;
  /** The card that hides this one while it rests there. */
  readonly hiddenBy?: Card;
  /** The cards that hide a part of it, and what they leave. */
  readonly above: readonly Card[];
  readonly strip: number;
  /** The family beside it covers its right edge. */
  readonly side: boolean;
  /** It cannot be taken as long as those cards are there. */
  readonly dim: boolean;
}

export interface Button {
  id: ButtonId;
  label: string;
  enabled: boolean;
  strong: boolean;
  pressed: boolean;
}

export interface Scene {
  state: State;
  placements: readonly Placement[];
  flights: ReadonlyMap<Card, Flight>;
  /** The cards under the finger: position of the first one. */
  lifted: { cards: readonly Card[]; x: number; y: number; step: number } | null;
  /** Cards about to move, and the piles where they can go. */
  picked: readonly Card[];
  targets: readonly number[];
  aimed: number | null;
  stockAimed: boolean;
  /** Keyboard cursor: cards, an empty pile, or a button. */
  cursor: { cards: readonly Card[]; pile: number | null; button: ButtonId | null } | null;
  /** Cards that have no place: they shake. `time` goes from 0 to 1. */
  shake: { cards: readonly Card[]; time: number } | null;
  buttons: readonly Button[];
  /** Seconds, for what moves around the cards. */
  time: number;
  /** Seconds since the win, or null. */
  won: number | null;
  /** Cards played one after the other since the stock was touched, and the most of them in this round. */
  row: { readonly now: number; readonly best: number };
  /** That of the deal, from 0. */
  readonly level: number;
}

/** What a table has of its own, besides its places. */
export interface Look {
  /** What the cards lie on: a cloth, a rug, grass. The places are drawn on it. */
  readonly cloth: Color;
  /** Of the marks and of the edges of the places, on the cloth. */
  readonly line: Color;
  /** The edge of an empty place is a line, where the cloth is too dark for a hollow. */
  readonly edged?: boolean;
  readonly back: Back;
  /** The whole picture under the cards in 2D, cloth included: up to the edges of the screen. */
  ground2d(r: Renderer, plan: Plan, won: number | null, time: number, scene: Scene): void;
  /** What the game writes on that picture, whatever the cloth: another look keeps it. */
  sign2d?(r: Renderer, plan: Plan, scene: Scene): void;
  /** The pile that is touched for a new card, with the number of cards left on it. */
  readonly stock?: number;
}

/** The last cards of the next family, that lie on the edge of this one: two of them, for the last one may be on its way. */
export const familyBeside = (places: readonly Place[], { piles }: State, pile: number): readonly Card[] =>
  (places[pile].home && places[pile + 1]?.home ? piles[pile + 1].slice(-2) : []);

/** Visible cards in drawing order. */
export function placementsOf(places: readonly Place[], state: State): Placement[] {
  const { piles, down } = state;
  return piles.flatMap((pile, i) => {
    const place = places[i];
    const covers = (place.under ?? []).flatMap((other) => topOf(state, other) ?? []);
    const steps = stepsIn(place, pile);
    const beside = familyBeside(places, state, i);
    const first = place.column ? 0 : Math.max(0, pile.length - 3);
    return pile.slice(first).map((card, k): Placement => {
      const index = first + k;
      const next = pile[index + 1];
      const isTop = next === undefined;
      return {
        card, pile: i, x: place.x, y: cardY(place, pile, index), faceUp: index >= down[i],
        hiddenBy: place.column ? undefined : next, above: place.home ? beside : isTop ? covers : place.column ? [next] : [],
        strip: place.column ? steps[index] : 30, dim: isTop && place.under !== undefined, side: beside.length > 0,
      };
    });
  });
}

/** Where a card is on its way, and the side that it shows. */
export function passing({ x, y, faceUp }: Placement, flight: Flight): Pick<Placement, 'x' | 'y' | 'faceUp'> {
  const t = Math.min(1, Math.max(0, flight.time / flight.duration));
  const left = (1 - t) ** 3;
  return { x: x + (flight.x - x) * left, y: y + (flight.y - y) * left, faceUp: t < 0.5 ? flight.faceUp : faceUp };
}

const frameOf = (r: Renderer, width: number): Frame => ({ color: woodsOf(r.theme).mark, width });

function drawPlaces(r: Renderer, places: readonly Place[], { stock, cloth, line, edged, back }: Look, { state, cursor, stockAimed }: Scene): void {
  const { shades, ink, ivory, brass } = woodsOf(r.theme);
  places.forEach((place, i) => {
    const { x, y, bare, mark, rise } = place;
    if (bare || state.piles[i].length > 0) return;
    // A stand rises from the cloth: the table draws it, and the mark is dug in it.
    if (!rise) {
      r.rect(x, y, CARD.width, CARD.height, shades[1], { radius: RADIUS });
      drawInset(r, x, y, CARD.width, CARD.height, RADIUS);
      if (edged) r.rect(x, y, CARD.width, CARD.height, line, { radius: RADIUS, stroke: 1.6 });
    }
    // Without transparency, because the shapes of a mark overlap.
    mark?.(r, x + CARD.width / 2, y + CARD.height / 2, rise ? cloth : mix(cloth, line, 0.75));
    if (i === stock && state.again > 0) drawAgain(r, x + CARD.width / 2, y + CARD.height / 2, ink);
    if (cursor?.pile === i || (i === stock && stockAimed)) r.rect(x, y, CARD.width, CARD.height, ink, { radius: RADIUS, stroke: 3 });
  });
  if (stock === undefined || state.piles[stock].length === 0) return;
  const { x, y } = places[stock];
  drawBack(r, x, y, cursor?.pile === stock ? { color: brass, width: 4 } : null, back);
  if (stockAimed) r.rect(x + 4, y + 4, CARD.width - 8, CARD.height - 8, ivory.light, { radius: 4, stroke: 3 });
  r.circle(x + CARD.width / 2, y + CARD.height / 2, 16, ivory.face);
  r.text(String(state.piles[stock].length), x + CARD.width / 2, y + CARD.height / 2, Math.min(24, readable(r, 15)), ivory.mark, { weight: 'bold' });
}

/** Marks the empty places that can take the cards, and the whole pile that is aimed at: a dragged card hides part of it. */
function drawLandings(r: Renderer, places: readonly Place[], { state, targets, aimed }: Scene): void {
  for (const target of targets) {
    const place = places[target];
    const count = state.piles[target].length;
    const y = cardY(place, state.piles[target], count - 1) + (place.column && count > 0 ? 12 : 0);
    if (target === aimed) r.rect(place.x - 1.5, place.y - 4, PITCH, y - place.y + CARD.height + 8, withAlpha(woodsOf(r.theme).mark, 0.3), { radius: RADIUS + 1 });
    if (count > 0) continue;
    r.rect(place.x, place.y, CARD.width, CARD.height, woodsOf(r.theme).mark, { radius: RADIUS, stroke: target === aimed ? 4 : 2.5 });
  }
}

/** Outlines by card. Later rules win: a target, then the cursor, then the cards about to move. */
function framesOf(r: Renderer, { state, picked, targets, aimed, cursor }: Scene): Map<Card, Frame> {
  const frames = new Map<Card, Frame>();
  for (const target of targets) {
    const card = topOf(state, target);
    if (card !== undefined) frames.set(card, frameOf(r, target === aimed ? 4 : 2.5));
  }
  for (const card of cursor?.cards ?? []) frames.set(card, { color: woodsOf(r.theme).ivory.mark, width: 3 });
  for (const card of picked) frames.set(card, frameOf(r, 3.5));
  return frames;
}

const ICON = { width: 18, gap: 7, margin: 8 };

export function drawButtons(r: Renderer, plan: Plan, { buttons, cursor }: Pick<Scene, 'buttons' | 'cursor'>): void {
  const most = readable(r, 16);
  const k = most / 16;
  for (const { id, label, enabled, strong, pressed } of buttons) {
    const focused = cursor?.button === id;
    const box = plan.buttons[id];
    const look = strong ? 'strong' : enabled ? 'ready' : 'flat';
    if (id === 'undo') {
      drawUndo(r, box, look, pressed, focused, most, undefined, label);
      continue;
    }
    const cy = drawButton(r, box, look, pressed, focused);
    const color = inkOf(r.theme, look);
    // A bulb before the hint.
    const icon = id === 'hint' ? (ICON.width + ICON.gap) * k : 0;
    const size = Math.max(readable(r, 13), Math.min(most, (most * (box.width - 2 * ICON.margin - icon)) / r.measureText(label, most, { weight: 'bold' })));
    const left = box.x + (box.width - icon - r.measureText(label, size, { weight: 'bold' })) / 2;
    r.text(label, left + icon, cy, size, color, { align: 'left', weight: 'bold' });
    if (!icon) continue;
    const cx = left + (ICON.width / 2) * k;
    r.circle(cx, cy - 2.5 * k, 6.5 * k, color, { stroke: 2.2 * k });
    r.line(cx, cy + 3.5 * k, cx, cy + 5 * k, 5 * k, color);
    r.line(cx - 2 * k, cy + 8.5 * k, cx + 2 * k, cy + 8.5 * k, 2 * k, color);
  }
}

export function drawScene(r: Renderer, plan: Plan, look: Look, scene: Scene): void {
  const { places } = plan;
  const { theme } = r;
  const { placements, lifted, shake, won } = scene;
  const flights = r.reducedMotion ? new Map<Card, Flight>() : scene.flights;
  const frames = framesOf(r, scene);
  const away = new Set([...flights.keys(), ...(lifted?.cards ?? [])]);

  look.ground2d(r, plan, won, scene.time, scene);
  look.sign2d?.(r, plan, scene);
  drawPlaces(r, places, look, scene);
  drawLandings(r, places, scene);

  const swing = shake && !r.reducedMotion ? Math.sin(shake.time * Math.PI * 4) * 3 * (1 - shake.time) : 0;
  const face = (card: Card, x: number, y: number, options: Omit<FaceOptions, 'frame'>) =>
    drawFace(r, card, x + (shake?.cards.includes(card) ? swing : 0), y, { ...options, frame: frames.get(card) ?? null });

  for (const { card, pile, x, y, faceUp, hiddenBy, above, strip, dim, side } of placements) {
    if (pile === look.stock || away.has(card) || (hiddenBy !== undefined && !away.has(hiddenBy))) continue;
    if (!faceUp) {
      drawBack(r, x, y, null, look.back);
      continue;
    }
    const covered = above.some((other) => !away.has(other));
    // The cards that are home hop once after a win.
    const hop = r.reducedMotion ? 0 : Math.max(0, Math.sin(Math.min(1, won ?? 0) * Math.PI)) * 5;
    face(card, x, y - hop, { part: !covered ? 'full' : side ? 'side' : 'strip', strip, dim: covered && dim });
  }

  for (const placement of placements) {
    const { card } = placement;
    const flight = flights.get(card);
    if (!flight || lifted?.cards.includes(card)) continue;
    const { x, y, faceUp } = passing(placement, flight);
    if (faceUp) face(card, x, y, { part: 'full' });
    else drawBack(r, x, y, null, look.back);
  }

  drawButtons(r, plan, scene);

  if (lifted) {
    const { cards, x, y, step } = lifted;
    const height = CARD.height + (cards.length - 1) * step;
    r.rect(x + 3, y + 5, CARD.width, Math.min(height, VIEW.height), withAlpha(theme.dark ? theme.background : theme.inverse, 0.3), { radius: RADIUS });
    cards.forEach((card, i) => face(card, x, y + i * step, { part: i < cards.length - 1 ? 'strip' : 'full', strip: step }));
  }
}
