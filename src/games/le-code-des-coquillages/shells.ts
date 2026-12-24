/** Six shells that differ by their outline first, then by their colour. Drawn flat here, and in the round in view3d.ts. */
import { hex, mix } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';

export const INK = hex(0x33231a);
/** Of the scallop, the turret, the star, the snail, the mussel and the urchin. */
export const TONES: readonly Color[] = [hex(0xf486b4), hex(0xf6c022), hex(0xe64a1c), hex(0x6fae4e), hex(0x31589c), hex(0x8a4fa8)];
export const LIGHTS: readonly Color[] = TONES.map((tone) => mix(tone, hex(0xffffff), 0.5));
export const DEEPS: readonly Color[] = TONES.map((tone) => mix(tone, INK, 0.45));
export const PEARL = hex(0xfdfbff);
export const PEBBLE = hex(0x5c6470);

const turnedBy = (points: readonly (readonly [number, number])[], angle: number) =>
  points.map(([x, y]) => [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)] as const);
const TILT = -0.62;
/** Outlines in a square of side 2, y down. */
const FAN = Array.from({ length: 9 }, (_, i) => {
  const angle = Math.PI * (1.08 + (0.84 * i) / 8);
  return [Math.cos(angle) * 0.92, Math.sin(angle) * 0.98 + 0.42] as const;
});
const TURRET = turnedBy([[-0.42, 0.86], [0.42, 0.86], [0.06, -1], [-0.06, -1]], -TILT);
const BANDS = [0.52, 0.18, -0.16, -0.48].map((y) => {
  const half = 0.42 - ((0.86 - y) / 1.86) * 0.36;
  return turnedBy([[-half, y + 0.05], [half, y - 0.07]], -TILT);
});
const DROP = turnedBy([[0, -0.96], [0.3, -0.62], [0.47, -0.12], [0.45, 0.38], [0.24, 0.78], [0, 0.9], [-0.24, 0.78], [-0.45, 0.38], [-0.47, -0.12], [-0.3, -0.62]], 0.6);
const INSIDE = turnedBy([[0.02, -0.7], [0.2, -0.36], [0.27, 0.08], [0.2, 0.46], [0, 0.62]], 0.6);
const BRANCH = Array.from({ length: 5 }, (_, i) => -Math.PI / 2 + (i * 2 * Math.PI) / 5);

const flat: number[][] = Array.from({ length: 11 }, () => []);
/** The outline at its place: the same arrays from one frame to the next. */
function placed(points: readonly (readonly [number, number])[], x: number, y: number, reach: number): number[] {
  const out = flat[points.length];
  points.forEach(([px, py], i) => {
    out[2 * i] = x + px * reach;
    out[2 * i + 1] = y + py * reach;
  });
  return out;
}

