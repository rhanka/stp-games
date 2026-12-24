/** The jungle: an invented place. Its corners, from the camp up to the rope bridge, then down by the temple to the ford: `node scripts/cities/jungle.mjs`. */
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { route } from './route.mjs';

/** x, z (the waterfall is at -z), radius of the bend there, half width after it, height. The river is at height 0. */
export const CORNERS = [
  [-215, 400, 48, 7.5, 2.6], // the camp
  [-215, 120, 60, 7.5, 2.8], [-270, 40, 55, 7, 3.2], [-240, -50, 60, 7, 3.6], [-165, -95, 34, 7, 4.6], [-215, -168, 34, 7, 6], // up under the trees
  [-130, -180, 45, 7, 7], [110, -215, 48, 7, 7], // the bridge
  [215, -150, 45, 7.5, 6.4], [165, -60, 40, 7.5, 5.6], // down again
  [250, 10, 44, 7.5, 4.6], [240, 150, 60, 7.5, 3], // the temple
  [280, 270, 60, 7.5, 2.2], [240, 340, 60, 7.5, 1.6], [180, 405, 48, 7.5, 0.7], [-100, 375, 60, 7.5, 0.7], // the ford
  [-150, 415, 34, 7.5, 1.8],
];

/** The line of the start: so many knots after the first corner, on the straight. */
const START = 13;

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const line = route(CORNERS);
  const knots = [...line.slice(START), ...line.slice(0, START)];
  const rows = Array.from({ length: Math.ceil(knots.length / 6) }, (_, i) => `  ${knots.slice(i * 6, i * 6 + 6).map((knot) => `[${knot.join(', ')}]`).join(', ')},`);
  writeFileSync(new URL('../../src/cities/places/jungleLine.ts', import.meta.url), `/** Written by scripts/cities/jungle.mjs: do not change it by hand. */

/** x, height, z, half width of the road, in metres: a knot each 8 metres, from the camp to the rope bridge, then by the temple and the ford. */
export const JUNGLE_KNOTS: readonly (readonly [x: number, y: number, z: number, half: number])[] = [
${rows.join('\n')}
];
`);
}
