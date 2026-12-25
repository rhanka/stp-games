/**
 * The same round with thick cards on a tray of cloth, on the table of the board games. The view reads the state and shows how each card goes to
 * its new place: it decides nothing. Places are those of `layout.ts`, 48 units for one metre. A card that is hidden has the model of a blank one,
 * and the cards are told pile after pile: nothing in the scene says what it is.
 */
import type { GameShape, InputEvent } from '../../core/contract';
import { chance } from '../../core/random';
import type { Renderer, Theme } from '../../gl/types';
import { readable } from '../../gl/readable';
import { woodsOf } from '../../gl/wood';
import { bake } from '../../gl3d/bake';
import { type BoardSize, createSeatedCamera, drawTable } from '../../gl3d/board/board';
import { type BoardStep, seenStep } from '../../gl3d/board/keys';
import { type SeatColors, createArc, createHelp, HELP_TIME, seatColors } from '../../gl3d/board/seat';
import { WIDE, drawAround, lookAround } from '../../gl3d/cards/around';
import { type CardPose, type CardShape, type Cast, createCast, createPose, drawCard, pushCard } from '../../gl3d/cards/card';
import { type CardMotion, type Leg, createMotion } from '../../gl3d/cards/motion';
import { cardAt, groundAt } from '../../gl3d/cards/pick';
import { project } from '../../gl3d/picking';
import { SIGNAL, WOODS, drawThings } from '../../gl3d/places/table';
import type { MutableVec3, Renderer3D, SceneLook } from '../../gl3d/types';
import { type Part, SHAPE, UNITS, drawBlank, drawBox, drawHidden, drawInk, drawOpen, drawRing, drawTurning } from './cards3d';
import { BUTTON, CARD, FLAT, type Plan, SOLID, type Spacing, TABLEAU_Y, TOP_Y, UPRIGHT, VIEW, createLayout } from './layout';
import { type Card, cardOf, COLUMNS, dealt, DECK, type State, SUITS, suitOf, rankOf, type Suit } from './rules';
import { texts } from './texts';
import { SHELF, drawArrow, drawMat, drawShelf } from './table3d';
import { lastOf, sameTarget, type Scene } from './view';

/** Behind the shelf, in units of the layout. */
const TOP = -13;
const MIDDLE_X = VIEW.width / 2;
const AREA = { x: 0, y: 2, width: VIEW.width, height: BUTTON.y - 44 };
/** On the part of the cloth that the deal leaves empty. */
const HELP_Y = BUTTON.y - 94;
/** The same on a screen held flat. */
const ASIDE = 72;
const BESIDE = 3;
/** Less height on a wide screen, where the tray would touch the buttons at its side. */
const SHORTER = 14;
/** Low, and with little perspective: the far row is then nearly as wide as the near one, and each column has its 44 CSS px at 360 x 640. */
const PITCH = (50 * Math.PI) / 180;
const CONVERGE = 0.94;

/** Metres. */
const PICKED = 0.13;
const HELD = 0.55;
const HELD_TILT = 0.12;

/** Seconds. */
const FLIGHT = 0.3;
const NUDGE = 0.09;
const FOLLOWING = 0.055;
const TURNING = 0.3;
const DEAL_STEP = 0.022;
/** The four fans of the end, one under the other: wide enough for every rank to be read. */
const FAN = { time: 0.42, card: 0.022, family: 0.04, radius: 6, step: (4.9 * Math.PI) / 180, apart: 2.1 } as const;

