/**
 * The same round with thick cards on a tray of cloth, on the table of the board games. The view reads the state and shows how each card goes to
 * its new place: it decides nothing. Places are those of the game, stretched, 48 units for one metre. A card that is hidden has the model of a
 * blank one, and the cards are told pile after pile: nothing in the scene says what it is.
 */
import type { GameShape, InputEvent, Rect } from '../core/contract';
import type { Renderer, Theme } from '../gl/types';
import { hex, mix } from '../gl/color';
import { readable } from '../gl/readable';
import { woodsOf } from '../gl/wood';
import { bake } from '../gl3d/bake';
import { type BoardSize, createSeatedCamera, SEATED_RIM } from '../gl3d/board/camera';
import { type BoardStep, seenStep } from '../gl3d/board/keys';
import { type CardPose, type CardShape, type Cast, createCast, createPose, drawCard, pushCard } from '../gl3d/cards/card';
import { type CardMotion, type Leg, createMotion } from '../gl3d/cards/motion';
import { cardAt, groundAt } from '../gl3d/cards/pick';
import { project } from '../gl3d/picking';
import type { Area, MutableVec3, Renderer3D, SceneLook } from '../gl3d/types';
import { type Card, rankOf, type Suit, suitOf } from './cards';
import { drawAgain } from './figures';
import { SHAPE, UNITS, drawBlank, drawHidden, drawInk, drawOpen, type Part, drawRing, drawShaded, drawSign, drawThinRing, drawTurning } from './face3d';
import { rankLabel } from './names';
import { type State, topOf } from './rules';
import { BOTTOM, BUTTON, CARD, cardY, PITCH, type Place, type Plan, SEEN, type Spot, stepsIn, TOP, VIEW, WIDE } from './table';
import { familyBeside, type Look, RING, type Scene } from './view';

/** The plan of the 2D view, larger: the table is seen from its side, so that it needs more length for the same picture. */
const WIDER = 54 / PITCH;
const LONGER = 1.165;
const MIDDLE_X = VIEW.width / 2;
/** Of the tray, in units, from behind the first row to under the longest column. */
const BACK = TOP - 18;
const FOOT = TOP + (BOTTOM - CARD.height - TOP) * LONGER + CARD.height + 7;
const MIDDLE_Y = (BACK + FOOT) / 2;
/** Of the middle of a card whose top left corner is there in the 2D view, in metres. */
const worldZ = (y: number) => (TOP + (y - TOP) * LONGER + CARD.height / 2 - MIDDLE_Y) / UNITS;
const flatY = (z: number) => TOP + (z * UNITS + MIDDLE_Y - CARD.height / 2 - TOP) / LONGER + CARD.height / 2;

/** CSS pixels of a unit of the plan, down the table, for one of the 2D view: at the far end, on the narrowest screens. */
const FLATTER = 0.8;

const AREA = { x: 0, y: 2, width: VIEW.width, height: BUTTON.y - 44 };
const BESIDE = 3;
/** Less height on a wide screen, where the tray would touch the buttons at its side. */
const SHORTER = 14;
/** The least that a finger needs, and what an upright phone has around the box, in CSS pixels. */
const [FINGER, MARGIN] = [44.4, 8];
/** Around a card: a place that can take the cards, or the cards that are meant, always over a dark line. */
const [SIGNAL, MEANT, UNDER] = [hex(0x38b6e8), hex(0xf6e7c8), hex(0x35201b)];

/** Metres. */
const PICKED = 0.13;
const HELD = 0.55;
const HELD_TILT = 0.12;

/** Seconds. */
const FLIGHT = 0.3;
const NUDGE = 0.09;
const FOLLOWING = 0.055;
const TURNING = 0.3;
const DEAL_STEP = 0.016;
/** The wave that goes over the table at the end, in metres, then how many go by in a second. */
const WAVE = { high: 0.35, pace: 1.1 } as const;

export interface Finger { readonly startX: number; readonly startY: number; readonly x: number; readonly y: number }

