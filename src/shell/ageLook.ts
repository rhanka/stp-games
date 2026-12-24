// The look of the whole site for an age: src/shell/theme/games.css has its values, under :root[data-age].
import { computed, effect } from '@preact/signals';
import type { Age } from '../core/ages';
import { chosenAge } from './catalogue/age';
import { dark } from './colorMode';

/** The ages that have a look of their own. For the others, and without an age, the site is as the house made it. */
const DRESSED: readonly Age[] = ['11-14'];

/** As long as the age itself: for the visit, and nothing of it is written on the device. */
export const ageLook = computed(() => (chosenAge.value && DRESSED.includes(chosenAge.value) ? chosenAge.value : undefined));

/** The look and the light together: a drawing of another one has to be made again. */
export const lightOf = () => `${ageLook.value ?? ''} ${dark.value}`;

/** At once, before any other effect reads the colours: main.tsx calls it first. */
export function followAge() {
  const root = document.documentElement;
  return effect(() => {
    const age = ageLook.value;
    // The bar of the browser changes with the light too.
    void dark.value;
    if (age) root.dataset.age = age;
    else delete root.dataset.age;
    for (const bar of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
      bar.dataset.house ??= bar.content;
      bar.content = age ? getComputedStyle(root).getPropertyValue('--st-semantic-game-room-shade').trim() : bar.dataset.house;
    }
  });
}
