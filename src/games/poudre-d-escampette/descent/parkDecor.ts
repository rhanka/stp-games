import type { SnowSculptor } from './land';
import { clamp } from '../maths';
import { HALF_PIPE } from './parkCourse';
import type { Course } from './track';

/** Adds sculpted night-park rails, boxes, kicker lip trims, and half-pipe coping to each terrain strip. */
export function decoratePark(o: SnowSculptor, course: Course, k: number) {
  const s0 = k * course.strip;
  const end = s0 + course.strip;

  // Rails and boxes
  for (const rail of course.rails) {
    if (rail.sEnd < s0 || rail.sStart > end) continue;
    const a = Math.max(s0, rail.sStart);
    const b = Math.min(end, rail.sEnd);
    const steps = Math.max(2, Math.ceil((b - a) / 3.5));
    const isBox = rail.kind === 'box';
    const deckW = isBox ? rail.halfWidth * 1.9 : 0.16;
    const deckH = isBox ? 0.14 : 0.09;
    const accent = rail.tier === 'easy' ? 0x3ec8c4 : 0xf27d62;
    const body = isBox ? 0x1e2c44 : 0xb8c8da;

    for (let i = 0; i < steps; i++) {
      const sa = a + ((b - a) * i) / steps;
      const sb = a + ((b - a) * (i + 1)) / steps;
      const sm = (sa + sb) * 0.5;
      const t = clamp((sm - rail.sStart) / Math.max(1, rail.sEnd - rail.sStart), 0, 1);
      const drop = rail.kind === 'rail-kink' && rail.kinkAt !== undefined && t > rail.kinkAt
        ? (rail.kinkDrop ?? 0.4) * clamp((t - rail.kinkAt) / 0.18, 0, 1)
        : 0;
      const h = Math.max(0.35, rail.height - drop);
      const xa = course.centre(sa) + rail.xOffset;
      const xb = course.centre(sb) + rail.xOffset;
      const ya = course.ground(xa, sa) + h;
      const yb = course.ground(xb, sb) + h;
      const span = Math.hypot(xb - xa, sb - sa);
      const pitch = Math.atan2(yb - ya, span);
      const yaw = Math.atan2(xb - xa, -(sb - sa));

      o.at((xa + xb) * 0.5, (ya + yb) * 0.5, -sm, yaw);
      o.paint(body, isBox ? 'satin' : 'steel').box(0, 0, 0, deckW, deckH, Math.hypot(span, yb - ya) + 0.04, pitch);
      if (isBox) {
        for (const side of [-1, 1]) {
          o.paint(accent, 'steel', 0.45).box(side * (deckW * 0.48), 0.02, 0, 0.08, 0.16, Math.hypot(span, yb - ya) + 0.04, pitch);
        }
      } else {
        o.paint(accent, 'matte', 0.5).box(0, -0.05, 0, 0.07, 0.05, Math.hypot(span, yb - ya) + 0.02, pitch);
      }
      // Vertical stanchion post anchored into the snow
      if (i % 2 === 0) {
        const xm = course.centre(sm) + rail.xOffset;
        const gy = course.ground(xm, sm);
        o.at(xm, gy + h * 0.5, -sm);
        o.paint(0x283549, 'steel').box(0, 0, 0, isBox ? deckW * 0.72 : 0.10, h, 0.12);
      }
    }
  }

  // Kicker and quarter-pipe lip markers so every takeoff pops cleanly at night from 40+ m.
  for (const pad of course.jumps) {
    if (pad.s < s0 || pad.s >= end) continue;
    const x = course.centre(pad.s) + pad.xOffset;
    const y = course.ground(x, pad.s);
    const lipColor = pad.tier === 'easy' ? 0x4ad6cf : 0xff8d5c;
    o.at(x, y + 0.04, -pad.s);
    o.paint(lipColor, 'matte', 0.75).box(0, 0, 0, pad.halfWidth * 1.92, 0.09, 0.24);
  }

  // Half-pipe glowing coping lines along left & right walls.
  if (end > HALF_PIPE.sStart && s0 < HALF_PIPE.sEnd) {
    const a = Math.max(s0, HALF_PIPE.sStart);
    const b = Math.min(end, HALF_PIPE.sEnd);
    const steps = Math.max(2, Math.ceil((b - a) / 6));
    for (const side of [-1, 1]) {
      const col = side < 0 ? 0x4ad6cf : 0xff8d5c;
      for (let i = 0; i < steps; i++) {
        const sa = a + ((b - a) * i) / steps;
        const sb = a + ((b - a) * (i + 1)) / steps;
        const sm = (sa + sb) * 0.5;
        const xa = course.centre(sa) + side * HALF_PIPE.halfSpan;
        const xb = course.centre(sb) + side * HALF_PIPE.halfSpan;
        const ya = course.ground(xa, sa) + 0.08;
        const yb = course.ground(xb, sb) + 0.08;
        const span = Math.hypot(xb - xa, sb - sa);
        o.at((xa + xb) * 0.5, (ya + yb) * 0.5, -sm, Math.atan2(xb - xa, -(sb - sa)));
        o.paint(col, 'matte', 0.7).box(0, 0, 0, 0.22, 0.14, Math.hypot(span, yb - ya) + 0.05, Math.atan2(yb - ya, span));
      }
    }
  }
}