export interface View3D {
  readonly camera: ReturnType<typeof createSeatedCamera>;
  /** Something is still seen moving. */
  readonly busy: boolean;
  step(across: number, down: number): BoardStep;
  /** The box has another shape. `plan`: how far apart the columns of the 2D view are, for the change of view, and their middle. `pixels`: CSS pixels of a unit. */
  fit(shape: Pick<GameShape, 'width' | 'height' | 'wide'>, plan: Pick<Plan, 'middle' | 'stretch' | 'corner'>, pixels: number): void;
  /** Outline of the cloth. */
  field(): number[];
  /** What a touch means: the card that is seen there, else a point of the upright 2D plan. */
  touch(x: number, y: number): Spot | { x: number; y: number };
  /** Where the middle of the first card in hand is, in the 2D plan: what is seen under it. */
  drop(home: { x: number; y: number }, finger: Finger): { x: number; y: number };
  /** Around a card of a pile, the last one if no other is named, or around its empty place, as it is seen now: its rank stays free. */
  frame(pile: number, index?: number): Rect;
  input(event: InputEvent, isFree: (x: number, y: number) => boolean): boolean;
  update(dt: number, reducedMotion: boolean): void;
  draw(r3: Renderer3D): void;
  drawOver(r: Renderer): void;
}

/** What the view reads of the round. */
export interface Table {
  readonly id: string;
  readonly places: readonly Place[];
  readonly look: Look;
  readonly setting: Setting;
  scene(): Scene;
  /** The cards in hand, and the finger that holds them. */
  held(): { cards: readonly Card[]; finger: Finger } | null;
}

/** Where a patience is played, in 3D. One card is one metre wide, and the cards lie at height 0. */
export interface Setting {
  look(theme: Theme, size: BoardSize): SceneLook;
  /** What never moves: the cloth, and all that is around it. A model, made again when the light changes. `spread`: how far the columns went apart. */
  still(r3: Renderer3D, size: BoardSize, slots: readonly Readonly<CardPose>[], places: readonly Place[], spread: number): void;
  /** What moves a little. `at`: from the plan to the ground, for the middle of a card. */
  moving?(r3: Renderer3D, at: (x: number, y: number) => readonly [x: number, z: number], scene: Scene): void;
  /** What is written over the scene. `at`: where a point of the plan is seen, a little over the cloth. */
  over?(r: Renderer, at: (x: number, y: number) => { x: number; y: number }, scene: Scene): void;
  /** What a place stands on, `rise` high. */
  stand?(r3: Renderer3D, x: number, z: number, rise: number): void;
}

/** The cards of a look, and how they are seen. */
interface Style {
  readonly shape: CardShape;
  /** Low, and with little perspective: the far row is then nearly as wide as the near one. */
  readonly pitch: number;
  readonly converge: number;
  /** Of the tray around the cards, in units of the plan. */
  readonly margin: { readonly x: number; readonly y: number };
  /** What a card has to show for its signs to be whole, in units of the plan. */
  readonly needs: number;
  readonly models: Readonly<Record<'blank' | 'open' | 'shaded' | 'turning' | 'hidden', (r3: Renderer3D, back: Look['back']) => void>>;
  /** `strip`: what is seen of a card that others cover, in units of the scene. `read`: what is on it, so that a file of `parts/` needs no module of the engine: the build would cut the engine in pieces for it. */
  ink(r3: Renderer3D, card: Card, part: Part, size: number, strip: number, read: readonly [rank: number, suit: Suit, label: string]): void;
  /** Around a card or a place: one that can take the cards, or the cards that are meant. */
  mark(r3: Renderer3D, target: boolean, strong: boolean): void;
  /** Around a refused card: thinner, in the colour of an error, never lifted. */
  refuse(r3: Renderer3D): void;
}
/** Other cards on another table, for the same places: a file of `parts/`. It draws the places too, and they have no stand. */
export interface Skin extends Style, Setting {
  /** On the table, under a card. */
  under(r3: Renderer3D, pose: Readonly<CardPose>): void;
}
const CLASSIC: Style = {
  shape: SHAPE, pitch: (50 * Math.PI) / 180, converge: 0.94, margin: { x: 10, y: 0 }, needs: SEEN.solid,
  models: { blank: drawBlank, open: drawOpen, shaded: drawShaded, turning: drawTurning, hidden: drawHidden },
  ink: drawInk,
  mark(r3, target, strong) {
    r3.material('matte');
    drawRing(r3, UNDER, strong ? 1.17 : 1.1);
    r3.material('enamel');
    r3.translate(0, 0.004, 0);
    r3.glow(strong ? 0.6 : 0.25);
    drawRing(r3, target ? SIGNAL : MEANT, strong ? 1.13 : 1.07);
  },
  refuse(r3) {
    r3.material('matte');
    drawRing(r3, MEANT, 1.08);
    r3.translate(0, 0.004, 0);
    drawThinRing(r3, woodsOf(r3.theme).alarm, 1.045);
  },
};

