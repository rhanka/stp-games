import type { Renderer } from '../../../core/contract';
import type { Color } from '../../../gl/types';
import type { SceneLook } from '../../../gl3d/types';
import { clamp } from '../maths';
import { Sculptor } from '../sculptor';
import { SKIES } from '../sky';
import { formatTrickName, type TrickLabels } from './hud';
import type { SnowSculptor } from './land';
import type { MapExtra } from './map';
import { HALF_PIPE } from './parkCourse';
import { DescentRenderer, drawModel } from './render';
import type { Ride } from './rules';
import type { Course, JumpPad, Surface } from './track';
import type { TrickAward } from './tricks';
import type { NightScene, ViewExtras } from './view';

export interface ParkTrickLabels extends TrickLabels {
  readonly railFlat: string;
  readonly railKink: string;
  readonly box: string;
}

const DEG = Math.PI / 180;
const nightLook: SceneLook = {
  whole: true,
  mood: {
    ...SKIES.night.mood, exposure: 0.95, vignette: 0.18,
    key: { direction: [0.42, 0.68, -0.45], color: [1.05, 1.12, 1.26], soft: 0.16 },
    sky: [0.06, 0.11, 0.24], bounce: [0.10, 0.16, 0.28],
    rim: { direction: [-0.58, 0.45, 0.66], color: [0.44, 0.54, 0.74] },
    haze: { ...SKIES.night.mood.haze!, color: [0.05, 0.09, 0.20], start: 42, density: 0.0048, most: 0.78 },
  },
};

export class ParkRenderer extends DescentRenderer {
  protected override descentShaders(vertex: string, fragment: string): [string, string] {
    const [v, f] = super.descentShaders(vertex, fragment);
    return [v, f.replace(
      'vec3 ambient = mix(vec3(.28, .39, .57), vec3(.57, .66, .77), side);',
      `float night = smoothstep(0.0, 0.14, keyColor.b - keyColor.r);
    float flood = mix(1.0, .58 + .52 * (.5 + .5 * cos(p.y * .19635)) * (1.0 - smoothstep(9.0, 24.0, abs(p.x))), night);
    vec3 ambient = mix(mix(vec3(.28, .39, .57), vec3(.57, .66, .77), side), mix(vec3(.11, .18, .33), vec3(.34, .44, .62), side), night);`,
    ).replace(
      'vec3 litSnow = surface * (ambient + keyColor * side * .68)',
      'vec3 litSnow = surface * (ambient + keyColor * side * .68) * flood',
    ).replace(
      '+ glint * vec3(.75, .86, .96);',
      '+ glint * vec3(.75, .86, .96) * flood;',
    ).replace(
      'vec3 fogged = mix(litSnow, vec3(.45, .58, .71), min(.74, 1.0 - exp(-max(snowDepth - 37.0, 0.0) * .006)));',
      'vec3 fogged = mix(litSnow, mix(vec3(.45, .58, .71), vec3(.05, .09, .20), night), min(.78, 1.0 - exp(-max(snowDepth - 37.0, 0.0) * .006)));',
    )];
  }
}

export function parkNight(): NightScene {
  const o = new Sculptor(256);
  const count = 18;
  const r = 420;
  for (let i = 0; i < count; i++) {
    const a0 = (-85 + (170 * i) / count) * DEG;
    const a1 = (-85 + (170 * (i + 1)) / count) * DEG;
    const am = (a0 + a1) * 0.5;
    const peakH = 85 + 72 * ((Math.sin(i * 2.3 + 0.7) * 0.5 + 0.5) ** 0.8);
    const [x0, z0] = [Math.sin(a0) * r, -Math.cos(a0) * r];
    const [x1, z1] = [Math.sin(a1) * r, -Math.cos(a1) * r];
    const [xm, zm] = [Math.sin(am) * (r * 0.96), -Math.cos(am) * (r * 0.96)];
    o.paint(i % 2 ? 0x16294a : 0x1f355c);
    const v0 = o.vertex(x0, -60, z0, 0.2, 0.4, 0.9);
    const v1 = o.vertex(x1, -60, z1, -0.2, 0.4, 0.9);
    const vt = o.vertex(xm, peakH, zm, 0, 0.6, 0.8);
    o.triangle(v0, v1, vt);
  }
  const peaks = o.model();
  return {
    look: nightLook,
    draw(r3, eyeX, y, eyeS) {
      r3.push();
      r3.translate(eyeX * 0.85, y - 10, -eyeS);
      drawModel(r3, 'descent-night-peaks', peaks);
      r3.pop();
    },
  };
}

