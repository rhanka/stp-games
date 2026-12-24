/** What both views share: the things and where they are now, the slate, the tags, the numbers and the buttons. Then the flat view. */
import type { Rect } from '../../core/contract';
import { readable } from '../../gl/readable';
import type { Renderer } from '../../gl/types';
import { drawTable, drawTile, woodsOf } from '../../gl/wood';
import { BOLD, outline, rounded } from '../../gl3d/toys/options';
import { createRoomOf, type Room } from '../../gl3d/toys/paints';
import { type ButtonLook, drawButton, drawFocus, drawPaper, drawStar } from '../../gl3d/toys/table';
import { drawFlatToy, type FlatPose, type Toy } from '../../gl3d/toys/toy';
import { FRUIT_NAMES, FRUITS, WEIGHT } from './art';
import { type Layout, placeOn, type Target } from './layout';
import { leftOf, type Pans, type Side, type Stall, type State, type Thing } from './rules';
import { texts } from './texts';

/** What is on screen now. The game changes it, the views only read it. */
export interface Shown {
  state: State;
  layout: Layout;
  selected: Thing | null;
  /** Where the finger holds it. */
  drag: { x: number; y: number } | null;
  /** The fruit whose number is asked for, and the number that was just written: the scales then show both. */
  pad: number | null;
  trial: { fruit: number; value: number } | null;
  /** The side that goes down, and how far the beam is, from -1, the right one, to 1, the left one. */
  leans: Side | null;
  tilt: number;
  /** Seconds since something was put on this side, and since all the tags are right, or -1. */
  dropped: number;
  side: Side;
  joy: number;
  star: boolean;
  focus: Target | null;
  pressed: Target | null;
}

/** The fruits of a stall: the same ones each time that it is opened. */
export const fruitOf = ({ fruits }: Stall, index: number) => FRUIT_NAMES[(fruits.reduce((sum, value) => sum + value, 0) + index) % FRUIT_NAMES.length];
export const stallOf = ({ stalls, at }: State): Stall => stalls[at];
const toyOf = (stall: Stall, { kind, index }: Thing): Toy => (kind === 'fruit' ? FRUITS[fruitOf(stall, index)] : WEIGHT);
const same = (a: Thing | null, kind: Thing['kind'], index: number) => a !== null && a.kind === kind && a.index === index;

export const tiltOf = ({ tilt, leans }: Shown, still: boolean) => (still ? (leans === null ? 0 : leans === 'left' ? 1 : -1) : tilt);
/** What the beam shows at this very moment, not where it goes: nothing while it swings through the level. */
export function signOf(shown: Shown, still: boolean): '>' | '<' | '=' | '' {
  const tilt = tiltOf(shown, still);
  if (Math.abs(tilt) > 0.15) return tilt > 0 ? '>' : '<';
  return shown.leans === null ? '=' : '';
}
/** Height of a pan now. */
export const panAt = (shown: Shown, side: Side, still: boolean) => shown.layout.pan + shown.layout.sway * tiltOf(shown, still) * (side === 'left' ? 1 : -1);
export const panX = ({ beam }: Layout, side: Side) => beam.x + (side === 'left' ? -beam.half : beam.half);

/** The foot of a thing on a pan now, as both views draw it: the last one put there still falls. */
function footAt(shown: Shown, side: Side, i: number, count: number, still: boolean): { x: number; y: number } {
  const at = placeOn(i, count, shown.layout.thing);
  const fall = !still && i === count - 1 && side === shown.side && shown.dropped < 0.18 ? (1 - shown.dropped / 0.18) * 26 : 0;
  return { x: panX(shown.layout, side) + at.x, y: panAt(shown, side, still) - at.y - fall };
}

/** The place of the thing on a pan that is touched there, or the last one. */
export function touched(shown: Shown, side: Side, x: number, y: number, still: boolean): number {
  const { state: { pans }, layout } = shown;
  const pan = pans[side];
  let best = pan.length - 1;
  let least = layout.thing * 0.75;
  for (let i = 0; i < pan.length; i++) {
    const foot = footAt(shown, side, i, pan.length, still);
    const far = Math.hypot(foot.x - x, foot.y - layout.thing / 2 - y);
    if (far < least) [best, least] = [i, far];
  }
  return best;
}

