/** What both views share: the state shown, the bubble of the customer and the buttons. Then the flat view. */
import { withAlpha } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import { BOLD, LEFT, outline, rounded } from '../../gl3d/toys/options';
import { createRoomOf, type Paint, type Room } from '../../gl3d/toys/paints';
import { type ButtonLook, drawButton, drawFlatPlanks, drawFocus, drawPaper, drawStar } from '../../gl3d/toys/table';
import { drawFlatToy } from '../../gl3d/toys/toy';
import { CUSTOMERS } from './art';
import {
  AREAS, BOX_HEIGHT, BOX_WIDTH, BUBBLE, BUTTONS, COUNTER, CUSTOMER, GIVEN_BOXES, GIVEN_CELL, GIVEN_PLACES, GIVEN_SCALE, inBox, PILE, PILE_PLACES, type Place,
  type Target, TRAY_CELL, TRAY_PLACES, TRAY_RECT,
} from './layout';
import { BOX, COUNTED, type Form, orderOf, type Result, type State, total } from './rules';
import { now, placeOf, placeTaken, type Scene, type Slot } from './scene';
import { texts } from './texts';

/** What is on screen now. The game changes it, the views only read it. */
export interface Shown {
  state: State;
  readonly scene: Scene;
  /** Order in the bubble: it stays while the customer says thank you. Null between two customers. */
  order: number | null;
  form: Form;
  /** The order and those after it, as they are written: made when they change, not in a frame. */
  said: string;
  next: string;
  /** What was wrong in the last answer, until the counter changes. */
  mistake: Result | null;
  /** The ten loose marbles that make a box, framed for a moment. */
  ghost: boolean;
  /** The order just served gave a star. */
  star: boolean;
  /** Index in `CUSTOMERS`, and how much of the way to the stall is done, from 0 to 1. */
  customer: number;
  arrival: number;
  /** Seconds since the last answer, right or wrong, or -1. */
  joy: number;
  doubt: number;
  /** "Pack 10" is what helps now. */
  called: boolean;
  focus: Target | null;
  pressed: Target | null;
  time: number;
}

export const marblePaint = (i: number): Paint => (i % BOX < 5 ? 'red' : 'blue');
export const MARBLES: readonly Place[] = Array.from({ length: BOX }, (_, i) => inBox(i));

export interface Body { x: number; lift: number; lean: number; wide: number; tall: number }
const body: Body = { x: 0, lift: 0, lean: 0, wide: 1, tall: 1 };
/** The customer now: comes in from the left, jumps for joy, or tips a puzzled head. `x` is in logical units. */
export function customerPose({ arrival, joy, doubt, time }: Shown, still: boolean): Body {
  const t = still ? (arrival > 0 ? 1 : 0) : arrival * arrival * (3 - 2 * arrival);
  body.x = CUSTOMER.x - (1 - t) * 90;
  body.lift = body.lean = 0;
  body.wide = body.tall = 1;
  if (still) return body;
  body.lift = arrival < 1 ? Math.abs(Math.sin(arrival * Math.PI * 3)) * 0.18 : 0;
  if (joy >= 0 && joy < 1.05) {
    const hop = (joy / 0.35) % 1;
    body.lift = 4 * hop * (1 - hop) * 0.45;
    body.tall = 0.94 + body.lift * 0.25;
    body.wide = 2 - body.tall;
  } else if (doubt >= 0 && doubt < 0.9) body.lean = Math.sin((doubt / 0.9) * Math.PI) * 0.22;
  else {
    const breath = Math.sin(time * 2.2) * 0.012;
    body.tall += breath;
    body.wide -= breath;
  }
  return body;
}

/** The counter is counted: after a wrong answer until something moves, and after two of them until the order is right. */
const isCounted = ({ mistake, state }: Shown): boolean => mistake !== null || state.misses >= COUNTED;

const roomOf = createRoomOf();

// Over both views --------------------------------------------------------------------------------------------------

