/** What comes down on the village, wave after wave. Pure data, plus the generator of the endless night. */
import { randomInt } from '../../core/random';

export const LEVELS = ['facile', 'moyen', 'difficile'] as const;
export type Level = (typeof LEVELS)[number];
export const NIGHTS = ['courte', 'fete', 'sansfin'] as const;
export type Night = (typeof NIGHTS)[number];

/** Ships of the rows. `half` comes from a broken `twin`; `big` and `golden` fly outside the rows. */
export type Kind = 'plain' | 'shield' | 'diver' | 'twin' | 'half' | 'dancer' | 'big' | 'golden';
export type GiantKind = 'carp' | 'carousel' | 'moon';
export type WaveName =
  | 'scouts' | 'parasols' | 'swallows' | 'carp' | 'twins' | 'dancers' | 'big' | 'carousel' | 'storm' | 'ball' | 'parade' | 'moon' | 'night';

export interface Wave {
  name: WaveName;
  /** Five columns; the last row is the nearest to the harbour. */
  rows: readonly string[];
  /** Lanes where a big ship comes down on its own. */
  big?: readonly number[];
  giant?: GiantKind;
}

export const COLUMNS = 5;
export const LETTERS: Readonly<Record<string, Kind>> = { o: 'plain', u: 'shield', v: 'diver', t: 'twin', s: 'dancer' };

/** Three acts of four waves. Each act shows its ships one by one, then a giant closes it. */
export const WAVES: readonly Wave[] = [
  { name: 'scouts', rows: ['.ooo.', 'ooooo', 'ooooo'] },
  { name: 'parasols', rows: ['ooooo', 'ouuuo', 'uooou'] },
  { name: 'swallows', rows: ['v.v.v', 'ooooo', 'vooov', 'ooooo'] },
  { name: 'carp', rows: [], giant: 'carp' },
  { name: 'twins', rows: ['ttttt', 'ooooo', 'totot'] },
  { name: 'dancers', rows: ['sosos', 'ooooo', 'ososo', 'ooooo'] },
  { name: 'big', rows: ['ooooo', 'uouou', 'ooooo'], big: [3] },
  { name: 'carousel', rows: [], giant: 'carousel' },
  { name: 'storm', rows: ['vtotv', 'ooooo', 'uvovu', 'ooooo'] },
  { name: 'ball', rows: ['sosos', 'totot', 'uouou', 'sosos'] },
  { name: 'parade', rows: ['vsosv', 'ttttt', 'ovovo', 'uuuuu'], big: [1, 5] },
  { name: 'moon', rows: [], giant: 'moon' },
];
const GIANTS = ['carp', 'carousel', 'moon'] as const;

/** Number of waves, or null for the endless night. */
export const waveCount = (night: Night): number | null => (night === 'courte' ? 4 : night === 'fete' ? WAVES.length : null);

/** Wave `index` of a night, from 0. The endless one draws its rows, with a giant every fifth wave. */
export function waveAt(night: Night, index: number, random: () => number): Wave {
  if (night !== 'sansfin') return WAVES[index];
  if (index % 5 === 4) {
    const giant = GIANTS[Math.floor(index / 5) % GIANTS.length];
    return { name: giant, rows: [], giant };
  }
  // Harder letters come in one after the other, but half of the ships stay simple.
  const letters = 'uvts'.slice(0, Math.min(4, 1 + index));
  const count = Math.min(4, 3 + Math.floor(index / 3));
  const rows = Array.from({ length: count }, () => {
    const special = letters[randomInt(random, letters.length)];
    const parity = randomInt(random, 2);
    return Array.from({ length: COLUMNS }, (_, i) => (i % 2 === parity ? special : 'o')).join('');
  });
  return { name: 'night', rows, big: index > 2 && random() < 0.4 ? [1 + randomInt(random, 5)] : undefined };
}