/** `size`: of the square that it fills. */
export function drawShell(r: Renderer, kind: number, x: number, y: number, size: number): void {
  const reach = size * 0.46;
  const rim = Math.max(1, size * 0.035);
  const [tone, light, deep] = [TONES[kind], LIGHTS[kind], DEEPS[kind]];
  if (kind === 0) {
    for (const [grown, color] of [[rim, deep], [0, tone]] as const) {
      r.poly(placed(FAN, x, y, reach + grown), color);
      for (let i = 0; i < 5; i++) r.circle(x + FAN[2 * i][0] * reach * 0.94, y + FAN[2 * i][1] * reach * 0.94, reach * 0.19 + grown, color);
      r.rect(x - reach * 0.34 - grown, y + reach * 0.42 - grown, reach * 0.68 + 2 * grown, reach * 0.34 + 2 * grown, color);
      r.poly(placed(HINGE, x, y, reach + grown), color);
    }
    for (let i = 1; i < 8; i++) r.line(x + FAN[i][0] * reach * 0.16, y + reach * 0.5, x + FAN[i][0] * reach * 0.88, y + FAN[i][1] * reach * 0.88, Math.max(1, size * 0.035), i % 2 ? light : deep);
  } else if (kind === 1) {
    r.poly(placed(TURRET, x, y, reach + rim), deep);
    r.poly(placed(TURRET, x, y, reach), tone);
    for (const [[ax, ay], [bx, by]] of BANDS) {
      r.line(x + ax * reach, y + ay * reach, x + bx * reach, y + by * reach, size * 0.05, deep);
      r.line(x + ax * reach * 0.96, y + (ay + 0.09) * reach, x + bx * reach * 0.96, y + (by + 0.09) * reach, size * 0.03, light);
    }
  } else if (kind === 2) {
    for (const [grown, color] of [[rim, deep], [0, tone]] as const) for (const angle of BRANCH) {
      for (let i = 0; i < 4; i++) r.circle(x + Math.cos(angle) * reach * (0.18 + i * 0.22), y + Math.sin(angle) * reach * (0.18 + i * 0.22) + reach * 0.06, reach * (0.31 - i * 0.055) + grown, color);
    }
    for (const angle of BRANCH) for (let i = 1; i < 4; i++) r.circle(x + Math.cos(angle) * reach * i * 0.24, y + Math.sin(angle) * reach * i * 0.24 + reach * 0.06, size * 0.024, light);
  } else if (kind === 3) {
    // Its wide mouth, on the side: not a round, like the urchin.
    const [mx, my] = [x - reach * 0.46, y + reach * 0.46];
    r.circle(mx, my, reach * 0.5 + rim, deep);
    r.circle(x + reach * 0.22, y - reach * 0.18, reach * 0.74 + rim, deep);
    r.circle(x + reach * 0.22, y - reach * 0.18, reach * 0.74, tone);
    r.circle(mx, my, reach * 0.5, light);
    r.circle(mx - reach * 0.02, my + reach * 0.02, reach * 0.33, deep);
    // A spiral, in rounds that shrink towards the middle.
    r.circle(x + reach * 0.32, y - reach * 0.22, reach * 0.5, deep);
    r.circle(x + reach * 0.32, y - reach * 0.22, reach * 0.39, light);
    r.circle(x + reach * 0.27, y - reach * 0.16, reach * 0.26, deep);
    r.circle(x + reach * 0.27, y - reach * 0.16, reach * 0.15, tone);
  } else if (kind === 4) {
    r.poly(placed(DROP, x, y, reach + rim), INK);
    r.poly(placed(DROP, x, y, reach), tone);
    for (let i = 1; i < INSIDE.length; i++) r.line(x + INSIDE[i - 1][0] * reach, y + INSIDE[i - 1][1] * reach, x + INSIDE[i][0] * reach, y + INSIDE[i][1] * reach, size * 0.05, light);
  } else {
    for (let i = 0; i < 16; i++) {
      const [across, down] = [Math.cos(i * 0.3927) * reach, Math.sin(i * 0.3927) * reach];
      r.line(x + across * 0.6, y + down * 0.6, x + across * 1.02, y + down * 1.02, Math.max(1.4, size * 0.055), deep);
    }
    r.circle(x, y, reach * 0.72 + rim, deep);
    r.circle(x, y, reach * 0.72, tone);
    for (let i = 0; i < 8; i++) for (let k = 1; k < 4; k++) r.circle(x + Math.cos(i * 0.785) * reach * k * 0.2, y + Math.sin(i * 0.785) * reach * k * 0.2, size * (0.018 + k * 0.006), PEARL);
    r.circle(x, y, reach * 0.12, PEARL);
  }
}
const HINGE = [[-0.5, 0.76], [0.5, 0.76], [0.3, 0.4], [-0.3, 0.4]] as const;

/** Outlines of what is cut out of a plate, y up. */
export const starOutline = Array.from({ length: 10 }, (_, i): [number, number] => {
  const angle = Math.PI / 2 + (i * Math.PI) / 5;
  const far = i % 2 ? 0.17 : 0.42;
  return [Math.cos(angle) * far, Math.sin(angle) * far];
});
export const fanOutline: [number, number][] = [[-0.16, -0.32], [0.16, -0.32], [0.14, -0.2], ...Array.from({ length: 11 }, (_, i): [number, number] => {
  const angle = -0.12 + (i * (Math.PI + 0.24)) / 10;
  const far = i % 2 ? 0.37 : 0.42;
  return [Math.cos(angle) * far, Math.sin(angle) * far * 0.98 - 0.06];
}), [-0.14, -0.2]];
export const dropOutline = [...DROP].reverse().map(([x, y]): [number, number] => [x * 0.45, -y * 0.45]);
