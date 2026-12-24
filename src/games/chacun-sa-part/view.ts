/** What is flat in both views: the order, the knives, the buttons, the numbers, and what shows a mistake. Then the flat view of the same counter. */
import { tied } from '../../core/words';
import { mix, withAlpha } from '../../gl/color';
import { drawButton as drawIvory, inkOf } from '../../gl/ivory';
import { readable } from '../../gl/readable';
import type { Color, Renderer } from '../../gl/types';
import { BOLD, BOLD_LEFT, LEFT, outline, rounded } from '../../gl3d/toys/options';
import { createRoomOf, MARK, PAINTED, type Room } from '../../gl3d/toys/paints';
import { drawButton, drawFocus, drawPaper, drawStar } from '../../gl3d/toys/table';
import { drawFlatToy } from '../../gl3d/toys/toy';
import { COATS, FOOD_TONES, FRIENDS, TONES } from './art';
import {
  besideOf, drawnLength, guestFoot, type Lane, laneEnd, type Places, plateLane, rectOf, rowLane, shareLane, versusLane,
} from './layout';
import { canGiveAll, type Food, HIGHEST, KNIVES, pageOf, roomOf, samePiece, shareOf, WHOLE } from './rules';
import { BEHIND, type Body, CALL, chosenOf, compares, firstLane, gazeOf, hopOf, isGlad, type Shown, tallOf, topOf, widthOf, writes } from './scene';
import { COLUMNS, RADIUS } from './tart';
import { texts } from './texts';

const roomOf2D = createRoomOf();
const INK = PAINTED.ink.face;
const RIM = PAINTED.white.face;

// The words ----------------------------------------------------------------------------------------------------------

export interface Line { readonly text: string; readonly y: number; readonly size: number; readonly bold: boolean }
const MARGIN = 10;
/** Cuts a sentence into lines of at most this width. */
export function cutIn(r: Pick<Renderer, 'measureText'>, text: string, size: number, width: number, bold = false): string[] {
  const lines = [''];
  for (const word of tied(text).split(' ')) {
    const longer = lines.at(-1) === '' ? word : `${lines.at(-1)} ${word}`;
    if (lines.at(-1) !== '' && r.measureText(longer, size, bold ? BOLD : undefined) > width) lines.push(word);
    else lines[lines.length - 1] = longer;
  }
  return lines;
}
/** The order, then what the game says: the largest letters that fit on the paper. */
export function layWords(r: Pick<Renderer, 'measureText'>, order: string | null, says: readonly string[], paper: { y: number; width: number; height: number }, [most, least]: Places['letters']): Line[] {
  const width = paper.width - 2 * MARGIN;
  for (let size = most; ; size -= 0.5) {
    const lines = [...(order ? cutIn(r, order, size, width, true).map((text) => ({ text, bold: true })) : []), ...says.flatMap((one) => cutIn(r, one, size, width).map((text) => ({ text, bold: false })))];
    // Six units stay free above the letters and under them.
    const step = Math.min(size * 1.42, (paper.height - 12 - size * 1.2) / Math.max(1, lines.length - 1));
    if (step < size * 1.14 && size > least) continue;
    return lines.map(({ text, bold }, i) => ({ text, bold, size, y: paper.y + paper.height / 2 + (i - (lines.length - 1) / 2) * step }));
  }
}
function createWords(shown: Shown): (r: Renderer) => readonly Line[] {
  let edition = -1;
  let wide = 0;
  let told: Places | null = null;
  let lines: readonly Line[] = [];
  return (r) => {
    const now = r.measureText(texts.first, 14);
    const { places } = shown;
    if (edition !== shown.edition || now !== wide || told !== places) {
      [edition, wide, told] = [shown.edition, now, places];
      const letters = places.wide ? [Math.max(places.letters[0], readable(r, 12)), readable(r, places.letters[1])] as const : places.letters;
      const page = pageOf(shown.state);
      // Once the food is shared, the question takes the place of the order, and long help the one of both.
      lines = writes(shown) ? layWords(r, shown.lines.length > 1 ? null : texts.ask(page.food), shown.lines, places.side, letters) : layWords(r, texts.order(page), shown.lines, places.paper, letters);
    }
    return lines;
  };
}

