import type { Renderer } from '../../../core/contract';
import type { Color } from '../../../gl/types';
import { COMBE_COURSE } from './course';
import type { Ride } from './rules';
import { contactRadius, type Course } from './track';

const dayColors = {
  groomed: [.89, .94, .98, 1], powder: [.97, .98, 1, 1],
  ice: [.70, .83, .94, 1], crust: [.84, .89, .95, 1],
} satisfies Record<string, Color>;
const nightColors = {
  groomed: [.15, .22, .34, 1], powder: [.10, .16, .27, 1],
  ice: [.20, .30, .44, 1], crust: [.14, .20, .32, 1],
} satisfies Record<string, Color>;
const grove = [.18, .34, .44, 1] as const;
const pole = [.65, .24, .21, 1] as const;
const cliffColor = [.34, .40, .49, 1] as const;
const lipColor = [.92, .68, .24, 1] as const;
const easyColor = [.20, .72, .68, 1] as const;
const railColor = [.78, .86, .94, 1] as const;

/** Flat view of the same course, including the same obstacles, jumps, rails and snow boundaries. */
export function drawMap(r: Renderer, ride: Ride, width: number, height: number, course: Course = COMBE_COURSE) {
  const colors = course.night ? nightColors : dayColors;
  const across = Math.min(width / 42, 16);
  const along = height / 106;
  const riderY = height * .72;
  const cx = width * .5;
  const x = (u: number) => cx + (u - ride.x) * across;
  const y = (s: number) => riderY - (s - ride.s) * along;
  const far = ride.s + riderY / along;
  const near = ride.s - (height - riderY) / along;
  const extent = width / across / 2 + course.halfWidth + 12;
  r.clear(colors.powder);
  const band = (lo: number, hi: number, a: number, b: number, color: Color) => {
    const quad: number[] = [];
    for (const [s, u] of [[lo, a], [lo, b], [hi, b], [hi, a]]) quad.push(x(course.centre(s) + u), y(s));
    r.poly(quad, color);
  };
  for (let lo = near; lo < far; lo += 4) {
    const hi = Math.min(lo + 4, far);
    band(lo, hi, -course.powderEdge, course.powderEdge, colors.groomed);
    const mid = (lo + hi) * .5;
    for (const { surface, start, entry, end, exit } of course.snowBands) {
      const enter = (mid - start) / entry, leave = (mid - end) / exit;
      const from = Math.max(-extent, entry < 0 ? enter : -Infinity, exit > 0 ? leave : -Infinity);
      const to = Math.min(extent, entry > 0 ? enter : Infinity, exit < 0 ? leave : Infinity);
      if (from < to) band(lo, hi, from, to, colors[surface]);
    }
    for (const edge of [-course.halfWidth, course.halfWidth]) {
      r.line(x(course.centre(lo) + edge), y(lo), x(course.centre(hi) + edge), y(hi), 2, pole);
    }
  }
  for (const pad of course.jumps) {
    if (pad.s < near - 12 || pad.s > far + 12) continue;
    const centreX = x(course.centre(pad.s) + pad.xOffset);
    const col = pad.kind === 'cliff' ? cliffColor : pad.tier === 'easy' ? easyColor : lipColor;
    r.line(centreX - pad.halfWidth * across, y(pad.s), centreX + pad.halfWidth * across, y(pad.s), 3, col);
  }
  for (const rail of course.rails) {
    if (rail.sEnd < near || rail.sStart > far) continue;
    const col = rail.tier === 'easy' ? easyColor : railColor;
    r.line(x(course.centre(rail.sStart) + rail.xOffset), y(rail.sStart), x(course.centre(rail.sEnd) + rail.xOffset), y(rail.sEnd), rail.kind === 'box' ? 5 : 3, col);
  }
  if (course.length >= near && course.length <= far) for (let u = -10; u < 10; u += 2) {
    band(course.length - .8, course.length + .8, u, u + 2, u % 4 ? colors.powder : grove);
  }
  for (let strip = Math.floor(near / course.strip); strip <= Math.floor(far / course.strip); strip++) {
    for (const feature of course.featuresAt(strip)) {
      if (feature.kind === 'cliff') continue;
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
          r.line(px, py, x(feature.x + course.centre(end) - course.centre(feature.s)), y(end), 1.5, pole);
        }
      }
    }
  }
  const py = riderY - (ride.air ? 11 : 0);
  r.poly([cx - 8, py + 7, cx + Math.sin(ride.heading) * 12, py - 13, cx + 8, py + 7], [.28, .14, .28, 1]);
}
