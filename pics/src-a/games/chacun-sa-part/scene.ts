/** Where every piece is shown: on the counter, on a tray, near the player, or on its way. Nothing here is a rule. */
import type { Rect } from '../../core/contract';
import { guestFoot, type Lane, type Places, plateLane, rowLane, shareLane, type Target, toldLane, versusLane } from './layout';
import { type Food, type Fraction, largest, type Page, pageOf, type Piece, roomOf, samePiece, type State, WHOLE } from './rules';
import { berriesOf, type Berry, laidOn, lay, leftOf, longOf, type Side } from './tart';

export interface Body {
  readonly piece: Piece;
  readonly side: Side;
  /** On a tart only. */
  readonly berries: readonly Berry[];
  /** Now: the left end, the middle, units for one whole, depth, and how high it flies. */
  x: number; y: number; whole: number; deep: number; lift: number;
  from: Lane; to: Lane;
  /** Seconds before it leaves, then from 0 to 1. */
  wait: number;
  t: number;
}

/** What the paper says: `lines` one under the other. */
export interface Shown {
  state: State;
  /** Where everything is, for the shape of the screen. */
  places: Places;
  /** The two numbers of the fraction. */
  slots: readonly [Rect, Rect];
  bodies: Body[];
  /** The piece that a knife cuts or that a friend gets. */
  chosen: Piece | null;
  /** It is under the finger. */
  held: boolean;
  /** `fair`, `named` and `told`: everybody is glad, for some seconds. `told`: the share is said, and nothing is written. */
  phase: 'share' | 'fair' | 'write' | 'named' | 'told';
  age: number;
  /** Two friends whose shares are shown side by side. */
  versus: { readonly most: number; readonly least: number } | null;
  /** The knife that goes down on a piece: where, in how many parts, and for how long. */
  blade: { readonly lane: Lane; readonly length: number; readonly parts: number; /** The parts are also behind one another. */ readonly across: boolean; age: number } | null;
  /** What is being written, 0 for nothing yet, and the number that comes next. */
  top: number;
  bottom: number;
  slot: 'top' | 'bottom';
  /** What was written and is not the share: its length is shown. */
  strip: Fraction | null;
  stripName: string;
  /** One whole and the share are cut in these parts, to be counted. */
  marks: Fraction | null;
  star: boolean;
  lines: readonly string[];
  /** Grows with each new text. */
  edition: number;
  /** Friends who still have nothing, or pieces that are left: seconds since they hop; -1: they do not. */
  calling: number;
  callers: 'pieces' | readonly number[];
  /** For each friend, when it was given its last piece: it smiles for a moment. */
  smiles: number[];
  /** The first page shows what to touch next. */
  guided: boolean;
  focus: Target | null;
  pressed: Target | null;
  time: number;
}
export const CALL = 0.8;
const FLIGHT = 0.34;

/** A piece on its lane: `before` is the length, in wholes, of what lies on its left. */
const spotOf = (lane: Lane, before: number): Lane => ({ ...lane, x: lane.x + before * lane.whole });

/** Where the share of the first friend is shown against one whole. */
export const firstLane = (phase: Shown['phase'], places: Places, page: Page): Lane => (phase === 'told' ? toldLane : shareLane)(places, page);
interface Goal { readonly piece: Piece; readonly side: Side; readonly at: Lane }
/** Where each piece of the board must be. */
export function goalsOf({ state, versus, phase, places }: Pick<Shown, 'state' | 'versus' | 'phase' | 'places'>): Goal[] {
  const page = pageOf(state);
  const goals = state.board.table.map((piece): Goal => {
    const { before, ...one } = laidOn(page.food, piece);
    return { ...one, at: spotOf(rowLane(places, page, piece.good), before / WHOLE) };
  });
  state.board.plates.forEach((plate, friend) => {
    const measured = versus?.most === friend || versus?.least === friend || (phase !== 'share' && phase !== 'fair' && friend === 0);
    const lane = versus?.most === friend ? versusLane(places, page, false) : versus?.least === friend ? versusLane(places, page, true)
      : phase !== 'share' && phase !== 'fair' && friend === 0 ? firstLane(phase, places, page) : plateLane(places, page, friend);
    for (const { before, ...one } of lay(page.food, plate, roomOf(page) * WHOLE, measured)) goals.push({ ...one, at: spotOf(lane, before / WHOLE) });
  });
  return goals;
}

