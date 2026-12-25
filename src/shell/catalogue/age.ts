import { signal } from '@preact/signals';
import type { Age } from '../../core/ages';
import { keepAge, keptAge } from '../keptAge';
import type { CardMeta } from './card';
import { texts } from './texts';

/** The band of age whose games come first, or undefined for all of them. */
export const chosenAge = signal<Age | undefined>(undefined);

/** The band that this device kept. main.tsx calls it before anything reads the age: another tab never changes the page that is open. */
export const takeAge = () => void (chosenAge.value = keptAge());

/** What the player touches holds at once, and the next time the site opens. */
export function chooseAge(band: Age | undefined) {
  keepAge(band);
  chosenAge.value = band;
}

/** True for a game of this band of age, and for every game when none is chosen. */
export const suits = ({ look }: Pick<CardMeta, 'look'>, age: Age | undefined) => !age || !!look?.ages?.includes(age);

/** From its first age to its last one, with or without words: "De 7 à 10 ans", "7-10". Null for a game that does not say it. */
function rangeOf({ look }: Pick<CardMeta, 'look'>, write: (from: string, to?: string) => string): string | null {
  const [first, last] = [look?.ages?.[0], look?.ages?.at(-1)];
  return first && last ? write(String(look?.from ?? first.split('-')[0]), last.split('-')[1]) : null;
}
export const agesOf = (meta: Pick<CardMeta, 'look'>) => rangeOf(meta, texts.ages);
export const agesShort = (meta: Pick<CardMeta, 'look'>) => rangeOf(meta, (from, to) => (to ? `${from}-${to}` : `${from}+`));

/** The same after what the eye reads on the button: whoever says "3-6" to the device finds it. */
export function choiceOf(band: Age | undefined): { short: string; name: string } {
  const short = !band ? texts.allShort : band === '11-14' ? texts.teens : agesShort({ look: { ages: [band] } })!;
  const words = band === '15' ? texts.adults : band ? texts.ages(band.split('-')[0], band.split('-')[1]) : texts.allAges;
  return { short, name: `${short}, ${words[0].toLowerCase()}${words.slice(1)}` };
}

/** What a band is called over its shelf. */
export const ageName = (age: Age) => (age === '11-14' ? texts.teens : age === '15' ? texts.adults : texts.ages(age.split('-')[0], age.split('-')[1]));
