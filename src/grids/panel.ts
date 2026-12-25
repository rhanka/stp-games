/** What lies over the grid, in ivory and brass like the buttons of the page: brushes, buttons, the sentence of a hint, the path. */
import type { Rect } from '../core/contract';
import { tied } from '../core/words';
import { drawButton, drawUndo, faceOf, IVORY } from '../gl/ivory';
import { roundOf } from '../gl/options';
import type { Color, Renderer } from '../gl/types';
import type { Mark } from './progress';
import { type Layout, type PathPage, stoneOf } from './layout';
import { texts } from './texts';

const BOLD = { weight: 'bold' } as const;
const LEFT = { align: 'left' } as const;
const SHADE: Color = [0.1, 0.06, 0.03, 0.55];
const GREEN: Color = [0.16, 0.42, 0.22, 1];

/** A sheet of ivory with its edge. */
export function drawSheet(r: Renderer, { x, y, width, height }: Rect): void {
  const { face, edge, ring } = faceOf(r.theme, 'ready');
  r.rect(x, y + 3, width, height - 3, edge, roundOf(14));
  r.rect(x, y, width, height - 3, face, roundOf(14));
  r.rect(x, y, width, height - 3, ring, roundOf(14, 2));
}

/** Cuts a sentence in lines, once for each sentence. */
const cut = new Map<string, readonly string[]>();
export function linesOfText(r: Pick<Renderer, 'measureText'>, text: string, size: number, width: number): readonly string[] {
  const key = `${width}/${text}`;
  const known = cut.get(key);
  if (known) return known;
  const lines: string[] = [];
  let line = '';
  for (const word of tied(text).split(' ')) {
    const longer = line ? `${line} ${word}` : word;
    if (line && r.measureText(longer, size) > width) {
      lines.push(line);
      line = word;
    } else line = longer;
  }
  lines.push(line);
  if (cut.size > 60) cut.clear();
  cut.set(key, lines);
  return lines;
}

/** The width that a line of a hint may have: tests count with it. */
export const hintWidth = ({ panel, wide }: Layout): number => panel.width - (wide ? 16 : 28);

export function drawHint(r: Renderer, { panel, panelButtons, hintSize, wide, letter }: Layout, text: string, width: number, focus: number, pressed: number, explainOnly = false): void {
  drawSheet(r, panel);
  const lines = linesOfText(r, text, hintSize, width);
  const { ink } = faceOf(r.theme, 'ready');
  const pitch = hintSize * 1.27;
  const middle = letter ? panel.y + panel.height / 2 : wide ? (panel.y + panelButtons[0].y) / 2 : panel.y + 30;
  for (let i = 0; i < lines.length; i++) r.text(lines[i], panel.x + (panel.width - width) / 2, middle + (i - (lines.length - 1) / 2) * pitch, hintSize, ink, LEFT);
  for (let i = 0; i < (explainOnly ? 1 : 2); i++) {
    const look = i === 0 ? 'strong' : 'ready';
    const box = panelButtons[i];
    const y = drawButton(r, box, look, pressed === i, focus === i);
    r.text(i === 0 && !explainOnly ? texts.doIt : texts.close, box.x + box.width / 2, y, letter || 16, faceOf(r.theme, look).ink, BOLD);
  }
}

/** Undo, hint, path. */
export function drawButtons(r: Renderer, { buttons: boxes, letter }: Layout, canUndo: boolean, days: boolean, focus: number, pressed: number): void {
  const size = letter || (boxes[0].width < 100 ? 13 : 15);
  drawUndo(r, boxes[0], canUndo ? 'ready' : 'flat', pressed === 0, focus === 0, size, undefined, boxes[0].width < 5 * size ? '' : undefined);
  for (let i = 1; i < 3; i++) {
    const y = drawButton(r, boxes[i], 'ready', pressed === i, focus === i);
    const { ink } = faceOf(r.theme, 'ready');
    const word = i === 1 ? texts.hint : days ? texts.days : texts.path;
    const wide = r.measureText(word, size, BOLD) + 22;
    const x = boxes[i].x + (boxes[i].width - wide) / 2 + 7;
    if (i === 1) drawBulb(r, x, y, ink);
    else drawStones(r, x, y, ink);
    r.text(word, x + 15 + (wide - 22) / 2, y, size, ink, BOLD);
  }
}

function drawBulb(r: Renderer, x: number, y: number, ink: Color): void {
  r.circle(x, y - 2.5, 6.2, ink, roundOf(0, 2));
  r.line(x - 2.4, y + 5, x + 2.4, y + 5, 2, ink);
  r.line(x - 1.6, y + 8, x + 1.6, y + 8, 2, ink);
}
function drawStones(r: Renderer, x: number, y: number, ink: Color): void {
  r.circle(x - 4, y + 5, 3.4, ink);
  r.circle(x + 3.4, y, 3, ink);
  r.circle(x - 2, y - 6, 2.6, ink);
}

export interface Stone {
  /** A number, or a day. */
  readonly name: string;
  readonly mark: Mark;
  readonly open: boolean;
  /** The grid on the table. */
  readonly here: boolean;
}

