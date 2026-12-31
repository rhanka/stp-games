/**
 * Preview gate for Lot 1 features that require the dual-storage save format (`R2.` records and v2 positions)
 * until the paired foundation change in `src/shell/saved.ts` lands. Off by default.
 */

export const PILOT_PREVIEW = false;

/** Returns true only when the explicit Lot 1 preview is opted in (`?preview=ressort`). */
export function isPilotPreview(search?: string): boolean {
  if (PILOT_PREVIEW) return true;
  const raw = search ?? (typeof globalThis.location !== 'undefined' ? globalThis.location.search : '');
  return raw ? new URLSearchParams(raw).get('preview') === 'ressort' : false;
}