export interface View3D {
  readonly camera: ReturnType<typeof createSeatedCamera>;
  /** Something is still seen moving. */
  readonly busy: boolean;
  step(across: number, down: number): BoardStep;
  /** The point of the layout that a touch means: on the card that is seen there, else on the cloth. */
  touch(x: number, y: number): { x: number; y: number };
  /** Where the middle of the first card in hand is, in the layout: what is seen under it. */
  drop(home: { x: number; y: number }, finger: Finger): { x: number; y: number };
  /** What testing/seen.ts reads. */
  readonly inside: {
    readonly cards: readonly Readonly<Shown>[];
    order(): readonly Card[];
    readonly room: Room;
    placed(card: Card): CardPose;
    project3d(pose: CardPose, across: number, down: number): { x: number; y: number };
  };
  /** The box has another shape. */
  fit(shape: GameShape, plan: Plan, pixels: number): void;
  /** Outline of the cloth. */
  field(): number[];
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

type Model = (r3: Renderer3D) => void;
/** Sizes and slopes of a look. */
interface Style {
  readonly shape: CardShape;
  readonly shelf: { readonly tilt: number; readonly foot: number };
  readonly pitch: number;
  /** What the far side keeps of the width of the near one. */
  readonly converge: number;
  readonly upright: Spacing;
  /** What another shape changes: held flat, all the height is for the cards, and a long column is pressed more. */
  readonly wide: Partial<Spacing>;
  /** Around the cards, in units of the layout. */
  readonly margin: { readonly x: number; readonly y: number };
  /** The least at each side of a screen held flat. */
  readonly aside: number;
  /** Its light, and the name under which its models are kept. */
  readonly lookOf: (look: SceneLook, dark: boolean) => SceneLook;
  readonly models: Readonly<Record<'blank' | 'hidden' | 'open' | 'turning', Model>>;
  /** What is printed on a card, and `left`: the units that the next card of its column leaves of a strip. */
  readonly ink: (r3: Renderer3D, card: Card, part: Shown['part'], left: number) => void;
  /** Around a card or a place: one that can take the cards, or the cards that are meant. */
  readonly mark: (r3: Renderer3D, target: boolean, strong: boolean) => void;
  /** On the place of the stock when it is empty: a touch makes it again. */
  readonly again: Model;
}
/** Other cards on another table: a file of `parts/`. The places and the rules are those of the game. */
export interface Skin extends Style {
  /** On the table, under a card. */
  under(r3: Renderer3D, pose: Readonly<CardPose>): void;
  /** All that never moves. */
  table(r3: Renderer3D, slots: readonly { pose: Readonly<CardPose> }[]): void;
}
const CLASSIC: Style = {
  shape: SHAPE, shelf: SHELF, pitch: PITCH, converge: CONVERGE, upright: SOLID, wide: { bottom: 450, hidden: { most: 17, least: 5 }, read: 24 }, margin: { x: 10, y: 0 }, aside: ASIDE,
  lookOf: (look) => ({ ...look, set: 'solitaire' }),
  models: { blank: drawBlank, hidden: drawHidden, open: drawOpen, turning: drawTurning },
  ink: drawInk,
  again: drawArrow,
  mark(r3, target, strong) {
    r3.material('matte');
    drawRing(r3, WOODS.ebony, strong ? 1.17 : 1.1);
    r3.material('enamel');
    r3.translate(0, 0.004, 0);
    r3.glow(strong ? 0.6 : 0.25);
    drawRing(r3, target ? SIGNAL : WOODS.boxwood, strong ? 1.13 : 1.07);
  },
};

const wobble = (index: number, seed: number) => 2 * chance(index, seed) - 1;
export const worldX = (x: number) => (x - MIDDLE_X) / UNITS;
const same = (a: Readonly<CardPose>, b: Readonly<CardPose>) =>
  a.x === b.x && a.y === b.y && a.z === b.z && a.spin === b.spin && a.tilt === b.tilt && a.turn === b.turn;

/** A table, for the places of its cards: from behind the shelf to under the longest column. */
function roomOf({ shape, shelf, margin }: Style, spacing: Spacing) {
  const { thickness: THICK, length: LONG } = shape;
  const PRESSED = THICK / 2;
  const layout = createLayout(spacing);
  const foot = spacing.bottom + 7;
  const middle = (TOP + foot) / 2;
  const size: BoardSize = { columns: (6 * spacing.pitch + CARD.width + margin.x) / UNITS, rows: (foot - TOP + margin.y) / UNITS };
  const worldZ = (y: number) => (y - middle) / UNITS;
  /** A card flat on the cloth, `level` cards above it. */
  const flatAt = (x: number, y: number, level: number, turn = 0): CardPose =>
    createPose({ x: worldX(x + CARD.width / 2), y: THICK / 2 + level * PRESSED, z: worldZ(y + CARD.height / 2), turn });
  /** A card on the slope of the shelf. */
  const shelfAt = (suit: Suit, level: number): CardPose => {
    const [sin, cos] = [Math.sin(shelf.tilt), Math.cos(shelf.tilt)];
    const up = THICK / 2 + level * PRESSED;
    return createPose({
      x: worldX(layout.foundationX(suit) + CARD.width / 2), y: shelf.foot + (LONG / 2) * sin + up * cos, z: worldZ(TOP_Y + CARD.height) - (LONG / 2) * cos + up * sin, tilt: shelf.tilt,
    });
  };
  /** The places that may be empty, as cards without a thickness. */
  const slotOf = (x: number, y: number): CardPose => ({ ...flatAt(x, y, 0), y: 0.004 });
  const slots: readonly { x: number; y: number; pose: CardPose }[] = [
    { ...layout.STOCK, pose: slotOf(layout.STOCK.x, TOP_Y) },
    { ...layout.WASTE, pose: slotOf(layout.WASTE.x, TOP_Y) },
    ...SUITS.map((suit) => ({ x: layout.foundationX(suit), y: TOP_Y, pose: shelfAt(suit, -0.8) })),
    ...Array.from({ length: COLUMNS }, (_, index) => ({ x: layout.columnX(index), y: spacing.tableau, pose: slotOf(layout.columnX(index), spacing.tableau) })),
  ];
  return { layout, size, middle, worldZ, flatAt, shelfAt, slots };
}
type Room = ReturnType<typeof roomOf>;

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
  part: Part;
  /** Where it is drawn. */
  pose: CardPose;
}

