// The pictures that the player has chosen for the games in 3D. It stays on this device: one entry, no network.
import { signal, type ReadonlySignal } from '@preact/signals';
import type { ImageChoice } from '../gl3d/quality';

export const STORAGE_KEY = 'stp-games.image';
export const CHOICES: readonly ImageChoice[] = ['auto', 'belle', 'fluide'];

export interface ImageStore {
  readonly choice: ReadonlySignal<ImageChoice>;
  choose(choice: ImageChoice): void;
}

/** `storage` is a function because reading `localStorage` can throw. Without it, the choice lasts for the visit. */
export function createImageStore(storage: () => Storage): ImageStore {
  const read = () => {
    try {
      return storage().getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  };
  const kept = read();
  const choice = signal<ImageChoice>(CHOICES.find((name) => name === kept) ?? 'auto');
  return {
    choice,
    choose(next) {
      choice.value = next;
      try {
        storage().setItem(STORAGE_KEY, next);
      } catch {
        // Kept for the visit only.
      }
    },
  };
}

export const image = createImageStore(() => window.localStorage);

/** Every text of this choice, in French and in English. The shell uses `fr` for now. image.test.ts compares both. */
export const fr = { title: 'Image', auto: 'Auto', belle: 'Belle', fluide: 'Fluide' };
export const en: typeof fr = { title: 'Pictures', auto: 'Auto', belle: 'Beautiful', fluide: 'Smooth' };
export const texts = fr;
