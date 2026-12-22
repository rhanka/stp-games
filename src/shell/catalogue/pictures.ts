import { signal } from '@preact/signals';
import type { Picture } from './picture';

/** The pictures of all the games, empty until their file is there: the catalogue does not wait for it. */
export const pictures = signal<Readonly<Record<string, Picture>>>({});

/** Loads the one file of the pictures. Without it, the quiet backgrounds stay. */
export async function loadPictures() {
  try {
    pictures.value = (await import('virtual:pictures')).default;
  } catch (error) {
    console.error(error);
  }
}