export function createView3D(table: Table, skin?: Skin): View3D {
  const style = skin ?? CLASSIC;
  const { shape: SHAPE, upright: SOLID, models, ink } = style;
  const { thickness: THICK, length: LONG } = SHAPE;
  /** From one card to the next in a pile: they are pressed together, or the stock would be a tower. */
  const PRESSED = THICK / 2;
  const ROOM = roomOf(style, SOLID);
  /** The columns go apart where a finger needs it. */
  const wideRoom = (spread: number, corner?: Spacing['corner']) => {
    const pitch = SOLID.pitch * spread;
    return roomOf(style, { ...SOLID, ...style.wide, pitch, left: MIDDLE_X - CARD.width / 2 - 3 * pitch, corner });
  };
  /** The room of the moment. The camera reads its size at each turn. */
  let room = ROOM;
  let { layout, worldZ, flatAt, shelfAt, slots } = room;
  let flat = UPRIGHT.layout;
  const size = { ...room.size };
  const lying = { scale: UNITS, x: MIDDLE_X, y: room.middle };
  /** Held flat, the box is the stage. */
  let isStage = false;
  let age = 0;
  const camera = createSeatedCamera(VIEW, size, {
    fit: { ...AREA }, pitch: style.pitch, converge: style.converge, tallest: 0.5, flat: lying, arrives: true,
  });
  const arc = createArc(camera, size);
  let help = createHelp(texts.help, HELP_Y);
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
      const steps = layout.stepsOf(column, index);
      const flatSteps = flat.stepsOf(column, index);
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
          // Those that are a mere edge lean no more than others.
          tilt = Math.min(0.384, Math.max(THICK / near, (THICK + (LONG - near) * tilt) / LONG));
        }
        const rest = flatAt(x, y, 0, isUp ? 0 : Math.PI);
        rest.tilt = tilt;
        rest.y += (LONG / 2) * Math.sin(tilt);
        lay(card, x, y, flat.columnX(index), flatY, i, rest, isUp);
        // Of a hidden card that is a mere edge, no print is drawn: it would come through the next one.
        cover(all[i - 1], card, i <= column.down.length && steps.down < 2 ? 'none' : 'strip');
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

  /** From the middle of the tray, the cards in hand go no further than its length, whatever the finger does. */
  const holds = (x: number, y: number) => groundAt(camera, x, y, HELD, point) && Math.hypot(point[0], point[2]) < size.rows;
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
      const rank = held?.cards.indexOf(card) ?? -1;
      const inHand = rank >= 0;
      if (scene.won !== null) goal = fanOf(card);
      else if (inHand) goal = { ...goal, x: goal.x + byX, y: HELD + 0.5 * LONG * Math.sin(HELD_TILT), z: goal.z + byZ + (isStage ? (rank * SOLID.open - one.y + cards[held!.cards[0]].y) / UNITS : 0), tilt: HELD_TILT, spin: 0 };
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
    // Fewer cards, when a move has been played before the first frame.
    dealt(first).forEach((card, turn) => {
      const one = cards[card];
      const { motion, rest } = one;
      put(one, flatAt(layout.STOCK.x, layout.STOCK.y, first.stock.length + 27 - turn, Math.PI));
      motion.go({ to: { ...rest, turn: Math.PI }, time: FLIGHT + 0.04, after: 0.1 + DEAL_STEP * turn, arc: 0.5, ease: 'soft' });
      if (rest.turn === 0) motion.then({ to: rest, time: TURNING, arc: 0.4, ease: 'soft' });
    });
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
    ? { x: point[0] * UNITS + MIDDLE_X, y: point[2] * UNITS + room.middle } : { x: -UNITS, y: -UNITS });

  const project3d = ({ x, y, z, tilt }: CardPose, across: number, down: number) => {
    // Over the middle of the thickness, for a card that is not turned.
    project(camera, x + across, y + down * -Math.sin(tilt) + (THICK / 2) * Math.cos(tilt), z + down * Math.cos(tilt) + (THICK / 2) * Math.sin(tilt), point);
    return { x: point[0], y: point[1] };
  };

  const settle = () => cards.forEach(({ motion }) => motion.settle());

  // Drawing -------------------------------------------------------------------------------------------------------

  /** From the top of the place, at `v` of the length of a card, which may be longer than its place and has the same middle. Its edges still belong to it. */
  const down = (v: number) => Math.min(CARD.height, Math.max(0, CARD.height / 2 + (v - 0.5) * LONG * UNITS));
  const drawFrame = (r3: Renderer3D, pose: Readonly<CardPose>, target: boolean, strong: boolean) => {
    pushCard(r3, pose);
    style.mark(r3, target, strong);
    r3.pop();
  };
  const drawMarks = (r3: Renderer3D, { targets, aimed, picked, cursor, stockAimed }: Scene) => {
    const now = state!;
    if (picked.length > 0) {
      for (const target of targets) {
        const suit = suitOf(picked[0]);
        const last = lastOf(now, target, suit);
        drawFrame(r3, (last === undefined ? slots[target.pile === 'foundation' ? 2 + suit : 6 + target.index] : cards[last]).pose, true, sameTarget(aimed, target));
      }
    }
    for (const card of picked) drawFrame(r3, cards[card].pose, false, false);
    const stockPose = () => (now.stock.length > 0 ? { ...cards[now.stock.at(-1)!].pose, turn: 0 } : slots[0].pose);
    if (cursor) {
      for (const card of cursor.cards) if (!picked.includes(card)) drawFrame(r3, cards[card].pose, false, true);
      if (cursor.place) {
        const { slot } = cursor.place;
        drawFrame(r3, slot === 0 ? stockPose() : slots[slot].pose, false, true);
      }
    }
    if (stockAimed) drawFrame(r3, stockPose(), true, true);
  };

  return {
    camera,
    get busy() { return camera.shown.peek() !== '2d' && isBusy(); },
    step: (across, down) => seenStep(size, camera.camera.pose.yaw, across, down),
    touch(x, y) {
      refresh();
      const index = cardAt(camera, SHAPE, order.length, (i) => placed(order[i]), x, y, spot);
      if (index >= 0) {
        const { x: left, y: top } = cards[order[index]];
        const pose = placed(order[index]);
        const u = Math.cos(pose.turn) < 0 ? 1 - spot.u : spot.u;
        return { x: left + u * CARD.width, y: top + down(spot.v) };
      }
      const slot = cardAt(camera, SHAPE, slots.length, (i) => slots[i].pose, x, y, spot);
      return slot >= 0 ? { x: slots[slot].x + spot.u * CARD.width, y: slots[slot].y + down(spot.v) } : ground(x, y);
    },
    drop(home, finger) {
      const [byX, byZ] = dragged(finger);
      project(camera, worldX(home.x + CARD.width / 2) + byX, HELD, worldZ(home.y + CARD.height / 2) + byZ, point);
      return ground(point[0], point[1]);
    },
    inside: {
      cards, placed, project3d,
      get room() { return room; },
      order() {
        refresh();
        return order;
      },
    },
    fit({ wide, width, height }, plan, pixels) {
      isStage = wide;
      flat = plan.layout;
      if (age < HELP_TIME) {
        help = createHelp(texts.help, HELP_Y, wide ? Math.max(12, 12 / pixels) : 12);
        help.update(age);
      }
      const furnish = (next: Room, view: { width: number; height: number }, area = AREA) => {
        room = next;
        ({ layout, worldZ, flatAt, shelfAt, slots } = room);
        Object.assign(size, room.size);
        lying.y = room.middle;
        camera.fitTo(area, view);
      };
      if (!wide) furnish(ROOM, VIEW);
      // Beside the message, on a tablet too.
      const half = width - plan.middle - style.aside;
      const area = { x: plan.middle - half, y: 3, width: 2 * half, height: height - 6 };
      for (let [spread, more, turn] = [1, 2, 0]; wide && more > 1 && turn < 6; turn++) {
        // The same corner as in 2D, on the cloth.
        const furnishTo = (corner?: Spacing['corner']) => furnish(wideRoom(spread, corner), { width, height }, area);
        furnishTo();
        if (plan.corner && groundAt(camera.base, plan.corner.x, plan.corner.y, 0, point)) furnishTo({ x: point[0] * UNITS + MIDDLE_X, y: point[2] * UNITS + room.middle - (LONG * UNITS - CARD.height) / 2 });
        // 44 CSS px for a column, at the far end too.
        const at = (x: number) => (project(camera.base, x, 0, worldZ(TOP_Y), point), point[0]);
        more = 44.05 / pixels / (at((SOLID.pitch / UNITS) * spread) - at(0));
        spread *= more * 1.001;
      }
      // As before the first picture.
      [freeX, freeY, freeWidth, theme] = [0, 0, VIEW.width, null];
      if (age < 1) state = null;
      if (!state) return;
      arrange(state);
      for (const card of order) {
        const one = cards[card];
        one.goal = one.rest;
        put(one, one.rest);
      }
    },
    field: () => [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([x, z]) => {
      project(camera.base, (x * size.columns) / 2, 0, (z * size.rows) / 2, point);
      return [point[0], point[1]];
    }),
    input: (event, isFree) => camera.input(event, isFree),
    update(dt, reducedMotion) {
      calm = reducedMotion;
      age += dt;
      refresh();
      if (reducedMotion) settle();
      else for (const { motion } of cards) motion.update(dt);
      if (dt > 0 || !camera.still) camera.update(dt, reducedMotion);
      arc.update(dt, reducedMotion);
      if (camera.shown.peek() !== '2d') help.update(dt);
    },
    draw(r3) {
      const { free } = r3;
      if (!isStage && (free.x !== freeX || free.width !== freeWidth || free.y !== freeY)) {
        [freeX, freeWidth, freeY] = [free.x, free.width, free.y];
        const left = Math.min(0, free.x + BESIDE);
        const top = Math.min(AREA.y, free.y + AREA.y);
        camera.fitTo({ x: left, y: top, width: Math.max(VIEW.width, free.x + free.width - BESIDE) - left, height: AREA.y + AREA.height - top - (free.width > 1.5 * VIEW.width ? SHORTER : 0) });
        theme = null;
      }
      if (r3.theme !== theme) {
        theme = r3.theme;
        isWide = free.width / 2 / camera.base.pose.scale > WIDE;
        colors = seatColors(theme, camera, size, r3.width);
        const { stage, ...look } = isWide ? lookAround(colors.look) : colors.look;
        cast = createCast({ ...style.lookOf(look, theme.dark), stage: { min: stage!.min, max: [stage!.max[0], 2.6, stage!.max[2]] } });
      }
      calm = r3.reducedMotion;
      if (calm) {
        refresh();
        settle();
        camera.update(0, true);
      }
      refresh();
      r3.begin(camera, cast.look);
      const kind = size.columns + size.rows;
      if (skin) r3.still('mat', bake, (model) => skin.table(model, slots), kind);
      else {
        r3.push();
        r3.still('mat', bake, (model) => drawMat(model, camera.rim, size, slots), kind);
        // The shelf sinks in the table while the scene lies down.
        r3.scale(1, Math.max(0.01, camera.depth), 1);
        r3.still('shelf', bake, (model) => drawShelf(model, slots), kind);
        r3.pop();
        drawTable(r3, camera, size, (inner, back) => inner.still('things', bake, (model) => (isWide ? drawAround(model, drawBox) : drawThings(model, back)), `${isWide} ${r3.theme.dark}`));
      }
      // It belongs to the table of the board games.
      if (!isStage && !skin) arc.draw(r3, colors);
      const scene = table.scene();
      if (scene.state.stock.length === 0 && scene.state.waste.length > 0) {
        pushCard(r3, slots[0].pose);
        style.again(r3);
        r3.pop();
      }
      if (scene.won === null) drawMarks(r3, scene);
      const discs = r3.level === 'low' || r3.level === 'plain';
      for (const card of order) {
        const { pose, above, part, known, faceUp, motion } = cards[card];
        const covered = above !== null && !isAway(above) && !isAway(card);
        const shows = known && pose.turn < Math.PI - 1e-3;
        const turning = shows && (motion.busy || !faceUp) && pose.turn > 1e-3;
        const name = covered && part === 'none' ? 'blank' : turning ? 'turning' : shows ? 'open' : 'hidden';
        cast.add(name, pose);
        drawCard(r3, name, pose, models[name]);
        skin?.under(r3, pose);
        if (name === 'blank') continue;
        if (shows) {
          pushCard(r3, pose);
          ink(r3, card, covered ? part : 'full', covered ? cards[above].y - cards[card].y : 0);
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
        const size = isStage ? readable(r, 13) : 13;
        r.circle(x, y, 11.5 * (size / 13), ivory.edge);
        r.circle(x, y, 10.5 * (size / 13), ivory.face);
        r.text(String(stock.length), x, y, size, ivory.mark, { weight: 'bold' });
      }
      if (table.showsHelp && !camera.turned) help.draw(r, opacity);
      if (opacity < 1) r.opacity(1);
    },
  };
}
