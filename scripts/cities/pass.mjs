/** The mountain pass: an invented place. Its corners, from the village up by four hairpins to the tunnel and the pass, then down by the bridge: `node scripts/cities/pass.mjs`. */
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { route } from './route.mjs';

/** x, z (the sun sets at -z), radius of the bend there, half width after it, height. */
export const CORNERS = [
  [170, 250, 40, 7.5, 4], // the village
  [-205, 250, 32, 7.5, 5], [-205, 172, 24, 7.5, 9],
  [-88, 172, 22, 7.5, 16], [-88, 128, 22, 7.5, 19], [-205, 128, 22, 7.5, 26], [-205, 84, 22, 7.5, 29], // up
  [-88, 84, 22, 7.5, 36], [-88, 40, 22, 7.5, 39], [-205, 40, 22, 7.5, 46], [-205, -4, 22, 7.5, 49],
  [-70, -4, 36, 7.5, 56], [-60, -140, 45, 7.5, 60], // the tunnel
  [40, -205, 50, 7.5, 62], // the pass
  [165, -150, 55, 7.5, 54], [215, -20, 60, 7.5, 41], [140, 70, 50, 7.5, 30], [215, 165, 42, 7.5, 15], // down, and the bridge
];

/** The line of the start: so many knots after the first corner, on the straight. */
const START = 14;

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const line = route(CORNERS, 8, 19);
  const knots = [...line.slice(START), ...line.slice(0, START)];
  const rows = Array.from({ length: Math.ceil(knots.length / 6) }, (_, i) => `  ${knots.slice(i * 6, i * 6 + 6).map((knot) => `[${knot.join(', ')}]`).join(', ')},`);
  writeFileSync(new URL('../../src/cities/places/passLine.ts', import.meta.url), `/** Written by scripts/cities/pass.mjs: do not change it by hand. */

/** x, height, z, half width of the road, in metres: a knot each 8 metres, from the village up to the pass, then down by the bridge. */
export const PASS_KNOTS: readonly (readonly [x: number, y: number, z: number, half: number])[] = [
${rows.join('\n')}
];
`);
}
