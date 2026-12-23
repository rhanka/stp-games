/**
 * Around the World in Eighty Days seen from above: the floor of the trunk as in 3D, the planet that turns beyond the arch, and on the table the train,
 * the steamer, the days that pass. Where everything is comes from eighty-days.journey.ts, for both views.
 */
import { mix, withAlpha } from '../../../gl/color';
import { type FlatTable, PLAIN, shape, traced } from '../flat';
import { along, hex, RAD, sideAt, times } from '../kit';
import { left, smooth } from '../motion';
import table from '../tables/eighty-days';
import type { Place } from '../tables/types';
import { CROSSING, day, east, SKIES, stamped, steamer, tips, TRACK, train, way } from './eighty-days.journey';
import { date, DAYS, INKS, lining, MAP, onRoute, print, RIM } from './eighty-days.paint';

const [IVORY, INK, BRASS, RED, GLOW, HIDE, SNOW, WOOD, QUAY, HOT, GREEN] = ['f3e6c8', '23161a', 'dba94e', 'b3261e', 'ffd27a', '7c6e68', 'f4f8fc', '7e4224', '8d8378', 'ff5a3a', '1f6a4c'].map(hex);
const LANDS = ['6d9a55', 'd8a452', '1f7f8c', 'f4f8fc'].map(hex);
/** What stands on the planet: degrees after London, half of its width, its height and its colour, then the same for its top, which ends in a point. */
const SIGHTS = ([
  [6, 0.22, 1, 'd9bd86', 0.28, 0.6, '4c5a63'], [-24, 0.8, 0.6, 'a4553a', 0.9, 0.5, '4a4f5c'], [24, 0.8, 0.6, 'c08a5a', 0.9, 0.5, '4a4f5c'], [-9, 0.45, 0.6, 'e6dcc6', 0.45, 0.6, '6d8390'],
  [90, 0.8, 0.7, 'f6ecd9', 0.45, 0.9, 'f6ecd9'], [112, 0.5, 0.4, 'cf6f52', 0.4, 0.9, 'cf6f52'], [70, 0.05, 1, '8a6a45', 0.5, 0.4, '4f8a34'],
  [172, 1.1, 0.4, '5f7f86', 1, 1.3, 'f4f8fc'], [150, 0.4, 0.15, '7a4a2c', 0.3, 0.9, 'f3e3bd'],
  [246, 1, 0.3, '77879a', 0.9, 1.2, 'dfe8f2'], [268, 0.4, 0.4, '8a5a38', 0.5, 0.4, 'f4f8fc'], [284, 0.06, 0.2, '5f4634', 0.4, 1.1, '2f6a55'],
] as const).map(([a, half, tall, color, top, more, over]) => ({ a, body: [-half, 0, half, 0, half, tall, -half, tall], color: hex(color), top: [-top, tall, top, tall, 0, tall + more], over: hex(over) }));
const CALENDAR: Place = [-3.1, 1.35];

