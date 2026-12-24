import type { Language } from '../core/i18n';

/** Here in both languages, not in a file of texts as elsewhere: that file can be the one that has not come. */
export const words = {
  fr: { text: 'La page n’a pas pu s’ouvrir.', button: 'Recharger la page' },
  en: { text: 'The page could not be opened.', button: 'Reload the page' },
} satisfies Record<Language, object>;

/**
 * A file of the page has not come: says so, with a button, in place of an empty screen. Nothing here needs another file, a style sheet or a font. A page
 * that is already drawn is left alone.
 */
export function noPage(language: Language, error: unknown) {
  console.error(error);
  const place = document.getElementById('app')!;
  if (place.firstChild) return;
  const { text, button } = words[language];
  const box = document.createElement('main');
  Object.assign(box.style, { boxSizing: 'border-box', minHeight: '100vh', padding: '4rem 1.25rem', textAlign: 'center', font: '700 1.25rem/1.5 system-ui, sans-serif', color: '#ffffff', background: '#2b4132' });
  const line = document.createElement('p');
  line.setAttribute('role', 'alert');
  line.textContent = text;
  line.style.margin = '0 0 1.25rem';
  const again = document.createElement('button');
  again.textContent = button;
  Object.assign(again.style, { minHeight: '3.5rem', padding: '0 1.5rem', font: 'inherit', color: '#2a1a0c', background: '#ffd27a', border: '0', borderRadius: '1rem' });
  again.addEventListener('click', () => location.reload());
  box.append(line, again);
  place.append(box);
  again.focus(); // the page holds nothing else to go to
}
