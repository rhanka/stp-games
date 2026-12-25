import { describe, expect, it } from 'vitest';
import { TOYS } from './art';
import { gardenSpot, GROWN, growsAt, GUESTS, SHELF_Z, sizeOf, stepFor, wordCell, wordPaper } from './garden';
import { SCENE, screenX, screenY, textWidth, VIEW } from './layout';
import { createRound } from './rules';
import { SMALL, SPOTS } from './stage';
import { joined, type Lang, partsOf, THINGS, thingOf, TRAYS } from './words';

const LANGS = ['fr', 'en'] as const;
const thing = (lang: Lang, dashed: string) => thingOf(lang, joined(partsOf(dashed)))!;
const snails = Math.max(...createRound(Math.random, 'deux', 'fr').snails);
/** The most things that a round can have: everything that can appear, and a new useful one for each snail. */
const most = Math.max(...LANGS.map((lang) => new Set(TRAYS[lang].flatMap(({ appears }) => appears.map((word) => thing(lang, word)))).size + TRAYS[lang].length * snails));
const boxOf = (toy: (typeof TOYS)[keyof typeof TOYS], x: number, z: number, lift: number, scale: number) => {
  const { left, right, height } = sizeOf(toy);
  return { left: screenX(x - left * scale), right: screenX(x + right * scale), top: screenY(z, lift + height * scale), bottom: screenY(z, lift) };
};
type Box = ReturnType<typeof boxOf>;
/** Units shared by two boxes, on their smaller side. */
const shared = (a: Box, b: Box) => Math.min(Math.min(a.right, b.right) - Math.max(a.left, b.left), Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

describe('the garden', () => {
  it('has a place of its own for everything that a round can write, in the picture and clear of the snails', () => {
    expect(most).toBe(20);
    const toys = Object.values(TOYS);
    for (let count = 1; count <= most; count++) {
      // Every toy comes to every place.
      for (let turn = 0; turn < toys.length; turn++) {
        const boxes = Array.from({ length: count }, (_, i) => {
          const toy = toys[(turn + i) % toys.length];
          const { x, lift, scale } = gardenSpot(i, count, toy);
          expect(scale).toBeGreaterThan(0.33);
          return boxOf(toy, x, SHELF_Z, lift, scale);
        });
        boxes.forEach((box, i) => {
          expect(box.left).toBeGreaterThan(4);
          expect(box.right).toBeLessThan(VIEW.width - 4);
          expect(box.top).toBeGreaterThan(20);
          expect(box.bottom).toBeLessThan(screenY(GUESTS.z, 1.35 * GUESTS.scale));
          for (const other of boxes.slice(i + 1)) expect(shared(box, other)).toBeLessThanOrEqual(1e-6);
        });
      }
      expect(growsAt(count - 1, count) + 0.4).toBeLessThanOrEqual(GROWN);
    }
    expect(stepFor(most)).toBeGreaterThan(1);
    expect(screenY(GUESTS.z, 0)).toBeLessThan(SCENE);
  });

  it('writes every word under it, apart from the others and inside the paper', () => {
    for (const lang of LANGS) {
      for (let count = 1; count <= most; count++) {
        const paper = wordPaper(count);
        expect(paper.y + paper.height).toBeLessThan(VIEW.height);
        const places = new Set<string>();
        for (let i = 0; i < count; i++) {
          const { x, y, width, size } = wordCell(i, count);
          places.add(`${x} ${y}`);
          expect(size).toBeGreaterThanOrEqual(12);
          for (const { word } of THINGS[lang]) expect(textWidth(word, size), word).toBeLessThan(width - 6);
          expect(x - width / 2).toBeGreaterThanOrEqual(paper.x - 1e-6);
          expect(x + width / 2).toBeLessThanOrEqual(paper.x + paper.width + 1e-6);
          expect(y + size / 2).toBeLessThan(paper.y + paper.height);
        }
        expect(places.size).toBe(count);
      }
    }
  });
});

describe('beside an obstacle', () => {
  it('there is a spot for each thing that can stand there', () => {
    // The last snail takes what it needs with it: what the ones before it used stays.
    const standing = LANGS.flatMap((lang) => TRAYS[lang].map(({ appears }) => appears.length + snails - 1));
    expect(Math.max(...standing)).toBe(SPOTS.length);
  });

  it('two things never stand on the same spot', () => {
    for (const lang of LANGS) {
      for (const { helps, appears } of TRAYS[lang]) {
        const toys = [...helps, ...appears].map((word) => TOYS[thing(lang, word).toy]);
        const here = Math.min(SPOTS.length, appears.length + snails - 1);
        for (let a = 0; a < here; a++) {
          for (let b = a + 1; b < here; b++) {
            const [[ax, az], [bx, bz]] = [SPOTS[a], SPOTS[b]];
            for (const one of toys) {
              for (const other of toys) {
                // Their sides may touch: less than a sixth of the smallest one.
                if (one !== other) expect(shared(boxOf(one, ax, az, 0, SMALL), boxOf(other, bx, bz, 0, SMALL))).toBeLessThan(5);
              }
            }
          }
        }
      }
    }
  });
});
