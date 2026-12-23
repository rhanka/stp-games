/** What both views share: the state shown, the ruler, the cards' figures and the buttons. Then the flat view. */
import { mix, withAlpha } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import { createRoomOf, type Paint, type Room } from '../../gl3d/toys/paints';
import { drawButton, drawFlatPlanks, drawFocus, drawHand, drawPaper } from '../../gl3d/toys/table';
import { drawFlatToy, type Toy } from '../../gl3d/toys/toy';
import { berry, duck, flagPole, frog, frogBlinks, frogHops, hook, lily, reed } from './art';
import { cardRect, RESTART, RULER, STONE_GAP, stoneX, UNDO, VIEW, WATER_Y } from './layout';
import type { Round } from './rules';
import { texts } from './texts';

export type Target = `card:${number}` | `stone:${number}` | 'undo' | 'restart';

/** What is on screen now. The game changes it in `update`, the views only read it. */
export interface Shown {
  readonly round: Round;
  /** Index of the chosen card, or -1, and the stones already touched one by one for it. */
  chosen: number;
  steps: number;
  /** Stone in the first place on the left; it glides to `base`. */
  scroll: number;
  base: number;
  frogAt: number;
  /** Stones of the movement under way, the first one included, how much of it is done, and how much of its present hop. */
  readonly path: number[];
  travelled: number;
  hopTime: number;
  /** Berry that waits for the frog to land. */
  arriving: number;
  /** Counts the hops over the stones. */
  counts: boolean;
  mark: 'none' | 'ripple' | 'sink' | 'rise';
  markStone: number;
  /** From 0 to 1, as the next ones. Below 0: nothing to show. */
  markTime: number;
  spark: number;
  sparkStone: number;
  stretch: number;
  stretchSide: number;
  cheer: number;
  /** "Go back" is what helps now. */
  called: boolean;
  focus: string | null;
  pressed: Target | null;
  handShows: boolean;
  handX: number;
  handY: number;
  handPress: number;
  time: number;
}

export const createShown = (round: Round): Shown => ({
  round, chosen: -1, steps: 0, scroll: 0, base: 0, frogAt: 0, path: [], travelled: 0, hopTime: 0, arriving: -1, counts: false,
  mark: 'none', markStone: 0, markTime: 0, spark: -1, sparkStone: 0, stretch: -1, stretchSide: 1, cheer: -1, called: false,
  focus: null, pressed: null, handShows: false, handX: 0, handY: 0, handPress: 0, time: 0,
});

// What the state means for both views -------------------------------------------------------------------------------

export const showsNumber = ({ round }: Shown, stone: number): boolean =>
  round.level === 'a' || round.state.help > 0 || stone % 5 === 0 || stone === round.state.at;
export const showsBerry = ({ round, arriving }: Shown, stone: number): boolean =>
  round.state.crossing.berries.includes(stone) && (arriving === stone || !round.state.eaten.includes(stone));
export const showsDots = ({ round }: Shown): boolean => round.level === 'a' || round.state.help === 2;

export interface FrogPose { at: number; lift: number; wide: number; tall: number; toy: Toy; lean: number }
const pose: FrogPose = { at: 0, lift: 0, wide: 1, tall: 1, toy: frog, lean: 0 };

/** The frog now, or at the end of her movement. The object is used again at each call. */
export function frogPose(shown: Shown, still: boolean): FrogPose {
  const { path, time, cheer, stretch } = shown;
  pose.at = shown.frogAt;
  pose.lift = pose.lean = 0;
  pose.wide = pose.tall = 1;
  pose.toy = frog;
  if (still) {
    if (path.length > 0) pose.at = path[path.length - 1];
    return pose;
  }
  if (path.length > 1) {
    const t = shown.hopTime;
    const far = Math.abs(path[1] - path[0]);
    pose.lift = 4 * t * (1 - t) * (far > 1 ? 1.5 : 0.75);
    pose.toy = t > 0.12 && t < 0.86 ? frogHops : frog;
    const flat = Math.max(0, 1 - Math.min(t, 1 - t) / 0.14);
    pose.tall = 1.08 - 0.3 * flat;
    pose.wide = 0.95 + 0.2 * flat;
  } else if (cheer >= 0) {
    const t = (cheer * 3) % 1;
    pose.lift = cheer < 0.98 ? 4 * t * (1 - t) * 0.55 : 0;
    pose.toy = pose.lift > 0.2 ? frogHops : frog;
    pose.tall = 1 + 0.12 * (pose.lift - 0.2);
  } else if (stretch >= 0) {
    pose.lean = Math.sin(stretch * Math.PI) * 0.4 * shown.stretchSide;
    pose.tall = 1 + Math.sin(stretch * Math.PI) * 0.25;
  } else {
    const breath = Math.sin(time * 2.4) * 0.018;
    pose.tall += breath;
    pose.wide -= breath;
    if (time % 3.9 > 3.75) pose.toy = frogBlinks;
  }
  return pose;
}

