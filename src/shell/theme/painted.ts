import { signal } from '@preact/signals';
import { useRef, useState } from 'preact/hooks';
import { stops } from '../../pwa/update';
import { ageLook } from '../ageLook';
import { dark } from '../colorMode';

/** The addresses of theme/pictures.ts: null until they are there, empty when they could not be loaded. */
export const painted = signal<Readonly<Record<string, string>> | null>(null);

/** The picture of a place or of a thing, in the light of the moment: that of the evening for an age that has its own look. */
export const inThisLight = (name: string): string | undefined => painted.value?.[`${name}-${dark.value || ageLook.value ? 'dark' : 'light'}`];

/** The same, as the value of a CSS variable. */
export function groundOf(name: string, light: 'room' | 'fixed' = 'room'): string | undefined {
  const address = light === 'fixed' ? painted.value?.[name] : inThisLight(name);
  // Another address for the browser, but the same file: it asks again for a picture that this page has cut.
  return address && `url("${address}${stops.value ? `#${stops.value}` : ''}")`;
}

/** For an <img>: a key that changes when it has to be asked again, and whether its failure only came from this page, which had cut it. */
export function useCutPicture(): [key: number, wasCut: () => boolean] {
  const seen = useRef(stops.peek());
  const [key, setKey] = useState(seen.current);
  return [key, () => {
    if (seen.current === stops.peek()) return false;
    seen.current = stops.peek();
    setKey(seen.current);
    return true;
  }];
}
