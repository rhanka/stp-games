import { profileKey, profileTabStore } from '../../core/storage';
import { useLayoutEffect } from 'preact/hooks';
import { route } from '../router';
import { educationalOnly, query } from './query';

const PLACE_KEY = profileKey('place');

/** Where the player was on the first page: how far down, and how far along each shelf. Kept while the page is open. */
const rows = new Map<string, number>();
let down = 0;

/** The first shelf, not their list: that one has no box of its own on a phone held flat (theme/scenery.css). */
const shelfTop = () => document.querySelector('.shelf > .g-niche')?.getBoundingClientRect().top;

/** Coming back from a game finds the first page where it was left. */
export function useFirstPagePlace() {
  useLayoutEffect(() => {
    if (down > 0) window.scrollTo(0, down);
    // The address changes before the page leaves the screen: what happens to the scroll after that is not the player.
    const note = () => {
      if (route.peek().page === 'catalogue') down = window.scrollY;
    };
    window.addEventListener('scroll', note, { passive: true });
    return () => window.removeEventListener('scroll', note);
  }, []);
}

/** For a list that scrolls sideways. */
export const rowPlace = (id: string) => ({
  get: () => rows.get(id) ?? 0,
  note: (element: { scrollLeft: number }) => void rows.set(id, element.scrollLeft),
});

/** Notes the search, the filter and the scroll for the next load of this tab. The sort is a preference, already stored. */
export function keepPlace() {
  // Measured from the list: the notice above it is gone after the reload.
  const top = window.scrollY > 0 ? shelfTop() : undefined;
  try {
    profileTabStore().setItem(PLACE_KEY, JSON.stringify({ search: query.peek(), educational: educationalOnly.peek(), top, rows: [...rows] }));
  } catch {
    // Without storage, the catalogue starts from its top.
  }
}

/** Brings the search and the filter back, once. Returns what brings the scroll back, to call when the catalogue is on screen. */
export function takePlace(): () => void {
  try {
    const place: unknown = JSON.parse(profileTabStore().getItem(PLACE_KEY) ?? 'null');
    profileTabStore().removeItem(PLACE_KEY);
    if (typeof place !== 'object' || place === null) return () => {};
    const { search, educational, top, rows: along } = place as Record<string, unknown>;
    if (typeof search === 'string') query.value = search;
    if (typeof educational === 'boolean') educationalOnly.value = educational;
    if (Array.isArray(along)) for (const [id, left] of along) if (typeof id === 'string' && typeof left === 'number') rows.set(id.replaceAll(' ', '-'), left); // the ids had spaces until 0.2.38
    if (typeof top !== 'number') return () => {};
    return () => {
      const now = shelfTop();
      if (now !== undefined) window.scrollBy(0, now - top);
    };
  } catch {
    return () => {};
  }
}
