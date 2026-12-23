/**
 * The same round with thick cards on a tray of cloth, on the table of the board games. The view reads the state and shows how each card goes to
 * its new place: it decides nothing. Places are those of `layout.ts`, 48 units for one metre. A card that is hidden has the model of a blank one,
 * and the cards are told pile after pile: nothing in the scene says what it is.
 */
import type { InputEvent } from '../../core/contract';
import type { Renderer, Theme } from '../../gl/types';
import { woodsOf } from '../../gl/wood';
import { bake } from '../../gl3d/bake';
import { type BoardSize, createSeatedCamera, drawTable } from '../../gl3d/board/board';
import { type BoardStep, seenStep } from '../../gl3d/board/keys';
import { type SeatColors, createArc, createHelp, seatColors } from '../../gl3d/board/seat';
import { WIDE, drawAround, lookAround } from '../../gl3d/cards/around';
import { type CardPose, type Cast, createCast, createPose, drawCard, pushCard } from '../../gl3d/cards/card';
import { type CardMotion, type Leg, createMotion } from '../../gl3d/cards/motion';
import { cardAt, groundAt } from '../../gl3d/cards/pick';
import type { Orbit } from '../../gl3d/orbit';
import { project } from '../../gl3d/picking';
import { SIGNAL, WOODS, drawThings } from '../../gl3d/places/table';
import type { MutableVec3, Renderer3D } from '../../gl3d/types';
import { type Part, SHAPE, UNITS, drawBlank, drawBox, drawHidden, drawInk, drawOpen, drawRing, drawTurning } from './cards3d';
import { BUTTON, CARD, FLAT, SOLID, TABLEAU_Y, TOP_Y, VIEW, createLayout, flat } from './layout';
import { type Card, cardOf, COLUMNS, DECK, type State, SUITS, suitOf, rankOf, type Suit, type Target } from './rules';
import { texts } from './texts';
import { SHELF, drawArrow, drawMat, drawShelf } from './table3d';
import type { Scene } from './view';

const layout = createLayout(SOLID);

/** Of the tray, in units of the layout: from behind the shelf to under the longest column. */
const TOP = -13;
const FOOT = SOLID.bottom + 7;
const MIDDLE_X = VIEW.width / 2;
const MIDDLE_Y = (TOP + FOOT) / 2;
const SIZE: BoardSize = { columns: (6 * SOLID.pitch + CARD.width + 10) / UNITS, rows: (FOOT - TOP) / UNITS };
const AREA = { x: 0, y: 2, width: VIEW.width, height: BUTTON.y - 44 };
/** On the part of the cloth that the deal leaves empty. */
const HELP_Y = BUTTON.y - 94;
const BESIDE = 3;
/** Less height on a wide screen, where the tray would touch the buttons at its side. */
const SHORTER = 14;
/** Low, and with little perspective: the far row is then nearly as wide as the near one, and each column has its 44 CSS px at 360 x 640. */
const PITCH = (50 * Math.PI) / 180;
const CONVERGE = 0.94;

/** Metres. */
const THICK = SHAPE.thickness;
const LONG = SHAPE.length;
/** From one card to the next in a pile: they are pressed together, or the stock would be a tower. */
const PRESSED = THICK / 2;
const PICKED = 0.13;
const HELD = 0.55;
const HELD_TILT = 0.12;
/** From the middle of the tray: the cards in hand go no further, whatever the finger does. */
const FURTHEST = SIZE.rows;

/** Seconds. */
const FLIGHT = 0.3;
const NUDGE = 0.09;
const FOLLOWING = 0.055;
const TURNING = 0.3;
const DEAL_STEP = 0.022;
/** The four fans of the end, one under the other: wide enough for every rank to be read. */
const FAN = { time: 0.42, card: 0.022, family: 0.04, radius: 6, step: (4.9 * Math.PI) / 180, apart: 2.1 } as const;

