/** Draws the table: slots, cards at rest, moving cards, the dragged run and the buttons. */
import { mix, withAlpha } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import { drawBack, drawFace, drawSuit, drawTurning, type FaceOptions, type Frame, RADIUS } from './cards';
import { BUTTON, type ButtonId, buttonX, CARD, columnX, foundationX, landingOf, PITCH, type Placement, STOCK, TABLEAU_Y, TOP_Y, VIEW, WASTE } from './layout';
import { type Card, cardOf, type State, SUITS, suitOf, type Target } from './rules';

/** A card on its way to its place. */
export interface Flight {
  x: number;
  y: number;
  faceUp: boolean;
  /** Seconds since the start; negative while the card waits for its turn. */
  time: number;
  duration: number;
}

export type Pile = 'stock' | 'waste' | Target | { pile: 'foundation'; suit: number };

export interface Button {
  id: ButtonId;
  label: string;
  icon: 'undo' | 'hint' | 'finish' | 'stop';
  enabled: boolean;
  strong: boolean;
  pressed: boolean;
}

export interface Scene {
  state: State;
  placements: readonly Placement[];
  flights: ReadonlyMap<Card, Flight>;
  /** The run under the finger: position of its first card. */
  lifted: { cards: readonly Card[]; x: number; y: number; step: number } | null;
  /** Cards about to move, and where they can go. */
  picked: readonly Card[];
  targets: readonly Target[];
  aimed: Target | null;
  stockAimed: boolean;
  /** Keyboard cursor: cards, an empty place, or a button. */
  cursor: { cards: readonly Card[]; place: { x: number; y: number } | null; button: ButtonId | null } | null;
  /** Cards that have no legal place: they shake. `time` goes from 0 to 1. */
  shake: { cards: readonly Card[]; time: number } | null;
  buttons: readonly Button[];
  /** Seconds since the win, or null. */
  won: number | null;
}

const ease = (t: number) => 1 - (1 - t) ** 3;

function targetFrame(r: Renderer, aimed: boolean): Frame {
  return { color: r.theme.accent, width: aimed ? 4 : 2.5 };
}

function sameTarget(a: Target | null, b: Target): boolean {
  return a !== null && a.pile === b.pile && (a.pile === 'foundation' || (b.pile === 'column' && a.index === b.index));
}

function arc(r: Renderer, cx: number, cy: number, radius: number, from: number, to: number, width: number, color: Color): void {
  const steps = 10;
  for (let i = 0; i < steps; i++) {
    const a = from + ((to - from) * i) / steps;
    const b = from + ((to - from) * (i + 1)) / steps;
    r.line(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, cx + Math.cos(b) * radius, cy + Math.sin(b) * radius, width, color);
  }
}

function drawSlots(r: Renderer, { state, cursor }: Scene): void {
  const { theme } = r;
  const slot = (x: number, y: number) => {
    const chosen = cursor?.place?.x === x && cursor.place.y === y;
    r.rect(x, y, CARD.width, CARD.height, mix(theme.surface, theme.border, 0.6), { radius: RADIUS });
    r.rect(x, y, CARD.width, CARD.height, chosen ? theme.text : theme.borderStrong, { radius: RADIUS, stroke: chosen ? 3 : 1.2 });
  };
  slot(STOCK.x, STOCK.y);
  if (state.stock.length === 0 && state.waste.length > 0) {
    // The next tap turns the waste over.
    const cx = STOCK.x + CARD.width / 2;
    const cy = STOCK.y + CARD.height / 2;
    arc(r, cx, cy, 11, -0.3, 4.4, 3, theme.textSecondary);
    r.poly([cx + 5, cy - 11, cx - 5, cy - 17, cx - 5, cy - 5], theme.textSecondary);
  }
  if (state.waste.length === 0) slot(WASTE.x, WASTE.y);
  for (const suit of SUITS) {
    const x = foundationX(suit);
    slot(x, TOP_Y);
    drawSuit(r, suit, x + CARD.width / 2, TOP_Y + CARD.height / 2, 28, theme.textMuted);
  }
  state.columns.forEach(({ down, up }, index) => {
    if (down.length + up.length === 0) slot(columnX(index), TABLEAU_Y);
  });
}