// Over the counter -----------------------------------------------------------------------------------------------------

/** What is missing, or too much: red lines that lean, between two edges. It never counts on its colour alone. */
function drawGap(r: Renderer, x1: number, x2: number, y: number, deep: number): void {
  if (x2 - x1 < 1.5) return;
  r.rect(x1, y - deep / 2, x2 - x1, deep, PALE, rounded(2));
  for (let x = x1 - deep; x < x2; x += 8) {
    const from = Math.max(x, x1);
    const to = Math.min(x + deep, x2);
    if (to - from > 1) r.line(from, y + deep / 2 - (from - x), to, y + deep / 2 - (to - x), 2, TONES.gap);
  }
  r.rect(x1, y - deep / 2, x2 - x1, deep, TONES.gap, outline(2, 2));
}
const PALE = withAlpha(RIM, 0.82);

function drawKnife(r: Renderer, shown: Shown, index: number, count: number, parts: number): void {
  const at = shown.places.knife(count, index);
  const { state, guided } = shown;
  // On the first page, the knife that makes one part for each friend.
  if (guided && state.past.length === 0 && parts === pageOf(state).guests.length) r.rect(at.x - 4, at.y - 4, at.width + 8, at.height + 8, MARK.fill, outline(18, 3.5));
  const pressed = shown.pressed?.kind === 'knife' && shown.pressed.index === index;
  const cy = drawIvory(r, at, 'ready', pressed, shown.focus?.kind === 'knife' && shown.focus.index === index, 14);
  const ink = inkOf(r.theme, 'ready');
  // A bar in equal parts, then their number.
  const wide = at.width - (at.width < 44 ? 10 : 16);
  const [left, top] = [at.x + (at.width - wide) / 2, cy - (at.height < 50 ? 16 : 18)];
  r.rect(left, top, wide, 12, TONES.crust, rounded(3));
  for (let i = 1; i < parts; i++) r.rect(left + (i * wide) / parts - 1, top, 2, 12, RIM);
  r.rect(left, top, wide, 12, ink, outline(3, 1.4));
  r.text(DIGITS[parts], at.x + at.width / 2, cy + (at.height < 50 ? 7.5 : 9), at.height < 50 ? 18 : 21, ink, BOLD);
}
/** Written once: a frame makes no text. */
const DIGITS = Array.from({ length: HIGHEST + 1 }, (_, i) => String(i));

function drawShareStep(r: Renderer, shown: Shown): void {
  const { state, focus, pressed } = shown;
  const knives = KNIVES[pageOf(state).level];
  for (let i = 0; i < knives.length; i++) drawKnife(r, shown, i, knives.length, knives[i]);
  const piece = chosenOf(shown);
  const empty = !piece;
  LOOK.dim = state.past.length === 0;
  LOOK.called = false;
  drawBottom(r, shown, 'undo', texts.undo, focus?.kind === 'undo', pressed?.kind === 'undo', 'plain', 'back');
  // Quiet until there is a piece for each friend, and room for it on each plate.
  LOOK.dim = !piece || !canGiveAll(state, piece);
  LOOK.called = shown.guided && !LOOK.dim && state.board.table.length === pageOf(state).guests.length;
  drawBottom(r, shown, 'all', texts.all, focus?.kind === 'all', pressed?.kind === 'all', 'plain', 'none');
  LOOK.dim = !empty;
  LOOK.called = false;
  drawBottom(r, shown, 'serve', texts.serve, focus?.kind === 'serve', pressed?.kind === 'serve', 'main', 'none');
}
const LOOK = { called: false, tone: 'plain' as 'plain' | 'main', icon: 'none' as 'none' | 'back', focused: false, pressed: false, dim: false, size: 17 };
function drawBottom(r: Renderer, { places }: Shown, kind: 'undo' | 'all' | 'serve', label: string, focused: boolean, pressed: boolean, tone: 'plain' | 'main', icon: 'none' | 'back'): void {
  Object.assign(LOOK, { focused, pressed, tone, icon, size: icon === 'back' ? 14 : 17 });
  drawButton(r, places.buttons[kind], label, LOOK);
}