export interface View3D {
  readonly camera: Orbit;
  /** Something is still seen moving. */
  readonly busy: boolean;
  step(across: number, down: number): BoardStep;
  /** The point of the layout that a touch means: on the card that is seen there, else on the cloth. */
  touch(x: number, y: number): { x: number; y: number };
  /** Where the middle of the first card in hand is, in the layout: what is seen under it. */
  drop(home: { x: number; y: number }, finger: Finger): { x: number; y: number };
  /** Where a point of the layout is seen, once the cards are there. For the tests and the marks over the scene. */
  seen(x: number, y: number): { x: number; y: number };
  /** True when the event turned the view: the game ignores it. `isFree`: nothing there answers a finger. */
  input(event: InputEvent, isFree: (x: number, y: number) => boolean): boolean;
  update(dt: number, reducedMotion: boolean): void;
  draw(r3: Renderer3D): void;
  drawOver(r: Renderer): void;
}

export interface Finger { readonly startX: number; readonly startY: number; readonly x: number; readonly y: number }

/** What the view reads of the round. */
export interface Table {
  scene(): Scene;
  /** The cards in hand, and the finger that holds them. */
  held(): { cards: readonly Card[]; finger: Finger } | null;
  /** Before the first move: the view says that it turns. */
  readonly showsHelp: boolean;
}

const wobble = (index: number, seed: number) => Math.sin((index + 1) * 12.9898 + seed * 78.233);
const worldX = (x: number) => (x - MIDDLE_X) / UNITS;
const worldZ = (y: number) => (y - MIDDLE_Y) / UNITS;
const same = (a: Readonly<CardPose>, b: Readonly<CardPose>) =>
  a.x === b.x && a.y === b.y && a.z === b.z && a.spin === b.spin && a.tilt === b.tilt && a.turn === b.turn;

/** A card flat on the cloth, `level` cards above it. */
const flatAt = (x: number, y: number, level: number, turn = 0): CardPose =>
  createPose({ x: worldX(x + CARD.width / 2), y: THICK / 2 + level * PRESSED, z: worldZ(y + CARD.height / 2), turn });
/** A card on the slope of the shelf. */
const shelfAt = (suit: Suit, level: number): CardPose => {
  const [sin, cos] = [Math.sin(SHELF.tilt), Math.cos(SHELF.tilt)];
  const up = THICK / 2 + level * PRESSED;
  return createPose({
    x: worldX(layout.foundationX(suit) + CARD.width / 2), y: SHELF.foot + (LONG / 2) * sin + up * cos, z: worldZ(TOP_Y + CARD.height) - (LONG / 2) * cos + up * sin, tilt: SHELF.tilt,
  });
};
/** The places that may be empty, as cards without a thickness. */
const slotOf = (x: number, y: number): CardPose => ({ ...flatAt(x, y, 0), y: 0.004 });
const SLOTS: readonly { x: number; y: number; pose: CardPose }[] = [
  { ...layout.STOCK, pose: slotOf(layout.STOCK.x, TOP_Y) },
  { ...layout.WASTE, pose: slotOf(layout.WASTE.x, TOP_Y) },
  ...SUITS.map((suit) => ({ x: layout.foundationX(suit), y: TOP_Y, pose: shelfAt(suit, -0.8) })),
  ...Array.from({ length: COLUMNS }, (_, index) => ({ x: layout.columnX(index), y: SOLID.tableau, pose: slotOf(layout.columnX(index), SOLID.tableau) })),
];
const slotAt = (x: number, y: number) => SLOTS.find((slot) => slot.x === x && slot.y === y)!.pose;

/** What a card is to the view. */
interface Shown {
  motion: CardMotion;
  /** Where it is in the layout, then in the 2D view: top left corner, and how many cards are under it. */
  x: number;
  y: number;
  level: number;
  flatX: number;
  flatY: number;
  rest: CardPose;
  /** Where it was last sent. */
  goal: CardPose;
  faceUp: boolean;
  /** Its face may be seen now. */
  known: boolean;
  /** The card that lies on it, and what that one leaves of it. */
  above: Card | null;
  part: Part | 'none';
  /** Where it is drawn. */
  pose: CardPose;
}

