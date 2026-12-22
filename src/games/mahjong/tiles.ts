/** The drawings on the tiles, by name. Two tiles go together when they have the same drawing: there is no other rule. */
import { shuffled } from '../../core/random';

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
export type Digit = (typeof DIGITS)[number];

/** Three families that count from 1 to 9: pebbles, reeds and written numbers. */
export type Counted = `${'galet' | 'roseau' | 'nombre'}-${Digit}`;
export const WINDS = ['nord', 'est', 'sud', 'ouest'] as const;
export const SKY = ['soleil', 'lune', 'etoile'] as const;
export const FLOWERS = ['tulipe', 'marguerite', 'coquelicot', 'clochette'] as const;
export const ANIMALS = ['chat', 'lapin', 'ours', 'poisson', 'poussin', 'grenouille'] as const;
export const FRUITS = ['pomme', 'poire', 'cerises', 'banane', 'raisin', 'fraise'] as const;
export const SHAPES = ['rond', 'carre', 'triangle', 'losange', 'coeur', 'etoile'] as const;

export type Kind = Counted | (typeof WINDS | typeof SKY | typeof FLOWERS | typeof ANIMALS | typeof FRUITS | typeof SHAPES)[number];

export type SetId = 'images' | 'familles';

const counted = (family: 'galet' | 'roseau' | 'nombre') => DIGITS.map((digit): Counted => `${family}-${digit}`);

export const SETS: Readonly<Record<SetId, readonly Kind[]>> = {
  images: [...ANIMALS, ...FRUITS, ...SHAPES],
  familles: [...counted('galet'), ...counted('roseau'), ...counted('nombre'), ...WINDS, ...SKY, ...FLOWERS],
};

const isFlower = (kind: Kind) => (FLOWERS as readonly Kind[]).includes(kind);

/**
 * One drawing for each pair.
 * `images`: as many different drawings as possible. Up to 36 tiles every drawing is there only twice, so no choice can go wrong.
 * `familles`: four tiles of each drawing, two of each flower, which makes exactly 144 tiles.
 */
export function choosePairs(set: SetId, pairs: number, random: () => number): Kind[] {
  const kinds = shuffled(random, SETS[set]);
  const chosen: Kind[] = [];
  if (set === 'images') {
    for (let i = 0; i < pairs; i++) chosen.push(kinds[i % kinds.length]);
    return chosen;
  }
  for (let i = 0; chosen.length < pairs; i++) {
    const kind = kinds[i % kinds.length];
    chosen.push(kind);
    if (!isFlower(kind) && chosen.length < pairs) chosen.push(kind);
  }
  return chosen;
}