const slotText = (value: number) => (value === 0 ? '' : DIGITS[value]);
function drawWriteStep(r: Renderer, shown: Shown, room: Room): void {
  const { focus, pressed, slot, phase, places } = shown;
  const done = phase === 'named';
  for (let i = 0; i < 2; i++) {
    const kind = i === 0 ? 'top' : 'bottom';
    const { x, y, width, height } = shown.slots[i];
    const open = slot === kind && !done;
    r.rect(x, y + 3, width, height, room.veil, rounded(10));
    r.rect(x, y, width, height, done ? RIGHT : RIM, rounded(10));
    r.rect(x, y, width, height, open ? MARK.rim : TONES.paperLine, outline(10, open ? 3.5 : 2));
    if (open) r.rect(x + 3.5, y + 3.5, width - 7, height - 7, MARK.fill, outline(7, 2.5));
    r.text(slotText(shown[kind]), x + width / 2, y + height / 2 + 1, 30, INK, BOLD);
  }
  const { x, y, width, height } = shown.slots[0];
  const bar = (y + height + shown.slots[1].y) / 2;
  r.rect(x - 4, bar - 2.5, width + 8, 5, RIM, rounded(2.5));
  r.rect(x - 2, bar - 1.5, width + 4, 3, INK, rounded(1.5));
  if (done) return;
  LOOK.dim = shown.top === 0 || shown.bottom === 0;
  Object.assign(LOOK, { called: false, focused: focus?.kind === 'check', pressed: pressed?.kind === 'check', tone: 'main', icon: 'none', size: 17 });
  drawButton(r, places.check, texts.check, LOOK);
  for (let i = 0; i < HIGHEST; i++) {
    const at = places.number(i);
    const cy = drawIvory(r, at, 'ready', pressed?.kind === 'number' && pressed.index === i, focus?.kind === 'number' && focus.index === i, 14);
    r.text(DIGITS[i + 1], at.x + at.width / 2, cy, at.width < 44 ? 18 : 22, inkOf(r.theme, 'ready'), BOLD);
  }
}
const RIGHT = mix(PAINTED.green.face, RIM, 0.62);