/** Dots of a card as on a die, from -1 to 1. */
export const DOTS: readonly (readonly (readonly [number, number])[])[] = [
  [],
  [[0, 0]],
  [[0, -0.6], [0, 0.6]],
  [[-0.7, -0.8], [0, 0], [0.7, 0.8]],
  [[-0.62, -0.7], [0.62, -0.7], [-0.62, 0.7], [0.62, 0.7]],
  [[-0.7, -0.8], [0.7, -0.8], [0, 0], [-0.7, 0.8], [0.7, 0.8]],
  [[-0.62, -0.95], [0.62, -0.95], [-0.62, 0], [0.62, 0], [-0.62, 0.95], [0.62, 0.95]],
];
/** Edge of a card, one colour for each value. The figure says the same. */
export const cardPaint = (value: number): Paint => (value < 0 ? 'purple' : (['cream', 'yellow', 'orange', 'red', 'blue', 'teal', 'green'] as const)[value]);
export const DIGIT: readonly string[] = ['0', '1', '2', '3', '4', '5', '6'];
/** Colour of the top of a stone: every fifth one is brass, to find one's way. */
export const stonePaint = (stone: number): Paint => (stone % 5 === 0 ? 'yellow' : 'teal');

export const BURST = 9;
/** One bead of a burst: its angle, and how far it goes. */
export const beadAngle = (i: number): number => (i / BURST) * Math.PI * 2 + 0.3;
export const beadPaint = (i: number): Paint => (['red', 'yellow', 'blue', 'orange', 'green'] as const)[i % 5];

const roomOf = createRoomOf();

// Over both views --------------------------------------------------------------------------------------------------

const flag = [0, 0, 0, 0, 0, 0];
function drawFlag(r: Renderer, x: number, y: number, size: number, color: Color): void {
  flag[0] = x; flag[1] = y; flag[2] = x + size; flag[3] = y + size * 0.36; flag[4] = x; flag[5] = y + size * 0.72;
  r.poly(flag, color);
}

/** The whole path on a wooden ruler, with the frog, the berries left and the flag. */
function drawRuler(r: Renderer, room: Room, shown: Shown): void {
  const { paints } = room;
  const { round } = shown;
  const { length, berries } = round.state.crossing;
  const { x, y, width, height } = RULER;
  r.rect(x + 2, y + 4, width, height, room.veil, { radius: 9 });
  r.rect(x, y, width, height, paints.wood.shade, { radius: 9 });
  r.rect(x, y, width, height - 3, room.paper, { radius: 9 });
  const from = x + 20;
  const step = (width - 44) / length;
  const line = y + 19;
  r.line(from, line, from + length * step, line, 3, paints.wood.shade);
  for (let stone = 0; stone <= length; stone++) {
    const at = from + stone * step;
    const five = stone % 5 === 0;
    r.line(at, line - (five ? 4 : 2.5), at, line + (five ? 4 : 2.5), five ? 2.6 : 1.6, room.quietInk);
    if (five || stone === length) r.text(String(stone), at, y + 28.5, 12, room.ink, { weight: 'bold' });
  }
  for (let i = 0; i < berries.length; i++) {
    if (!showsBerry(shown, berries[i])) continue;
    const at = from + berries[i] * step;
    r.circle(at, line - 9, 4.6, paints.red.shade);
    r.circle(at - 0.4, line - 9.4, 4, paints.red.face);
  }
  const end = from + length * step;
  r.line(end, line, end, y + 3.5, 1.8, room.ink);
  drawFlag(r, end, y + 3, 11, paints.red.face);
  const { at } = frogPose(shown, r.reducedMotion);
  const fx = from + at * step;
  r.circle(fx, line - 1, 7, paints.leaf.face);
  r.circle(fx, line - 1.5, 5.8, paints.green.face);
  for (let side = -1; side <= 1; side += 2) {
    r.circle(fx + side * 3, line - 6.5, 2.8, paints.white.face);
    r.circle(fx + side * 3, line - 6.5, 1.4, paints.ink.face);
  }
}