/** `value` is the number to write on it: that of a weight, or of the tag that is tried. A null thing is that tag. */
export type Visit = (toy: Toy | null, x: number, y: number, size: number, value: number, held: boolean) => void;
const TRIED: Pans = { left: [], right: [] };
/** Everything that stands somewhere, by its foot: the stall unless the pad hides it, the pans, then what the finger holds. */
export function eachThing(shown: Shown, still: boolean, visit: Visit): void {
  const { state, layout, trial, selected, drag, pad } = shown;
  const stall = stallOf(state);
  const valueOf = ({ kind, index }: Thing) => (kind === 'weight' ? stall.weights[index] : 0);
  if (pad === null) {
    for (const kind of ['fruit', 'weight'] as const) {
      const things = kind === 'fruit' ? stall.fruits : stall.weights;
      for (let index = 0; index < things.length; index++) {
        const is = same(selected, kind, index);
        if (leftOf(state, { kind, index }) === 0 || (is && drag && (kind === 'weight' || leftOf(state, { kind, index }) === 1))) continue;
        const { x, y, width, height } = layout.targets.get(`${kind === 'fruit' ? 'f' : 'w'}${index}`)!;
        visit(toyOf(stall, { kind, index }), x + width / 2, y + height - 5 - (is && !drag ? 6 : 0), Math.min(width, height) * 0.84, kind === 'weight' ? things[index] : 0, false);
      }
    }
  }
  const { thing } = layout;
  for (const side of ['left', 'right'] as const) {
    const pan = (trial ? TRIED : state.pans)[side];
    const [x, y] = [panX(layout, side), panAt(shown, side, still)];
    if (trial) {
      if (side === 'left') visit(toyOf(stall, { kind: 'fruit', index: trial.fruit }), x, y, thing * 1.35, 0, false);
      else visit(null, x, y, thing * 1.35, trial.value, false);
    }
    for (let i = 0; i < pan.length; i++) {
      const foot = footAt(shown, side, i, pan.length, still);
      visit(toyOf(stall, pan[i]), foot.x, foot.y, thing, valueOf(pan[i]), false);
    }
  }
  if (selected && drag) visit(toyOf(stall, selected), drag.x, drag.y + thing * 0.2, thing * 1.25, valueOf(selected), true);
}

// Over both views --------------------------------------------------------------------------------------------------

const pose: { -readonly [K in keyof FlatPose]: FlatPose[K] } = { scale: 1 };
function drawThing(r: Renderer, { paints }: Room, toy: Toy, x: number, y: number, size: number): void {
  pose.scale = size;
  drawFlatToy(r, toy, paints, x, y, pose);
}

/** A number on its disc of ivory, in the middle of a weight, or alone on a tag. */
function drawValue(r: Renderer, room: Room, toy: Toy | null, x: number, y: number, size: number, value: number): void {
  const text = String(value);
  if (toy === null) {
    drawPaper(r, room, x - size * 0.48, y - size * 0.86, size * 0.96, size * 0.86, 7);
    r.text(text, x, y - size * 0.43, readable(r, size * 0.52), room.ink, BOLD);
  } else if (value > 0) {
    r.circle(x, y - size * 0.36, size * 0.31, room.paper);
    r.text(text, x, y - size * 0.35, Math.max(readable(r, 0), size * (value > 9 ? 0.34 : 0.46)), room.ink, BOLD);
  }
}

