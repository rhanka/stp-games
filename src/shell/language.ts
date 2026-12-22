import { effect } from '@preact/signals';
import { LANGUAGES, language, type Language } from '../core/i18n';
import { t } from './texts';

export const STORAGE_KEY = 'stp-games.language';

/** The choice of the player, else the first language of the browser that the application speaks, else French. */
export function pickLanguage(chosen: string | null, preferred: readonly string[]): Language {
  for (const tag of [chosen ?? '', ...preferred]) {
    const known = LANGUAGES.find((candidate) => candidate === tag.toLowerCase().split('-')[0]);
    if (known) return known;
  }
  return 'fr';
}

/** Reading or writing `localStorage` can throw. The choice then lasts for the visit. */
function attempt<T>(use: () => T): T | null {
  try {
    return use();
  } catch {
    return null;
  }
}

/** Returns the end of the following, for tests. */
export function followLanguage(): () => void {
  language.value = pickLanguage(attempt(() => localStorage.getItem(STORAGE_KEY)), navigator.languages);
  return effect(() => {
    // Screen readers choose their voice from `lang`.
    document.documentElement.lang = language.value;
    document.title = t().appTitle;
  });
}

/** Only an explicit choice is kept, on this device alone. */
export function chooseLanguage(chosen: Language) {
  language.value = chosen;
  attempt(() => localStorage.setItem(STORAGE_KEY, chosen));
}
