import { expect, it } from 'vitest';
import { createRecordingRenderer, darkTestTheme, testTheme } from '../core/testing';
import sheet from '../shell/theme/games.css?raw';
import { contrast, hex } from './color';
import { BRASS, EDGE, IVORY, drawButton, drawUndo, inkOf } from './ivory';
import type { Color, PieceColors } from './types';

// Without the values of an age, which come through the theme.
const house = sheet.replace(/\n:root\[data-age[^{]*\{[^}]*\}/g, '');
const written = (color: Color) => `#${color.slice(0, 3).map((part) => Math.round(part * 255).toString(16).padStart(2, '0')).join('')}`;
/** The pieces of 11 to 14 years, from the sheet. */
const teens = (selector: string): PieceColors => {
  const blocks = [...sheet.matchAll(/^([^\n{}]*data-age[^\n{}]*) \{\n([^}]*)\}/gm)].filter(([, name]) => selector.startsWith(name)).map(([, , block]) => block);
  const read = (name: string) => hex(parseInt(blocks.flatMap((block) => new RegExp(`--st-semantic-game-${name}: #([0-9a-f]{6});`).exec(block)?.[1] ?? []).at(-1)!, 16));
  const [ivory, brass] = ['ivory', 'brass'].map((piece) => Object.fromEntries(['light', 'dark', 'edge', 'text', ...(piece === 'ivory' ? ['ring'] : [])].map((name) => [name, read(`${piece}-${name}`)])));
  const [line, halo] = [...house.matchAll(/--st-semantic-game-focus-(?:line|halo): #([0-9a-f]{6});/g)].map(([, value]) => hex(parseInt(value, 16)));
  return { ivory: { ...ivory, glint: read('ivory-glint') }, brass: { ...brass, shine: [0, 0, 0, 0] }, focus: { line, halo }, radius: 6 } as unknown as PieceColors;
};
const TEENS = ':root[data-age="11-14"]';
const LIGHTS = [
  ['day', testTheme], ['evening', darkTestTheme],
  ['day from 11 to 14 years', { ...testTheme, pageButtons: teens(TEENS) }], ['evening from 11 to 14 years', { ...darkTestTheme, pageButtons: teens(`${TEENS}[data-color-mode="dark"]`) }],
] as const;
const BOX = { x: 10, y: 20, width: 116, height: 48 };

it('has the ivory and the brass of the theme of the page', () => {
  const values = (name: string) => [...house.matchAll(new RegExp(`--st-semantic-game-${name}: (#[0-9a-f]{6});`, 'g'))].map((match) => match[1]);
  for (const [piece, faces] of [['ivory', IVORY], ['brass', BRASS]] as const) {
    for (const [name, color] of Object.entries(faces.day)) {
      const evening = faces.evening[name as keyof typeof faces.evening];
      expect([written(color), written(evening)], `${piece} ${name}`).toEqual([values(`${piece}-${name}`)[0], values(`${piece}-${name}`).at(-1)]);
    }
  }
});

it.each(LIGHTS)('writes what can be read on each button, by %s', (_, theme) => {
  for (const [look, least] of [['ready', 7], ['strong', 7], ['flat', 4.5]] as const) {
    const r = Object.assign(createRecordingRenderer({ width: 200, height: 100 }), { theme });
    drawButton(r, BOX, look);
    const [face] = r.calls.flatMap((call) => (call.method === 'rect' && call.args[4][3] === 1 && !call.args[5]?.stroke ? [call.args[4]] : [])).slice(-1);
    expect(contrast(inkOf(theme, look), face), look).toBeGreaterThanOrEqual(least);
  }
});

it('shows the keyboard with the line and the halo of the page, and has its corners, for an age', () => {
  const [, , [, theme]] = LIGHTS;
  const r = Object.assign(createRecordingRenderer({ width: 200, height: 100 }), { theme });
  drawButton(r, BOX, 'ready', false, true);
  const { focus, radius } = theme.pageButtons;
  const rects = r.calls.flatMap((call) => (call.method === 'rect' ? [call.args] : []));
  expect(rects.slice(-2).map(([, , , , color]) => color)).toEqual([focus.halo, focus.line]);
  expect(Math.max(...rects.slice(0, -2).map((args) => args[5]?.radius ?? 0))).toBe(radius);
  expect(rects.flat()).not.toContain(IVORY.day.light);
});

it('stands on its edge, goes down by it, and never leaves its box', () => {
  const r = createRecordingRenderer({ width: 200, height: 100 });
  const middle = BOX.y + (BOX.height - EDGE) / 2;
  expect(drawButton(r, BOX, 'ready')).toBe(middle);
  expect(drawButton(r, BOX, 'ready', true)).toBe(middle + EDGE);
  expect(drawButton(r, BOX, 'flat', true)).toBe(middle + EDGE);
  drawUndo(r, BOX, 'strong');
  for (const call of r.calls) {
    if (call.method !== 'rect') continue;
    const [x, y, width, height] = call.args;
    expect(x >= BOX.x && y >= BOX.y && x + width <= BOX.x + BOX.width && y + height <= BOX.y + BOX.height).toBe(true);
  }
});
