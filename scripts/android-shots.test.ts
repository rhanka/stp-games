import { expect, it } from 'vitest';
import { LANGUAGES, PHONE, SHOTS, pixelSize, plan, pngSize } from './android-shots.mjs';
import { READY } from '../src/games/flipper/tables/ready';

const games = [{ id: 'flipper' }, { id: 'degringolade' }, { id: 'la-barque-coincee' }];

it('plans six pictures per game, in both languages, on a portrait phone of 1080 x 1920', () => {
  expect(pixelSize(PHONE)).toEqual({ width: 1080, height: 1920 });
  const shots = plan(games) as { id: string; language: string; file: string }[];
  expect(shots).toHaveLength(games.length * LANGUAGES.length * SHOTS);
  expect(shots.filter((shot) => shot.id === 'flipper' && shot.language === 'fr').map((shot) => shot.file)).toEqual(
    [1, 2, 3, 4, 5, 6].map((n) => `android/store/flipper/phone-${n}-fr.png`),
  );
  expect(shots.filter((shot) => shot.id === 'flipper' && shot.language === 'en').map((shot) => shot.file)).toEqual(
    [1, 2, 3, 4, 5, 6].map((n) => `android/store/flipper/phone-${n}-en.png`),
  );
  expect(new Set(shots.map((shot) => shot.file)).size).toBe(shots.length); // no two pictures share a file
});

it('uses different tables, circuits and harbours, including a hard board in both views and a win', () => {
  const shots = plan(games).filter((shot) => shot.language === 'fr');
  expect(new Set(shots.filter(({ id }) => id === 'flipper').map(({ options }) => options.table)).size).toBe(5);
  expect(READY).toHaveLength(10);
  expect(shots.filter(({ id }) => id === 'flipper').every(({ options }) => READY.some(({ value }) => value === options.table))).toBe(true);
  const karts = shots.filter(({ id }) => id === 'degringolade');
  expect(new Set(karts.map(({ options }) => options.circuit)).size).toBe(4);
  expect(new Set(karts.map(({ options }) => options.bolide))).toEqual(new Set(['frelon', 'bulldog', 'lame', 'comete']));
  const harbour = shots.filter(({ id }) => id === 'la-barque-coincee');
  expect(harbour.filter(({ level }) => level === 49).map(({ options }) => options.vue)).toEqual(['3d', '2d']);
  expect(harbour.filter(({ win }) => win)).toHaveLength(1);
  expect(new Set(harbour.map(({ options }) => options.decor))).toEqual(new Set(['plaisance']));
});

it('reads the size of a PNG header and refuses what is not a PNG', () => {
  const header = Buffer.alloc(24);
  header.writeUInt32BE(0x89504e47, 0);
  header.writeUInt32BE(1080, 16);
  header.writeUInt32BE(1920, 20);
  expect(pngSize(header)).toEqual({ width: 1080, height: 1920 });
  expect(() => pngSize(Buffer.from('not a png'))).toThrow('not a PNG');
  expect(() => pngSize(Buffer.alloc(10))).toThrow('not a PNG');
});