/** A line with two ends, under one whole, and its name: what a fraction is a part of. */
function drawWholes(r: Renderer, shown: Shown): void {
  const page = pageOf(shown.state);
  const { places } = shown;
  const { x, y, whole, deep } = firstLane(shown.phase, places, page);
  const size = readable(r, places.small);
  const tall = size * 1.5;
  const at = y + deep / 2 + 8;
  drawMarks(r, shown, x, y, whole, deep);
  drawStrip(r, shown);
  for (let i = 0; i < roomOf(page); i++) {
    const left = x + i * whole;
    const name = texts.whole(page.food);
    const wide = r.measureText(name, size, BOLD) + 14;
    r.rect(left + 1, at - 2.5, whole - 2, 5, RIM, rounded(2.5));
    r.rect(left + 2, at - 1, whole - 4, 2, INK, rounded(1));
    r.rect(left + 1, at - 6, 2.4, 12, INK, rounded(1));
    r.rect(left + whole - 3.4, at - 6, 2.4, 12, INK, rounded(1));
    r.rect(left + (whole - wide) / 2, at - tall / 2, wide, tall, RIM, rounded(tall / 2));
    r.text(name, left + whole / 2, at, size, INK, BOLD);
  }
}
/** One whole and the share in the same equal parts: they are counted. */
function drawMarks(r: Renderer, { marks, state }: Shown, x: number, y: number, whole: number, deep: number): void {
  if (!marks) return;
  const count = marks.bottom * roomOf(pageOf(state));
  const wide = whole / marks.bottom;
  for (let i = 0; i < count; i++) {
    r.rect(x + i * wide + 1, y - deep / 2, wide - 2, deep, RIM, outline(4, 3.4));
    r.rect(x + i * wide + 2, y - deep / 2 + 1, wide - 4, deep - 2, i < marks.top ? INK : TONES.paperLine, outline(3, 1.6));
    if (i < marks.top) r.circle(x + (i + 0.5) * wide, y, 4.6, INK);
    if (i < marks.top) r.circle(x + (i + 0.5) * wide, y, 3, MARK.fill);
  }
}
/** What was written, as long as it says, under the share. What is between their ends is what is wrong. */
function drawStrip(r: Renderer, { strip, state, stripName, places }: Shown): void {
  if (!strip) return;
  const page = pageOf(state);
  const { x, y, whole, deep } = shareLane(places, page, true);
  const length = drawnLength(page, strip) * whole;
  const share = (shareOf(page) / WHOLE) * whole;
  const [top, tall] = [y - deep / 2, deep];
  r.rect(x, top, length, tall, TONES.measureLight, rounded(3));
  for (let i = 1; i * (whole / strip.bottom) < length - 1; i++) r.rect(x + i * (whole / strip.bottom) - 0.8, top, 1.6, tall, TONES.measure);
  r.rect(x, top, length, tall, TONES.measure, outline(3, 2));
  drawGap(r, x + Math.min(length, share), x + Math.max(length, share), y, tall);
  // From the end of the share down to the strip.
  const above = shareLane(places, page);
  const from = above.y - above.deep / 2;
  r.rect(x + share - 2, from - 3, 4, y + tall / 2 - from + 5, RIM, rounded(2));
  r.rect(x + share - 1, from - 3, 2, y + tall / 2 - from + 5, INK, rounded(1));
  const size = Math.max(14, readable(r, places.small));
  const wide = r.measureText(stripName, size, BOLD) + 10;
  const at = Math.max(length, share) + wide + 4 < laneEnd(places) - x ? x + Math.max(length, share) + 4 + wide / 2 : x + Math.min(Math.min(length, share) / 2, whole / 2);
  r.rect(at - wide / 2, y - size * 0.68, wide, size * 1.36, RIM, rounded(6));
  r.text(stripName, at, y, size, TONES.measure, BOLD);
}
/** The two shares that differ, one over the other. */
function drawVersus(r: Renderer, { versus, state, places }: Shown): void {
  if (!versus) return;
  const page = pageOf(state);
  const sum = (friend: number) => state.board.plates[friend].reduce((all, { length }) => all + length, 0) / WHOLE;
  const [more, less] = [versusLane(places, page, false), versusLane(places, page, true)];
  const [end, short] = [more.x + sum(versus.most) * more.whole, less.x + sum(versus.least) * less.whole];
  drawGap(r, short, end, less.y, less.deep);
  for (const x of [short, end]) {
    r.rect(x - 2, more.y - more.deep / 2 - 5, 4, less.y - more.y + more.deep + 10, RIM, rounded(2));
    r.rect(x - 1, more.y - more.deep / 2 - 5, 2, less.y - more.y + more.deep + 10, INK, rounded(1));
  }
}

