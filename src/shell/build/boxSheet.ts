// For `npm run boxes`: the box of a game as pixels, with its prints as SVG, which the script turns into pixels.
import design from '@sentropic/design-system-themes/css/sent-tech.css?raw';
import type { Mark, Picture } from '../catalogue/picture';
import values from '../theme/games.css?raw';
import { modules } from './modules';
import { drawSolid, type Ink } from './softBox';
import { recordSolid } from './solids';
import { themeFromCss } from './theme';

function svgOf({ view, colors, marks }: Picture): string {
  const paint = (index: number, stroke = 0) => {
    const hex = colors[index][1];
    const [color, opacity] = [`#${hex.slice(0, 6)}`, parseInt(hex.slice(6), 16) / 255];
    return stroke > 0 ? `fill="none" stroke="${color}" stroke-opacity="${opacity}" stroke-width="${stroke}"` : `fill="${color}" fill-opacity="${opacity}"`;
  };
  const draw = (mark: Mark): string => {
    switch (mark[0]) {
      case 'c': return `<rect width="${view.width}" height="${view.height}" ${paint(mark[1])}/>`;
      case 'r': {
        const [, x, y, w, h, color, radius = 0, rotation = 0, stroke = 0] = mark;
        const turn = `rotate(${(rotation * 180) / Math.PI} ${x + w / 2} ${y + h / 2})`;
        return `<rect x="${x + stroke / 2}" y="${y + stroke / 2}" width="${w - stroke}" height="${h - stroke}" rx="${Math.min(radius, w / 2, h / 2)}" transform="${turn}" ${paint(color, stroke)}/>`;
      }
      case 'o': return `<circle cx="${mark[1]}" cy="${mark[2]}" r="${mark[3] - (mark[5] ?? 0) / 2}" ${paint(mark[4], mark[5])}/>`;
      case 'l': return `<line x1="${mark[1]}" y1="${mark[2]}" x2="${mark[3]}" y2="${mark[4]}" stroke-linecap="round" ${paint(mark[6], mark[5])}/>`;
      case 'p': return `<polygon points="${mark[1].join(' ')}" ${paint(mark[2])}/>`;
      default: {
        const [, text, x, y, size, color, align, baseline, weight] = mark;
        const low = y + size * (baseline === 'top' ? 0.8 : baseline === 'bottom' ? -0.2 : 0.36);
        const anchor = align === 'left' ? 'start' : align === 'right' ? 'end' : 'middle';
        const letters = String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;');
        return `<text x="${x}" y="${low}" font-family="Noto Sans, sans-serif" font-weight="${weight ? 700 : 400}" font-size="${size}" text-anchor="${anchor}" ${paint(color)}>${letters}</text>`;
      }
    }
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="${Math.round((512 * view.height) / view.width)}" viewBox="0 0 ${view.width} ${view.height}">${marks.map(draw).join('')}</svg>`;
}

export async function drawBox(id: string, width: number, pixels: (svg: string) => Promise<Ink>) {
  if (!modules[id]) throw new Error(`No game has this id: ${id}`);
  const solid = recordSolid(modules[id], themeFromCss(`${design}\n${values}`, true));
  return { ...drawSolid(solid, width, await Promise.all(solid.prints.map((print) => pixels(svgOf(print))))), solid };
}