/** Over all the rest. */
export const drawShade = (r: Renderer): void => r.rect(0, 0, r.width, r.height, SHADE);

/** `picture` draws what a finished grid has shown, in the middle of its stone. */
export function drawPath(r: Renderer, title: string, line: string, stones: readonly Stone[], focus: number, pressed: number, page: PathPage, picture?: (index: number, x: number, y: number, size: number) => void): void {
  const { sheet, note, close, title: [titleSize, titleY], line: [lineSize, lineY] } = page;
  const scale = page.pitch / 55;
  drawSheet(r, sheet);
  const ink = faceOf(r.theme, 'ready').ink;
  r.text(title, sheet.x + sheet.width / 2, titleY, titleSize, ink, BOLD);
  if (note) {
    drawSheet(r, note);
    const lines = linesOfText(r, line, lineSize, note.width - 16);
    for (let i = 0; i < lines.length; i++) r.text(lines[i], note.x + note.width / 2, note.y + note.height / 2 + (i - (lines.length - 1) / 2) * lineSize * 1.27, lineSize, ink);
  } else r.text(line, sheet.x + sheet.width / 2, lineY, lineSize, ink);
  stones.forEach(({ name, mark, open, here }, i) => {
    const { x, y, width } = stoneOf(page, i);
    const box = { x: x + 3, y: y + 2, width: width - 6, height: width - 5 };
    const look = here ? 'strong' : open ? 'ready' : 'flat';
    const middle = drawButton(r, box, look, pressed === i, focus === i, 12);
    const centre = x + width / 2;
    const own = faceOf(r.theme, look).ink;
    if (mark && picture) {
      picture(i, centre - 18 * scale, middle - 18 * scale, 36 * scale);
    } else if (!open) {
      // A padlock: closed is not told by the tone alone.
      r.rect(centre - 7, middle - 2, 14, 11, own, roundOf(3));
      r.rect(centre - 4.6, middle - 10, 9.2, 13, own, roundOf(4.6, 2.2));
    } else {
      r.text(name, centre, mark ? middle - 7 : middle, 15 * scale, own, BOLD);
      if (mark) {
        r.line(centre - 7, middle + 9, centre - 2, middle + 14, 3, GREEN);
        r.line(centre - 2, middle + 14, centre + 8, middle + 4, 3, GREEN);
      }
    }
    if (mark === 2) drawStar(r, x + width - 9, y + 9);
  });
  const y = drawButton(r, close, 'ready', pressed === stones.length, focus === stones.length);
  r.text(texts.close, close.x + close.width / 2, y, Math.max(16, lineSize), ink, BOLD);
}

/** Done without a hint. */
function drawStar(r: Renderer, x: number, y: number): void {
  star(x, y, 9);
  r.circle(x, y, 9.5, IVORY.day.text);
  star(x, y, 7.5);
  for (const points of STAR) r.poly(points, STAR_COLOR);
}
const STAR_COLOR: Color = [1, 0.84, 0.36, 1];
/** Five points as convex parts: each branch, with the middle. */
const STAR = Array.from({ length: 5 }, () => new Array<number>(8).fill(0));
function star(x: number, y: number, radius: number): void {
  for (let i = 0; i < 5; i++) {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    const side = Math.PI / 5;
    const at = [radius, angle, radius * 0.42, angle + side, 0, 0, radius * 0.42, angle - side];
    for (let k = 0; k < 4; k++) {
      STAR[i][2 * k] = x + at[2 * k] * Math.cos(at[2 * k + 1]);
      STAR[i][2 * k + 1] = y + at[2 * k] * Math.sin(at[2 * k + 1]);
    }
  }
}

export interface BrushState { readonly chosen: number; readonly excludes: boolean; readonly focus: number; readonly pressed: number }

/**
 * Two brushes have their words. With more of them, the last one is a cross: a touch then rules the value out instead of writing it.
 */
export function drawBrushes(r: Renderer, boxes: readonly Rect[], letter: number, words: readonly string[] | null, valueAt: (index: number) => number, state: BrushState, sign: (value: number, x: number, y: number, size: number) => void): void {
  boxes.forEach((box, i) => {
    const cross = !words && i === boxes.length - 1;
    const look = i === state.chosen || (cross && state.excludes) ? 'strong' : 'ready';
    const y = drawButton(r, box, look, state.pressed === i, state.focus === i, 14);
    const { ink } = faceOf(r.theme, look);
    if (!words) {
      const x = box.x + box.width / 2;
      if (cross) {
        r.line(x - 7, y - 7, x + 7, y + 7, 3, ink);
        r.line(x + 7, y - 7, x - 7, y + 7, 3, ink);
      } else sign(i, x, y, letter ? 1.9 * letter : 34);
      return;
    }
    const value = valueAt(i);
    const size = letter || (box.width < 120 ? 13 : 16);
    const [mark, gap] = letter ? [1.5 * size, 1.7 * size] : [2 * size, 2.5 * size];
    const wide = r.measureText(words[value], size, BOLD);
    const left = box.x + (box.width - wide - gap) / 2;
    sign(value, left + mark / 2, y, mark);
    r.text(words[value], left + gap + wide / 2, y, size, ink, BOLD);
  });
}
