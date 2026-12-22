import { signal } from '@preact/signals';

const query = window.matchMedia('(prefers-color-scheme: dark)');

/** Follows the device. */
export const dark = signal(query.matches);

/**
 * Selects the explicit dark block of the theme. Its automatic block is malformed in
 * @sentropic/design-system-themes 0.23.0 and browsers skip it.
 */
function apply() {
  document.documentElement.dataset.colorMode = query.matches ? 'dark' : 'light';
  dark.value = query.matches;
}

export function followColorMode() {
  apply();
  query.addEventListener('change', apply);
}
