import { expect, it } from 'vitest';
import { createRecordingRenderer, darkTestTheme, testTheme } from '../../core/testing';
import { contrast } from '../../gl/color';
import type { Color } from '../../gl/types';
import css from '../../shell/theme/games.css?raw';
import { drawBar, drawPiece, piecesOf } from './pieces';

const LIGHTS = [['day', testTheme], ['evening', darkTestTheme]] as const;
const hex = (color: Color) => `#${color.slice(0, 3).map((channel) => Math.round(channel * 255).toString(16).padStart(2, '0')).join('')}`;
/** The value of the page: the first one is that of the day, the last one that of the evening. */
const value = (name: string, light: string) => {
  const found = [...css.replace(/\n:root\[data-age[^{]*\{[^}]*\}/g, '').matchAll(new RegExp(`--st-semantic-game-${name}: ([^;]*);`, 'g'))].map((match) => match[1]);
  return light === 'day' ? found[0] : found.at(-1);
};

it.each(LIGHTS)('has the ivory and the brass of the page, by %s', (light, theme) => {
  const { ivory, brass, ring, edge, brassEdge, text, soft, mark, rim, line, halo } = piecesOf(theme);
  const mine = { 'ivory-light': ivory.rest[0], 'ivory-dark': ivory.rest.at(-1)!, 'ivory-ring': ring, 'ivory-edge': edge, 'ivory-text': text, 'ivory-textSoft': soft,
    'brass-light': brass.rest[0], 'brass-dark': brass.rest.at(-1)!, 'brass-edge': brassEdge, 'brass-text': text, 'mark-fill': mark, 'mark-rim': rim, 'focus-line': line, 'focus-halo': halo };
  for (const [name, color] of Object.entries(mine)) expect(hex(color), name).toBe(value(name, light));
});

it.each(LIGHTS)('can be read at the worst end of each face, by %s', (_, theme) => {
  const { ivory, brass, plain, text, soft, pale, gold, groove, success, mark, rim } = piecesOf(theme);
  for (const face of [...ivory.rest, ...ivory.down, ...brass.rest, ...brass.down, plain]) expect(contrast(text, face)).toBeGreaterThanOrEqual(4.5);
  for (const face of [...ivory.rest, plain]) expect(contrast(soft, face)).toBeGreaterThanOrEqual(4.5);
  expect(Math.min(...ivory.down.map((face) => contrast(pale, face)))).toBeGreaterThanOrEqual(4.5);
  // Shapes: how far a mission is, and the arrow of the landing.
  expect(contrast(gold, groove)).toBeGreaterThanOrEqual(3);
  expect(contrast(success, plain)).toBeGreaterThanOrEqual(3);
  expect(contrast(mark, rim)).toBeGreaterThanOrEqual(3);
});

it('goes down by its edge when it is pressed, and has none when it cannot be used', () => {
  const box = { x: 10, y: 20, width: 100, height: 50 };
  const drawn = (kind: 'ivory' | 'brass' | 'flat', down = false) => {
    const r = createRecordingRenderer();
    const middle = drawPiece(r, box, kind, down, 5);
    const boxes = r.calls.flatMap(({ method, args }) => (method === 'rect' ? [args] : []));
    for (const [x, , width] of boxes) expect(x >= box.x && x + width <= box.x + box.width).toBe(true);
    return { middle, edged: boxes.some(([, , , , color]) => color === (kind === 'brass' ? piecesOf(r.theme).brassEdge : piecesOf(r.theme).edge)) };
  };
  expect(drawn('ivory')).toEqual({ middle: 42.5, edged: true });
  expect(drawn('ivory', true)).toEqual({ middle: 47.5, edged: false });
  expect(drawn('brass')).toEqual({ middle: 42.5, edged: true });
  expect(drawn('flat')).toEqual({ middle: 47.5, edged: false });
});

it('fills a bar up to its end and no further', () => {
  for (const share of [0, 0.01, 0.5, 1, 1.4]) {
    const r = createRecordingRenderer();
    drawBar(r, 0, 0, 100, share);
    const [groove, fill] = r.calls.flatMap(({ method, args }) => (method === 'rect' ? [args] : []));
    if (share === 0) expect(fill).toBeUndefined();
    else expect(fill[0] + fill[2]).toBeLessThanOrEqual(groove[2]);
  }
});
