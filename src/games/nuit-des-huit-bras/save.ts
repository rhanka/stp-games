/**
 * A round that was left, in a few letters: screen, night, hats, points, flasks left behind, seconds, lamps, flasks. All is checked when it is read.
 * Not the pace: the shell keeps the options beside this text, and gives them back. Not the flame: one comes back beside a lamp that burns, which gives it at once.
 * A stair that was begun with the sea that rises has a 0 before its seconds, « 012 »; without it, one goes on as it was. Version 0.2.100 reads the same number there, and
 * goes on with the stair that it knows: a version that is taken back loses no round.
 * All the lamps of the last screen, on the last night: the round is won, and its last picture is still to be shown.
 */
import { LIVES } from './rules';
import { SCREENS, spots } from './screens';
import type { World } from './world';

export const NIGHTS = 3;
export interface Kept { readonly index: number; readonly night: number; readonly lives: number; readonly score: number; readonly missed: number; readonly clock: number; readonly lit: readonly boolean[]; readonly oil: readonly boolean[]; readonly tide: boolean }

const bits = (list: readonly boolean[]) => list.map(Number).join('');
const LINE = /^([0-3])\.([0-2])\.([1-3])\.(\d{1,6})\.(\d{1,2})\.(\d{1,5})\.([01]+)\.([01]+)$/;
const count = (index: number) => ({ lamps: spots(SCREENS[index], '*M').length, oil: spots(SCREENS[index], 'o').length });

/** The second night has its own stair. */
export const rises = (index: number, night: number): boolean => index === 1 && night === 1;
/** Never 0 seconds: that is a screen where nothing is begun. Five digits at the most, the mark of the sea too. */
export const write = ({ index, night, lives, score, clock, lit, oil, tide }: World, missed: number): string =>
  [index, night, lives, score, missed, (tide ? '0' : '') + Math.min(tide ? 9999 : 99999, Math.max(1, Math.floor(clock))), bits(lit), bits(oil)].join('.');

/** The screen that follows, before anything is done there. */
export const writeNext = (index: number, night: number, lives: number, score: number, missed: number): string => {
  const { lamps, oil } = count(index);
  return [index, night, lives, score, missed, 0, '0'.repeat(lamps), '1'.repeat(oil)].join('.');
};

export const isWon = ({ index, night, lit }: Pick<Kept, 'index' | 'night' | 'lit'>): boolean => index === SCREENS.length - 1 && night === NIGHTS - 1 && lit.every(Boolean);

/** Null for what this game has not written: a new round then begins. */
export function read(text: string): Kept | null {
  const found = LINE.exec(text);
  if (!found) return null;
  const [index, night, lives, score, missed, clock] = found.slice(1, 7).map(Number);
  const [lit, oil] = [found[7], found[8]].map((part) => [...part].map((one) => one === '1'));
  const own = count(index);
  const before = SCREENS.reduce((sum, _, i) => sum + (i < index ? count(i).oil : 0), 0);
  if (lit.length !== own.lamps || oil.length !== own.oil || (lit.every(Boolean) && !isWon({ index, night, lit })) || lives > LIVES || missed > before) return null;
  // The mirrors are turned in the order of the beam.
  if (SCREENS[index].id === 'lantern' && lit.includes(false) && lit.lastIndexOf(true) >= lit.indexOf(false)) return null;
  return { index, night, lives, score, missed, clock, lit, oil, tide: rises(index, night) && found[6][0] === '0' };
}

/** Lamps lit since the start of the round. */
export const lampsOf = ({ index, night, lit }: Kept): number => SCREENS.reduce((sum, _, i) => sum + count(i).lamps * (night + Number(i < index)), 0) + lit.filter(Boolean).length;
