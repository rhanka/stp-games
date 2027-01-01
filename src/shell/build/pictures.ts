// Runs when the site is built: records what each game draws for its picture, so that the catalogue does not need the game.
import type { GameModule } from '../../core/contract';
import { isWide } from '../../core/words';
import type { Color, Renderer, TextOptions, Theme } from '../../gl/types';
import { type Mark, type Picture, WEIGHTS } from '../catalogue/picture';
import { prepareCover } from '../catalogue/cover';

/**
 * Widths of characters in thousandths of the font size, those of a common sans-serif font. Only the browser knows the real ones:
 * a game that fits its text to a width can choose a slightly different size here. The text itself is drawn by the browser.
 */
const WIDTHS = [
  ['ijl’\'|', 222], ['ftI .,:;!/·[]', 278], ['r()-', 333], ['ckvxyzsJ', 500], ['FTZ', 611], ['ABEKPSVXY', 667], ['wCDHNRU', 722], ['GOQ', 778], ['mM', 833], ['W', 944],
] as const;
const OTHER = 556; // digits, and most lower case letters
const BOLD = 1.07;

export function estimateWidth(text: string, size: number, weight: TextOptions['weight'] = 'normal'): number {
  const plain = [...text.normalize('NFD').replace(/\p{M}/gu, '')];
  const sum = plain.reduce((total, character) => total + (isWide(character) ? 1000 : WIDTHS.find(([characters]) => characters.includes(character))?.[1] ?? OTHER), 0);
  return (sum / 1000) * size * (weight === 'normal' ? 1 : BOLD);
}

/** A hundredth of a logical unit is far below one pixel of a picture. */
const round = (value: number) => Math.round(value * 100) / 100;
const roundAngle = (value: number) => Math.round(value * 10_000) / 10_000;
const toHex = (color: Color) => color.map((channel) => Math.round(Math.min(Math.max(channel, 0), 1) * 255).toString(16).padStart(2, '0')).join('');

/** Leaves out the options at the end that have their default value. */
function trim(mark: (string | number | number[] | undefined)[], least: number): Mark {
  while (mark.length > least && !mark[mark.length - 1]) mark.pop();
  return mark.map((part) => part ?? 0) as unknown as Mark;
}

type Area = Picture['area'];

/** Circles in circles that give the light of a halo: a recorded picture knows no other shape, and is painted once. */
const RINGS = 26;

