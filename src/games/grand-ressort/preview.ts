/**
 * Preview gate for Lot 1 features that require the dual-storage save format (`R2.` records and v2 positions)
 * until the paired foundation change in `src/shell/saved.ts` lands.
 * Always off in published builds: no query parameter can flip it; preview is reachable only via test or dev wiring (`pilot.ts`).
 */

export const PILOT_PREVIEW = false;

/** Returns true only when explicitly enabled via test/dev wiring under dev mode (never via URL query parameters). */
export function isPilotPreview(devWired = false): boolean {
  return PILOT_PREVIEW || (Boolean(import.meta.env?.DEV) && devWired);
}
