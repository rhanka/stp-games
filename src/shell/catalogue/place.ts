import { query } from './query';

const PLACE_KEY = 'stp-games.place';

const shelfTop = () => document.querySelector('.shelf')?.getBoundingClientRect().top;

/** Notes the search and the scroll for the next load of this tab. The sort is a preference, already stored. */
export function keepPlace() {
  // Measured from the list: the notice above it is gone after the reload.
  const top = window.scrollY > 0 ? shelfTop() : undefined;
  try {
    sessionStorage.setItem(PLACE_KEY, JSON.stringify({ search: query.peek(), top }));
  } catch {
    // Without storage, the catalogue starts from its top.
  }
}

/** Brings the search back, once. Returns what brings the scroll back, to call when the catalogue is on screen. */
export function takePlace(): () => void {
  try {
    const place: unknown = JSON.parse(sessionStorage.getItem(PLACE_KEY) ?? 'null');
    sessionStorage.removeItem(PLACE_KEY);
    if (typeof place !== 'object' || place === null) return () => {};
    const { search, top } = place as Record<string, unknown>;
    if (typeof search === 'string') query.value = search;
    if (typeof top !== 'number') return () => {};
    return () => {
      const now = shelfTop();
      if (now !== undefined) window.scrollBy(0, now - top);
    };
  } catch {
    return () => {};
  }
}
