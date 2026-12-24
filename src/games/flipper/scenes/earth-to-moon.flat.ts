/** The voyage to the Moon seen from above: the same plan as in 3D, the coast at night beyond the arch, the Moon that comes over the table. Where everything is comes from earth-to-moon.journey.ts, for both views. */
import { type Brush, type FlatTable, type FlatView, placing, PLAIN, traced } from '../flat';
import { hex, lerp, times } from '../kit';
import { arch, hour, left, smooth } from '../motion';
import table from '../tables/earth-to-moon';
import { aims, blast, CRATERS, earthrise, FORGES, GLOBES, heat, MARKS, MOON, moonDown, rings, runs, SKIES, splash } from './earth-to-moon.journey';
import { BONE, COPPER, CYAN, DUST, FIRE, HOT, IRON, NIGHT, plan, PLAN, STEEL, WHITE } from './earth-to-moon.paint';

const [SEA, STREAK, SHED, NEAR, OCEAN, LAND, BLUE, ROCK] = ['0a1830', '1d4470', '16203a', '0c1326', '3f97d8', '63c08e', '27405a', 'c4c0b4'].map(hex);
const BANDS = [-40, -6.5, -3.5].map((z) => [-40, z, 40, z, 40, 6, -40, 6]);
const LAKE = [-40, 0.4, 40, 0.4, 40, 40, -40, 40];
const SHELL = [-0.42, 0, 0.42, 0, 0.42, -0.6, 0.22, -1.08, 0, -1.25, -0.22, -1.08, -0.42, -0.6];
const HOUSE = [-0.9, 0, 0.9, 0, 0.9, -1, 0, -1.35, -0.9, -1];
const BOTH = [-1, 1] as const;
const DOORS = FORGES.map((id) => table.parts[id].p);
const [GX, GZ] = table.parts.gun.at;
const TOWER = [-5.5, 0.5] as const;

