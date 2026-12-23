import { expect, it } from 'vitest';
import { createRecordingRenderer, darkTestTheme, testTheme } from '../core/testing';
import sheet from '../shell/theme/games.css?raw';
import { contrast } from './color';
import { BRASS, EDGE, IVORY, drawButton, drawUndo, inkOf } from './ivory';
import type { Color } from './types';

const written = (color: Color) => `#${color.slice(0, 3).map((part) => Math.round(part * 255).toString(16).padStart(2, '0')).join('')}`;
const LIGHTS = [['day', testTheme], ['evening', darkTestTheme]] as const;
const BOX = { x: 10, y: 20, width: 116, height: 48 };

it('has the ivory and the brass of the theme of the page', () => {
  const values = (name: string) => [...sheet.matchAll(new RegExp(`--st-semantic-game-${name}: (#[0-9a-f]{6});`, 'g'))].map((match) => match[1]);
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