function drawChosen(r: Renderer, shown: Shown, still: boolean): void {
  if (shown.phase !== 'share') return;
  const chosen = chosenOf(shown);
  const body = chosen && shown.bodies.find(({ piece }) => samePiece(piece, chosen));
  if (!body || shown.held) return;
  const up = liftOf(shown, body, still) * RISE;
  const wide = widthOf(body);
  const [top, tall] = [topOf(body) - up, tallOf(body)];
  r.rect(body.x - 2, top - 4, wide + 4, tall + 8, MARK.rim, outline(8, 5));
  r.rect(body.x - 1, top - 3, wide + 2, tall + 6, MARK.fill, outline(7, 3));
}
/** Units of the screen for a lift of 1. */
export const RISE = 34;
/** The chosen piece is a little higher; pieces that are left hop. */
export function liftOf({ phase, calling, callers, time, state }: Shown, { piece, lift }: Body, still: boolean): number {
  if (still) return lift * 0.2;
  if (phase === 'share' && calling >= 0 && callers === 'pieces' && state.board.table.some((one) => samePiece(one, piece))) return lift + 0.4 * Math.abs(Math.sin((calling / CALL) * 2 * Math.PI));
  return time < 0 ? 0 : lift;
}
/** A knife that comes down between the parts. */
function drawBlade(r: Renderer, { blade }: Shown, still: boolean): void {
  if (!blade || still) return;
  const { lane, age, length, across } = blade;
  const parts = across ? blade.parts / 2 : blade.parts;
  const down = Math.min(1, age / 0.14);
  const wide = length * lane.whole;
  for (let i = 1; i < parts; i++) {
    const x = lane.x + (i * wide) / parts;
    const y = lane.y - lane.deep / 2 - 4 - 26 * (1 - down);
    r.rect(x - 2.5, y - 2, 5, lane.deep + 10, INK, rounded(2.5));
    r.rect(x - 1.5, y - 1, 3, lane.deep + 8, STEEL, rounded(1.5));
    r.rect(x - 4, y - 15, 8, 15, INK, rounded(3));
    r.rect(x - 2.8, y - 14, 5.6, 13, TONES.cloth, rounded(2.4));
  }
  if (!across) return;
  const x = lane.x - 4 + 26 * (1 - down);
  const y = lane.y - lane.deep / 2 + BEHIND * lane.deep;
  r.rect(x, y - 2.5, wide + 8, 5, INK, rounded(2.5));
  r.rect(x + 1, y - 1.5, wide + 6, 3, STEEL, rounded(1.5));
  r.rect(x + wide + 8, y - 4, 15, 8, INK, rounded(3));
  r.rect(x + wide + 9, y - 2.8, 13, 5.6, TONES.cloth, rounded(2.4));
}
const STEEL = mix(PAINTED.grey.face, RIM, 0.6);

export type DrawOver = (r: Renderer) => void;
/** Over the counter, in both views. */
export function createOver(shown: Shown): DrawOver {
  const wordsOf = createWords(shown);
  return (r) => {
    const room = roomOf2D(r.theme);
    const still = r.reducedMotion;
    const writing = writes(shown);
    drawChosen(r, shown, still);
    drawBlade(r, shown, still);
    drawVersus(r, shown);
    if (compares(shown)) drawWholes(r, shown);
    const { places } = shown;
    const paper = writing ? places.side : places.paper;
    const lines = wordsOf(r);
    drawPaper(r, room, paper.x, paper.y, paper.width, paper.height, 12);
    for (let i = 0; i < lines.length; i++) r.text(lines[i].text, paper.x + MARGIN, lines[i].y, lines[i].size, room.ink, lines[i].bold ? BOLD_LEFT : LEFT);
    if (writing) drawWriteStep(r, shown, room);
    else if (shown.phase === 'share') drawShareStep(r, shown);
    if (shown.star) drawStar(r, room, places.star.x, places.star.y, still ? 40 : 40 * Math.min(1, shown.age / 0.3));
    const { focus } = shown;
    if (focus?.kind !== 'guest' && focus?.kind !== 'row' && focus?.kind !== 'top' && focus?.kind !== 'bottom') return;
    const at = rectOf(places, focus, pageOf(shown.state));
    drawFocus(r, room, at.x + 3, at.y + 3, at.width - 6, at.height - 6, 12);
  };
}

// The flat view ------------------------------------------------------------------------------------------------------

