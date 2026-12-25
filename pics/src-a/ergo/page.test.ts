import { expect, it } from 'vitest';
import { boardShrink, fitted, inspectPage, type PageContent } from './page';

const box = (left: number, top: number, width: number, height: number) => ({ left, top, right: left + width, bottom: top + height });
const page = (change: Partial<PageContent>): PageContent => ({ texts: [], targets: [], status: null, end: null, ...change });
const text = (value: string, place = box(10, 10, 100, 24), size = 16, visible = place) => ({ value, size, box: place, visible });
const kinds = (content: Partial<PageContent>) => inspectPage(page(content)).map(({ kind }) => kind);

it('reports a text under 12 px, and accepts 12 px', () => {
  expect(kinds({ texts: [text('Petit', undefined, 11.9)] })).toEqual(['small']);
  expect(kinds({ texts: [text('Lisible', undefined, 12)] })).toEqual([]);
});

it('reports a control under 44 px on its shorter side', () => {
  expect(kinds({ targets: [{ name: 'Pause', box: box(0, 0, 90, 40) }, { name: 'Jouer', box: box(0, 60, 90, 44) }] })).toEqual(['target']);
});

it('reports a text cut by its container, across or down', () => {
  expect(kinds({ texts: [text('Un titre trop long', box(10, 10, 300, 24), 16, box(10, 10, 120, 24))] })).toEqual(['cut']);
  expect(kinds({ texts: [text('Quatre lignes', box(10, 10, 300, 84), 16, box(10, 10, 300, 62))] })).toEqual(['cut']);
});

it('reports two texts that overlap, not two that touch', () => {
  expect(kinds({ texts: [text('Score'), text('Pause', box(60, 12, 100, 24))] })).toEqual(['covered']);
  expect(kinds({ texts: [text('Score'), text('Pause', box(110, 10, 100, 24))] })).toEqual([]);
});

it('reports an end panel that repeats the status', () => {
  const status = 'Les Ronds ont aligné quatre jetons.';
  expect(kinds({ status, end: 'Les Ronds ont aligné quatre jetons. Score : 3.' })).toEqual(['duplicate']);
  expect(kinds({ status, end: 'Bravo aux Ronds.' })).toEqual([]);
});

// The end panel of Petit Saut, filmed in the CI run 51189046492, leaves 262 px of height to a board that had 493.6.
it('reports a board that loses half of its surface at the end', () => {
  const view = { width: 360, height: 540 };
  const before = fitted({ width: 336, height: 493.6 }, view);
  expect(boardShrink(before, fitted({ width: 336, height: 262 }, view))).toMatchObject({ kind: 'shrink', detail: expect.stringContaining('28 %') });
  expect(boardShrink({ width: 100, height: 100 }, { width: 100, height: 50 })?.kind).toBe('shrink');
  expect(boardShrink({ width: 336, height: 344 }, { width: 302, height: 309 })).toBeNull();
});
