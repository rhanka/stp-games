// The picture of a game, as the drawing calls that the game itself made when the site was built (src/shell/build/pictures.ts).
import type { Color, Renderer } from '../../gl/types';

/** Position of a colour in `Picture.colors`. */
type Paint = number;
/** One drawing call: its name, then its numbers. A trailing option that has its default value is left out. */
export type Mark =
  | ['c', Paint]
  | ['r', x: number, y: number, width: number, height: number, Paint, radius?: number, rotation?: number, stroke?: number]
  | ['o', cx: number, cy: number, radius: number, Paint, stroke?: number]
  | ['l', x1: number, y1: number, x2: number, y2: number, width: number, Paint]
  | ['p', points: number[], Paint]
  | ['t', value: string, x: number, y: number, size: number, Paint, align?: Align | 0, baseline?: Baseline | 0, weight?: 0 | 1 | 2 | 3];
type Align = 'left' | 'right';
type Baseline = 'top' | 'bottom';

/** The number of a weight in a mark. */
export const WEIGHTS = ['normal', 'bold', 'label', 'title'] as const;

export interface Picture {
  view: { width: number; height: number };
  /** Square of the view that is shown, in logical units. */
  area: { x: number; y: number; size: number };
  /** Red, green, blue and alpha as eight hexadecimal digits, for the light theme and for the dark one. */
  colors: [light: string, dark: string][];
  marks: Mark[];
  /** Only for a game that draws other shapes in the dark theme. */
  darkMarks?: Mark[];
}

const toColor = (hex: string): Color => {
  const channel = (at: number) => parseInt(hex.slice(at, at + 2), 16) / 255;
  return [channel(0), channel(2), channel(4), channel(6)];
};

export function drawPicture(r: Renderer, { colors, marks, darkMarks }: Picture, dark: boolean): void {
  const palette = colors.map((pair) => toColor(pair[dark ? 1 : 0]));
  for (const mark of (dark && darkMarks) || marks) {
    switch (mark[0]) {
      case 'c': r.clear(palette[mark[1]]); break;
      case 'r': r.rect(mark[1], mark[2], mark[3], mark[4], palette[mark[5]], { radius: mark[6], rotation: mark[7], stroke: mark[8] }); break;
      case 'o': r.circle(mark[1], mark[2], mark[3], palette[mark[4]], { stroke: mark[5] }); break;
      case 'l': r.line(mark[1], mark[2], mark[3], mark[4], mark[5], palette[mark[6]]); break;
      case 'p': r.poly(mark[1], palette[mark[2]]); break;
      case 't':
        r.text(mark[1], mark[2], mark[3], mark[4], palette[mark[5]], {
          align: mark[6] || 'center', baseline: mark[7] || 'middle', weight: WEIGHTS[mark[8] ?? 0],
        });
    }
  }
}