export function createView3D(table: Table): View3D {
  const camera = createSeatedCamera(VIEW, SIZE, {
    fit: { ...AREA }, pitch: PITCH, converge: CONVERGE, tallest: 0.5, flat: { scale: UNITS, x: MIDDLE_X, y: MIDDLE_Y }, arrives: true,
  });
  const arc = createArc(camera, SIZE);
  const help = createHelp(texts.help, HELP_Y);
  const point: MutableVec3 = [0, 0, 0];
  const spot = { u: 0, v: 0 };
  const cards = DECK.map((): Shown => ({
    motion: createMotion(SHAPE, createPose()), x: 0, y: 0, level: 0, flatX: 0, flatY: 0, rest: createPose(), goal: createPose(), faceUp: false, known: false,
    above: null, part: 'none', pose: createPose(),
  }));
  /** Pile after pile, from the lowest card: never in the order of the pack. */
  let order: Card[] = [];
  let state: State | null = null;
  let theme: Theme | null = null;
  let colors: SeatColors;
  let cast: Cast;
  let freeX = 0;
  let freeY = 0;
  let freeWidth = VIEW.width;
  let isWide = false;
  /** Reduced motion, told by the last frame. */
  let calm = false;

  // Places --------------------------------------------------------------------------------------------------------

  /** The rest of every card, for a new position of the round. */
  const arrange = (next: State) => {
    order = [];
    const lay = (card: Card, x: number, y: number, flatX: number, flatY: number, level: number, rest: CardPose, faceUp: boolean) => {
      order.push(card);
      Object.assign(cards[card], { x, y, flatX, flatY, level, rest, faceUp, above: null, part: 'full' });
    };
    const cover = (below: Card | undefined, above: Card, part: Shown['part']) => {
      if (below !== undefined) Object.assign(cards[below], { above, part });
    };
    /** Not quite one on the other. */
    const loose = (pose: CardPose, level: number, top: boolean) => (top ? pose : Object.assign(pose, { spin: 0.022 * wobble(level, 2), x: pose.x + 0.012 * wobble(level, 5) }));
    next.stock.forEach((card, i) => {
      const { x, y } = layout.STOCK;
      lay(card, x, y, flat.STOCK.x, y, i, loose(flatAt(x, y, i, Math.PI), i, i === next.stock.length - 1), false);
      cover(next.stock[i - 1], card, 'none');
    });
    const fan = Math.max(0, next.waste.length - next.drawCount);
    next.waste.forEach((card, i) => {
      const beside = Math.max(0, i - fan);
      const [x, y] = [layout.WASTE.x + beside * SOLID.beside, layout.WASTE.y];
      lay(card, x, y, flat.WASTE.x + beside * FLAT.beside, y, i, loose(flatAt(x, y, i), i, i >= fan), true);
      cover(next.waste[i - 1], card, i > fan ? 'side' : 'none');
    });
    for (const suit of SUITS) {
      const x = layout.foundationX(suit);
      for (let level = 0; level < next.foundations[suit]; level++) {
        const card = cardOf(suit, level + 1);
        lay(card, x, TOP_Y, flat.foundationX(suit), TOP_Y, level, loose(shelfAt(suit, level), level, level === next.foundations[suit] - 1), true);
        cover(level > 0 ? cardOf(suit, level) : undefined, card, 'none');
      }
    }
    next.columns.forEach((column, index) => {
      const steps = layout.stepsOf(column);
      const flatSteps = flat.stepsOf(column);
      const x = layout.columnX(index);
      let [y, flatY, tilt] = [SOLID.tableau, TABLEAU_Y, 0];
      const all = [...column.down, ...column.up];
      all.forEach((card, i) => {
        const isUp = i >= column.down.length;
        if (i > 0) {
          const step = i > column.down.length ? steps.up : steps.down;
          y += step;
          flatY += i > column.down.length ? flatSteps.up : flatSteps.down;
          // Its near edge is on the cloth, and it leans on the card before it: on the near edge of that one, or on its far part.
          const near = step / UNITS;
          tilt = Math.max(THICK / near, (THICK + (LONG - near) * tilt) / LONG);
        }
        const rest = flatAt(x, y, 0, isUp ? 0 : Math.PI);
        rest.tilt = tilt;
        rest.y += (LONG / 2) * Math.sin(tilt);
        lay(card, x, y, flat.columnX(index), flatY, i, rest, isUp);
        cover(all[i - 1], card, 'strip');
      });
    });
  };

  /** Of a card in one of the four fans of a round that is won. */
  const fanOf = (card: Card): CardPose => {
    const [suit, rank] = [suitOf(card), rankOf(card)];
    const angle = (rank - 7) * FAN.step;
    return createPose({
      x: FAN.radius * Math.sin(angle), y: (rank - 0.5) * THICK, z: worldZ(SOLID.tableau) + 0.8 + suit * FAN.apart + FAN.radius * (1 - Math.cos(angle)), spin: -angle,
    });
  };

  const holds = (x: number, y: number) => groundAt(camera, x, y, HELD, point) && Math.hypot(point[0], point[2]) < FURTHEST;
  /** How far the finger has brought the cards, on the plane where they are held. Near the horizon and over it, they wait at the last place on its way. */
  const dragged = ({ startX, startY, x, y }: Finger): [number, number] => {
    if (!holds(startX, startY)) return [0, 0];
    const [fromX, , fromZ] = point;
    let way = 1;
    if (!holds(x, y)) {
      way = 0;
      for (let step = 0.5; step > 1e-6; step /= 2) if (holds(startX + (x - startX) * (way + step), startY + (y - startY) * (way + step))) way += step;
      holds(startX + (x - startX) * way, startY + (y - startY) * way);
    }
    return [point[0] - fromX, point[2] - fromZ];
  };

  /** Follows the round: every card that has another place is on its way there. Called before anything is shown or touched. */
  const follow = () => {
    const scene = table.scene();
    const held = table.held();
    const before = state;
    if (scene.state !== before) arrange(scene.state);
    state = scene.state;
    const [byX, byZ] = held ? dragged(held.finger) : [0, 0];
    let sent = 0;
    for (const card of order) {
      const one = cards[card];
      let { rest: goal } = one;
      const inHand = held?.cards.includes(card) ?? false;
      if (scene.won !== null) goal = fanOf(card);
      else if (inHand) goal = { ...goal, x: goal.x + byX, y: HELD + 0.5 * LONG * Math.sin(HELD_TILT), z: goal.z + byZ, tilt: HELD_TILT, spin: 0 };
      else if (scene.picked.includes(card) || scene.cursor?.cards.includes(card)) goal = { ...goal, y: goal.y + PICKED };
      if (!before) {
        one.goal = one.rest;
        put(one, one.rest);
        continue;
      }
      if (same(goal, one.goal)) {
        // A new position of the round has new places, that may be the same.
        one.goal = goal;
        continue;
      }
      const { motion, goal: last } = one;
      const far = Math.hypot(goal.x - motion.pose.x, goal.z - motion.pose.z);
      const turns = goal.turn !== last.turn;
      let leg: Leg;
      if (scene.won !== null) {
        leg = { to: goal, time: FAN.time, after: rankOf(card) * FAN.card + suitOf(card) * FAN.family, arc: 0.7, ease: 'soft' };
      } else if (inHand) {
        leg = { to: goal, time: FOLLOWING };
      } else if (turns && far < 0.3) {
        // Once the cards that lay on it have left.
        leg = { to: goal, time: TURNING, after: 0.1, arc: 0.4, ease: 'soft' };
      } else if (far > 0.3 || turns) {
        const whole = before.stock.length === 0 && goal.turn > 0;
        leg = { to: goal, time: FLIGHT + (turns ? 0.05 : 0), after: sent * (whole ? 0.006 : turns ? 0.05 : 0.02), arc: Math.min(0.95, 0.3 + 0.1 * far), ease: 'soft' };
        sent++;
      } else {
        leg = { to: goal, time: NUDGE };
      }
      one.goal = goal;
      motion.go(leg);
    }
  };
  const put = ({ motion }: Shown, to: CardPose) => {
    motion.go({ to, time: 0 });
    motion.settle();
  };
  /** From the top of the stock, row after row. The last card of each column turns over once it is there. */
  const deal = (first: State) => {
    let turn = 0;
    const all = first.columns.map(({ down, up }) => [...down, ...up]);
    for (let row = 0; row < COLUMNS; row++) {
      for (let index = row; index < COLUMNS; index++) {
        // Fewer cards, when a move has been played before the first frame.
        const card = all[index][row];
        if (card === undefined) continue;
        const one = cards[card];
        const { motion, rest } = one;
        put(one, flatAt(layout.STOCK.x, layout.STOCK.y, first.stock.length + 27 - turn, Math.PI));
        motion.go({ to: { ...rest, turn: Math.PI }, time: FLIGHT + 0.04, after: 0.1 + DEAL_STEP * turn++, arc: 0.5, ease: 'soft' });
        if (rest.turn === 0) motion.then({ to: rest, time: TURNING, arc: 0.4, ease: 'soft' });
      }
    }
  };

  const isAway = (card: Card) => cards[card].motion.busy || cards[card].goal !== cards[card].rest;
  const isBusy = () => {
    follow();
    return cards.some(({ motion }) => motion.busy);
  };

  /** Where every card is drawn now: on its 2D drawing when the scene is flat. */
  const refresh = () => {
    const first = !state;
    follow();
    if (first) deal(state!);
    const { shake } = table.scene();
    const { depth } = camera;
    for (const card of order) {
      const one = cards[card];
      const { pose, motion } = one;
      Object.assign(pose, motion.pose);
      if (one.faceUp) one.known = true;
      else if (!motion.busy) one.known = false;
      if (!calm && shake?.cards.includes(card)) pose.x += 0.06 * Math.sin(shake.time * Math.PI * 4) * (1 - shake.time);
      if (depth === 1) continue;
      const to = (from: number, goal: number) => goal + (from - goal) * depth;
      pose.x = to(pose.x, worldX(one.flatX + CARD.width / 2));
      pose.z = to(pose.z, worldZ(one.flatY + CARD.height / 2));
      pose.y = to(pose.y, THICK / 2 + one.level * PRESSED);
      pose.tilt *= depth;
      pose.spin *= depth;
    }
  };

  // Touch ---------------------------------------------------------------------------------------------------------

  /** A card on its way is already where it goes, as in 2D: the stock can be touched again at once. */
  const placed = (card: Card) => (cards[card].motion.busy ? cards[card].goal : cards[card].pose);
  const ground = (x: number, y: number) => (groundAt(camera, x, y, 0, point)
    ? { x: point[0] * UNITS + MIDDLE_X, y: point[2] * UNITS + MIDDLE_Y } : { x: -UNITS, y: -UNITS });

  const project3d = ({ x, y, z, tilt }: CardPose, across: number, down: number) => {
    // Over the middle of the thickness, for a card that is not turned.
    project(camera, x + across, y + down * -Math.sin(tilt) + (THICK / 2) * Math.cos(tilt), z + down * Math.cos(tilt) + (THICK / 2) * Math.sin(tilt), point);
    return { x: point[0], y: point[1] };
  };

  // Drawing -------------------------------------------------------------------------------------------------------

  const drawFrame = (r3: Renderer3D, pose: Readonly<CardPose>, target: boolean, strong: boolean) => {
    pushCard(r3, pose);
    r3.material('matte');
    drawRing(r3, WOODS.ebony, strong ? 1.17 : 1.1);
    r3.material('enamel');
    r3.translate(0, 0.004, 0);
    r3.glow(strong ? 0.6 : 0.25);
    drawRing(r3, target ? SIGNAL : WOODS.boxwood, strong ? 1.13 : 1.07);
    r3.pop();
  };
  const drawMarks = (r3: Renderer3D, { targets, aimed, picked, cursor, stockAimed }: Scene) => {
    const now = state!;
    const isAimed = (target: Target) => aimed !== null && aimed.pile === target.pile && (target.pile === 'foundation' || (aimed.pile === 'column' && aimed.index === target.index));
    if (picked.length > 0) {
      for (const target of targets) {
        const suit = suitOf(picked[0]);
        const [count, index] = target.pile === 'foundation' ? [now.foundations[suit], -1] : [0, target.index];
        const last = target.pile === 'foundation' ? (count > 0 ? cardOf(suit, count) : undefined) : now.columns[index].up.at(-1);
        const empty = target.pile === 'foundation' ? slotAt(layout.foundationX(suit), TOP_Y) : slotAt(layout.columnX(index), SOLID.tableau);
        drawFrame(r3, last === undefined ? empty : cards[last].pose, true, isAimed(target));
      }
    }
    for (const card of picked) drawFrame(r3, cards[card].pose, false, false);
    if (cursor) {
      for (const card of cursor.cards) if (!picked.includes(card)) drawFrame(r3, cards[card].pose, false, true);
      if (cursor.place) {
        const { x, y } = cursor.place;
        const top = now.stock.at(-1);
        // The places of the scene come from the 2D view.
        const index = SLOTS.findIndex((_, i) => (i === 0 ? flat.STOCK.x : i === 1 ? flat.WASTE.x : i < 6 ? flat.foundationX((i - 2) as Suit) : flat.columnX(i - 6)) === x && (i < 6) === (y === TOP_Y));
        drawFrame(r3, index === 0 && top !== undefined ? { ...cards[top].pose, turn: 0 } : SLOTS[index].pose, false, true);
      }
    }
    if (stockAimed) {
      const top = now.stock.at(-1);
      drawFrame(r3, top === undefined ? SLOTS[0].pose : { ...cards[top].pose, turn: 0 }, true, true);
    }
  };

  return {
    camera,
    get busy() { return camera.shown.peek() !== '2d' && isBusy(); },
    step: (across, down) => seenStep(SIZE, camera.camera.pose.yaw, across, down),
    touch(x, y) {
      refresh();
      const index = cardAt(camera, SHAPE, order.length, (i) => placed(order[i]), x, y, spot);
      if (index >= 0) {
        const { x: left, y: top } = cards[order[index]];
        const pose = placed(order[index]);
        const u = Math.cos(pose.turn) < 0 ? 1 - spot.u : spot.u;
        return { x: left + u * CARD.width, y: top + spot.v * CARD.height };
      }
      const slot = cardAt(camera, SHAPE, SLOTS.length, (i) => SLOTS[i].pose, x, y, spot);
      return slot >= 0 ? { x: SLOTS[slot].x + spot.u * CARD.width, y: SLOTS[slot].y + spot.v * CARD.height } : ground(x, y);
    },
    drop(home, finger) {
      const [byX, byZ] = dragged(finger);
      project(camera, worldX(home.x + CARD.width / 2) + byX, HELD, worldZ(home.y + CARD.height / 2) + byZ, point);
      return ground(point[0], point[1]);
    },
    seen(x, y) {
      refresh();
      for (let i = order.length - 1; i >= 0; i--) {
        const { x: left, y: top } = cards[order[i]];
        const [across, down] = [x - left - CARD.width / 2, y - top - CARD.height / 2];
        if (Math.abs(across) <= CARD.width / 2 && Math.abs(down) <= CARD.height / 2) return project3d(placed(order[i]), across / UNITS, down / UNITS);
      }
      const slot = SLOTS.find(({ x: left, y: top }) => x >= left && x <= left + CARD.width && y >= top && y <= top + CARD.height);
      if (slot) return project3d(slot.pose, (x - slot.x - CARD.width / 2) / UNITS, (y - slot.y - CARD.height / 2) / UNITS);
      project(camera, worldX(x), 0, worldZ(y), point);
      return { x: point[0], y: point[1] };
    },
    input: (event, isFree) => camera.input(event, isFree),
    update(dt, reducedMotion) {
      calm = reducedMotion;
      refresh();
      for (const { motion } of cards) {
        if (reducedMotion) motion.settle();
        else motion.update(dt);
      }
      if (dt > 0 || !camera.still) camera.update(dt, reducedMotion);
      arc.update(dt, reducedMotion);
      if (camera.shown.peek() !== '2d') help.update(dt);
    },
    draw(r3) {
      const { free } = r3;
      if (free.x !== freeX || free.width !== freeWidth || free.y !== freeY) {
        [freeX, freeWidth, freeY] = [free.x, free.width, free.y];
        const left = Math.min(0, free.x + BESIDE);
        const top = Math.min(AREA.y, free.y + AREA.y);
        camera.fitTo({ x: left, y: top, width: Math.max(VIEW.width, free.x + free.width - BESIDE) - left, height: AREA.y + AREA.height - top - (free.width > 1.5 * VIEW.width ? SHORTER : 0) });
        isWide = free.width / 2 / camera.base.pose.scale > WIDE;
        theme = null;
      }
      if (r3.theme !== theme) {
        theme = r3.theme;
        colors = seatColors(theme, camera, SIZE, VIEW.width);
        const { stage, ...look } = isWide ? lookAround(colors.look) : colors.look;
        cast = createCast({ ...look, set: 'solitaire', stage: { min: stage!.min, max: [stage!.max[0], 2.6, stage!.max[2]] } });
      }
      calm = r3.reducedMotion;
      if (calm) {
        refresh();
        for (const { motion } of cards) motion.settle();
        camera.update(0, true);
      }
      refresh();
      r3.begin(camera, cast.look);
      const { depth } = camera;
      if (depth === 1) {
        r3.still('mat', bake, (model) => drawMat(model, camera.rim, SIZE, SLOTS));
        r3.still('shelf', bake, (model) => drawShelf(model, SLOTS));
      } else {
        // The shelf sinks in the table while the scene lies down.
        r3.push();
        r3.still('mat', bake, (model) => drawMat(model, camera.rim, SIZE, SLOTS));
        r3.scale(1, Math.max(0.01, depth), 1);
        r3.still('shelf', bake, (model) => drawShelf(model, SLOTS));
        r3.pop();
      }
      drawTable(r3, camera, SIZE, (inner, back) => inner.still('things', bake, (model) => (isWide ? drawAround(model, drawBox) : drawThings(model, back)), `${isWide} ${r3.theme.dark}`));
      arc.draw(r3, colors);
      const scene = table.scene();
      if (scene.state.stock.length === 0 && scene.state.waste.length > 0) drawArrow(r3, SLOTS[0].pose);
      if (scene.won === null) drawMarks(r3, scene);
      const discs = r3.level === 'low' || r3.level === 'plain';
      for (const card of order) {
        const { pose, above, part, known, faceUp, motion } = cards[card];
        const covered = above !== null && !isAway(above) && !isAway(card);
        const shows = known && pose.turn < Math.PI - 1e-3;
        const turning = shows && (motion.busy || !faceUp) && pose.turn > 1e-3;
        const name = covered && part === 'none' ? 'blank' : turning ? 'turning' : shows ? 'open' : 'hidden';
        cast.add(name, pose);
        drawCard(r3, name, pose, name === 'blank' ? drawBlank : name === 'turning' ? drawTurning : name === 'open' ? drawOpen : drawHidden);
        if (name === 'blank') continue;
        if (shows) {
          pushCard(r3, pose);
          drawInk(r3, card, covered && part !== 'none' ? part : 'full');
          r3.pop();
        }
        if (discs) r3.shadow(pose.x + 0.3 * pose.y, 0.003, pose.z + 0.25 * pose.y, 1.2, LONG * 1.15);
      }
      cast.end();
    },
    drawOver(r) {
      const opacity = 1 - camera.ink;
      if (opacity <= 0) return;
      if (opacity < 1) r.opacity(opacity);
      const { stock } = table.scene().state;
      if (stock.length > 0 && !camera.turned) {
        // How many cards are left, as in 2D.
        const { ivory } = woodsOf(r.theme);
        const { x, y } = project3d(flatAt(layout.STOCK.x, layout.STOCK.y, stock.length - 1), 0, 0);
        r.circle(x, y, 11.5, ivory.edge);
        r.circle(x, y, 10.5, ivory.face);
        r.text(String(stock.length), x, y, 13, ivory.mark, { weight: 'bold' });
      }
      if (table.showsHelp && !camera.turned) help.draw(r, opacity);
      if (opacity < 1) r.opacity(1);
    },
  };
}
