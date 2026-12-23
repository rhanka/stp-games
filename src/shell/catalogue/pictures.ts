import { signal } from '@preact/signals';
import { spoken } from '../../core/i18n';
import { insist } from '../../pwa/update';
import { painted } from '../theme/painted';
import type { Picture } from './picture';

/** What the games without a painted box draw themselves, empty until their file is there: the catalogue does not wait for it. */
export const pictures = signal<Readonly<Record<string, Picture>>>({});

/** A game writes on its picture: there is one of each for each language. */
const drawn = spoken({ fr: () => import('virtual:pictures-fr'), en: () => import('virtual:pictures-en') });
const behind = spoken({ fr: () => import('virtual:spare-pictures-fr'), en: () => import('virtual:spare-pictures-en') });
let spare: Promise<void> | undefined;

/** Adds the drawings of the games whose box is painted, once, when a box could not be loaded. A failure can be tried again. */
export function loadSparePictures(): Promise<void> {
  return spare ??= insist(behind).then((module) => { pictures.value = { ...module.default, ...pictures.peek() }; }, (error: unknown) => {
    spare = undefined;
    console.error(error);
  });
}

/** Loads both files. Without them, the quiet backgrounds stay. */
export async function loadPictures() {
  await Promise.all([
    insist(() => import('../theme/pictures')).then((module) => { painted.value = module.default; }, (error: unknown) => {
      painted.value = {};
      void loadSparePictures();
      console.error(error);
    }),
    insist(drawn).then((module) => { pictures.value = { ...pictures.peek(), ...module.default }; }, (error: unknown) => console.error(error)),
  ]);
}
