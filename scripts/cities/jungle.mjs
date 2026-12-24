/** The jungle: an invented place. Its corners, from the camp up to the rope bridge, then down by the temple to the ford: `node scripts/cities/jungle.mjs`. */
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { route } from './route.mjs';

/** x, z (the waterfall is at -z), radius of the bend there, half width after it, height. The river is at height 0. */
export const CORNERS = [
  [-230, 130, 45, 7.5, 2.6], // the camp
  [-240, -50, 45, 7, 3.4], [-165, -105, 36, 7, 4.6], [-215, -185, 34, 7, 6], // up under the trees
  [-130, -215, 45, 7, 7], [105, -190, 48, 7, 7], // the bridge
  [215, -150, 45, 7.5, 6.4], [165, -60, 40, 7.5, 5.6], // down again
  [250, 10, 44, 7.5, 4.6], [240, 165, 48, 7.5, 2.6], // the temple
  [135, 215, 48, 7.5, 0.7], [-110, 190, 50, 7.5, 0.7], // the ford
  [-165, 215, 40, 7.5, 1.8],
];

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const knots = route(CORNERS);
  const rows = Array.from({ length: Math.ceil(knots.length / 6) }, (_, i) => `  ${knots.slice(i * 6, i * 6 + 6).map((knot) => `[${knot.join(', ')}]`).join(', ')},`);
  writeFileSync(new URL('../../src/cities/places/jungleLine.ts', import.meta.url), `/** Written by scripts/cities/jungle.mjs: do not change it by hand. */

/** x, height, z, half width of the road, in metres: a knot each 8 metres, from the camp to the rope bridge, then by the temple and the ford. */
export const JUNGLE_KNOTS: readonly (readonly [x: number, y: number, z: number, half: number])[] = [
${rows.join('\n')}
];
`);
}