const laneNow = ({ x, y, whole, deep }: Body): Lane => ({ x, y, whole, deep });
/** Of the same good, the piece that was where this one is now: it was cut out of it, or put together again. */
const origin = (food: Food, bodies: readonly Body[], piece: Piece): Lane | null => {
  const old = bodies.find((body) => samePiece(body.piece, piece));
  if (old) return laneNow(old);
  const parent = bodies.find(({ piece: { good, from, length } }) => good === piece.good && ((from <= piece.from && piece.from < from + length) || (piece.from <= from && from < piece.from + piece.length)));
  return parent ? spotOf(laneNow(parent), (leftOf(food, piece) - leftOf(food, parent.piece)) / WHOLE) : null;
};
const apart = (a: Lane, b: Lane) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.whole - b.whole) > 0.01;

/** Sends every piece where the board says it is, one after the other. */
export function arrange(shown: Shown): void {
  let leaving = 0;
  const { food } = pageOf(shown.state);
  shown.bodies = goalsOf(shown).map(({ piece, side, at }): Body => {
    const from = origin(food, shown.bodies, piece) ?? at;
    const goes = apart(from, at);
    return { piece, side, berries: food === 'tarte' ? berriesOf(piece, side) : [], ...from, lift: 0, from, to: at, wait: goes ? 0.04 * leaving++ : 0, t: goes ? 0 : 1 };
  });
}
export const land = ({ bodies }: Shown): void => bodies.forEach((body) => Object.assign(body, body.to, { lift: 0, wait: 0, t: 1 }));
export const lands = ({ bodies }: Shown): boolean => bodies.some(({ t }) => t < 1);

export function advanceBody(body: Body, dt: number): void {
  if (body.t >= 1) return;
  if ((body.wait -= dt) > 0) return;
  body.t = Math.min(1, body.t + dt / FLIGHT);
  const s = body.t * body.t * (3 - 2 * body.t);
  const { from, to } = body;
  body.x = from.x + (to.x - from.x) * s;
  body.y = from.y + (to.y - from.y) * s;
  body.whole = from.whole + (to.whole - from.whole) * s;
  body.deep = from.deep + (to.deep - from.deep) * s;
  body.lift = Math.min(1, Math.hypot(to.x - from.x, to.y - from.y) / 60) * 4 * s * (1 - s);
}
export const widthOf = ({ piece, side, whole }: Body): number => (longOf(piece, side) / WHOLE) * whole;
/**
 * The two halves of a piece, for a depth of 1: as tall as each other, each a step away from the knife. Together they have the top of the uncut piece, within
 * a few hundredths in both views: the rest is the front of the one behind, which the cut lets see.
 */
const [HALF, STEP] = [0.615, 0.01];
/** What a piece takes of the screen: its drawing in both views, its frame, its shadow and its touch. */
export const topOf = ({ side, y, deep }: Body): number => y + deep * (side === 'all' ? -0.5 : side === 'back' ? -STEP - HALF : STEP);
export const tallOf = ({ side, deep }: Body): number => deep * (side === 'all' ? 1 : HALF);

/** Seconds: everybody is glad, then writes; the last look at a page; the knife. */
export const GLAD = 1.3;
export const LOOK = 2.4;
export const BLADE = 0.3;
/** How high a friend hops, from 0 to 1. */
export function hopOf({ phase, age, calling, callers }: Shown, friend: number, still: boolean): number {
  if (still) return 0;
  if (phase === 'fair' || phase === 'named' || phase === 'told') return Math.max(0, Math.sin(age * 9 - friend * 0.7)) * Math.max(0, 1 - age / 1.6);
  return calling >= 0 && callers !== 'pieces' && callers.includes(friend) ? Math.abs(Math.sin((calling / CALL) * 2 * Math.PI)) * 0.7 : 0;
}
/** The share is written now, or it was just before. */
export const writes = ({ phase }: Shown): boolean => phase === 'write' || phase === 'named';
/** The share of one friend lies against one whole. */
export const compares = ({ phase }: Shown): boolean => phase !== 'share' && phase !== 'fair';
/** What the knife cuts: the piece that was chosen, else the largest one. */
export const chosenOf = ({ chosen, state }: Shown): Piece | null => chosen ?? largest(state);
/** All together once the shares are fair; before that, the one who has just been given a piece. */
export const isGlad = ({ phase, smiles, time }: Shown, friend: number): boolean => phase !== 'share' || time - smiles[friend] < SMILE;
const SMILE = 1.1;
/** Where a friend looks, from -1, left, to 1: to the one who has less, once that is seen. */
export function gazeOf({ versus, state, places }: Shown, friend: number): number {
  if (!versus || friend === versus.least) return 0;
  const count = pageOf(state).guests.length;
  return Math.sign(guestFoot(places, count, versus.least).x - guestFoot(places, count, friend).x);
}
