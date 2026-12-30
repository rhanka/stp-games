import { expect, it } from 'vitest';
import { LANGUAGES, PHONE, SHOTS, pixelSize, plan, pngSize } from './android-shots.mjs';

const games = [{ id: 'flipper' }, { id: 'la-barque-coincee' }];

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

it('reads the size of a PNG header and refuses what is not a PNG', () => {
  const header = Buffer.alloc(24);
  header.writeUInt32BE(0x89504e47, 0);
  header.writeUInt32BE(1080, 16);
  header.writeUInt32BE(1920, 20);
  expect(pngSize(header)).toEqual({ width: 1080, height: 1920 });
  expect(() => pngSize(Buffer.from('not a png'))).toThrow('not a PNG');
  expect(() => pngSize(Buffer.alloc(10))).toThrow('not a PNG');
});