/** Where a view puts the middle of the number of a stone, and the middle and lift of a card. */
export interface Places {
  /** The number stays in the middle of what is seen of its stone, which goes down and up. `still`: with less movement. */
  numberOf(shown: Shown, stone: number, still: boolean, out: { x: number; y: number }): void;
  /** Logical units that a raised card moves up. */
  cardLift: number;
  /** False when the scene outlines the raised card itself. */
  cardRing: boolean;
}
const spot = { x: 0, y: 0 };
/** Logical units for one metre down, in the flat view. */
const SINK = 16;
const flatPlaces: Places = {
  numberOf(shown, stone, still, out) {
    out.x = stoneX(stone, shown.scroll);
    out.y = WATER_Y - 11 + (stoneSink(shown, stone, still) / 2) * SINK;
  },
  cardLift: 10,
  cardRing: true,
};

export const isRaised = ({ chosen, focus, pressed }: Shown, card: number): boolean =>
  chosen === card || pressed === `card:${card}` || (focus !== null && focus === `card:${card}`);

function drawStoneFigures(r: Renderer, room: Room, shown: Shown, places: Places): void {
  const { round, scroll, path } = shown;
  const { length } = round.state.crossing;
  for (let stone = Math.max(1, Math.ceil(scroll - 0.4)); stone <= Math.min(length, scroll + 6.6); stone++) {
    places.numberOf(shown, stone, r.reducedMotion, spot);
    if (showsNumber(shown, stone)) r.text(String(stone), spot.x, spot.y, 20, room.ink, { weight: 'bold' });
    if (shown.counts && !r.reducedMotion) {
      const hop = path.indexOf(stone);
      if (hop > 0 && hop <= shown.travelled * (path.length - 1) + 0.02) {
        r.circle(spot.x, spot.y + 27, 10, room.ink);
        r.circle(spot.x, spot.y + 27, 8.4, room.paints.yellow.face);
        r.text(DIGIT[hop], spot.x, spot.y + 27, 13, room.ink, { weight: 'bold' });
      }
    }
  }
}

function drawCardFigures(r: Renderer, room: Room, shown: Shown, places: Places): void {
  const { hand } = round(shown).crossing;
  for (let card = 0; card < hand.length; card++) {
    if (round(shown).played.includes(card)) continue;
    const { x, y, width, height } = cardRect(card, hand.length);
    const up = isRaised(shown, card) ? places.cardLift : 0;
    const value = hand[card];
    const cx = x + width / 2;
    const cy = y + height / 2 - up;
    const dots = showsDots(shown);
    if (value < 0) {
      // An arrow to the left says "back" without a word.
      r.text(DIGIT[-value], cx, cy - 10, 32, room.ink, { weight: 'bold' });
      flag[0] = cx - 15; flag[1] = cy + 21; flag[2] = cx - 3; flag[3] = cy + 12; flag[4] = cx - 3; flag[5] = cy + 30;
      r.poly(flag, room.paints.purple.shade);
      r.line(cx - 4, cy + 21, cx + 13, cy + 21, 5, room.paints.purple.shade);
    } else r.text(DIGIT[value], cx, dots ? cy + 24 : cy, dots ? 18 : 38, room.ink, { weight: 'bold' });
  }
}
const round = (shown: Shown) => shown.round.state;

function drawControls(r: Renderer, room: Room, shown: Shown, places: Places): void {
  const { pressed, focus, called } = shown;
  const first = round(shown).played.length === 0 && shown.steps === 0;
  drawButton(r, room, UNDO, texts.undo, { icon: 'back', pressed: pressed === 'undo', focused: focus === 'undo', called, dim: first });
  drawButton(r, room, RESTART, texts.restart, { icon: 'again', pressed: pressed === 'restart', focused: focus === 'restart', dim: first });
  const { hand } = round(shown).crossing;
  for (let card = 0; card < hand.length; card++) {
    if (round(shown).played.includes(card) || !isRaised(shown, card) || !places.cardRing) continue;
    const { x, y, width, height } = cardRect(card, hand.length);
    drawFocus(r, room, x, y - places.cardLift, width, height, 8);
  }
  const target = pressed ?? focus;
  if (target?.startsWith('stone:') && shown.chosen >= 0) {
    places.numberOf(shown, Number(target.slice(6)), r.reducedMotion, spot);
    drawFocus(r, room, spot.x - 19, spot.y - 15, 38, 30, 9);
  }
  if (shown.handShows) drawHand(r, room, shown.handX, shown.handY, r.reducedMotion ? 1 : shown.handPress);
}