/** A small box seen from above, for the bubble. */
function drawLittleBox(r: Renderer, { paints }: Room, x: number, y: number, scale: number): void {
  const width = BOX_WIDTH * scale;
  const height = BOX_HEIGHT * scale;
  r.rect(x - width / 2, y - height / 2, width, height, paints.orange.shade, rounded(3));
  r.rect(x - width / 2 + 1.2, y - height / 2 + 1.2, width - 2.4, height - 2.4, paints.walnut.face, rounded(2));
  for (let i = 0; i < BOX; i++) r.circle(x + MARBLES[i].x * scale, y + MARBLES[i].y * scale, 5 * scale, paints[marblePaint(i)].face);
}

const tail = [CUSTOMER.x + 28, 62, BUBBLE.x + 2, 51, BUBBLE.x + 2, 73];
const tailEdge = [CUSTOMER.x + 25, 62, BUBBLE.x + 1, 48.5, BUBBLE.x + 1, 75.5];

function drawBubble(r: Renderer, room: Room, shown: Shown): void {
  const { state, order, mistake } = shown;
  if (order === null || shown.arrival < 1) return;
  const { x, y, width, height } = BUBBLE;
  r.poly(tailEdge, room.paperEdge);
  drawPaper(r, room, x, y, width, height, 14);
  r.poly(tail, room.paper);
  const { ink, quietInk, paints } = room;
  const { said } = shown;
  const counted = isCounted(shown);
  const pictured = shown.form === 1 && !counted;
  let size = counted || pictured ? 22 : 28;
  while (size > 14 && r.measureText(said, size, BOLD) > width - 20) size--;
  const centre = x + width / 2;
  r.text(said, centre, y + (counted ? 17 : pictured ? 21 : shown.next === '' ? 47 : 38), size, ink, BOLD);
  const tens = Math.floor(order / BOX);
  const ones = order % BOX;
  if (counted) {
    const { counter } = state;
    // For the player who needs the count, ten loose marbles are a ten.
    const n = state.misses >= COUNTED ? total(counter) : 0;
    const first = x + 138;
    const second = x + 202;
    const top = y + 38;
    drawLittleBox(r, room, first, top + 1, 0.22);
    r.circle(second, top + 1, 6, paints.blue.face);
    r.text(texts.asked, x + 14, top + 20, 13, ink, LEFT);
    r.text(texts.given, x + 14, top + 40, 13, ink, LEFT);
    r.text(String(tens), first, top + 20, 16, ink, BOLD);
    r.text(String(ones), second, top + 20, 16, ink, BOLD);
    r.text(String(n ? Math.floor(n / BOX) : counter.boxes), first, top + 40, 16, ink, BOLD);
    r.text(String(n ? n % BOX : counter.loose), second, top + 40, 16, ink, BOLD);
    // Ten loose marbles or more: the boxes and the marbles are not the tens and the ones any more, and no column is wrong by itself.
    if (!mistake || counter.loose >= BOX) return;
    if (counter.boxes !== tens) r.rect(first - 22, top - 9, 44, 59, paints.red.face, outline(8, 3));
    if (counter.loose !== ones) r.rect(second - 22, top - 9, 44, 59, paints.red.face, outline(8, 3));
    if (mistake === 'reversed') {
      r.line(first + 9, top + 23, second - 9, top + 37, 2, quietInk);
      r.line(second - 9, top + 23, first + 9, top + 37, 2, quietInk);
    }
    return;
  }
  if (pictured) {
    const wide = tens * 22 + ones * 13;
    // Eight boxes and nine marbles are a little smaller, to stay on the paper.
    const fit = Math.min(1, (width - 20) / wide);
    let at = centre - (wide * fit) / 2;
    for (let i = 0; i < tens; i++, at += 22 * fit) drawLittleBox(r, room, at + 10 * fit, y + 53, 0.56 * fit);
    for (let i = 0; i < ones; i++, at += 13 * fit) {
      r.circle(at + 6.5 * fit, y + 53, 5.6 * fit, paints[marblePaint(i)].shade);
      r.circle(at + 6 * fit, y + 52.5, 4.8 * fit, paints[marblePaint(i)].face);
    }
  }
  if (shown.next !== '') r.text(shown.next, centre, y + 78, 13, quietInk);
  if (shown.star && shown.joy >= 0) drawStar(r, room, x + width - 20, y + height - 15, r.reducedMotion ? 14 : 14 * Math.min(1, shown.joy / 0.25));
}