/** Adds sculpted night-park floodlights, rails, boxes, kicker lip trims, and half-pipe coping to each terrain strip. */
export function decoratePark(o: SnowSculptor, course: Course, k: number) {
  const s0 = k * course.strip;
  const end = s0 + course.strip;

  for (const feature of course.featuresAt(k)) {
    if (feature.kind !== 'light') continue;
    const { x, s } = feature;
    const side = Math.sign(x - course.centre(s)) || 1;
    o.at(x, course.ground(x, s), -s);
    o.paint(0x1f2735, 'steel').box(0, 4.1, 0, .20, 8.2, .20);
    o.paint(0x283244, 'steel').box(-side * .85, 7.85, 0, 1.7, .14, .16);
    o.paint(0xf3f7ff, 'matte', 1.4).box(-side * 1.35, 7.72, 0, .95, .26, .42);
  }

  for (const rail of course.rails ?? []) {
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
      if (i % 2 === 0) {
        const xm = course.centre(sm) + rail.xOffset;
        const gy = course.ground(xm, sm);
        o.at(xm, gy + h * 0.5, -sm);
        o.paint(0x283549, 'steel').box(0, 0, 0, isBox ? deckW * 0.72 : 0.10, h, 0.12);
      }
    }
  }

  for (const pad of course.jumps) {
    if (pad.s < s0 || pad.s >= end) continue;
    const x = course.centre(pad.s) + pad.xOffset;
    const y = course.ground(x, pad.s);
    const lipColor = pad.tier === 'easy' ? 0x4ad6cf : 0xff8d5c;
    o.at(x, y + 0.04, -pad.s);
    o.paint(lipColor, 'matte', 0.75).box(0, 0, 0, pad.halfWidth * 1.92, 0.09, 0.24);
  }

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

export const parkViewExtras: ViewExtras = {
  decorate: decoratePark,
  night: parkNight,
  sideView: (r) => (r.railId ? 0.65 : 0),
  pose(r, pose) {
    if (!r.railId) return;
    pose.railAngle = r.craft === 'board' ? Math.PI * 0.5 : 1.12;
    pose.railBalance = r.railBalance ?? 0;
  },
};

const nightColors: Readonly<Record<Surface, Color>> = {
  groomed: [.15, .22, .34, 1], powder: [.10, .16, .27, 1],
  ice: [.20, .30, .44, 1], crust: [.14, .20, .32, 1],
};
const easyColor = [.20, .72, .68, 1] as const;
const railColor = [.78, .86, .94, 1] as const;

export const parkMapExtra: MapExtra = {
  colors: nightColors,
  padColor: (pad: JumpPad) => (pad.tier === 'easy' ? easyColor : undefined),
  overlay(r, course, x, y, near, far) {
    for (const rail of course.rails ?? []) {
      if (rail.sEnd < near || rail.sStart > far) continue;
      const col = rail.tier === 'easy' ? easyColor : railColor;
      r.line(x(course.centre(rail.sStart) + rail.xOffset), y(rail.sStart), x(course.centre(rail.sEnd) + rail.xOffset), y(rail.sEnd), rail.kind === 'box' ? 5 : 3, col);
    }
  },
};

export function formatParkTrick(award: TrickAward, labels: TrickLabels): string {
  const park = labels as ParkTrickLabels;
  const air = formatTrickName(award, labels);
  if (!award.railKind) return air;
  const rail = award.railKind === 'box' ? park.box : award.railKind === 'rail-kink' ? park.railKink : park.railFlat;
  return air ? `${rail} + ${air}` : rail;
}

export function drawRailMeter(r: Renderer, ride: Readonly<Ride>, width: number, y: number) {
  if (!ride.railId) return;
  const mw = Math.min(130, width - 260);
  if (mw < 70) return;
  const mx = (width - mw) / 2;
  const my = y + 16;
  r.rect(mx, my, mw, 12, [.07, .16, .23, .92], { radius: 6 });
  r.rect(mx + mw * 0.48, my + 2, mw * 0.04, 8, [.35, .86, .76, .9], { radius: 2 });
  const pos = clamp(ride.railBalance ?? 0, -1, 1);
  const danger = Math.abs(pos) > 0.65;
  r.circle(mx + mw * (0.5 + pos * 0.42), my + 6, 5.5, danger ? [.96, .35, .33, 1] : [1, .86, .38, 1]);
}
