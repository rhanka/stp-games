// The look of the whole site for an age: src/shell/theme/games.css has its values, under :root[data-age].
import { computed, effect } from '@preact/signals';
import type { Age } from '../core/ages';
import type { Color, PieceColors, Theme } from '../gl/types';
import { chosenAge } from './catalogue/age';
import { dark } from './colorMode';

/** The ages that have a look of their own. For the others, and without an age, the site is as the house made it. */
const DRESSED: readonly Age[] = ['11-14'];

/** As long as the age itself: for the visit, and nothing of it is written on the device. */
export const ageLook = computed(() => (chosenAge.value && DRESSED.includes(chosenAge.value) ? chosenAge.value : undefined));

/** The look and the light together: a drawing of another one has to be made again. */
export const lightOf = () => `${ageLook.value ?? ''} ${dark.value}`;

/** They are all in games.css, which the build keeps whole: it has nothing to look for here. */
const ROLES = '--st-semantic-game-';

/** The theme of a canvas, with the buttons of the age: the same values as those of the page, which writes them as #rrggbb, transparent and rem. */
export function dressed(theme: Theme): Theme {
  if (!ageLook.peek()) return theme;
  const style = getComputedStyle(document.documentElement);
  const read = (name: string) => style.getPropertyValue(ROLES + name).trim();
  const color = (name: string) => [1, 3, 5].map((at) => parseInt(read(name).slice(at, at + 2), 16) / 255).concat(1) as unknown as Color;
  const part = (piece: string, ...own: string[]) => Object.fromEntries([...own, 'light', 'dark', 'edge', 'text'].map((name) => [name, color(`${piece}-${name}`)]));
  const pageButtons = {
    ivory: part('ivory', 'glint', 'ring'),
    brass: { ...part('brass'), shine: read('brass-shine') === 'transparent' ? [0, 0, 0, 0] : color('brass-shine') },
    focus: { line: color('focus-line'), halo: color('focus-halo') },
    radius: parseFloat(read('radius-piece')) * parseFloat(style.fontSize),
  } as unknown as PieceColors;
  // A value that is missing or written in another way: better the buttons of the house than none.
  const { ivory, brass, focus, radius } = pageButtons;
  return [radius, ...[ivory, brass, focus].flatMap((colors) => Object.values(colors).flat())].every(Number.isFinite) ? { ...theme, pageButtons } : theme;
}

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
