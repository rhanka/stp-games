import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { DENSITIES, plan, safeSide, sourcesOf } from './android-store.mjs';

const game = {
  id: 'flipper',
  package: 'ca.senttech.games.flipper',
  titles: { fr: 'Flipper des histoires', en: 'Storybook Pinball' },
  start: 'https://games.sent-tech.ca/?app=flipper#/jeu/flipper',
  colours: { background: '#25475c', foreground: '#f4e8cc' },
  age: '13+',
};

it('keeps the box inside the safe circle of the adaptive icon', () => {
  // The safe circle is 66dp on the 108dp layer; the largest square inside it has a side of 66/√2 dp.
  expect(safeSide(108)).toBe(Math.floor(66 / Math.SQRT2));
  expect(safeSide(432)).toBe(Math.floor(264 / Math.SQRT2));
  for (const [, layer] of DENSITIES) expect(safeSide(layer)).toBeLessThanOrEqual((layer * 66) / 108);
});

let pictures: string;
beforeEach(() => {
  pictures = mkdtempSync(join(tmpdir(), 'stp-games-store-'));
});
afterEach(() => rmSync(pictures, { recursive: true, force: true }));

it('finds the painted box and the painted game pictures of a game', () => {
  writeFileSync(join(pictures, 'box-flipper.webp'), 'box');
  writeFileSync(join(pictures, 'part-flipper-b.webp'), 'b');
  writeFileSync(join(pictures, 'part-flipper-a.webp'), 'a');
  writeFileSync(join(pictures, 'part-other-a.webp'), 'other');
  const sources = sourcesOf('flipper', pictures);
  expect(sources.box).toBe(join(pictures, 'box-flipper.webp'));
  expect(sources.parts).toEqual([join(pictures, 'part-flipper-a.webp'), join(pictures, 'part-flipper-b.webp')]);
});

it('leaves the box to the drawing of the game when nobody has painted it', () => {
  const sources = sourcesOf('la-barque-coincee', pictures);
  expect(sources.box).toBeNull();
  expect(sources.parts).toEqual([]);
});

it('plans the icon, the five foregrounds, the feature and two phone pictures', () => {
  const sources = { box: '/box.webp', parts: ['/a.webp', '/b.webp', '/c.webp'] };
  const outputs = plan(game, sources);
  const icon = outputs.find(({ file }) => file.endsWith('icon-512.png'));
  expect(icon).toMatchObject({ width: 512, height: 512, background: '#25475c' });
  expect(icon.pieces).toEqual([{ source: 'box', index: 0, x: 0, y: 0, width: 512, height: 512, crop: 'cover' }]);
  const foregrounds = outputs.filter(({ file }) => file.includes('ic_launcher_foreground.png'));
  expect(foregrounds.map(({ file }) => file)).toEqual(DENSITIES.map(([density]) => join('android/app/generated', 'flipper', 'res', `drawable-${density}`, 'ic_launcher_foreground.png')));
  for (const [index, [density, layer]] of DENSITIES.entries()) {
    const side = safeSide(layer);
    expect(foregrounds[index]).toMatchObject({ width: layer, height: layer, background: null });
    expect(foregrounds[index].pieces[0]).toMatchObject({ source: 'box', width: side, height: side, crop: 'contain' });
    expect(foregrounds[index].pieces[0].x).toBe(Math.round((layer - side) / 2));
    expect(density).toBeTruthy();
  }
  const feature = outputs.find(({ file }) => file.endsWith('feature-1024x500.png'));
  expect(feature).toMatchObject({ width: 1024, height: 500, background: '#25475c' });
  expect(feature.pieces.map(({ source, index }) => [source, index])).toEqual([['box', 0], ['part', 0], ['part', 1]]);
  const phones = outputs.filter(({ file }) => file.includes('phone-'));
  expect(phones.map(({ file }) => file)).toEqual([join('android/store', 'flipper', 'phone-1.png'), join('android/store', 'flipper', 'phone-2.png')]);
  for (const phone of phones) expect(phone).toMatchObject({ width: 1080, height: 1920, background: '#25475c' });
  expect(phones[0].pieces.map(({ source, index }) => [source, index])).toEqual([['box', 0], ['part', 0]]);
  expect(phones[1].pieces.map(({ source, index }) => [source, index])).toEqual([['box', 0], ['part', 1]]);
});

it('plans a game without painted game pictures from its box alone', () => {
  const outputs = plan({ ...game, id: 'la-barque-coincee' }, { box: null, parts: [] });
  const feature = outputs.find(({ file }) => file.endsWith('feature-1024x500.png'));
  expect(feature.pieces).toEqual([{ source: 'box', index: 0, x: 40, y: 40, width: 944, height: 420, crop: 'contain' }]);
  const phones = outputs.filter(({ file }) => file.includes('phone-'));
  expect(phones).toHaveLength(2);
  expect(phones[0].pieces[0]).toMatchObject({ source: 'box', crop: 'contain' });
  expect(phones[1].pieces[0]).toMatchObject({ source: 'box', crop: 'cover', x: 0, y: 0, width: 1080, height: 1920 });
  // The foregrounds are still planned: the box the game draws itself fills them.
  expect(outputs.filter(({ file }) => file.includes('ic_launcher_foreground.png'))).toHaveLength(DENSITIES.length);
});

it('writes nothing outside android/store and the generated resources', () => {
  for (const output of plan(game, { box: '/box.webp', parts: ['/a.webp'] })) {
    expect(output.file.startsWith('android/store/') || output.file.startsWith('android/app/generated/')).toBe(true);
  }
});
