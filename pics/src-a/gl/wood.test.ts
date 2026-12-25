import { describe, expect, it } from 'vitest';
import type { Renderer, Theme } from './types';
import { contrast } from './color';
import { type Tone, drawDisc, drawFrame, drawHole, drawSquare, drawTable, drawTile, woodsOf } from './wood';
import { ALARM } from '../gl3d/places/table';
import css from '../shell/theme/games.css?raw';

const LIGHTS = [['by day', false], ['in the evening', true]] as const;
const woods = (dark: boolean) => woodsOf({ dark } as Theme);
/** A piece is seen when its face or its edge, which goes around it, stands out: WCAG 1.4.11. */
const seen = (tone: Tone, ground: Tone['face']) => Math.max(contrast(tone.face, ground), contrast(tone.edge, ground));

describe.each(LIGHTS)('the flat boards %s', (_name, dark) => {
  const { planks, ink, walnut, hole, felt, feltDark, maple, frame, pale, lacquer, ivory, ebony, red, yellow, brass, mark, markRim, alarm } = woods(dark);

  it('writes in a readable colour on the table, on the frames and on the pieces', () => {
    for (const plank of planks) expect(contrast(ink, plank)).toBeGreaterThanOrEqual(4.5);
    for (const tone of [frame, pale, lacquer, ivory, ebony, yellow]) expect(contrast(tone.mark, tone.face)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(red.mark, red.face)).toBeGreaterThanOrEqual(3); // a sign, not a text
  });

  it('shows each piece on each of its grounds', () => {
    // Draughts are on walnut, the discs of Reversi on both felts; the pieces of chess have an outline of their own (echecs/game.test.ts).
    for (const ground of [walnut, felt, feltDark]) for (const tone of [ivory, ebony]) expect(seen(tone, ground)).toBeGreaterThanOrEqual(3);
    for (const tone of [red, yellow]) expect(seen(tone, hole)).toBeGreaterThanOrEqual(3);
  });

  it('tells the two sides apart, and shows the marks inside their dark rim on any ground', () => {
    expect(contrast(ivory.face, ebony.face)).toBeGreaterThanOrEqual(7);
    for (const color of [mark, brass]) expect(contrast(color, markRim)).toBeGreaterThanOrEqual(4.5);
  });

  it('shows the alarm by its red on ivory, which stands out on walnut, or by the red itself on maple', () => {
    expect(contrast(alarm, ivory.face)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(ivory.face, walnut)).toBeGreaterThanOrEqual(3);
    expect(contrast(alarm, maple)).toBeGreaterThanOrEqual(3);
    expect(alarm).toEqual(ALARM);
  });

  it('gives the frames of the page the wood of the drawings', () => {
    const [day, evening] = css.split(':root[data-color-mode="dark"]');
    const block = dark ? evening! : day!;
    const value = (part: string) => block.match(new RegExp(`game-frame-${part}: #(\\w{6})`))![1]!.match(/../g)!.map((pair) => parseInt(pair, 16) / 255);
    const [light, face, edge] = ['light', 'face', 'edge'].map((part) => [...value(part), 1] as unknown as Tone['face']);
    expect(contrast(light!, face!)).toBeGreaterThan(1.5);
    expect(contrast(face!, edge!)).toBeGreaterThan(1.2);
    expect(contrast(face!, frame.face)).toBeLessThan(1.35);
  });
});

it('draws a board without a new list of options for each piece', () => {
  const options = new Set<unknown>();
  let count = 0;
  const keep = (...parts: unknown[]) => { count++; const last = parts.at(-1); if (last && typeof last === 'object' && !Array.isArray(last)) options.add(last); };
  const r = { theme: { dark: false }, width: 360, height: 480, clear: keep, rect: keep, circle: keep, line: keep, poly: keep, text: keep } as unknown as Renderer;
  const { frame, ivory } = woods(false);
  const frameOnce = () => {
    drawTable(r); drawFrame(r, 20, 20, 320, 320, frame);
    for (let i = 0; i < 64; i++) { drawSquare(r, i, i, 40, i % 2 > 0, i); drawHole(r, i, i, 18, frame); drawDisc(r, i, i, 16, ivory); drawTile(r, i, i, 40, 40, ivory); }
  };
  frameOnce();
  const [first, kept] = [count, options.size];
  frameOnce();
  expect(count).toBe(2 * first);
  expect(options.size).toBe(kept);
});