function drawStock(r: Renderer, { state, cursor, stockAimed }: Scene): void {
  if (state.stock.length === 0) return;
  const { theme } = r;
  const chosen = cursor?.place?.x === STOCK.x && cursor.place.y === STOCK.y;
  drawBack(r, STOCK.x, STOCK.y, chosen ? { color: theme.text, width: 4 } : null);
  const cx = STOCK.x + CARD.width / 2;
  const cy = STOCK.y + CARD.height / 2;
  r.circle(cx, cy, 16, theme.raised);
  if (stockAimed) r.rect(STOCK.x + 4, STOCK.y + 4, CARD.width - 8, CARD.height - 8, theme.accentText, { radius: 4, stroke: 3 });
  r.text(String(state.stock.length), cx, cy, 15, theme.text, { weight: 'bold' });
}

/** Marks the empty places that can take the cards, and the whole pile under consideration: a dragged card hides part of it. */
function drawLandings(r: Renderer, { state, picked, targets, aimed }: Scene): void {
  if (picked.length === 0) return;
  for (const target of targets) {
    const { x, y } = landingOf(state, target, picked[0]);
    const empty = target.pile === 'foundation' ? state.foundations[suitOf(picked[0])] === 0 : state.columns[target.index].up.length === 0;
    const frame = targetFrame(r, sameTarget(aimed, target));
    if (sameTarget(aimed, target)) {
      const top = target.pile === 'foundation' ? TOP_Y : TABLEAU_Y;
      r.rect(x - 1.5, top - 4, PITCH, y - top + CARD.height + 8, withAlpha(r.theme.accent, 0.22), { radius: RADIUS + 1 });
    }
    if (empty) r.rect(x, y, CARD.width, CARD.height, frame.color, { radius: RADIUS, stroke: frame.width });
  }
}

/** Outlines by card. Later rules win: a target, then the cards about to move, then the cursor. */
function framesOf(r: Renderer, { state, picked, targets, aimed, cursor }: Scene): Map<Card, Frame> {
  const frames = new Map<Card, Frame>();
  if (picked.length > 0) {
    for (const target of targets) {
      const suit = suitOf(picked[0]);
      const card = target.pile === 'foundation'
        ? state.foundations[suit] > 0 ? cardOf(suit, state.foundations[suit]) : undefined
        : state.columns[target.index].up.at(-1);
      if (card !== undefined) frames.set(card, targetFrame(r, sameTarget(aimed, target)));
    }
  }
  for (const card of cursor?.cards ?? []) frames.set(card, { color: r.theme.text, width: 3 });
  for (const card of picked) frames.set(card, { color: r.theme.accent, width: 3 });
  return frames;
}

function drawIcon(r: Renderer, icon: Button['icon'], cx: number, cy: number, color: Color): void {
  if (icon === 'undo') {
    arc(r, cx, cy + 1, 6.5, -Math.PI * 0.75, Math.PI * 0.75, 2.4, color);
    r.poly([cx - 8.5, cy + 1.5, cx - 0.5, cy + 1.5, cx - 8.5, cy - 6.5], color);
  } else if (icon === 'hint') {
    r.circle(cx, cy - 2.5, 6.5, color, { stroke: 2.2 });
    r.line(cx, cy + 3.5, cx, cy + 5, 5, color);
    r.line(cx - 2, cy + 8.5, cx + 2, cy + 8.5, 2, color);
  } else if (icon === 'finish') {
    r.line(cx - 7, cy + 1, cx - 2, cy + 6, 3, color);
    r.line(cx - 2, cy + 6, cx + 7, cy - 6, 3, color);
  } else {
    r.line(cx - 5, cy - 8, cx - 5, cy + 8, 2.4, color);
    r.poly([cx - 4, cy - 8, cx + 8, cy - 4, cx - 4, cy + 1], color);
  }
}

export const ICON = { width: 18, gap: 7, margin: 8 };