/** The calls of one frame that can be seen in `area`. The colours are numbered from 0, in the order of their first use. */
function record(draw: (r: Renderer) => void, theme: Theme, view: Picture['view'], area: Area) {
  const colors: string[] = [];
  let marks: Mark[] = [];
  let shown = 1;
  // One number for each call that has a colour: the two themes are compared call by call.
  const paint = ([r, g, b, a]: Color) => colors.push(toHex([r, g, b, a * shown])) - 1;
  const seen = (left: number, top: number, right: number, bottom: number) => {
    if (![left, top, right, bottom].every(Number.isFinite)) throw new Error('A picture has a position that is not a number');
    return right > area.x && left < area.x + area.size && bottom > area.y && top < area.y + area.size;
  };
  draw({
    theme, ...view, reducedMotion: false,
    opacity(value) {
      shown = value;
    },
    clear(color = theme.background) {
      if (shown < 1) throw new Error('A picture starts from a plain ground: clear with an opacity is for a drawing over a scene');
      marks = [['c', paint(color)]]; // everything drawn before is hidden
    },
    rect(x, y, width, height, color, { radius = 0, rotation = 0, stroke = 0 } = {}) {
      const reach = rotation === 0 ? 0 : (width + height) / 2;
      if (!seen(x - reach, y - reach, x + width + reach, y + height + reach)) return;
      marks.push(trim(['r', round(x), round(y), round(width), round(height), paint(color), round(radius), roundAngle(rotation), round(stroke)], 6));
    },
    circle(cx, cy, radius, color, { stroke = 0, halo } = {}) {
      if (halo) {
        const [red, green, blue, alpha] = color;
        for (let i = 0; i < RINGS; i++) this.circle(cx, cy, radius * (1 - i / RINGS), [red, green, blue, (alpha / RINGS) * (0.5 + (1.5 * i) / RINGS)]);
        return;
      }
      if (seen(cx - radius, cy - radius, cx + radius, cy + radius)) marks.push(trim(['o', round(cx), round(cy), round(radius), paint(color), round(stroke)], 5));
    },
    line(x1, y1, x2, y2, width, color) {
      if (!seen(Math.min(x1, x2) - width, Math.min(y1, y2) - width, Math.max(x1, x2) + width, Math.max(y1, y2) + width)) return;
      marks.push(['l', round(x1), round(y1), round(x2), round(y2), round(width), paint(color)]);
    },
    poly(points, color) {
      const xs = points.filter((_, i) => i % 2 === 0);
      const ys = points.filter((_, i) => i % 2 === 1);
      if (seen(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys))) marks.push(['p', points.map(round), paint(color)]);
    },
    text(value, x, y, size, color, { align = 'center', baseline = 'middle', weight = 'normal' } = {}) {
      // Its width is not known here, so only its height can put it outside.
      if (!seen(area.x, y - size, area.x + 1, y + size)) return;
      marks.push(trim([
        't', value, round(x), round(y), round(size), paint(color),
        align === 'center' ? 0 : align, baseline === 'middle' ? 0 : baseline, WEIGHTS.indexOf(weight),
      ], 6));
    },
    measureText: (value, size, options) => estimateWidth(value, size, options?.weight),
  });
  return { marks, colors };
}

/** Place of the colour in each kind of mark. */
const PAINT_AT = { c: 1, r: 5, o: 4, l: 6, p: 2, t: 5 } as const;

/** One drawing in one theme, all of it: the print of a thing on a box. */
export function recordDrawing(draw: (r: Renderer) => void, theme: Theme, view: Picture['view']): Picture {
  const area = { x: 0, y: 0, size: Math.max(view.width, view.height) };
  const { marks, colors } = record(draw, theme, view, area);
  const used = [...new Set(colors)];
  return { view, area, colors: used.map((color) => [color, color]), marks: marks.map((mark) => mark.with(PAINT_AT[mark[0]], used.indexOf(colors[mark[PAINT_AT[mark[0]] as 1] as number])) as Mark) };
}

/** Draws the picture of a game in both themes. The same game and the same theme give the same picture. */
export function recordPicture(module: GameModule, light: Theme, dark: Theme): Picture {
  const { game, area } = prepareCover(module);
  try {
    const view = { width: module.meta.view.width, height: module.meta.view.height };
    const shown = { x: round(area.x), y: round(area.y), size: round(area.size) };
    const [day, night] = [light, dark].map((theme) => record((r) => game.render(r), theme, view, area));
    const colors: Picture['colors'] = [];
    const numbers = new Map<string, number>();
    const number = (pair: [string, string]) => {
      const key = pair.join();
      if (!numbers.has(key)) numbers.set(key, colors.push(pair) - 1);
      return numbers.get(key)!;
    };
    const repaint = (marks: Mark[], pairOf: (index: number) => [string, string]) =>
      marks.map((mark) => mark.with(PAINT_AT[mark[0]], number(pairOf(mark[PAINT_AT[mark[0]] as 1] as number))) as Mark);

    if (JSON.stringify(day.marks) === JSON.stringify(night.marks)) {
      return { view, area: shown, colors, marks: repaint(day.marks, (index) => [day.colors[index], night.colors[index]]) };
    }
    return {
      view, area: shown, colors,
      marks: repaint(day.marks, (index) => [day.colors[index], day.colors[index]]),
      darkMarks: repaint(night.marks, (index) => [night.colors[index], night.colors[index]]),
    };
  } finally {
    game.dispose();
  }
}
