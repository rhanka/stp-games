import { tokensOf } from '../../core/canvasWords';
/** Draws what a lesson adds to the board: its sentence, its lights, its arrow and its two buttons. */
import { tied } from '../../core/words';
import { withAlpha } from '../../gl/color';
import { drawButton, inkOf } from '../../gl/ivory';
import type { Color, Renderer } from '../../gl/types';
import { drawPlate, woodsOf } from '../../gl/wood';
import { LESSON_BUTTONS, LESSON_PLATE, SQUARE } from './layout';

/** A square that a lesson speaks about: a wide frame of brass, where the squares to touch are blue. */
export function drawLight(r: Renderer, x: number, y: number): void {
  const { brass, markRim } = woodsOf(r.theme);
  r.rect(x + 1, y + 1, SQUARE - 2, SQUARE - 2, withAlpha(brass, 0.4), { radius: 5 });
  r.rect(x + 1, y + 1, SQUARE - 2, SQUARE - 2, markRim, { radius: 5, stroke: 5 });
  r.rect(x + 2, y + 2, SQUARE - 4, SQUARE - 4, brass, { radius: 4, stroke: 3 });
}

/** From the middle of a square to the middle of another one. */
export function drawArrow(r: Renderer, x1: number, y1: number, x2: number, y2: number): void {
  const { brass, markRim } = woodsOf(r.theme);
  const long = Math.hypot(x2 - x1, y2 - y1) || 1;
  const [dx, dy] = [(x2 - x1) / long, (y2 - y1) / long];
  const shaft = (width: number, color: Color) => r.line(x1, y1, x2 - dx * 12, y2 - dy * 12, width, color);
  const head = (size: number, tip: number, color: Color) => {
    const [bx, by] = [x2 - dx * size, y2 - dy * size];
    r.poly([x2 + dx * tip, y2 + dy * tip, bx - dy * size * 0.62, by + dx * size * 0.62, bx + dy * size * 0.62, by - dx * size * 0.62], color);
  };
  shaft(8, markRim);
  head(17, 4, markRim);
  shaft(4.5, brass);
  head(14, 0, brass);
}

const SENTENCE = 12.5;
/** The last sentence, cut in two lines where the first one is full. */
let cut: { text: string; font: string; lines: readonly string[] } | null = null;
function linesOf(r: Renderer, sentence: string): readonly string[] {
  if (cut?.text === sentence && cut.font === r.theme.fontFamily) return cut.lines;
  const text = tied(sentence);
  const fits = (part: string) => r.measureText(part, SENTENCE) <= LESSON_PLATE.width - 16;
  const lines = [text];
  if (!fits(text)) {
    let start = text.length;
    for (const [word, join] of tokensOf(text).reverse()) {
      start -= word.length;
      const end = start - join.length;
      if (end <= 0) break;
      const first = text.slice(0, end);
      if (fits(first)) {
        lines.splice(0, 1, first, text.slice(start));
        break;
      }
      start = end;
    }
  }
  cut = { text: sentence, font: r.theme.fontFamily, lines };
  return lines;
}

export interface Shown {
  readonly text: string;
  /** Said instead, until the next touch. */
  readonly aside: string;
  readonly buttons: readonly ({ readonly label: string; readonly strong: boolean } | null)[];
}

export function drawLesson(r: Renderer, { text, aside, buttons }: Shown, focused: number): void {
  const { x, y, width, height } = LESSON_PLATE;
  drawPlate(r, x, y, width, height, 9);
  const lines = linesOf(r, aside || text);
  const ink = woodsOf(r.theme).ivory.mark;
  lines.forEach((line, i) => r.text(line, x + width / 2, y + height / 2 - 1 + (i - (lines.length - 1) / 2) * 15.5, SENTENCE, ink));
  buttons.forEach((button, i) => {
    if (!button) return;
    const look = button.strong ? 'strong' : 'ready';
    const middle = drawButton(r, LESSON_BUTTONS[i], look, false, focused === i);
    r.text(button.label, LESSON_BUTTONS[i].x + LESSON_BUTTONS[i].width / 2, middle, 14, inkOf(r.theme, look), { weight: 'bold' });
  });
}