/** A piece seen from above, and a little of its front. `from` is where it was in its whole, so that its scores and its squares stay there. */
function drawFlatPiece(r: Renderer, food: Food, body: Body, up: number): void {
  const { x, y, whole, deep, piece } = body;
  const { top: face, side } = FOOD_TONES[food];
  const wide = widthOf(body) - 2;
  const tall = deep * 0.2;
  const [left, top] = [x + 1, y - deep / 2 - up];
  const flat = deep - tall;
  const round = rounded(food === 'pain' ? Math.min(deep * 0.24, wide / 3) : 2.5);
  if (food === 'tarte') return drawFlatTart(r, body, left, top, wide, flat, tall);
  r.rect(left, top + tall, wide, flat, side, round);
  r.rect(left, top, wide, flat, face, round);
  const unit = whole / WHOLE;
  if (food === 'pain') {
    r.rect(left + 3, top + flat * 0.12, Math.max(0, wide - 6), flat * 0.22, CRUST_LIGHT, rounded(3));
    const step = WHOLE / 6;
    for (let i = Math.floor(piece.from / step); (i + 0.2) * step < piece.from + piece.length; i++) {
      const at = x + ((i + 0.5) * step - piece.from) * unit;
      if (at < left + 5 || at > left + wide - 5) continue;
      const lean = Math.min(5, deep * 0.14, at - left - 3, left + wide - 3 - at);
      r.line(at - lean, top + flat * 0.76, at + lean, top + flat * 0.24, Math.max(1.6, deep * 0.08), TONES.crumb);
    }
  } else {
    const step = WHOLE / 12;
    for (let i = Math.floor(piece.from / step); i * step < piece.from + piece.length; i++) {
      const a = Math.max(left + 1, x + (i * step - piece.from) * unit + 0.8);
      const b = Math.min(left + wide - 1, x + ((i + 1) * step - piece.from) * unit - 0.8);
      if (b - a < 1) continue;
      for (let row = 0; row < 3; row++) {
        const tallest = flat / 3 - 1.4;
        r.rect(a, top + 0.7 + (row * flat) / 3, b - a, tallest, TONES.cocoaTop, rounded(1.6));
        r.rect(a, top + 0.7 + (row * flat) / 3, b - a, tallest * 0.32, COCOA_LIGHT, rounded(1.2));
      }
    }
  }
}
/** Half of the depth, or all of it. Its strawberries have one size on each lane, whatever the piece. */
function drawFlatTart(r: Renderer, { x, whole, deep, side, berries }: Body, left: number, top: number, wide: number, flat: number, tall: number): void {
  const { top: face, side: front } = FOOD_TONES.tarte;
  const from = side === 'front' ? top + flat / 2 + 0.6 : top;
  const high = side === 'all' ? flat : flat / 2 - 0.6;
  r.rect(left, from + tall, wide, high, front, CORNER);
  r.rect(left, from, wide, high, face, CORNER);
  r.rect(left, from, wide, high, TONES.biscuit, outline(2.5, Math.max(1.5, deep * 0.07)));
  const column = whole / COLUMNS;
  const size = Math.min(flat * 0.2, column * RADIUS);
  for (let i = 0; i < berries.length; i++) {
    const berry = berries[i];
    const cx = x + berry.x * column;
    const cy = top + flat * (berry.line ? 0.72 : 0.28);
    if (berry.part === 1) {
      r.circle(cx, cy, size, TONES.berry);
      r.circle(cx - size * 0.28, cy - size * 0.3, size * 0.32, TONES.berryLight);
      continue;
    }
    // What the knife left: a straight side, as pale as the heart.
    const end = cx + size * (2 * berry.part - 1);
    for (let at = 0; at < SLICE.length; at += 2) {
      const angle = (at / SLICE.length) * 2 * Math.PI;
      SLICE[at] = Math.min(end, cx + size * Math.cos(angle));
      SLICE[at + 1] = cy + size * Math.sin(angle);
    }
    r.poly(SLICE, TONES.berry);
    const half = size * Math.sqrt(4 * berry.part * (1 - berry.part)) * 0.8;
    r.rect(end - 1.2, cy - half, 1.2, 2 * half, TONES.berryLight);
  }
}
const CORNER = rounded(2.5);
/** Written again for each one: a frame makes no list. */
const SLICE: number[] = Array.from({ length: 48 }, () => 0);
const CRUST_LIGHT = mix(TONES.crust, TONES.crumb, 0.34);
const COCOA_LIGHT = mix(TONES.cocoaTop, RIM, 0.16);

const pose = { scale: 1, wide: 1, tall: 1, mirror: false };
function drawFriend(r: Renderer, shown: Shown, friend: number, x: number, y: number, size: number): void {
  const toy = FRIENDS[pageOf(shown.state).guests[friend]][isGlad(shown, friend) ? 1 : 0];
  pose.scale = size;
  pose.tall = 0.8;
  r.rect(x - size * 0.4, y - 4, size * 0.8, 8, SHADE, rounded(4));
  drawFlatToy(r, toy, COATS, x + gazeOf(shown, friend) * size * 0.07, y - hopOf(shown, friend, r.reducedMotion) * size * 0.18, pose);
}
const SHADE: Color = [0.2, 0.1, 0.05, 0.24];

