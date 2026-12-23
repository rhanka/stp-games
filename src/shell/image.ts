// The pictures that the player has chosen for each game in 3D: the others keep theirs. It stays on this device: one entry for a game, no network.
import { signal, type ReadonlySignal } from '@preact/signals';
import type { ImageChoice } from '../gl3d/quality';

export const keyOf = (game: string) => `stp-games.image.${game}`;
export const CHOICES: readonly ImageChoice[] = ['auto', 'belle', 'fluide'];

export interface ImageStore {
  readonly choice: ReadonlySignal<ImageChoice>;
  choose(choice: ImageChoice): void;
}

/** `storage` is a function because reading `localStorage` can throw. Without it, the choice lasts for the visit. */
export function createImageStore(game: string, storage: () => Storage): ImageStore {
  const key = keyOf(game);
  const read = () => {
    try {
      return storage().getItem(key);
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
        storage().setItem(key, next);
      } catch {
        // Kept for the visit only.
      }
    },
  };
}

const stores = new Map<string, ImageStore>();

export function imageOf(game: string): ImageStore {
  const known = stores.get(game) ?? createImageStore(game, () => window.localStorage);
  stores.set(game, known);
  return known;
}

/** Every text of this choice, in French and in English. The shell uses `fr` for now. image.test.ts compares both. */
export const fr = { title: 'Image', auto: 'Auto', belle: 'Belle', fluide: 'Fluide' };
export const en: typeof fr = { title: 'Pictures', auto: 'Auto', belle: 'Beautiful', fluide: 'Smooth' };
export const texts = fr;
