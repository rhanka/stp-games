// The boxes that the games draw themselves: their record, their files, and what they look like without a browser.
import { gzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import type { BoxKit } from '../../core/box';
import type { GameModule } from '../../core/contract';
import { lathe, type Mesh, plate, type Point2 } from '../../gl3d/shapes';
import { DRAWINGS } from '../../pwa/packs';
import { darkTestTheme } from '../../core/testing';
import { meshOf, FLOATS, type SolidShape } from '../catalogue/solid';
import { byShelf } from './catalogue';
import { modules } from './modules';
import { drawSolid } from './softBox';
import { recordSolid } from './solids';

const game = modules.serpent;
const withBox = (box: (kit: BoxKit) => void): GameModule => ({ ...game, cover: { ...game.cover, box } });
const record = (box: (kit: BoxKit) => void) => recordSolid(withBox(box), darkTestTheme);

it('records what a game puts in its box, each shape and each print once', () => {
  const solid = record((kit) => {
    kit.room({ ground: '#406080' });
    const print = (r: Parameters<BoxKit['view']>[0]) => r.circle(50, 50, 20, [1, 0, 0, 1]);
    for (const x of [-0.5, 0.5]) kit.block([x, 0.25, 0], [0.5, 0.5, 0.5], { color: '#c08040', print, on: 'front' });
    kit.group({ at: [0, 1, 0], turn: [0, 90, 0], scale: 2 }, () => kit.ball([0.5, 0, 0], 0.5, { color: '#ffffff', metal: true }));
  });
  expect(solid.room).toEqual([0x406080, 0x2f475f, 0, 0.2, 2.2, 5.3, 0, 0.7, 0]);
  expect(solid.shapes).toEqual([['b', 0.5, 0.5, 0.5, 0.05], ['s']]);
  expect(solid.prints).toHaveLength(1);
  expect(solid.parts).toEqual([
    [0, 0xc08040, 0.4, 0, -1, -0.5, 0.25, 0],
    [0, 0xc08040, 0.4, 0, -1, 0.5, 0.25, 0],
    [1, 0xffffff, -1.4, 0, 0, 0, 1, -1, 0, 0, 1, 0, 1, 0, -1, 0, 0],
  ]);
  expect(() => record((kit) => kit.ball([0, 0, 0], 1, 'red'))).toThrow('#rrggbb');
  expect(() => record((kit) => kit.ball([NaN, 0, 0], 1, '#ffffff'))).toThrow('not a number');
});

it('says which things only the box has, for the figure that is without them', () => {
  const solid = record((kit) => {
    kit.ball([0, 0, 0], 1, '#ffffff');
    kit.behind(() => [1, 2].forEach((x) => kit.ball([x, 0, 0], 1, '#ffffff')));
    kit.ball([3, 0, 0], 1, '#ffffff');
  });
  expect(solid.parts).toHaveLength(4);
  expect(solid.behind).toEqual([1, 2]);
  expect(record((kit) => kit.ball([0, 0, 0], 1, '#ffffff'))).not.toHaveProperty('behind');
});

it('gives the same box each time, and a board on a table to a game that draws none', () => {
  const plain = recordSolid(game, darkTestTheme);
  expect(recordSolid(game, darkTestTheme)).toEqual(plain);
  expect(plain.prints).toHaveLength(1);
  expect(plain.prints[0].marks.length).toBeGreaterThan(5);
});

const SHAPES: [string, SolidShape, number][] = [
  ['a block', ['b', 1, 2, 3, 0.1], 6],
  ['a ball', ['s'], Math.PI / 6],
  ['a turned shape', ['l', [0, 0, 0.5, 0, 0.5, 1, 0, 1]], Math.PI / 4],
  ['a cut shape', ['p', [0, 0, 1, 0, 1, 1, 0, 1], 0.5, 0], 0.5],
];
it.each(SHAPES)('closes %s, with its faces turned outwards', (_, shape, volume) => {
  const { vertices, indices } = meshOf(shape);
  let sum = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => vertices.subarray(indices[i + k] * FLOATS, indices[i + k] * FLOATS + 3));
    sum += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  expect(sum / volume).toBeGreaterThan(0.93);
  expect(sum / volume).toBeLessThan(1.001);
});

