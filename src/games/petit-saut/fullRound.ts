/**
 * Script of the full round, played in the browser by play.e2e.ts and against the rules by rules.test.ts.
 *
 * It needs no luck. Rows 0 and 1 are meadows open in the start column and row 2 is always a lane, so two hops lead there.
 * Whoever then stays still is met by a cart, or loses the log when it leaves the view. On a meadow, waiting would never end.
 */

/** Labels of the options. The lively pace has the shortest traffic periods, so the shortest wait. */
export const CHOICES = ['Vif', '3D'] as const;

/** Where to tap to hop forward, as shares of the canvas. */
export const FORWARD = { x: 0.5, y: 0.4 } as const;

/** One hop forward each time the status says this. Then the hedgehog waits. */
export const HOPS: readonly RegExp[] = [/^Prairie devant/, /^(Chemin|Ruisseau) devant/];