const same = (a: Readonly<CardPose>, b: Readonly<CardPose>) =>
  a.x === b.x && a.y === b.y && a.z === b.z && a.spin === b.spin && a.tilt === b.tilt && a.turn === b.turn;
/** What a card is to the view. */
interface Shown {
  motion: CardMotion;
  spot: Spot;
  /** How many cards are under it. */
  level: number;
  rest: CardPose;
  /** Where it was last sent. */
  goal: CardPose;
  faceUp: boolean;
  /** Its face may be seen now. */
  known: boolean;
  /** The cards that lie on it, and what they leave of it. */
  above: readonly Card[];
  part: 'strip' | 'side' | 'none';
  /** What is seen of it then, in units of the plan. */
  strip: number;
  dim: boolean;
  /** Where it is drawn. */
  pose: CardPose;
}

export function createView3D(table: Table, skin?: Skin): View3D {
  const { look } = table;
  const setting: Setting = skin ?? table.setting;
  const places = skin ? table.places.map((place): Place => ({ ...place, rise: 0 })) : table.places;
  const { shape, margin, models, ...style } = skin ?? CLASSIC;
  const { thickness: THICK, length: LONG } = shape;
  /** From one card to the next in a pile: they are pressed together, or the stock would be a tower. */
  const PRESSED = THICK / 2;
  const SIZE: BoardSize = { columns: (6 * 54 + CARD.width + margin.x) / UNITS, rows: (FOOT - BACK + margin.y) / UNITS };
  /** Its near edge is on the cloth, and it leans on the one before it, `near` metres further. */
  const leaning = (tilt: number, near: number) => Math.max(THICK / near, (THICK + (LONG - near) * tilt) / LONG);

  const flat = { scale: UNITS / WIDER, x: MIDDLE_X, y: flatY(0) };
  /** Wider when the columns go apart. The camera reads it at each turn. */
  const size = { ...SIZE };
  const camera = createSeatedCamera(VIEW, size, { fit: AREA, pitch: style.pitch, converge: style.converge, tallest: 0.5, flat, arrives: true });
  const point: MutableVec3 = [0, 0, 0];
  const at = { u: 0, v: 0 };
  const cards = Array.from({ length: 52 }, (): Shown => ({
    motion: createMotion(shape, createPose()), spot: { pile: 0, index: 0 }, level: 0, rest: createPose(), goal: createPose(), faceUp: false, known: false,
    above: [], part: 'none', strip: 0, dim: false, pose: createPose(),
  }));
  /** Pile after pile, from the lowest card: never in the order of the pack. */
  let order: Card[] = [];
  let state: State | null = null;
  let theme: Theme | null = null;
  let cast: Cast;
  let freeX = 0;
  let freeY = 0;
  let freeWidth = VIEW.width;
  /** On a screen held flat, the box is the stage. */
  let whole = false;
  let apart = 1;
  /** The same for the columns of the scene, on a small phone: each one keeps the width of a finger. */
  let spread = 1;
  let pixels = 1;
  /** Seconds since the opening. */
  let age = 0;
  /** Reduced motion, told by the last frame. */
  let calm = false;

  // Places --------------------------------------------------------------------------------------------------------

  const worldX = (x: number) => (((x + CARD.width / 2 - MIDDLE_X) * WIDER) / UNITS) * spread;
  const flatX = (x: number) => (x * UNITS) / WIDER / spread + MIDDLE_X;
  const flatAt = ({ x, rise = 0 }: Place, y: number, level: number, turn = 0): CardPose =>
    createPose({ x: worldX(x), y: rise + THICK / 2 + level * PRESSED, z: worldZ(y), turn });
  /** The places that may be empty, as cards without a thickness. */
  const slotsOf = () => places.map((place) => ({ ...flatAt(place, place.y, 0), y: (place.rise ?? 0) + 0.004 }));
  let slots = slotsOf();
  /** The same places, with the foot of those that the button of the view would cover. */
  let seats = places;
  let corner: Plan['corner'] = null;
  const seatsOf = () => places.map((place): Place => {
    if (!corner || !place.column || !groundAt(camera.base, corner.x, corner.y, 0, point) || place.x + CARD.width < flatX(point[0])) return place;
    return { ...place, foot: flatY(point[2]) + (CARD.height / 2) * (1 - 1 / LONGER) };
  });
  /** Where the pack is before the deal. */
  const packPose = () => (look.stock === undefined ? createPose({ x: 0, y: 0, z: worldZ(300) }) : slots[look.stock]);

  /** The rest of every card, for a new position of the round. */
  const arrange = (next: State) => {
    order = [];
    next.piles.forEach((pile, i) => {
      const place = seats[i];
      const steps = stepsIn(place, pile, SEEN.solid);
      const beside = familyBeside(places, next, i);
      // A card that is home lies on the one of the family before it, and never under an empty place.
      let raised = 0;
      if (place.home) for (let k = i - 1; places[k]?.home && next.piles[k].length > 0; k--) raised += 2;
      let tilt = 0;
      for (let level = place.lean?.level ?? 0; level > 0; level--) tilt = leaning(tilt, (place.lean!.step * LONGER) / UNITS);
      pile.forEach((card, index) => {
        const isUp = index >= next.down[i];
        const isTop = index === pile.length - 1;
        const y = cardY(place, pile, index, SEEN.solid);
        const turn = isUp ? 0 : Math.PI;
        const rest = flatAt(place, y, place.home ? raised : place.column ? 0 : index, turn);
        if (place.column && index > 0) tilt = leaning(tilt, ((y - cardY(place, pile, index - 1, SEEN.solid)) * LONGER) / UNITS);
        rest.tilt = tilt;
        rest.y += (LONG / 2) * Math.sin(tilt);
        const covers = (place.under ?? []).flatMap((other) => topOf(next, other) ?? []);
        order.push(card);
        Object.assign(cards[card], {
          spot: { pile: i, index }, level: place.home ? raised : index, rest, faceUp: isUp, above: isTop ? (place.home ? beside : covers) : [pile[index + 1]],
          part: isTop && beside.length > 0 ? 'side' : (isTop ? place.under : place.column) ? 'strip' : 'none', strip: place.column ? steps[index] : CARD.height, dim: isTop && place.under !== undefined,
        });
      });
    });
  };

  /** From the middle of the tray, the cards in hand go no further than its length, whatever the finger does. */
  const holds = (x: number, y: number) => groundAt(camera, x, y, HELD, point) && Math.hypot(point[0], point[2]) < SIZE.rows;
  let carried: [number, number] = [0, 0];
  /** How far the finger has brought the cards, on the plane where they are held. Near the horizon and over it, they wait where they were. */
  const dragged = ({ startX, startY, x, y }: Finger): [number, number] => {
    if (!holds(startX, startY)) return [0, 0];
    const [fromX, , fromZ] = point;
    if (holds(x, y)) carried = [point[0] - fromX, point[2] - fromZ];
    return carried;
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
      if (inHand) goal = { ...goal, x: goal.x + byX, y: HELD + 0.5 * LONG * Math.sin(HELD_TILT), z: goal.z + byZ, tilt: HELD_TILT, spin: 0 };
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
      let leg: Leg = { to: goal, time: inHand ? FOLLOWING : NUDGE };
      if (!inHand && (far > 0.3 || turns)) {
        // A card that turns over in its place waits until those that lay on it have left.
        leg = { to: goal, time: FLIGHT, after: far > 0.3 ? 0.02 * sent++ : 0.1, arc: Math.min(0.95, 0.4 + 0.08 * far), ease: 'soft' };
      }
      one.goal = goal;
      motion.go(leg);
    }
  };
  const put = ({ motion }: Shown, to: CardPose) => {
    motion.go({ to, time: 0 });
    motion.settle();
  };
  /** From the pack, row after row. Each card turns over once it is there. */
  const deal = () => {
    const dealt = order.filter((card) => cards[card].spot.pile !== look.stock).sort((a, b) => cards[a].spot.index - cards[b].spot.index);
    dealt.forEach((card, turn) => {
      const one = cards[card];
      put(one, { ...packPose(), y: THICK / 2 + (order.length - turn) * PRESSED, turn: Math.PI, tilt: 0 });
      one.motion.go({ to: { ...one.rest, turn: Math.PI }, time: FLIGHT, after: 0.1 + DEAL_STEP * turn, arc: 0.5, ease: 'soft' });
      if (one.rest.turn === 0) one.motion.then({ to: one.rest, time: TURNING, arc: 0.4, ease: 'soft' });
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
    if (first) deal();
    const { shake, won } = table.scene();
    const { depth } = camera;
    for (const card of order) {
      const one = cards[card];
      const { pose, motion } = one;
      Object.assign(pose, motion.pose);
      if (one.faceUp) one.known = true;
      else if (!motion.busy) one.known = false;
      if (!calm && shake?.cards.includes(card)) pose.x += 0.06 * Math.sin(shake.time * Math.PI * 4) * (1 - shake.time);
      if (won !== null && !calm) pose.y += WAVE.high * Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, won * WAVE.pace - pose.x * 0.06 - 0.3) * 2)));
      if (depth === 1) continue;
      pose.x *= 1 + (apart / spread - 1) * (1 - depth);
      pose.y = THICK / 2 + one.level * PRESSED + (pose.y - THICK / 2 - one.level * PRESSED) * depth;
      pose.tilt *= depth;
      pose.spin *= depth;
    }
  };

  /** Fills this part of the view, then gives each column its 44 CSS px: an upright phone lends the margins of the page, then the columns go apart. */
  const fill = (area: Area, view?: { width: number; height: number }) => {
    const before = spread;
    const frame = () => {
      size.columns = SIZE.columns + (6 * 54 * (spread - 1)) / UNITS;
      camera.fitTo({ ...area, x: area.x - (area.width * (wide - 1)) / 2, width: area.width * wide }, view);
    };
    const at = (x: number) => (project(camera.base, x, 0, worldZ(TOP), point), point[0]);
    let wide = 1;
    spread = 1;
    for (let turn = 0; turn < 12; turn++) {
      frame();
      const more = FINGER / pixels / (at((54 / UNITS) * spread) - at(0));
      if (more <= 1) break;
      const cloth = size.columns + 2 * SEATED_RIM;
      if (!whole && turn === 0) wide = Math.min(more, ((1 + (2 * MARGIN) / pixels / area.width) * cloth) / (cloth - 2 * SEATED_RIM - margin.x / UNITS));
      else spread = Math.min(1.6, spread * more * 1.005);
    }
    // When the turns run out, the columns have moved once more: the cloth and the camera go with them. The tests of the family hold the 44 px.
    frame();
    const last = seats;
    seats = seatsOf();
    if (spread === before && seats.every(({ foot }, i) => foot === last[i].foot)) return;
    slots = slotsOf();
    if (!state) return;
    if (age < 1) {
      state = null;
      return;
    }
    arrange(state);
    for (const card of order) {
      cards[card].goal = cards[card].rest;
      put(cards[card], cards[card].rest);
    }
  };

  // Touch ---------------------------------------------------------------------------------------------------------

  /** A card on its way is already where it goes, as in 2D: the stock can be touched again at once. */
  const placed = (card: Card) => (cards[card].motion.busy ? cards[card].goal : cards[card].pose);
  const ground = (x: number, y: number) => (groundAt(camera, x, y, 0, point) ? { x: flatX(point[0]), y: flatY(point[2]) } : { x: -UNITS, y: -UNITS });
  const shownAt = ({ x, y, z, tilt }: Readonly<CardPose>, down = 0, across = 0) => {
    // Over the middle of the thickness, for a card that is not turned.
    project(camera, x + across, y + down * -Math.sin(tilt) + (THICK / 2) * Math.cos(tilt), z + down * Math.cos(tilt) + (THICK / 2) * Math.sin(tilt), point);
    return { x: point[0], y: point[1] };
  };

  // Drawing -------------------------------------------------------------------------------------------------------

  const drawFrame = (r3: Renderer3D, pose: Readonly<CardPose>, target: boolean, strong: boolean) => {
    pushCard(r3, pose);
    style.mark(r3, target, strong);
    r3.pop();
  };
  const poseOf = (pile: number): Readonly<CardPose> => {
    const top = topOf(state!, pile);
    return top === undefined ? slots[pile] : { ...cards[top].pose, turn: 0 };
  };
  const drawMarks = (r3: Renderer3D, { targets, aimed, picked, refused, cursor, stockAimed }: Scene) => {
    for (const target of targets) drawFrame(r3, poseOf(target), true, target === aimed);
    const meant = new Set([...picked, ...(cursor?.cards ?? [])]);
    for (const card of refused) if (!meant.has(card)) { pushCard(r3, { ...cards[card].pose, turn: 0 }); style.refuse(r3); r3.pop(); }
    for (const card of meant) drawFrame(r3, cards[card].pose, false, true);
    if (cursor && cursor.pile !== null) drawFrame(r3, poseOf(cursor.pile), false, true);
    if (stockAimed) drawFrame(r3, poseOf(look.stock!), true, true);
  };
  const ground3d = (x: number, y: number) => [worldX(x), worldZ(y)] as const;
  const drawMat = (model: Renderer3D) => {
    const { cloth } = look;
    setting.still(model, size, slots, places, spread);
    if (skin) return;
    const line = mix(cloth, look.line, 0.45);
    places.forEach(({ bare, rise, mark }, i) => {
      if (rise) setting.stand?.(model, slots[i].x, slots[i].z, rise);
      if (bare) return;
      pushCard(model, slots[i]);
      model.material('felt', 3);
      drawRing(model, line, 1);
      if (mark) drawSign(model, mark, rise ? cloth : mix(cloth, look.line, 0.75));
      model.pop();
    });
  };

  return {
    camera,
    get busy() { return camera.shown.peek() !== '2d' && isBusy(); },
    step: (across, down) => seenStep(SIZE, camera.camera.pose.yaw, across, down),
    fit({ width, height, wide }, { middle, stretch, corner: covered }, scale) {
      pixels = scale;
      corner = covered;
      flat.x = middle;
      [whole, apart] = [wide, stretch];
      fill(wide ? { x: 2 * middle - width, y: 3, width: 2 * (width - middle), height: Math.max(height, WIDE.height) - 6 } : AREA, { width, height });
      // As before the first picture.
      [freeX, freeY, freeWidth, theme] = [0, 0, VIEW.width, null];
    },
    field: () => [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([x, z]) => {
      project(camera.base, (x * size.columns) / 2, 0, (z * SIZE.rows) / 2, point);
      return [point[0], point[1]];
    }),
    touch(x, y) {
      refresh();
      const index = cardAt(camera, shape, order.length, (i) => placed(order[i]), x, y, at);
      if (index >= 0) return cards[order[index]].spot;
      const open = slots.flatMap((_, pile) => (state!.piles[pile].length === 0 && !places[pile].bare ? [pile] : []));
      const slot = cardAt(camera, shape, open.length, (i) => slots[open[i]], x, y, at);
      return slot >= 0 ? { pile: open[slot], index: -1 } : ground(x, y);
    },
    drop(home, finger) {
      const [byX, byZ] = dragged(finger);
      project(camera, worldX(home.x) + byX, HELD, worldZ(home.y) + byZ, point);
      return ground(point[0], point[1]);
    },
    frame(pile, index) {
      refresh();
      const card = index === undefined ? topOf(state!, pile) : state!.piles[pile][index];
      const pose = card === undefined ? slots[pile] : placed(card);
      const corners = [-0.5, 0.5].flatMap((side) => [shownAt(pose, side * LONG, -0.5), shownAt(pose, side * LONG, 0.5)]);
      const [xs, ys] = [corners.map(({ x }) => x), corners.map(({ y }) => y)];
      const [left, top] = [Math.min(...xs) - RING, Math.min(...ys) - RING];
      return { x: left, y: top, width: Math.max(...xs) + RING - left, height: Math.max(...ys) + RING - top };
    },
    input: (event, isFree) => camera.input(event, isFree),
    update(dt, reducedMotion) {
      calm = reducedMotion;
      age += dt;
      refresh();
      for (const { motion } of cards) {
        if (reducedMotion) motion.settle();
        else motion.update(dt);
      }
      if (dt > 0 || !camera.still) camera.update(dt, reducedMotion);
    },
    draw(r3) {
      const { free } = r3;
      if (!whole && (free.x !== freeX || free.width !== freeWidth || free.y !== freeY)) {
        [freeX, freeWidth, freeY] = [free.x, free.width, free.y];
        const left = Math.min(0, free.x + BESIDE);
        const top = Math.min(AREA.y, free.y + AREA.y);
        fill({ x: left, y: top, width: Math.max(VIEW.width, free.x + free.width - BESIDE) - left, height: AREA.y + AREA.height - top - (free.width > 1.5 * VIEW.width ? SHORTER : 0) });
        theme = null;
      }
      if (r3.theme !== theme) {
        theme = r3.theme;
        cast = createCast({ set: table.id, ...setting.look(theme, size) });
      }
      calm = r3.reducedMotion;
      if (calm) {
        refresh();
        for (const { motion } of cards) motion.settle();
        camera.update(0, true);
      }
      refresh();
      r3.begin(camera, cast.look);
      r3.still('mat', bake, drawMat, `${r3.theme.dark} ${spread}`);
      const scene = table.scene();
      setting.moving?.(r3, ground3d, scene);
      if (scene.won === null) drawMarks(r3, scene);
      const discs = r3.level === 'low' || r3.level === 'plain';
      for (const card of order) {
        const { pose, above, part, strip, dim, known, faceUp, motion, spot } = cards[card];
        const covered = !isAway(card) && above.some((other) => !isAway(other));
        const shows = known && pose.turn < Math.PI - 1e-3;
        const turning = shows && (motion.busy || !faceUp) && pose.turn > 1e-3;
        const name = covered && part === 'none' ? 'blank' : turning ? 'turning' : shows ? (covered && dim ? 'shaded' : 'open') : 'hidden';
        if (name === 'blank' && places[spot.pile].home) continue;
        cast.add(name, pose);
        drawCard(r3, name, pose, (model) => models[name](model, look.back));
        skin?.under(r3, pose);
        if (name === 'blank') continue;
        // Whole on what is seen of it, and none where that has less than 12 CSS px.
        const size = !covered || part !== 'strip' ? 1 : strip * pixels * FLATTER < 12 ? 0 : Math.min(1, strip / style.needs);
        if (shows && size > 0) {
          pushCard(r3, pose);
          style.ink(r3, card, covered && part !== 'none' ? part : 'full', size, strip * LONGER, [rankOf(card), suitOf(card), rankLabel(rankOf(card))]);
          r3.pop();
        }
        if (discs) r3.shadow(pose.x + 0.3 * pose.y, 0.003, pose.z + 0.25 * pose.y, 1.2, LONG * 1.15);
      }
      cast.end();
    },
    drawOver(r) {
      const scene = table.scene();
      if (setting.over && camera.ink < 1) {
        r.opacity(1 - camera.ink);
        setting.over(r, (x, y) => shownAt(createPose({ x: worldX(x - CARD.width / 2), y: 0.02, z: worldZ(y - CARD.height / 2) })), scene);
        r.opacity(1);
      }
      const { piles, again } = scene.state;
      const count = look.stock === undefined ? 0 : piles[look.stock].length;
      if (camera.ink === 1 || camera.turned || look.stock === undefined || (count === 0 && again === 0)) return;
      // How many cards are left, as in 2D, or that the stock can be made again.
      const { ivory } = woodsOf(r.theme);
      const place = places[look.stock];
      const { x, y } = shownAt(flatAt(place, place.y, count));
      r.opacity(1 - camera.ink);
      if (count === 0) drawAgain(r, x, y, ivory.face);
      else {
        // Never larger than the card that it lies on.
        const size = Math.min(24, readable(r, 13));
        r.circle(x, y, size * 0.88, ivory.edge);
        r.circle(x, y, size * 0.8, ivory.face);
        r.text(String(count), x, y, size, ivory.mark, { weight: 'bold' });
      }
      r.opacity(1);
    },
  };
}