it.each<[string, SolidShape, Mesh]>([
  ['a turned shape', ['l', [0, 0, 0.5, 0, 0.6, 0.4, 0.2, 1, 0, 1]], lathe([[0, 0], [0.5, 0], [0.6, 0.4], [0.2, 1], [0, 1]], 36)],
  ['a ring', ['l', [1, 0, 1.2, 0, 1.2, 0.2, 1, 0.2, 1, 0]], lathe([[1, 0], [1.2, 0], [1.2, 0.2], [1, 0.2], [1, 0]], 36)],
  ['a cut shape given clockwise', ['p', [0, 0, 0, 2, 1, 2, 1, 1, 2, 1, 2, 0], 0.4, 0.05], plate([[0, 0], [0, 2], [1, 2], [1, 1], [2, 1], [2, 0]] satisfies Point2[], 0.4, 0.05)],
])('gives %s the mesh that a game has, at its true size, with the place of a print', (_, shape, { vertices, indices, size, centre }) => {
  const mesh = meshOf(shape);
  expect(mesh.indices).toEqual(indices);
  expect(mesh.vertices.length / FLOATS).toBe(vertices.length / 6);
  for (let i = 0; i < vertices.length / 6; i++) {
    const [at, normal] = [vertices.subarray(6 * i, 6 * i + 3), vertices.subarray(6 * i + 3, 6 * i + 6)];
    const turned = [...normal].map((value, k) => value / size[k]);
    const expected = [...[...at].map((value, k) => value * size[k] + centre[k]), ...turned.map((value) => value / Math.hypot(...turned)), ...[...at].map((value) => value + 0.5)];
    // As close as the numbers of a mesh can be, less than a thousandth of a pixel on a box.
    expected.forEach((value, k) => expect(Math.abs(mesh.vertices[i * FLOATS + k] - value)).toBeLessThan(1e-6));
  }
});

it('lights a box from the left, and lays its shadow on the ground at the right', () => {
  const { width, data } = drawSolid(record((kit) => {
    kit.room({ ground: '#808080', far: '#808080' });
    kit.block([0, 0.6, 0], [1, 1.2, 1], '#808080');
  }), 60, [], 1);
  const light = (x: number, y: number) => data[(y * width + x) * 3];
  expect(light(8, 52)).toBeGreaterThan(light(48, 46) + 15); // the ground, in the sun then in the shadow
  expect(light(30, 24)).toBeGreaterThan(light(30, 38)); // the top, then the front
});

it('keeps the boxes shelf by shelf, and only those with words for each language', () => {
  const card = (id: string, ...categories: string[]) => ({ meta: { id, categories } }) as never;
  const cards = [card('a', 'cartes'), card('b', 'cartes'), card('c'), card('painted', 'cartes')];
  const files = byShelf({ fr: { cards, solids: { a: 1, b: 'fr', c: 2 } as never }, en: { cards, solids: { a: 1, b: 'en', c: 2 } as never } });
  expect(files).toEqual({ cartes: { a: 1 }, 'cartes-fr': { b: 'fr' }, 'cartes-en': { b: 'en' }, others: { c: 2 } });
});

it('goes on in a second file when a shelf is long, and refuses a box that is too heavy', () => {
  const noise = (seed: number, length: number) => Array.from({ length }, (_, i) => Math.sin(seed * 1000 + i).toString(36).slice(-6)).join('');
  const ids = Array.from({ length: 40 }, (_, i) => `g${i}`);
  const cards = ids.map((id) => ({ meta: { id, categories: ['cartes'] } })) as never;
  const made = (length: number) => ({ cards, solids: Object.fromEntries(ids.map((id, i) => [id, noise(i + 1, length)])) as never });
  const files = byShelf({ fr: made(160), en: made(160) });
  expect(Object.keys(files).slice(0, 2)).toEqual(['cartes', 'cartes-2']);
  expect(Object.values(files).flatMap(Object.keys).sort()).toEqual([...ids].sort());
  for (const file of Object.values(files)) expect(gzipSync(JSON.stringify(file)).length).toBeLessThan(DRAWINGS.shelf);
  expect(() => byShelf({ fr: made(400), en: made(400) })).toThrow(/^The box of g0 takes \d+ bytes, over the limit of 1000/);
});
