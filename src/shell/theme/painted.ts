import { signal } from '@preact/signals';
import { dark } from '../colorMode';

/** The addresses of theme/pictures.ts: null until they are there, empty when they could not be loaded. */
export const painted = signal<Readonly<Record<string, string>> | null>(null);

/** The picture of a place or of a thing, in the light of the moment. */
export const inThisLight = (name: string): string | undefined => painted.value?.[`${name}-${dark.value ? 'dark' : 'light'}`];

/** The same, as the value of a CSS variable. */
export function groundOf(name: string): string | undefined {
  const address = inThisLight(name);
  return address && `url("${address}")`;
}