/** Made once when a round opens. */
export function eightyDaysFlat(): FlatTable {
  const prints = INKS.map((_, n) => traced((p) => print(p, n)));
  const dates = times(81, (n) => traced((p) => date(p, n, CALENDAR)));
  const skies = SKIES.map((tones) => tones.map(hex));
  const at: [number, number, number, number] = [0, 0, 0, 0];

  return {
    ...PLAIN, far: skies[0][0], around: QUAY, floor: hex('6b1e2c'), ink: INK, frame: WOOD, trim: BRASS, shoulder: hex('66331d'), wall: hex('9a5a34'), target: BRASS, sling: hex('1f3b5c'),
    drop: RED, bumper: hex('7a2430'), bumperTop: GLOW, flipper: hex('1f5f6b'), ramp: hex('c79a62'), wire: hex('e0b86a'), hole: hex('180d10'), trail: GLOW,
    behind(b, view) {
      const round = way(view);
      const from = Math.min(3, Math.floor(round));
      for (let i = 0; i < 3; i++) b.poly([-40, 2.6 * i - 40 * +!i, 40, 2.6 * i - 40 * +!i, 40, 5, -40, 5], mix(skies[from][i], skies[from + 1][i], round - from));
      const night = smooth((round - 3.3) / 0.6);
      if (night > 0) for (let i = 0; i < 30; i++) b.disc(((i * 47) % 61) / 2.2 - 14, ((i * 29) % 37) / 6 - 5, 0.05, withAlpha(SNOW, night));
      // The planet, a wheel around the arch, then the planks of the quay before it.
      for (let i = 0; i < 36; i++) shape(b, 0, 5, (i * 10 - 40 - 90 * round) * RAD, [-0.58, 5, 0.58, 5, 0.58, 6.25, -0.58, 6.25], LANDS[Math.floor(i / 9)]);
      for (const { a, body, color, top, over } of SIGHTS) {
        const angle = (a - 90 * round) * RAD;
        shape(b, 6.2 * Math.sin(angle), 5 - 6.2 * Math.cos(angle), angle, body, color);
        shape(b, 6.2 * Math.sin(angle), 5 - 6.2 * Math.cos(angle), angle, top, over);
      }
      b.poly([-40, 4, 40, 4, 40, 40, -40, 40], QUAY);
      for (let x = -45; x < 45; x += 1.5) b.line(x, 4, x, 40, 0.06, mix(QUAY, INK, 0.3));
    },
    ground: traced(lining),
    things(b, view) {
      const round = way(view);
      const lon = east(round);
      // The days that have passed, the hand of the map, the traveller.
      for (let i = 0; i < 80 && (i * 360) / 79 <= lon + 0.01; i++) b.disc(...DAYS[i], 0.075, HOT);
      shape(b, ...MAP, Math.PI - lon * RAD, [-0.075, 0, 0.075, 0, 0.02, RIM - 0.42, -0.02, RIM - 0.42], BRASS);
      b.disc(...MAP, 0.16, BRASS);
      b.disc(...onRoute(lon), 0.18, HOT);
      prints.forEach((show, i) => stamped(view, `stamp${i + 1}`) && show(b));
      shape(b, CALENDAR[0], CALENDAR[1], 0, [-0.66, -0.45, 0.66, -0.45, 0.66, 0.45, -0.66, 0.45], INK);
      dates[day(view)](b);
      for (const id of ['lantern1', 'lantern2', 'lantern3'] as const) b.disc(...table.parts[id].at, 0.2 + 0.08 * view.hit(id), IVORY);
      // The gong, which trembles; the elephant, which lifts its trunk; the sledge, which slides on the snow.
      b.disc(-4.55, 11.4, 0.36 + 0.08 * left(view.age('gong'), 1.4) * Math.abs(Math.sin(view.time * 13)), BRASS);
      b.disc(-4.55, 11.4, 0.14, IVORY);
      const lift = 0.5 * left(view.age('elephant'), 1.6);
      b.disc(-6.4, 5.2, 1.3, hex('c99a55'));
      b.disc(-6.3, 4.6, 0.52, HIDE);
      b.disc(-6.3, 5, 0.52, HIDE);
      for (const x of [-6.68, -5.92]) b.disc(x, 5.6, 0.26, HIDE);
      b.line(-6.3, 5.7, -6.3 + lift, 6.5 - lift, 0.18, HIDE);
      b.disc(-6.3, 5.6, 0.32, mix(HIDE, IVORY, 0.2));
      b.line(-6.6, 4.75, -6, 4.75, 0.6, RED);
      const slid = view.age('sledge');
      const run = 1.6 * smooth(slid / 0.7) * (1 - smooth((slid - 1.2) / 1.4));
      b.disc(6.5, 5.2, 1.2, SNOW);
      for (const x of [6, 6.45]) b.line(x, 6 - run, x, 4.9 - run, 0.1, WOOD);
      b.poly([6.1, 5 - run, 6.1, 5.9 - run, 6.75, 5.7 - run], RED);
      // The rails and their sleepers, the wagon that leans to let the ball out, the engine.
      const { points, at: far } = TRACK;
      for (let i = 0; i + 1 < points.length; i++) if (far[i] > 1.1) {
        const [[x, , z], [px, , pz], [nx, nz]] = [points[i], points[i + 1], sideAt(points, i)];
        b.line(x - 0.34 * nx, z - 0.34 * nz, x + 0.34 * nx, z + 0.34 * nz, 0.1, WOOD);
        for (const s of [-0.2, 0.2]) b.line(x + s * nx, z + s * nz, px + s * nx, pz + s * nz, 0.05, IVORY);
      }
      for (const [ahead, color] of [[0, RED], [1.14, GREEN]] as const) {
        along(TRACK, train(view) + ahead, at);
        const lean = ahead ? 0.32 : 0.32 - 0.25 * tips(view);
        shape(b, at[0], at[2], -at[3], [-0.5, -0.32, 0.5, -0.32, 0.5, lean, -0.5, lean], color);
        shape(b, at[0], at[2], -at[3], ahead ? [0.15, -0.14, 0.42, -0.14, 0.42, 0.14, 0.15, 0.14] : [-0.4, -0.22, 0.4, -0.22, 0.4, lean - 0.1, -0.4, lean - 0.1], INK);
      }
      // The steamer, its wheels and its funnel.
      along(CROSSING, steamer(view), at);
      const [x, , z] = at;
      for (const s of [-0.5, 0.5]) b.line(x + 0.5, z + s, x + 1.2, z + s, 0.22, RED);
      shape(b, x + 0.72, z, 0, [-1.4, 0, -1, 0.42, 0.6, 0.42, 1.5, 0, 0.6, -0.42, -1, -0.42], INK);
      b.line(x - 0.3, z, x + 1.5, z, 0.4, IVORY);
      b.disc(x + 1, z, 0.2, RED);
      for (let i = 0; i < 4; i++) {
        const t = (view.time * 0.4 + i / 4) % 1;
        b.disc(x + 1 - t, z - t, 0.15 + 0.35 * t, withAlpha(IVORY, 0.6 * (1 - t)));
      }
    },
  };
}