function drawButton(r: Renderer, button: Button, focused: boolean): void {
  const { theme } = r;
  const { width, height } = BUTTON;
  const x = buttonX(button.id);
  const y = BUTTON.y + (button.pressed ? 1.5 : 0);
  const color = button.strong ? theme.accentText : button.enabled ? theme.text : theme.textMuted;
  r.rect(x, y, width, height, button.strong ? theme.accent : theme.raised, { radius: 10 });
  if (focused) {
    r.rect(x, y, width, height, theme.text, { radius: 10, stroke: 3 });
    if (button.strong) r.rect(x + 3, y + 3, width - 6, height - 6, theme.accentText, { radius: 8, stroke: 1.5 });
  } else if (!button.strong) {
    r.rect(x, y, width, height, button.enabled ? theme.borderStrong : theme.border, { radius: 10, stroke: button.pressed ? 2.5 : 1.5 });
  }
  const room = width - 2 * ICON.margin - ICON.width - ICON.gap;
  const wide = r.measureText(button.label, 16, { weight: 'bold' });
  const size = Math.max(13, Math.min(16, (16 * room) / wide));
  const total = ICON.width + ICON.gap + r.measureText(button.label, size, { weight: 'bold' });
  const left = x + (width - total) / 2;
  drawIcon(r, button.icon, left + ICON.width / 2, y + height / 2, color);
  r.text(button.label, left + ICON.width + ICON.gap, y + height / 2, size, color, { align: 'left', weight: 'bold' });
}

export function drawScene(r: Renderer, scene: Scene): void {
  const { theme } = r;
  const { placements, lifted, shake, won } = scene;
  const flights = r.reducedMotion ? new Map<Card, Flight>() : scene.flights;
  const frames = framesOf(r, scene);
  const away = new Set([...flights.keys(), ...(lifted?.cards ?? [])]);

  r.clear(theme.surface);
  drawSlots(r, scene);
  drawStock(r, scene);
  drawLandings(r, scene);

  const swing = shake && !r.reducedMotion ? Math.sin(shake.time * Math.PI * 4) * 3 * (1 - shake.time) : 0;
  const face = (card: Card, x: number, y: number, part: FaceOptions['part']) => {
    drawFace(r, card, x + (shake?.cards.includes(card) ? swing : 0), y, { frame: frames.get(card) ?? null, part });
  };
  const partOf = ({ beside, below }: Placement) =>
    beside !== undefined && !away.has(beside) ? 'side' : below !== undefined && !away.has(below) ? 'strip' : 'full';

  for (const placement of placements) {
    const { card, x, y, faceUp, under } = placement;
    if (away.has(card) || (under !== undefined && !away.has(under))) continue;
    if (!faceUp) {
      drawBack(r, x, y, null);
      continue;
    }
    // The foundations ripple once after a win.
    const beat = won === null || y !== TOP_Y ? 0 : won * 2.2 - suitOf(card) * 0.35;
    const lift = r.reducedMotion || beat <= 0 || beat >= 1 ? 0 : Math.sin(beat * Math.PI) * -4;
    face(card, x, y + lift, partOf(placement));
  }

  for (const { card, x, y, faceUp, beside } of placements) {
    const flight = flights.get(card);
    if (!flight || lifted?.cards.includes(card)) continue;
    if (flight.time < 0 && flight.x === STOCK.x && flight.y === STOCK.y) continue; // still in the stock
    const t = Math.min(1, Math.max(0, flight.time / flight.duration));
    const cx = flight.x + (x - flight.x) * ease(t);
    const cy = flight.y + (y - flight.y) * ease(t);
    const shown = faceUp === flight.faceUp || t >= 0.5 ? faceUp : flight.faceUp;
    const share = faceUp === flight.faceUp ? 1 : Math.abs(1 - 2 * t);
    if (share < 0.9) drawTurning(r, cx, cy, share, shown);
    else if (shown) face(card, cx, cy, beside === undefined ? 'full' : 'side');
    else drawBack(r, cx, cy, null);
  }

  for (const button of scene.buttons) drawButton(r, button, scene.cursor?.button === button.id);

  if (lifted) {
    const height = CARD.height + (lifted.cards.length - 1) * lifted.step;
    r.rect(lifted.x + 3, lifted.y + 5, CARD.width, Math.min(height, VIEW.height), withAlpha(theme.dark ? theme.background : theme.inverse, 0.3), { radius: RADIUS });
    lifted.cards.forEach((card, i) => face(card, lifted.x, lifted.y + i * lifted.step, i < lifted.cards.length - 1 ? 'strip' : 'full'));
  }
}