function drawBadge(r: Renderer, room: Room, x: number, y: number, label: string): void {
  // A hundred is a little wider.
  const half = label.length > 2 ? 15.5 : 14;
  r.rect(x - half, y - 10, 2 * half, 20, room.ink, rounded(10));
  r.rect(x - half + 1.6, y - 8.4, 2 * half - 3.2, 16.8, room.paints.yellow.face, rounded(8.4));
  r.text(label, x, y, 13, room.ink, BOLD);
}

/** The counter is counted aloud: ten, twenty, and what is left. */
function drawTally(r: Renderer, room: Room, shown: Shown): void {
  const { state: { counter }, ghost } = shown;
  if (ghost) {
    const first = GIVEN_PLACES[0];
    const last = GIVEN_PLACES[9];
    drawFocus(r, room, first.x - 13, first.y - 15, last.x - first.x + 26, last.y - first.y + 26, 8);
    drawBadge(r, room, last.x + 22, (first.y + last.y) / 2, String(BOX));
  }
  if (!isCounted(shown)) return;
  for (let i = 0; i < counter.boxes; i++) drawBadge(r, room, GIVEN_BOXES[i].x, GIVEN_BOXES[i].y, String((i + 1) * BOX));
  if (counter.loose > 0) {
    const end = GIVEN_PLACES[counter.loose - 1];
    drawBadge(r, room, Math.min(end.x + 14, 316), end.y + 7, String(total(counter)));
  }
}

/** Written again for each button. */
const look: ButtonLook = {};
function drawKey(r: Renderer, room: Room, { pressed, focus, called }: Shown, name: keyof typeof BUTTONS, dim: boolean): void {
  look.pressed = pressed === name;
  look.focused = focus === name;
  look.dim = dim;
  look.called = name === 'pack' && called;
  look.size = name === 'one' || name === 'five' ? 15 : 16;
  look.tone = name === 'give' ? 'main' : 'plain';
  look.icon = name === 'give' ? 'go' : 'none';
  drawButton(r, room, BUTTONS[name], texts[name], look);
}

function drawControls(r: Renderer, room: Room, shown: Shown): void {
  const { state: { stock, counter }, pressed, focus } = shown;
  const waits = orderOf(shown.state) === null;
  drawKey(r, room, shown, 'one', waits || stock.loose < 1);
  drawKey(r, room, shown, 'five', waits || stock.loose < 5);
  drawKey(r, room, shown, 'pack', stock.loose < BOX);
  drawKey(r, room, shown, 'open', stock.boxes === 0 || stock.loose >= BOX);
  drawKey(r, room, shown, 'give', total(counter) === 0);
  const target = pressed ?? focus;
  if (target === 'pile' || target === 'boxes' || target === 'loose') {
    const { x, y, width, height } = AREAS[target];
    drawFocus(r, room, x, y, width, height, 12);
  }
}

/** Bubble, counts and buttons over the 3D scene. */
export function renderOver(r: Renderer, shown: Shown): void {
  const room = roomOf(r.theme);
  drawBubble(r, room, shown);
  drawTally(r, room, shown);
  drawControls(r, room, shown);
}

// The flat view ----------------------------------------------------------------------------------------------------

