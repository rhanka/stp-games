import { localReview } from './review/local';
import { texts } from './texts';

// Also read by standalone survey tools, outside the shell's virtual modules.
declare const __KART_REVIEW__: boolean;
export const review = typeof __KART_REVIEW__ !== 'undefined' && __KART_REVIEW__ ? localReview() : undefined;
export const preview = review?.choice;

const TYPICAL_ETOILE = true;
export const ETOILE = 'paris-etoile';
export const circuits = Object.keys(texts.circuits) as (keyof typeof texts.circuits)[];
export const streetSections = [ETOILE + '-0', ETOILE + '-1', ETOILE + '-sites', ...(review?.parts ?? [])];
export const typicalWindows = (id: string) => id === ETOILE
  ? review?.etoile ?? TYPICAL_ETOILE
  : !!review?.typical;
export const mapCredit = texts.streets.credit + (review?.credit ?? '');

// Dynamic from the game so the offline pack owns the drawing. Only the
// Étoile section asks for it, in parallel with preparing its atlas.
export function streetDrawing(id: string) {
  if (id === ETOILE && review?.etoile === undefined) return import('./detail/public');
  return undefined;
}

/** The public build has no import path to unapproved measurements or models. */
export async function reviewSites(id: string, base: import('./parts/streets/part').Sites) {
  // Fold the import itself out of production before Vite adds its preload helper.
  if (typeof __KART_REVIEW__ !== 'undefined' && __KART_REVIEW__ && review) {
    return review.sites(id, base, () => import('./detail/load'));
  }
  return base;
}
