import type { Renderer } from '../../../core/contract';
import type { Color } from '../../../gl/types';
import { centre, featuresAt, snow, STRIP } from './course';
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
  r.clear(colors.groomed);
  for (let s = Math.floor(near / 4) * 4; s < far; s += 4) {
    r.rect(0, y(s + 4), width, 4 * along + .3, colors[snow(ride.x, s)]);
  }
  for (let strip = Math.floor(near / STRIP); strip <= Math.floor(far / STRIP); strip++) {
    for (const feature of featuresAt(strip)) {
      const px = x(feature.x);
      const py = y(feature.s);
      if (feature.kind === 'tree') {
        const size = 7 * feature.size;
        r.poly([px - size, py + size, px, py - size * 1.45, px + size, py + size], grove);
      } else if (feature.kind === 'rock') {
        r.circle(px, py, 5 * feature.size, grove);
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