let shadedRoom: Room | null = null;
let shade: Color;
/** Shadow of a marble, made once for each theme. */
function marbleShade(room: Room): Color {
  if (room !== shadedRoom) {
    shadedRoom = room;
    shade = withAlpha(room.paints.ink.face, 0.25);
  }
  return shade;
}

function drawMarble(r: Renderer, room: Room, i: number, x: number, y: number, radius: number): void {
  const { paints } = room;
  const paint = paints[marblePaint(i)];
  r.circle(x + radius * 0.16, y + radius * 0.24, radius, marbleShade(room));
  r.circle(x, y, radius, paint.shade);
  r.circle(x - radius * 0.07, y - radius * 0.08, radius * 0.88, paint.face);
  r.circle(x - radius * 0.34, y - radius * 0.36, radius * 0.24, paints.white.face);
}

function drawBox(r: Renderer, room: Room, x: number, y: number, scale: number, first = 0): void {
  const { paints } = room;
  const width = BOX_WIDTH * scale;
  const height = BOX_HEIGHT * scale;
  r.rect(x - width / 2 + 1.5, y - height / 2 + 4, width, height, room.veil, rounded(5));
  r.rect(x - width / 2, y - height / 2, width, height + 3 * scale, paints.orange.shade, rounded(5 * scale));
  r.rect(x - width / 2, y - height / 2, width, height, paints.orange.face, rounded(5 * scale));
  r.rect(x - width / 2 + 2 * scale, y - height / 2 + 2 * scale, width - 4 * scale, height - 4 * scale, paints.walnut.face, rounded(3.5 * scale));
  for (let i = first; i < BOX; i++) drawMarble(r, room, i, x + MARBLES[i].x * scale, y + MARBLES[i].y * scale, 5.4 * scale);
}

/** Where a box goes. */
function drawNest(r: Renderer, room: Room, { x, y }: Place, scale: number): void {
  r.rect(x - (BOX_WIDTH * scale) / 2, y - (BOX_HEIGHT * scale) / 2, BOX_WIDTH * scale, BOX_HEIGHT * scale, room.veil, rounded(5 * scale));
}

function drawHoles(r: Renderer, room: Room, places: readonly Place[], radius: number): void {
  for (let i = 0; i < places.length; i++) {
    r.circle(places[i].x, places[i].y, radius, room.paints.teal.shade);
    r.circle(places[i].x + 0.8, places[i].y + 1, radius * 0.86, room.paints.teal.face);
  }
}

function drawSlotBox(r: Renderer, room: Room, slot: Slot, to: Place, scale: number, still: boolean, first = 0): void {
  placeOf(slot, to, still);
  drawBox(r, room, now.x, now.y - now.lift * 26, scale * now.scale, first);
}
function drawSlotMarble(r: Renderer, room: Room, slot: Slot, to: Place, i: number, radius: number, still: boolean): void {
  placeOf(slot, to, still);
  drawMarble(r, room, i, now.x, now.y - now.lift * 26, radius);
}

/** Pose of the customer, written again at each frame. */
const figure = { scale: 33, wide: 1, tall: 1 };

