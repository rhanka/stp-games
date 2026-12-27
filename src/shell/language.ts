// The language of the page: chosen by the player on this device, or else that of the browser.
import { deviceKey, localStore } from '../core/storage';
import { type Language, LANGUAGES, speak } from '../core/i18n';

export const STORAGE_KEY = deviceKey('language');
const VERSION = 1;

const isLanguage = (value: unknown): value is Language => LANGUAGES.some((language) => language === value);

/** Null for a missing or a damaged entry, or for one of another version. */
export function parseChoice(text: string | null): Language | null {
  try {
    const { version, language } = JSON.parse(text ?? 'null') as { version?: unknown; language?: unknown };
    return version === VERSION && isLanguage(language) ? language : null;
  } catch {
    return null;
  }
}

/**
 * The first language of the browser that the site speaks. English when there is none: whoever reads neither of the two is more likely to have
 * met it, and the choice in the settings is written in both languages.
 */
export const languageOf = (languages: readonly string[]): Language =>
  languages.map((one) => one.toLowerCase().split('-')[0]).find(isLanguage) ?? 'en';

function read(): string | null {
  try {
    return localStore().getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Before any text is read. The voices of the device and the screen readers follow the page too. */
export function takeLanguage(): Language {
  const chosen = parseChoice(read()) ?? languageOf(navigator.languages ?? [navigator.language]);
  speak(chosen);
  document.documentElement.lang = chosen;
  // The name of the app on a home screen. The link is not in index.html: the browser would read the name of the other language first.
  document.head.append(Object.assign(document.createElement('link'), { rel: 'manifest', href: chosen === 'fr' ? './manifest.webmanifest' : `./manifest.${chosen}.webmanifest` }));
  return chosen;
}

/** Loads the page again, in the same place. False when this device cannot keep the choice: nothing changes then. */
export function chooseLanguage(language: Language): boolean {
  const text = JSON.stringify({ version: VERSION, language });
  try {
    localStore().setItem(STORAGE_KEY, text);
  } catch {
    // The page that comes would not know.
  }
  if (read() !== text) return false;
  location.reload();
  return true;
}