/** A tray of enamel, with a sheet of paper in it for each whole. */
function drawFlatTray(r: Renderer, { x, y, whole, deep }: Lane, wholes: number): void {
  r.rect(x - 5, y - deep / 2 - 2, whole * wholes + 10, deep + 9, TONES.trayRim, rounded(7));
  r.rect(x - 5, y - deep / 2 - 4, whole * wholes + 10, deep + 8, TONES.tray, rounded(7));
  for (let i = 0; i < wholes; i++) r.rect(x + i * whole + 0.7, y - deep / 2, whole - 1.4, deep, TONES.paper, rounded(2));
}

/** A sheet of paper as long as each whole. */
function drawFlatSheets(r: Renderer, { x, y, whole, deep }: Lane, wholes: number): void {
  for (let i = 0; i < wholes; i++) r.rect(x + i * whole + 0.7, y - deep / 2 - 2, whole - 1.4, deep + 4, TONES.paper, rounded(3));
  for (let i = 0; i < wholes; i++) r.rect(x + i * whole + 0.7, y - deep / 2 - 2, whole - 1.4, deep + 4, TONES.paperLine, outline(3, 1.4));
}

const OUT = 26;
function drawFlatCounter(r: Renderer): void {
  const dark = r.theme.dark;
  r.clear(dark ? COUNTER_NIGHT[0] : TONES.counter);
  // A box as large as the screen goes on under its margin.
  const [left, wide] = [-OUT, r.width + 2 * OUT];
  for (let i = -1; i < 9; i++) if (i % 2) r.rect(left, i * 56, wide, 56, dark ? COUNTER_NIGHT[1] : TONES.plank);
  for (let i = 1; i < 9; i++) r.rect(left, i * 56, wide, 1.2, SHADE);
  // The tiles of the wall.
  for (let i = -1; i * 28.2 < r.width + OUT; i++) r.rect(i * 28.2 + 0.8, -OUT, 26.6, 15 + OUT, i % 2 ? TONES.tile : TONES.tile2, rounded(2));
  r.rect(left, 16.5, wide, 5, TONES.edge);
}
const COUNTER_NIGHT = [mix(TONES.counter, PAINTED.walnut.face, 0.42), mix(TONES.plank, PAINTED.walnut.face, 0.42)] as const;

const tall = (friends: number) => (friends > 4 ? 0.9 : 1);
export function createView2D(shown: Shown): DrawOver {
  const over = createOver(shown);
  return (r) => {
    const page = pageOf(shown.state);
    const { bodies, versus, places } = shown;
    const count = page.guests.length;
    const wholes = roomOf(page);
    drawFlatCounter(r);
    for (let i = 0; i < count; i++) {
      const { x, y, size } = guestFoot(places, count, i);
      drawFriend(r, shown, i, x, y, size * tall(count));
      drawFlatTray(r, plateLane(places, page, i), wholes);
    }
    if (versus) {
      for (let i = 0; i < 2; i++) {
        const lane = versusLane(places, page, i === 1);
        drawFlatTray(r, lane, wholes);
        drawFriend(r, shown, i === 0 ? versus.most : versus.least, besideOf(places), lane.y + lane.deep / 2, 38 * places.scale);
      }
    }
    if (compares(shown)) drawFlatSheets(r, firstLane(shown.phase, places, page), wholes);
    else if (!versus) for (let i = 0; i < page.goods.length; i++) if (page.goods[i] < WHOLE) drawFlatSheets(r, rowLane(places, page, i), 1);
    for (let i = 0; i < bodies.length; i++) {
      const body = bodies[i];
      const up = liftOf(shown, body, r.reducedMotion) * RISE;
      r.rect(body.x + 2, topOf(body) + 4, widthOf(body), tallOf(body), SHADE, rounded(4));
      drawFlatPiece(r, page.food, body, up);
    }
    over(r);
  };
}
