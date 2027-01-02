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

/** The public build has no import path to unapproved measurements or models. */
export async function reviewSites(id: string, base: import('./parts/streets/part').Sites) {
  return review?.sites(id, base) ?? base;
}

export async function openReview(id: string, part: string,
  openings: { askPart(id: string, name: string): Promise<unknown> },
  openedPart: (id: string, name: string) => unknown) {
  if (part !== ETOILE && part !== preview?.value) return true;
  const course = openedPart(id, part) as import('./parts/streets/course').Course;
  return !!await course.prepare(async name => {
    await openings.askPart(id, name);
    return openedPart(id, name);
  });
}