/** "2 pears + 3 = 9": the last weighings that were level, as an equation. */
function drawSlate(r: Renderer, room: Room, { state, layout }: Shown): void {
  const { x, y, width, height } = layout.slate;
  const { notes } = state;
  if (notes.length === 0) return;
  drawPaper(r, room, x, y, width, height, 9);
  const stall = stallOf(state);
  const lines = Math.min(2, notes.length);
  for (let line = 0; line < lines; line++) {
    const note = notes[notes.length - lines + line];
    const things = note.left.length + note.right.length;
    const cell = Math.min(24, (width - 16) / (things * 1.62));
    const step = cell * 1.62;
    const size = readable(r, 16);
    const middle = y + (height * (line + 0.5)) / lines;
    let at = x + width / 2 - ((things - 1) * step) / 2;
    for (const side of ['left', 'right'] as const) {
      for (let i = 0; i < note[side].length; i++, at += step) {
        const thing = note[side][i];
        if (thing.kind === 'fruit') drawThing(r, room, toyOf(stall, thing), at, middle + cell * 0.48, cell);
        else r.text(String(stall.weights[thing.index]), at, middle, size, room.ink, BOLD);
        if (i < note[side].length - 1 || side === 'left') r.text(i < note[side].length - 1 ? '+' : '=', at + step / 2, middle, size, room.ink, BOLD);
      }
    }
  }
}

const look: ButtonLook = {};
function drawKey(r: Renderer, { focus, pressed, state }: Shown, name: Target, rect: Rect, label: string): void {
  look.focused = focus === name;
  look.pressed = pressed === name;
  look.tone = 'plain';
  look.dim = name === 'clear' && state.pans.left.length + state.pans.right.length === 0;
  look.size = readable(r, name[0] === 'n' ? 20 : 16);
  look.icon = 'none';
  drawButton(r, rect, label, look);
}

/** What the beam does, as a sign between the pans. */
function drawSign(r: Renderer, room: Room, shown: Shown): void {
  const { state: { pans: { left, right } }, layout: { beam }, trial } = shown;
  if (!trial && left.length + right.length === 0) return;
  const size = Math.max(17, readable(r, 0, 13));
  r.circle(beam.x, beam.y, size + 2, room.ink);
  r.circle(beam.x, beam.y, size, room.paper);
  const sign = signOf(shown, r.reducedMotion);
  if (sign) r.text(sign, beam.x, beam.y, size * 1.4, room.ink, BOLD);
}

/** Slate, tags, numbers and buttons, over the scene too. */
export function renderOver(r: Renderer, shown: Shown): void {
  const room = roomOf(r.theme);
  const { state, layout, pad, focus, selected, joy } = shown;
  const { left, right } = state.pans;
  const { targets } = layout;
  const still = r.reducedMotion;
  const stall = stallOf(state);
  drawSlate(r, room, shown);
  eachThing(shown, still, (toy, x, y, size, value) => drawValue(r, room, toy, x, y, size, value));
  if (selected) {
    // Where it can go.
    for (const side of ['left', 'right'] as const) {
      const { x, y, width, height } = targets.get(side)!;
      r.rect(x + 2, y + 2, width - 4, height - 4, room.paints.water.face, outline(16, 3));
    }
  }
  if (pad !== null) {
    const { x, y, width, height } = layout.padFruit;
    drawPaper(r, room, x, y, width, height, 9);
    const size = Math.min(width, height) * 0.8;
    drawThing(r, room, toyOf(stall, { kind: 'fruit', index: pad }), x + width / 2, y + height / 2 + size / 2, size);
    drawSign(r, room, shown);
    for (const [name, rect] of layout.pad) drawKey(r, shown, name, rect, name === 'close' ? '×' : name.slice(1));
    return;
  }
  for (let i = 0; i < stall.fruits.length; i++) {
    const { x, y, width, height } = targets.get(`t${i}`)!;
    const wide = Math.min(width - 6, height * 1.35);
    const at = x + (width - wide) / 2;
    const known = state.known[i];
    const size = readable(r, 22, 15);
    drawPaper(r, room, at, y, wide, height - 4, 8);
    const tried = known ? null : state.tags[i];
    r.text(known ? String(state.tags[i]) : '?', x + width / 2 - (tried === null ? 0 : wide * 0.2), y + (height - 4) / 2, size, room.ink, BOLD);
    // The last number tried, crossed out.
    if (tried !== null) {
      const small = readable(r, 15);
      const cross = r.measureText(String(tried), small) / 2 + 3;
      const cx = x + width / 2 + wide * 0.2;
      r.text(String(tried), cx, y + (height - 4) / 2, small, room.ink);
      r.line(cx - cross, y + (height - 4) / 2 + 5, cx + cross, y + (height - 4) / 2 - 5, 2, room.ink);
    }
    // A line of ink under a number that is right.
    if (known) r.rect(at + wide * 0.22, y + height - 11, wide * 0.56, 2.5, room.ink, rounded(1));
  }
  // The first touch of a round: the fruits have the blue frame that the pans have next.
  if (state.at === 0 && state.notes.length + left.length + right.length === 0 && !selected && !shown.trial && !state.known.includes(true)) {
    for (let i = 0; i < stall.fruits.length; i++) {
      const { x, y, width, height } = targets.get(`f${i}`)!;
      r.rect(x + 1, y - 1, width - 2, height + 2, room.paints.water.face, outline(14, 3));
    }
  }
  drawKey(r, shown, 'clear', targets.get('clear')!, texts.clear);
  drawKey(r, shown, 'hint', targets.get('hint')!, texts.hint);
  const target = shown.pressed ?? focus;
  if (target && target !== 'clear' && target !== 'hint' && targets.has(target)) {
    const { x, y, width, height } = targets.get(target)!;
    drawFocus(r, room, x + 4, y + 4, width - 8, height - 8, 10);
  }
  drawSign(r, room, shown);
  if (joy >= 0 && shown.star) drawStar(r, room, layout.beam.x, layout.pan - layout.thing * 1.4, still ? 30 : 30 * Math.min(1, joy / 0.3));
}

