/**
 * Script of the full round, played in the browser by play.e2e.ts and against the rules by rules.test.ts.
 *
 * The first round of a visit shows the heroes first. The rest needs no luck. Rows 0 and 1 are meadows open in the start column and row 2 is always a lane, so two hops lead there.
 * Whoever then stays still is met by a cart, or loses the log when it leaves the view. On a meadow, waiting would never end.
 */

/** Labels of the options. The lively pace has the shortest traffic periods, so the shortest wait. */
export const CHOICES = ['Vif', '3D'] as const;

/** Where to tap to hop forward, as shares of the canvas. */
export const FORWARD = { x: 0.5, y: 0.4 } as const;

/** One tap each time the status says this: it takes the hero that is shown, then hops twice. Then the hero waits. */
export const HOPS: readonly RegExp[] = [/prêt à sauter\.$/, /^Prairie devant/, /^(Chemin|Ruisseau) devant/];
