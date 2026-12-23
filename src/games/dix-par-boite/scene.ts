/**
 * Where every marble and every box is shown: at its place, or on its way there. Nothing here is a rule: the state of the game is
 * already the one of the end of the movement.
 */
import { CUSTOMER, GIVEN_BOXES, GIVEN_PLACES, GIVEN_SCALE, inBox, PILE_PLACES, type Place, TRAY_PLACES, VIEW } from './layout';
import { BOX, type Stock } from './rules';

/** A thing that arrives at a place. */
export interface Slot {
  /** Where it comes from. */
  fromX: number;
  fromY: number;
  fromScale: number;
  /** From 0 to 1; 1 when it is there. */
  t: number;
  /** Seconds before it leaves. */
  delay: number;
}

/** Seconds: the way of one thing, the wait between two marbles that go to a box, and the ten of them. */
export const FLIGHT = 0.34;
const NEXT = 0.035;
export const PACKING = FLIGHT + (BOX - 1) * NEXT;
const slots = (count: number): Slot[] => Array.from({ length: count }, () => ({ fromX: 0, fromY: 0, fromScale: 1, t: 1, delay: 0 }));

export interface Scene {
  readonly tray: Slot[];
  readonly given: Slot[];
  readonly pile: Slot[];
  readonly boxes: Slot[];
  /** The ten marbles of a box being packed, in the pile, or -1. */
  readonly packing: Slot[];
  packed: number;
  /** What the customer takes away. */
  taken: Stock;
  takenTime: number;
}

export const createScene = (): Scene =>
  ({ tray: slots(20), given: slots(20), pile: slots(10), boxes: slots(10), packing: slots(BOX), packed: -1, taken: { boxes: 0, loose: 0 }, takenTime: 1 });

const send = (slot: Slot, from: Place, delay = 0, scale = 1) => {
  slot.fromX = from.x;
  slot.fromY = from.y;
  slot.fromScale = scale;
  slot.t = 0;
  slot.delay = delay;
};

/** A marble of a box of the pile, on the screen. */
const boxed = (box: number, marble: number): Place => {
  const at = inBox(marble);
  return { x: PILE_PLACES[box].x + at.x, y: PILE_PLACES[box].y + at.y };
};

/** Starts the movements between two states of the stall. */
export const flights = {
  put(scene: Scene, before: { stock: Stock; counter: Stock }, count: 10 | 5 | 1) {
    if (count === BOX) send(scene.boxes[before.counter.boxes], PILE_PLACES[before.stock.boxes - 1], 0, 1 / GIVEN_SCALE);
    else for (let i = 0; i < count; i++) send(scene.given[before.counter.loose + i], TRAY_PLACES[before.stock.loose - 1 - i], i * 0.05);
  },
  takeBack(scene: Scene, before: { stock: Stock; counter: Stock }, what: 'box' | 'loose') {
    if (what === 'box') send(scene.pile[before.stock.boxes], GIVEN_BOXES[before.counter.boxes - 1], 0, GIVEN_SCALE);
    else send(scene.tray[before.stock.loose], GIVEN_PLACES[before.counter.loose - 1]);
  },
  pack(scene: Scene, before: Stock) {
    scene.packed = before.boxes;
    scene.packing.forEach((slot, i) => send(slot, TRAY_PLACES[i], i * NEXT));
    for (let i = BOX; i < before.loose; i++) send(scene.tray[i - BOX], TRAY_PLACES[i], 0.3 + (i - BOX) * 0.03);
  },
  open(scene: Scene, before: Stock) {
    for (let i = 0; i < BOX; i++) send(scene.tray[before.loose + i], boxed(before.boxes - 1, i), i * 0.035);
  },
  receive(scene: Scene, before: Stock, after: Stock) {
    const door = { x: VIEW.width + 60, y: 190 };
    for (let i = before.boxes; i < after.boxes; i++) send(scene.pile[i], door, (i - before.boxes) * 0.14);
    for (let i = before.loose; i < after.loose; i++) send(scene.tray[i], door, 0.1 + (i - before.loose) * 0.05);
  },
  give(scene: Scene, counter: Stock) {
    scene.taken = counter;
    scene.takenTime = 0;
  },
};

const advance = (list: readonly Slot[], dt: number): boolean => {
  let busy = false;
  for (let i = 0; i < list.length; i++) {
    const slot = list[i];
    if (slot.t >= 1) continue;
    if (slot.delay > 0) slot.delay -= dt;
    else slot.t = Math.min(1, slot.t + dt / FLIGHT);
    busy ||= slot.t < 1;
  }
  return busy;
};

export function updateScene(scene: Scene, dt: number): void {
  advance(scene.tray, dt);
  advance(scene.given, dt);
  advance(scene.pile, dt);
  advance(scene.boxes, dt);
  if (!advance(scene.packing, dt)) scene.packed = -1;
  scene.takenTime = Math.min(1, scene.takenTime + dt / 0.6);
}

export function settleScene(scene: Scene): void {
  for (const list of [scene.tray, scene.given, scene.pile, scene.boxes, scene.packing]) for (const slot of list) slot.t = 1;
  scene.packed = -1;
  scene.takenTime = 1;
}

/** Used again at each call: where a thing is now, how high above the table in metres, and its size. */
export const now = { x: 0, y: 0, lift: 0, scale: 1, roll: 0 };

const soft = (t: number) => t * t * (3 - 2 * t);
export function placeOf(slot: Slot, to: Place, still: boolean): typeof now {
  const t = still ? 1 : soft(slot.t);
  now.x = slot.fromX + (to.x - slot.fromX) * t;
  now.y = slot.fromY + (to.y - slot.fromY) * t;
  now.scale = slot.fromScale + (1 - slot.fromScale) * t;
  now.lift = 4 * t * (1 - t) * 0.9;
  return now;
}

/** Way of the things to the customer: they shrink into the paws. */
export function placeTaken(time: number, from: Place): typeof now {
  const t = soft(time);
  now.x = from.x + (CUSTOMER.x + 12 - from.x) * t;
  now.y = from.y + (CUSTOMER.y - 10 - from.y) * t;
  now.scale = 1 - 0.85 * t;
  now.lift = 4 * t * (1 - t) * 1.2;
  return now;
}
