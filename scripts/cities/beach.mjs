/** The beach: an invented place. Its corners, from the sea front to the pier, the port, the dunes, the rocks and the wet sand: `node scripts/cities/beach.mjs`. */
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { route } from './route.mjs';

/** x, z (the sea is at -z), radius of the bend there, half width after it, height. */
export const CORNERS = [
  [-120, 0, 0, 8, 2.2], // sea front
  [235, 0, 30, 7, 3], // the pier
  [235, -190, 32, 7.5, 3], [440, -190, 34, 7.5, 2.6], // the jump, then the mole
  [430, -70, 60, 7.5, 2.2], [470, 40, 40, 7.5, 2.2], // the port
  [370, 120, 45, 7.5, 2.8], [240, 70, 50, 7.5, 4], [120, 150, 55, 7.5, 5.2], [-40, 95, 60, 7.5, 5.6], // dunes and pines
  [-170, 165, 45, 7.5, 5.4], [-310, 110, 45, 7.5, 4.2], // the rocks
  [-330, -40, 42, 8, 0.8], // out of the tunnel, wet sand
  [-215, -52, 50, 8, 0.8], [-160, 0, 40, 8, 1.6],
];

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const knots = route(CORNERS);
  const rows = Array.from({ length: Math.ceil(knots.length / 6) }, (_, i) => `  ${knots.slice(i * 6, i * 6 + 6).map((knot) => `[${knot.join(', ')}]`).join(', ')},`);
  writeFileSync(new URL('../../src/cities/places/beachLine.ts', import.meta.url), `/** Written by scripts/cities/beach.mjs: do not change it by hand. */

/** x, height, z, half width of the road, in metres: a knot each 8 metres, along the sea front, then over the pier. The sea is at height 0. */
export const BEACH_KNOTS: readonly (readonly [x: number, y: number, z: number, half: number])[] = [
${rows.join('\n')}
];
`);
}
