import type { Renderer } from '../../../core/contract';
import type { Color } from '../../../gl/types';
import { centre, contactRadius, featuresAt, HALF_WIDTH, LENGTH, LIPS, POWDER_EDGE, SNOW_BANDS, STRIP } from './course';
import type { Ride } from './rules';

const colors = {
  groomed: [.89, .94, .98, 1], powder: [.97, .98, 1, 1],
  ice: [.70, .83, .94, 1], crust: [.84, .89, .95, 1],
} satisfies Record<string, Color>;
const grove = [.18, .34, .44, 1] as const;
const pole = [.65, .24, .21, 1] as const;

/** Flat view of the same course, including the same obstacles and snow boundaries. */
export function drawMap(r: Renderer, ride: Ride, width: number, height: number) {
  const across = Math.min(width / 42, 16);
  const along = height / 106;
  const riderY = height * .72;
  const x = (u: number) => width * .5 + (u - ride.x) * across;
  const y = (s: number) => riderY - (s - ride.s) * along;
  const far = ride.s + riderY / along;
  const near = ride.s - (height - riderY) / along;
  const extent = width / across / 2 + HALF_WIDTH + 12;
  r.clear(colors.powder);
  const left = (s: number) => x(centre(s) - HALF_WIDTH);
  const right = (s: number) => x(centre(s) + HALF_WIDTH);
  const band = (lo: number, hi: number, a: number, b: number, color: Color) => {
    const quad: number[] = [];
    for (const [s, u] of [[lo, a], [lo, b], [hi, b], [hi, a]]) quad.push(x(centre(s) + u), y(s));
    r.poly(quad, color);
  };
  // Follow the centreline in short panels. Clip each slanted snow band to the visible part of the panel.
  for (let lo = near; lo < far; lo += 4) {
    const hi = Math.min(lo + 4, far);
    band(lo, hi, -POWDER_EDGE, POWDER_EDGE, colors.groomed);
    const mid = (lo + hi) * .5;
    for (const [surface, start, entry, end, exit] of SNOW_BANDS) {
      const lower = exit > 0 ? Math.max(-extent, (mid - end) / exit) : -extent;
      const upper = Math.min(extent, entry > 0 ? (mid - start) / entry : Infinity, exit < 0 ? (mid - end) / exit : Infinity);
      const from = entry < 0 ? Math.max(lower, (mid - start) / entry) : lower;
      if (upper > from) band(lo, hi, from, upper, colors[surface]);
    }
    r.line(left(lo), y(lo), left(hi), y(hi), 2, pole);
    r.line(right(lo), y(lo), right(hi), y(hi), 2, pole);
  }
  for (const s of LIPS) if (s >= near && s <= far) {
    const centreX = x(centre(s));
    r.line(centreX - 17 * across, y(s), centreX + 17 * across, y(s), 3, grove);
  }
  if (LENGTH >= near && LENGTH <= far) {
    for (let u = -10; u < 10; u += 2) band(LENGTH - .8, LENGTH + .8, u, u + 2, u % 4 ? colors.powder : grove);
  }
  for (let strip = Math.floor(near / STRIP); strip <= Math.floor(far / STRIP); strip++) {
    for (const feature of featuresAt(strip)) {
      const px = x(feature.x);
      const py = y(feature.s);
      if (feature.kind === 'tree' || feature.kind === 'rock') {
        const radius = contactRadius(feature);
        const rx = radius * across, ry = radius * along;
        if (feature.kind === 'tree') r.poly([px - rx, py + ry, px, py - ry * 1.45, px + rx, py + ry], grove);
        else r.rect(px - rx, py - ry, 2 * rx, 2 * ry, grove, { radius: ry });
      } else {
        r.line(px, py - 5, px, py + 3, 3, pole);
        if (feature.kind === 'fence' && feature.tone) {
          const end = feature.s + 8;
          r.line(px, py, x(feature.x + centre(end) - centre(feature.s)), y(end), 1.5, pole);
        }
      }
    }
  }
  const cx = width / 2;
  const py = riderY - (ride.air ? 11 : 0);
  r.poly([cx - 8, py + 7, cx + Math.sin(ride.heading) * 12, py - 13, cx + 8, py + 7], [.28, .14, .28, 1]);
}