export function render2d(r: Renderer, shown: Shown): void {
  const room = roomOf(r.theme);
  const { paints } = room;
  const { state: { stock, counter }, scene } = shown;
  const still = r.reducedMotion;
  r.clear(room.planks[0]);
  drawFlatPlanks(r, room);

  const { x, lift, lean, wide, tall } = customerPose(shown, still);
  figure.wide = wide;
  figure.tall = tall;
  drawFlatToy(r, CUSTOMERS[shown.customer], paints, x + lean * 24, CUSTOMER.y - lift * 32, figure);

  r.rect(COUNTER.x - 12, COUNTER.y + 6, COUNTER.width + 24, COUNTER.height, room.veil);
  r.rect(COUNTER.x - 12, COUNTER.y, COUNTER.width + 24, COUNTER.height, paints.wood.shade);
  r.rect(COUNTER.x - 12, COUNTER.y, COUNTER.width + 24, COUNTER.height - 6, paints.pine.face);
  r.rect(COUNTER.x - 12, COUNTER.y, COUNTER.width + 24, 2.5, paints.brass.face);
  drawFrames(r, room, GIVEN_PLACES, GIVEN_CELL, 21);
  drawHoles(r, room, GIVEN_PLACES, 8.4);
  r.rect(PILE.x + 2, PILE.y + 4, PILE.width - 2, PILE.height, room.veil, rounded(10));
  r.rect(PILE.x, PILE.y, PILE.width - 2, PILE.height, paints.walnut.face, rounded(10));
  r.rect(PILE.x + 3, PILE.y + 3, PILE.width - 8, PILE.height - 6, paints.leaf.face, rounded(8));
  r.rect(9, 119, 146, 90, paints.wood.face, rounded(6));
  for (let i = 0; i < PILE_PLACES.length; i++) {
    drawNest(r, room, PILE_PLACES[i], 0.88);
    drawNest(r, room, GIVEN_BOXES[i], GIVEN_SCALE * 0.94);
  }
  r.rect(TRAY_RECT.x + 2, TRAY_RECT.y + 4, TRAY_RECT.width, TRAY_RECT.height, room.veil, rounded(12));
  r.rect(TRAY_RECT.x, TRAY_RECT.y, TRAY_RECT.width, TRAY_RECT.height, paints.wood.shade, rounded(12));
  r.rect(TRAY_RECT.x, TRAY_RECT.y, TRAY_RECT.width, TRAY_RECT.height - 4, paints.wood.face, rounded(12));
  drawFrames(r, room, TRAY_PLACES, TRAY_CELL, 32);
  drawHoles(r, room, TRAY_PLACES, 12.4);

  for (let i = 0; i < stock.boxes; i++) drawSlotBox(r, room, scene.pile[i], PILE_PLACES[i], 1, still, i === scene.packed && !still ? BOX : 0);
  for (let i = 0; i < counter.boxes; i++) drawSlotBox(r, room, scene.boxes[i], GIVEN_BOXES[i], GIVEN_SCALE, still);
  for (let i = 0; i < stock.loose; i++) drawSlotMarble(r, room, scene.tray[i], TRAY_PLACES[i], i, 11.6, still);
  for (let i = 0; i < counter.loose; i++) drawSlotMarble(r, room, scene.given[i], GIVEN_PLACES[i], i, 8.6, still);
  if (scene.packed >= 0 && !still) {
    for (let i = 0; i < BOX; i++) {
      const at = scene.packing[i];
      placeOf(at, PILE_PLACES[scene.packed], false);
      drawMarble(r, room, i, now.x + MARBLES[i].x * at.t, now.y + MARBLES[i].y * at.t - now.lift * 26, 11.6 - 6.2 * at.t);
    }
  }
  if (scene.takenTime < 1 && !still) {
    for (let i = 0; i < scene.taken.boxes; i++) {
      placeTaken(scene.takenTime, GIVEN_BOXES[i]);
      drawBox(r, room, now.x, now.y - now.lift * 26, now.scale * GIVEN_SCALE);
    }
    for (let i = 0; i < scene.taken.loose; i++) {
      placeTaken(scene.takenTime, GIVEN_PLACES[i]);
      drawMarble(r, room, i, now.x, now.y - now.lift * 26, 8.6 * now.scale);
    }
  }
  renderOver(r, shown);
}

function drawFrames(r: Renderer, { paints }: Room, places: readonly Place[], cellX: number, cellY: number): void {
  for (let frame = 0; frame < 2; frame++) {
    const { x, y } = places[frame * BOX];
    r.rect(x - cellX / 2 - 1, y - cellY / 2, cellX * 5 + 2, cellY * 2, paints.teal.face, rounded(7));
    r.rect(x - cellX / 2 - 1, y - cellY / 2, cellX * 5 + 2, cellY * 2, paints.teal.shade, outline(7, 1.5));
  }
}
