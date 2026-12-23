/** The words and the buttons over a board of tiles, in both views: head, buttons, arrow of a hint, paper at the end of a level, and map of the levels. */
import { mix, withAlpha } from '../gl/color';
import { drawButton, drawUndo, inkOf } from '../gl/ivory';
import type { Color, Renderer } from '../gl/types';
import type { Eye } from './eye';
import { type Box, type ButtonId, type Layout, type mapOf, PER_CHAPTER } from './layout';
import { texts } from './texts';

const GOLD: Color = [1, 0.76, 0.2, 1];
const GOLD_EDGE: Color = [0.6, 0.36, 0.05, 1];
const EMPTY: Color = [0.62, 0.55, 0.45, 1];
const INK: Color = [0.17, 0.1, 0.06, 1];
const PAPER: Color = [1, 0.975, 0.91, 1];
const NIGHT: Color = [0.95, 0.9, 0.79, 1];
const LABEL = { weight: 'label' } as const;
const LABEL_LEFT = { weight: 'label', align: 'left' } as const;
const LABEL_RIGHT = { weight: 'label', align: 'right' } as const;
const TITLE = { weight: 'title' } as const;

const paperOf = (r: Renderer) => (r.theme.dark ? NIGHT : PAPER);

/** Ten points, in five kites: a polygon has to be convex. */
export function drawStar(r: Renderer, x: number, y: number, size: number, color: Color) {
  const at = (i: number, radius: number) => [x + Math.sin((i * Math.PI) / 5) * radius, y - Math.cos((i * Math.PI) / 5) * radius] as const;
  for (let i = 0; i < 10; i += 2) r.poly([x, y, ...at(i - 1, size * 0.5), ...at(i, size), ...at(i + 1, size * 0.5)], color);
}
/** A won star is of gold with an edge; the others are small and flat, so that they differ without their colour. */
export function drawStars(r: Renderer, x: number, y: number, size: number, won: number, gap = 2.2) {
  for (let i = 0; i < 3; i++) {
    const at = x + (i - 1) * size * gap;
    if (i < won) {
      drawStar(r, at, y, size * 1.18, GOLD_EDGE);
      drawStar(r, at, y, size * 0.92, GOLD);
    } else drawStar(r, at, y, size * 0.62, EMPTY);
  }
}

export interface Head { title: string; counted: string; count: number; best: number; stars: number }
export function drawHead(r: Renderer, { head, wide, low, size }: Layout, { title, counted, count, stars }: Head) {
  const paper = withAlpha(paperOf(r), 0.94);
  const { x, y, width, height } = head;
  r.rect(x, y, width, height, paper, { radius: 12 });
  if (low) {
    // The name of the day is in the capsule of the page, and has no room here.
    const [middle, first] = [x + width / 2, title && title.length <= 11 ? 20 : 8];
    if (first === 20) r.text(title, middle, y + first, size, INK, LABEL);
    r.text(counted, middle, y + first + 27, size, INK, LABEL);
    r.text(String(count), middle, y + first + 57, size + 6, INK, LABEL);
    drawStars(r, middle, y + first + 90, 11, stars);
    return;
  }
  const moves = `${counted} ${count}`;
  if (wide) {
    if (title) r.text(title, x + width / 2, y + 17, title.length > 11 ? 12 : 16, INK, LABEL);
    r.text(moves, x + width / 2, y + (title ? 39 : 28), 15, INK, LABEL);
    drawStars(r, x + width / 2, y + (title ? 64 : 56), 10, stars);
    return;
  }
  const middle = y + height / 2;
  if (title) r.text(title, x + 14, middle, 16, INK, LABEL_LEFT);
  drawStars(r, x + width / 2 + 8, middle, 10, stars);
  r.text(moves, x + width - 14, middle, 16, INK, LABEL_RIGHT);
}

const NAMES = { map: 'map', again: 'again', undo: 'undo', hint: 'hint' } as const;
export interface Keys { focus: string | null; pressed: string | null; flat(id: ButtonId): boolean; strong(id: ButtonId): boolean }
export function drawKeys(r: Renderer, layout: Layout, ids: readonly ButtonId[], { focus, pressed, flat, strong }: Keys) {
  for (const id of ids) {
    const box = layout.buttons[id];
    const look = flat(id) ? 'flat' : strong(id) ? 'strong' : 'ready';
    // Its arrow takes the room of two letters.
    if (id === 'undo') {
      drawUndo(r, box, look, pressed === id, focus === id, layout.wide ? layout.size - (layout.low ? 0 : 3) : 14, 14);
      continue;
    }
    const y = drawButton(r, box, look, pressed === id, focus === id, 14);
    r.text(texts.buttons[NAMES[id]], box.x + box.width / 2, y, layout.size, inkOf(r.theme, look), LABEL);
  }
}