/** Figures and buttons over the 3D scene. */
export function renderOver(r: Renderer, shown: Shown, places: Places): void {
  const room = roomOf(r.theme);
  drawRuler(r, room, shown);
  drawStoneFigures(r, room, shown, places);
  drawCardFigures(r, room, shown, places);
  drawControls(r, room, shown, places);
}

// The flat view ----------------------------------------------------------------------------------------------------

const POND_TOP = 118;
const POND_BOTTOM = 296;

export function render2d(r: Renderer, shown: Shown): void {
  const room = roomOf(r.theme);
  const { paints } = room;
  const { scroll, time } = shown;
  const { crossing, played } = round(shown);
  const still = r.reducedMotion;
  r.clear(room.planks[0]);
  drawFlatPlanks(r, room);

  // The pond in its wooden frame.
  r.rect(-6, POND_TOP - 6, VIEW.width + 12, POND_BOTTOM - POND_TOP + 18, room.veil);
  r.rect(-6, POND_TOP - 8, VIEW.width + 12, POND_BOTTOM - POND_TOP + 16, paints.walnut.face);
  r.rect(-6, POND_TOP, VIEW.width + 12, POND_BOTTOM - POND_TOP, paints.water.shade);
  r.rect(-6, POND_TOP + 4, VIEW.width + 12, POND_BOTTOM - POND_TOP - 4, paints.water.face);
  const wave = mix(paints.water.face, paints.white.face, 0.4);
  for (let i = -1; i < 5; i++) {
    for (let row = 0; row < 4; row++) {
      const x = i * 92 + row * 37 - ((((scroll * STONE_GAP) % 92) + 92) % 92) + (still ? 0 : Math.sin(time * 0.9 + row * 2) * 4);
      r.rect(x, POND_TOP + 22 + row * 42, 26, 3, wave, { radius: 1.5 });
    }
  }
  const { length } = crossing;
  const bank = stoneX(0.52, scroll);
  if (bank > 0) {
    r.rect(-6, POND_TOP, bank + 6, POND_BOTTOM - POND_TOP, paints.leaf.face, { radius: 10 });
    r.rect(-6, POND_TOP, bank + 2, POND_BOTTOM - POND_TOP - 4, paints.green.face, { radius: 10 });
  }
  const shore = stoneX(length + 0.75, scroll);
  if (shore < VIEW.width) r.rect(shore, POND_TOP, VIEW.width - shore + 12, POND_BOTTOM - POND_TOP, paints.green.face, { radius: 10 });
  for (let place = 0; place * 3.4 < length; place++) {
    drawFlatToy(r, place % 2 ? lily : reed, paints, stoneX(place * 3.4 + 1.55, scroll), place % 2 ? POND_BOTTOM - 14 : POND_TOP + 40, { scale: place % 2 ? 40 : 30 });
  }
  drawFlatToy(r, duck, paints, stoneX(length * 0.62, scroll), POND_TOP + 32 + (still ? 0 : Math.sin(time * 1.4) * 1.5), { scale: 34 });

  for (let stone = Math.max(1, Math.ceil(scroll - 0.8)); stone <= Math.min(length, scroll + 7); stone++) {
    const x = stoneX(stone, scroll);
    const sink = stoneSink(shown, stone, still) * SINK;
    if (showsBerry(shown, stone)) {
      drawFlatToy(r, hook, paints, x, WATER_Y - 8, { scale: 37 });
      drawFlatToy(r, berry, paints, x, WATER_Y - 78 + (still ? 0 : Math.sin(time * 2 + stone) * 1.5), { scale: 37 });
    }
    if (stone === length) {
      drawFlatToy(r, flagPole, paints, x + 14, WATER_Y - 22, { scale: 37 });
      drawFlag(r, x + 15, WATER_Y - 100, 26 + (still ? 0 : Math.sin(time * 3) * 2), paints.red.face);
    }
    const { face, shade } = paints[stonePaint(stone)];
    r.rect(x - 21, WATER_Y - 2, 42, 10, room.veil, { radius: 5 });
    r.rect(x - 19, WATER_Y - 28 + sink, 38, 34 - sink, paints.cream.shade, { radius: 8 });
    r.rect(x - 19, WATER_Y - 28 + sink, 36, 32 - sink, paints.cream.face, { radius: 8 });
    r.rect(x - 19, WATER_Y - 31 + sink, 38, 10, shade, { radius: 5 });
    r.rect(x - 19, WATER_Y - 32 + sink, 38, 9, face, { radius: 4.5 });
  }
  if (shown.mark === 'ripple') {
    const t = still ? 0.5 : shown.markTime;
    for (let ring = 0; ring < 2; ring++) {
      const size = 24 + (t + ring * 0.3) * 22;
      r.rect(stoneX(shown.markStone, scroll) - size, WATER_Y + 4 - size * 0.3, size * 2, size * 0.6, withAlpha(paints.white.face, still ? 1 : 1 - t), { radius: size * 0.3, stroke: 2.5 });
    }
  }

  const { at, lift, wide, tall, toy, lean } = frogPose(shown, still);
  const x = stoneX(at, scroll);
  const ground = WATER_Y - (at < 0.5 ? 20 : 30);
  r.rect(x - 15, ground - 3, 30, 6, room.veil, { radius: 3 });
  drawFlatToy(r, toy, paints, x + lean * 22, ground - lift * 37 + stoneSink(shown, Math.round(at), still) * SINK, { scale: 44, wide, tall });
  if (shown.spark >= 0 && !still) {
    for (let i = 0; i < BURST; i++) {
      const far = 14 + 34 * (1 - (1 - shown.spark) ** 2);
      r.circle(stoneX(shown.sparkStone, scroll) + Math.cos(beadAngle(i)) * far, WATER_Y - 56 + Math.sin(beadAngle(i)) * far, 4.5 * (1 - shown.spark) + 0.5, paints[beadPaint(i)].face);
    }
  }

  for (let card = 0; card < crossing.hand.length; card++) {
    const rect = cardRect(card, crossing.hand.length);
    if (played.includes(card)) {
      r.rect(rect.x + 3, rect.y + 3, rect.width - 6, rect.height - 6, room.veil, { radius: 8 });
      continue;
    }
    const value = crossing.hand[card];
    const up = isRaised(shown, card) ? flatPlaces.cardLift : 0;
    const { face, shade } = paints[cardPaint(value)];
    r.rect(rect.x + 2, rect.y + 4, rect.width, rect.height, room.veil, { radius: 9 });
    r.rect(rect.x, rect.y - up, rect.width, rect.height, shade, { radius: 9 });
    r.rect(rect.x, rect.y - up, rect.width, rect.height - 4, face, { radius: 9 });
    drawPaper(r, room, rect.x + 5, rect.y - up + 5, rect.width - 10, rect.height - 14, 6);
    if (showsDots(shown) && value > 0) {
      const dots = DOTS[value];
      for (let i = 0; i < dots.length; i++) {
        const full = card === shown.chosen && i < shown.steps;
        const cx = rect.x + rect.width / 2 + dots[i][0] * 14;
        const cy = rect.y - up + 31 + dots[i][1] * 15;
        r.circle(cx, cy, 6, paints.ink.face);
        r.circle(cx, cy, 4.4, full ? paints.yellow.face : paints[cardPaint(value)].face);
        if (!full) continue;
        r.circle(cx, cy, 2, paints.ink.face);
      }
    }
  }
  drawRuler(r, room, shown);
  drawStoneFigures(r, room, shown, flatPlaces);
  drawCardFigures(r, room, shown, flatPlaces);
  drawControls(r, room, shown, flatPlaces);
}

/** How deep a stone goes into the water, in metres; below 0, it rises. */
export function stoneSink({ mark, markStone, markTime }: Shown, stone: number, still: boolean): number {
  if (markStone !== stone || mark === 'none' || mark === 'ripple') return 0;
  return (still ? 1 : Math.sin(Math.min(1, markTime * 1.2) * Math.PI)) * (mark === 'sink' ? 0.22 : -0.24);
}