const roomOf = createRoomOf();

// The flat view ----------------------------------------------------------------------------------------------------

export function render2d(r: Renderer, shown: Shown): void {
  const room = roomOf(r.theme);
  const { paints } = room;
  const { layout, pad } = shown;
  const { beam, foot, halfPan, shape: { width, height } } = layout;
  const still = r.reducedMotion;
  const { pale, frame, brass } = woodsOf(r.theme);
  drawTable(r);
  // The stall, with its two shelves.
  const from = foot + 2;
  drawTile(r, -40, from, width + 80, height - from + 40, pale, 0, 6);
  r.rect(-40, layout.shelf - 4, width + 80, 5, frame.face);
  if (!layout.shape.wide && pad === null) r.rect(-40, layout.targets.get('w0')!.y + 56, width + 80, 4, frame.face);
  // The scales.
  r.rect(beam.x - 5, beam.y, 10, foot - beam.y - 4, paints.brass.shade, rounded(4));
  r.rect(beam.x - 3.5, beam.y, 5, foot - beam.y - 4, paints.brass.face, rounded(3));
  r.rect(beam.x - 44, foot - 11, 88, 11, paints.brass.face, rounded(5));
  const lean = beam.half * 0.05 + layout.sway * tiltOf(shown, still) * 0.55;
  r.line(beam.x - beam.half, beam.y + lean, beam.x + beam.half, beam.y - lean + beam.half * 0.1, 8, paints.brass.shade);
  r.line(beam.x - beam.half, beam.y + lean - 1, beam.x + beam.half, beam.y - lean + beam.half * 0.1 - 1, 5, paints.brass.face);
  for (const side of ['left', 'right'] as const) {
    const x = panX(layout, side);
    const y = panAt(shown, side, still);
    const end = beam.y + (side === 'left' ? lean : beam.half * 0.1 - lean);
    r.circle(x, end, 6, paints.cream.face);
    r.circle(x, end, 4.5, paints.red.face);
    r.line(x, end, x - halfPan + 4, y, 1.8, brass);
    r.line(x, end, x + halfPan - 4, y, 1.8, brass);
    r.rect(x - halfPan, y, 2 * halfPan, 9, paints.brass.shade, rounded(4.5));
    r.rect(x - halfPan, y, 2 * halfPan, 6, paints.brass.face, rounded(3));
  }
  eachThing(shown, still, (toy, x, y, size) => {
    if (toy) drawThing(r, room, toy, x, y, size);
  });
  renderOver(r, shown);
}
