/**
 * New address of the site, or null. Off by default: only a build made with VITE_MOVED_TO=https://… announces it, for
 * the day the old address has to send its players elsewhere (docs/RELEASE.md).
 *
 * It does not use RETIRED of sw.js. That switch ends offline play at once, so a player without a connection would get
 * no page at all, hence no announcement. Here the worker stays as it is: the announcement is a version like any other.
 */
export function readMovedTo(value: string | undefined): string | null {
  if (!value) return null;
  if (!URL.canParse(value) || new URL(value).protocol !== 'https:') throw new Error(`VITE_MOVED_TO is not an https address: ${value}`);
  return new URL(value).href;
}
