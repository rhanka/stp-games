import { signal } from '@preact/signals';
import { painted } from '../theme/painted';
import type { Picture } from './picture';

/** What the games without a painted box draw themselves, empty until their file is there: the catalogue does not wait for it. */
export const pictures = signal<Readonly<Record<string, Picture>>>({});

/** Loads both files. Without them, the quiet backgrounds stay. */
export async function loadPictures() {
  await Promise.all([
    import('../theme/pictures').then((module) => { painted.value = module.default; }, (error: unknown) => {
      painted.value = {};
      console.error(error);
    }),
    import('virtual:pictures').then((module) => { pictures.value = module.default; }, (error: unknown) => console.error(error)),
  ]);
}
