/** The triangles of the lively pace on the full screen of a slow phone, in thousands of places. In a file of its own: the files of a job run side by side. */
import { describe, expect, it } from 'vitest';
import type { Level } from '../../gl3d/quality';
import { chapterAt, isAbout } from './chapters';
import { ensureRows, type Meadow } from './rules';
import { LAMP } from './stage';
import { open, PHONES, stamp } from './testing';
import { WORLDS } from './worlds';

describe('the lively pace on the whole screen of a slow phone', () => {
  const LIMIT = 26_000;
  /** A place that is as full as this in one picture is looked at for twelve seconds, however many there are. */
  const NEARLY = 22_000;
  const EACH = WORLDS.map((data) => [data.id, data] as const);
  /** What moves comes in and goes out: after one picture of every place, where the hero stands still, the heaviest ones are looked at for twelve seconds, all their instants. */
  const sweep = (slant: number, data: (typeof WORLDS)[number], { seeds, watched, veiled = false, level = 'low' }: { seeds: number; watched: number; veiled?: boolean; level?: Level }) => {
    const places: { triangles: number; name: string; watch: () => number[] }[] = [];
    for (let seed = 1; seed <= seeds; seed++) {
      const { world, view, stage, count } = open(slant, data, seed, 5);
      ensureRows(world, 240);
      const look = (row: number) => {
        world.hog.row = row;
        world.hog.x = world.rows[row].kind === 'meadow' ? (world.rows[row] as Meadow).trail : 4;
        world.time = row * 1.7;
        for (let i = 0; i < 40; i++) {
          if (veiled) stage.update(0.1);
          view.follow(0.1);
        }
        if (veiled) expect(stage.veil).toBeGreaterThan(LAMP.veil);
        return count(PHONES[0].free, level);
      };
      for (let row = 5; row < 200; row += 3) {
        if (veiled && !isAbout(world.outline.chapters[chapterAt(world.outline, row)], 'veil')) continue;
        places.push({
          triangles: look(row),
          name: `draw ${seed}, row ${row}`,
          watch: () => {
            look(row);
            return Array.from({ length: 24 }, (_, step) => {
              world.time = row * 1.7 + step / 2;
              return count(PHONES[0].free, level);
            });
          },
        });
      }
    }
    expect(places.length).toBeGreaterThan(watched);
    places.sort((a, b) => b.triangles - a.triangles);
    const heavy = places.filter(({ triangles }) => triangles >= LIMIT).map(({ name, triangles }) => `${name}: ${triangles}`);
    for (const { name, watch } of places.filter(({ triangles }, i) => i < watched || triangles > NEARLY)) watch().forEach((triangles, step) => { if (triangles >= LIMIT) heavy.push(`${name}, ${step / 2} s: ${triangles}`); });
    expect(heavy).toEqual([]);
  };

  it.each(EACH)('is light at every place of forty draws: %s', { timeout: 90_000 }, (_, data) => sweep(0, data, { seeds: 40, watched: 60 }));
  it.each(EACH)('is light too from the other angle of the camera: %s', { timeout: 60_000 }, (_, data) => sweep(17, data, { seeds: 10, watched: 20 }));
  it.each(EACH)('is light in the veil, where everything that comes has its lamp: %s', { timeout: 60_000 }, (_, data) => sweep(0, data, { seeds: 20, watched: 20, veiled: true }));

  it.each(EACH)('is light on a device of the middle too: %s', { timeout: 60_000 }, (_, data) => sweep(0, data, { seeds: 12, watched: 40, level: 'medium' }));

  it.each(EACH)('is light under a giant: %s', { timeout: 60_000 }, (_, data) => {
    const heavy: string[] = [];
    for (let seed = 20; seed <= 31; seed++) {
      for (const from of [20, 60, 100, 140, 180]) {
        const opened = open(0, data, seed, from + (seed % 7), 4);
        ensureRows(opened.world, 240);
        stamp(opened, 270, () => {
          const triangles = opened.count(PHONES[0].free, 'low');
          if (triangles >= LIMIT) heavy.push(`draw ${seed}, from ${from}, row ${opened.world.hog.row}: ${triangles}`);
        });
      }
    }
    expect(heavy).toEqual([]);
  });
});