/** Made once when a round opens. */
export function earthToMoonFlat(): FlatTable {
  const move = placing();
  const skies = SKIES.map((tones) => tones.map(hex));
  const face = traced((p) => {
    p.circle(0, 0, 1.03, CYAN, 40);
    p.circle(0, 0, 1, BONE, 40);
    for (const [x, z, r] of MARKS) {
      p.circle(x / MOON.r, z / MOON.r, r / MOON.r, WHITE, 16);
      p.circle((x + r * 0.1) / MOON.r, (z + r * 0.12) / MOON.r, (r * 0.8) / MOON.r, DUST, 16);
    }
  });
  const earth = traced((p) => {
    p.circle(0, 0, 1, OCEAN, 32);
    p.fill([[-0.7, -0.2], [-0.35, -0.7], [0.15, -0.55], [0.05, -0.1], [-0.3, 0.25]], LAND);
    p.fill([[0.1, 0.2], [0.6, 0], [0.72, 0.35], [0.35, 0.75], [0.12, 0.6]], LAND);
  });
  const lamps = times(34, (i) => [(i - 16.5) * 1.25, 0.15 - 0.35 * ((i * 7) % 5) / 4] as const);
  /** The Moon: in the sky, or on its way over the table. */
  const moon = (b: Brush, view: FlatView, down: number) => {
    const [x, z, r] = view.wide ? [-9.6, 4.4, 1.7] : [0, -3, 1.45];
    face(move(b, lerp(x, MOON.x, down), lerp(z, MOON.z, down), lerp(r, MOON.r, down)));
  };

  return {
    ...PLAIN, far: hex(SKIES[0][0]), around: SEA, floor: PLAN, ink: NIGHT, frame: hex('1b2331'), trim: COPPER, shoulder: hex('27354c'), wall: hex('56657c'), target: STEEL,
    drop: IRON, bumper: COPPER, bumperTop: HOT, sling: hex('c2441c'), flipper: hex('e2571e'), band: WHITE, wire: COPPER, hole: NIGHT, trail: hex('ffa24a'),
    behind(b, view) {
      const { time } = view;
      const now = hour(view);
      const from = Math.min(3, Math.floor(now));
      for (let i = 0; i < 3; i++) b.poly(BANDS[i], b.mix(skies[from][i], skies[from + 1][i], now - from));
      const night = 1 - 0.8 * splash(view);
      for (let i = 0; i < 40; i++) b.disc(((i * 47) % 61) / 2.1 - 14.5, -7.5 + ((i * 29) % 37) / 6, 0.05 + 0.02 * (i % 3), b.withAlpha(WHITE, night * (0.6 + 0.3 * Math.sin(time * 1.3 + i * 2.7))));
      const rises = earthrise(view);
      if (rises > 0) earth(view.wide ? move(b, 9.6, 5.6 - 1.4 * rises, 1.5 * rises) : move(b, 3.7, 0.4 - 2.9 * rises, 0.95));
      if (moonDown(view) === 0) moon(b, view, 0);
      for (let i = -9; i < 10; i++) move(b, i * 1.9, 0.6, 1.1, 0.8 + 0.35 * (i & 1)).poly(HOUSE, SHED);
      for (let i = -9; i < 10; i++) {
        move(b, i * 1.9 + 0.8, 0.7, 1, 0.5 + 0.3 * (i & 1)).poly(HOUSE, NEAR);
        if (i % 3 === 0) b.line(i * 1.9 + 0.4, 0.6, i * 1.9 + 0.4, -1.9, 0.26, NEAR);
      }
      for (let i = 0; i < lamps.length; i++) b.disc(lamps[i][0], lamps[i][1], 0.07, i % 3 ? HOT : FIRE);
      b.poly(LAKE, SEA);
      for (let i = 0; i < 44; i++) {
        const x = (i % 2 ? 1 : -1) * (6.7 + ((i * 37) % 17) * 0.62) + 0.1 * Math.sin(time + i);
        const half = 0.3 + 0.12 * (i % 5);
        b.line(x - half, 1.2 + i * 0.6, x + half, 1.2 + i * 0.6, 0.07, STREAK);
      }
      // The lighthouse and its two beams.
      const [tx, tz] = TOWER;
      const called = left(view.age('tower'), 1.2);
      const angle = time * 0.9 + 5 * smooth(1 - called);
      for (const s of BOTH) b.line(tx, tz - 2.5, tx + s * 4.5 * Math.cos(angle), tz - 2.5 + 0.9 * Math.sin(angle) * s, 0.3, b.withAlpha(CYAN, 0.18 + 0.35 * called));
      b.line(tx, tz, tx, tz - 2.3, 0.62, WHITE);
      b.line(tx, tz - 0.8, tx, tz - 1.5, 0.62, hex('c2441c'));
      b.disc(tx, tz - 2.5, 0.3, HOT);
      const ends = splash(view);
      if (ends > 0) {
        const float = view.wide ? move(b, 8.4, 9.6 + 0.08 * Math.sin(time * 1.4), 1.5 * ends, 1.5 * ends, 0.3) : move(b, -2.6, 0.75 + 0.06 * Math.sin(time * 1.4), 1.2, 1.2 * ends, 0.25);
        float.poly(SHELL, WHITE);
      }
    },
    ground: traced(plan),
    things(b, view) {
      const { time } = view;
      const warm = heat(view);
      for (let i = 0; i < 4; i++) {
        const [[ax, az], [bx, bz]] = DOORS[i];
        const [x, z] = [(ax + bx) / 2, (az + bz) / 2];
        const run = Math.min(warm, runs(view, FORGES[i]));
        if (run > 0) {
          const [mx, tx] = [x * 0.7 - 0.1, GX + (x < GX ? -0.35 : 0.35)];
          b.line(x, z + 0.3, mx, 7.75, 0.2, b.withAlpha(FIRE, run));
          b.line(mx, 7.75, tx, 7.5, 0.2, b.withAlpha(FIRE, run));
          b.line(x, z + 0.3, mx, 7.75, 0.1, b.withAlpha(HOT, run));
          b.line(mx, 7.75, tx, 7.5, 0.1, b.withAlpha(HOT, run));
        }
        if (!view.on(FORGES[i])) continue;
        b.line(ax + 0.06, az, bx - 0.06, bz, 0.42, NIGHT);
        b.line(ax + 0.08, az, bx - 0.08, bz, 0.32, STEEL);
        for (let k = 1; k < 4; k++) b.disc(lerp(ax, bx, k / 4), lerp(az, bz, k / 4), 0.075, view.step === 0 ? HOT : FIRE);
      }
      // Three rings at the bottom of the gun.
      const lit = rings(view);
      for (let i = 2; i >= 0; i--) b.disc(GX, GZ, 0.24 + 0.16 * i, i < lit ? (i < 2 ? HOT : FIRE) : STEEL, 0.07);
      const fire = blast(view);
      if (fire > 0) b.disc(GX, GZ, 0.8 + 1.8 * (1 - fire), b.withAlpha(FIRE, 0.7 * fire));
      for (const id of GLOBES) {
        const [x, z] = table.parts[id].at;
        b.disc(x, z, 0.26 + 0.1 * left(view.age(id), 0.35), WHITE);
      }
      // The telescope on its legs, the sailor in his boat.
      const looks = aims(view);
      const angle = lerp(0.7, -1.5, looks) + 0.2 * arch(left(view.age('telescope'), 0.35));
      const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
      b.disc(-4.6, 11.85, 0.34, IRON);
      b.line(-4.6 - dx * 0.35, 11.85 - dz * 0.35, -4.6 + dx * 0.42, 11.85 + dz * 0.42, 0.24, COPPER);
      b.disc(-4.6 + dx * 0.44, 11.85 + dz * 0.44, 0.14, CYAN);
      const push = 0.14 * arch(left(view.age('sailor'), 0.45));
      b.line(4, 11.45, 3.7, 12.05, 0.62, hex('8a3a1c'));
      b.disc(3.86 - push, 11.78 + push, 0.25, BLUE);
      b.disc(3.86 - push, 11.72 + push, 0.17, FIRE);
      const tail = left(view.age('comet'), 1.4);
      if (tail > 0) for (let i = 0; i < 6; i++) b.disc(3.7, 3.6 + 5 * tail + 0.42 * i, 0.3 - 0.035 * i, b.withAlpha(CYAN, tail * (0.9 - 0.12 * i)));
      b.disc(3.7, 6.4 + 0.05 * Math.sin(time * 2), 0.12, CYAN);
    },
    upper(b, view) {
      moon(b, view, 1);
      for (const id of CRATERS) {
        const [x, z] = table.parts[id].at;
        const dust = left(view.age(id), 0.9);
        if (dust > 0) b.disc(x, z, 0.5 + 0.8 * (1 - dust), b.withAlpha(WHITE, 0.6 * dust));
      }
    },
    roofs(b, view) {
      const down = moonDown(view);
      if (down > 0 && down < 1) moon(b, view, down);
      const ball = view.ball();
      // The bumpers of the Moon are drawn by the view: their light is over them.
      if (down === 1) for (const id of CRATERS) {
        const [x, z] = table.parts[id].at;
        if (ball && Math.hypot(ball.x - x, ball.z - z) < 0.8) continue;
        b.disc(x, z, 0.5, ROCK);
        b.disc(x, z, 0.3, view.left(id) > 0 ? FIRE : CYAN);
      }
    },
  };
}