const from = { x: 0, y: 0 };
const to = { x: 0, y: 0 };
/** From one tile to another: a dark line under a light one, so that it shows on any ground, and a ring at its foot. */
export function drawPointer(r: Renderer, eye: Eye, [start, end]: readonly [number, number], time: number) {
  eye.spot(start, from);
  eye.spot(end, to);
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const [ux, uy] = [(to.x - from.x) / length, (to.y - from.y) / length];
  const beat = r.reducedMotion ? 0 : 3 * Math.sin(time * 5);
  const [x, y] = [to.x + ux * beat, to.y + uy * beat];
  for (const [color, more] of [[INK, 5], [GOLD, 0]] as const) {
    if (start !== end) r.line(from.x, from.y, x - ux * 12, y - uy * 12, 7 + more, color);
    r.circle(from.x, from.y, 9 + more / 2, color);
    const [w, h] = [11 + more * 0.9, 16 + more];
    if (start !== end) r.poly([x + ux * (more * 0.8), y + uy * (more * 0.8), x - ux * h - uy * w, y - uy * h + ux * w, x - ux * h + uy * w, y - uy * h - ux * w], color);
  }
}

export function drawCard(r: Renderer, box: Box, size: number, buttons: Record<'retry' | 'next', Box>, title: string, stars: number, focus: string | null, pressed: string | null) {
  const { x, y, width, height } = box;
  r.rect(x - 4, y - 2, width + 8, height + 10, [0, 0, 0, 0.28], { radius: 24 });
  r.rect(x, y, width, height, paperOf(r), { radius: 20 });
  r.text(title, x + width / 2, y + 32, 24, INK, TITLE);
  drawStars(r, x + width / 2, y + 84, 24, stars, 2.3);
  for (const id of ['retry', 'next'] as const) {
    const look = id === 'next' ? 'strong' : 'ready';
    const middle = drawButton(r, buttons[id], look, pressed === id, focus === id, 14);
    r.text(texts.buttons[id], buttons[id].x + buttons[id].width / 2, middle, Math.max(18, size), inkOf(r.theme, look), LABEL);
  }
}

export interface MapShown extends ReturnType<typeof mapOf> {
  /** Height of a letter, at the least. */
  size: number;
  all: readonly number[];
  map: { chapter: number; at: number };
  last: number;
  count: number;
  chapters: readonly string[];
  isOpen(index: number): boolean;
  pressed: string | null;
  now: number;
  stage: number;
  reward(r: Renderer, x: number, y: number, size: number, won: boolean): void;
}
export function drawMap(r: Renderer, shown: MapShown) {
  const { all, map, title, levels, rewards, count, pressed, size } = shown;
  const ground = r.theme.dark ? mix(NIGHT, [0.25, 0.17, 0.13, 1], 0.72) : mix(PAPER, [0.86, 0.74, 0.55, 1], 0.3);
  const ink = r.theme.dark ? PAPER : INK;
  r.rect(0, 0, r.width, r.height, ground);
  const first = map.chapter * PER_CHAPTER;
  const won = all.slice(first, first + PER_CHAPTER).reduce((sum, one) => sum + one, 0);
  r.text(shown.chapters[map.chapter], title.x, title.y - 12, Math.max(22, size), ink, TITLE);
  drawStar(r, title.x - 34, title.y + 18, 10, GOLD);
  r.text(`${won}/${3 * Math.min(PER_CHAPTER, count - first)}`, title.x + 8, title.y + 18, Math.max(17, size), ink, LABEL);
  levels.forEach((box, i) => {
    const index = first + i;
    if (index >= count) return;
    const isOpen = shown.isOpen(index);
    const look = !isOpen ? 'flat' : index === shown.now ? 'strong' : 'ready';
    const middle = drawButton(r, box, look, pressed === `level:${index}`, index === map.at, 12);
    r.text(String(index + 1), box.x + box.width / 2, middle - 9, Math.max(20, size), inkOf(r.theme, look), LABEL);
    if (isOpen) drawStars(r, box.x + box.width / 2, middle + 14, 7, all[index] ?? 0);
    else {
      // A small lock.
      const [x, y] = [box.x + box.width / 2, middle + 14];
      r.circle(x, y - 3, 5.5, inkOf(r.theme, look), { stroke: 2 });
      r.rect(x - 7, y - 3, 14, 10, inkOf(r.theme, look), { radius: 2 });
    }
  });
  // One thing for each stage whose levels are all done.
  const stages = Math.ceil(Math.min(PER_CHAPTER, count - first) / shown.stage);
  for (let i = 0; i < stages; i++) {
    const done = Array.from({ length: shown.stage }, (_, k) => all[first + i * shown.stage + k] ?? 0).every((one) => one > 0);
    shown.reward(r, rewards.x + ((i + 0.5) * rewards.width) / stages, rewards.y + rewards.height / 2, 19, done);
  }
  for (const [id, label, flat] of [['before', '‹', map.chapter === 0], ['back', texts.buttons.back, false], ['after', '›', map.chapter === shown.last]] as const) {
    const look = flat ? 'flat' : id === 'back' ? 'strong' : 'ready';
    const middle = drawButton(r, shown[id], look, pressed === id, false, 14);
    r.text(label, shown[id].x + shown[id].width / 2, middle, id === 'back' ? Math.max(18, size) : 26, inkOf(r.theme, look), LABEL);
  }
}
