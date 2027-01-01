/** How deep the second table is at each moment. Both views read it here, so that one can take the place of the other in the middle of the dive. */
import type { Color } from '../../../gl/types';
import { arcOf, blend, dice, hex, lerp, type Painter, RAD, times, TURN } from '../kit';
import { smooth } from '../motion';
import { curve } from '../physics';
import type { Place, Point } from '../tables/types';
import type { TableView } from './types';

export type Dive = Pick<TableView, 'time' | 'step' | 'told' | 'on' | 'left' | 'riding'>;

export const WHIRL: Place = [-0.5, 9.7];
export const GAUGE: Place = [-0.4, 16.4];
export const CORALS = ['ff6a5a', 'ffab45', 'ee5a9c', 'b57ae8', 'ffd05a'].map(hex);
export const JELLIES = [['jelly1', 1, 2.75, 'ff4f9e'], ['jelly2', 2.45, 3.35, '6f82ff'], ['jelly3', 1.55, 4.85, '22d3e0']] as const;
export const ROUTE: readonly Point[] = [
  [4, 0, 13.6], [2.9, 0, 13], [1.75, 0, 11.9], [1.9, 0, 10.2], [2.3, 0, 8.6], [1.5, 0, 7.4],
  [-0.2, 0, 7], [-1.7, 0, 7.6], [-2.8, 0, 9.1], [-3.1, 0, 10.6], [-2.3, 0, 12.2], [-0.6, 0, 12.75], [1, 0, 13.4],
];
export const FISH = [[1.7, 12.5, 0.5], [2.15, 12.8, 0.42], [1.75, 13.05, 0.36], [-1.9, 13.4, 0.42], [-2.35, 13.65, 0.34], [-2.6, 19.7, 0.5], [2.2, 19.4, 0.5]] as const;
export const hullHalf = (share: number) => Math.max(0, 1 - Math.abs(share) ** 2.5) ** 0.72;
export const [
  SHALLOW, WATER, DEEP_BLUE, GOLD, LINE, FOAM, IRON, BRASS, MARBLE, SKIN,
  RED_NEEDLE, EYE_GLOW, NACRE, SLING_C, FLIP_C, BAND_C, TRAIL_C, DEEP_SEA, DIAL_C,
] = [
  '2a9296', '14697f', '0a2a50', 'e2b35a', '6cc4c4', 'bfe9e4', '12303c', 'dba94e', 'c9cbb4', 'b5483f',
  'd8361f', 'ffe08a', 'fbf6ee', 'c4513f', 'f06a1f', 'fff0d8', '8fe8f2', '0c3a5c', 'efe4c8',
].map(hex);

/** Seconds: from the hatch to the deep, and back to the light. */
const [DOWN, UP] = [2.6, 1.6];

/** What a ride brings little by little; at once with reduced motion, where the time of the view stands still. */
export const aboard = ({ time }: Dive, share: number) => (time === 0 ? 1 : smooth(share));
/** From 0 to 1: it goes down with the ball in the salon, once the monster was found, and comes up at the end. */
export function depth(view: Dive): number {
  if (view.told >= 0) return 1 - smooth(view.told / UP);
  if (view.step > 0) return 1;
  const ball = view.left('plates') === 0 ? view.riding('salon') : undefined;
  return ball ? aboard(view, ball.wait / DOWN) : 0;
}
/** Angle of the needle of the gauge: the lagoon, the wonders, then deeper; mad in the whirlpool. */
export const needle = (view: Dive) => (225 - 270 * lerp(0.12, view.step === 1 ? 0.62 : 0.9, depth(view))) * RAD + (view.on('swirl') ? 0.25 * Math.sin(view.time * 5) : 0);

/** One arm of the whirlpool, wide in its middle. */
export function spiral(p: Painter, [x, z]: Place, arm: number, color: Color, from = 0.42, to = 1.97) {
  const steps = p.cut > 1 ? 13 : 26;
  const side = (wide: number) => times(steps + 1, (i): Place => {
    const t = i / steps;
    const [d, a] = [lerp(from, to, t ** 0.9), (arm * TURN) / 6 + 5.4 * Math.log(1 + 1.6 * t) + wide * (0.05 + 0.16 * Math.sin(t * Math.PI))];
    return [x + Math.cos(a) * d, z + Math.sin(a) * d];
  });
  const [a, b] = [side(-1), side(1)];
  for (let i = 0; i + 1 < a.length; i++) p.fill([a[i], a[i + 1], b[i + 1], b[i]], color);
}

/** Blue enamel: depths, the way of the ship, a net of light, a gauge. Used in both 3D and 2D. */
export function chart(p: Painter) {
  const round = p.cut > 1 ? 30 : 72;
  const inside = (places: Place[]) => places.map(([x, z]): Place => [Math.max(-4.96, Math.min(4.96, x)), Math.min(21.3, z)]);
  p.fill([...arcOf([0, 5], 5, 180, 0, 44), [5, 21.4], [-5, 21.4]], SHALLOW, [0, 8]);
  // Deeper and deeper towards the whirlpool.
  for (let i = 0; i < 8; i++) {
    const ring = inside(times(round, (k): Place => {
      const a = (k * TURN) / round;
      const d = 1 + 0.16 * (Math.sin(a * 2 + 1) * 0.6 + Math.sin(a * 3 + 4) * 0.5 + Math.sin(a * 5 + 2) * 0.3);
      return [WHIRL[0] + Math.cos(a) * (5.7 - i * 0.56) * d, WHIRL[1] + 1 - i * 0.14 + Math.sin(a) * (10 - i * 1.13) * d];
    }));
    const tone = i < 3 ? blend(SHALLOW, WATER, (i + 1) / 3) : blend(WATER, DEEP_BLUE, (i - 2) / 5);
    for (let k = 0; k < round; k++) p.fill([WHIRL, ring[k], ring[(k + 1) % round]], tone);
    p.path(ring, 0.035, blend(tone, LINE, 0.5), true);
  }
  // The net of light that waves draw on a sea floor.
  if (p.cut < 2) {
    const chance = dice(5);
    const net = times(22, (j) => times(11, (i): Place => [-5 + i + chance(-0.32, 0.32), j + chance(-0.32, 0.32)]));
    const light = blend(WATER, hex('4fb4c0'), 0.32);
    for (let j = 0; j < 22; j++) for (let i = 0; i < 11; i++) {
      const [x, z] = net[j][i];
      for (const to of [net[j][i + 1], net[j + 1]?.[i]]) {
        if (!to || [[x, z], to].some(([a, b]) => Math.abs(a) > 4.94 || b > 21.3 || b < 0.1 || (b < 5 && Math.hypot(a, b - 5) > 4.94)) || chance() < 0.25) continue;
        p.path([[x, z], [(x + to[0]) / 2 + chance(-0.12, 0.12), (z + to[1]) / 2 + chance(-0.12, 0.12)], to], chance(0.015, 0.05), light);
      }
    }
  }
  // The whirlpool sleeps in the middle of the chart until the last step.
  for (let arm = 0; arm < 6; arm++) spiral(p, WHIRL, arm, blend(DEEP_BLUE, arm % 2 ? FOAM : GOLD, arm % 2 ? 0.3 : 0.5));
  p.circle(...WHIRL, 0.44, DEEP_BLUE);
  for (const radius of [0.46, 2.02]) p.path(arcOf(WHIRL, radius, 0, 354, 59), 0.05, GOLD, true);
  // The way of the ship: gold dots and stops.
  const way = curve(ROUTE, 0.24);
  for (const [x, , z] of way) p.circle(x, z, 0.05, GOLD, 8);
  for (const share of [0, 0.17, 0.36, 0.55, 0.78, 1]) {
    const [x, , z] = way[Math.round(share * (way.length - 1))];
    p.circle(x, z, 0.17, GOLD, 16);
    p.circle(x, z, 0.1, DEEP_BLUE, 12);
  }
  const fish = hex('7cc7c4');
  for (const [x, z, s] of FISH) {
    p.fill(times(14, (i): Place => [x + Math.cos((i * TURN) / 14) * 0.5 * s, z + Math.sin((i * TURN) / 14) * 0.2 * s]), fish);
    p.fill([[x - 0.42 * s, z], [x - 0.8 * s, z - 0.22 * s], [x - 0.8 * s, z + 0.22 * s]], fish);
  }
  // The gauge of depth: its needle moves.
  const [x, z] = GAUGE;
  p.circle(x, z, 1.24, GOLD, 40);
  p.circle(x, z, 1.13, hex('10303c'), 40);
  p.circle(x, z, 1.05, DIAL_C, 40);
  for (let i = 0; i < 5; i++) p.path(arcOf(GAUGE, 0.74, 225 - 54 * i - 2, 225 - 54 * (i + 1) + 2, 8), 0.2, blend(hex('8fd8dc'), hex('0c3557'), i / 4));
  for (let i = 0; i <= 20; i++) {
    const [s, c] = [Math.sin((225 - 13.5 * i) * RAD), Math.cos((225 - 13.5 * i) * RAD)];
    p.line(x + c * (i % 4 ? 0.95 : 0.89), z - s * (i % 4 ? 0.95 : 0.89), x + c, z - s, i % 4 ? 0.025 : 0.05, hex('10303c'));
  }
}
