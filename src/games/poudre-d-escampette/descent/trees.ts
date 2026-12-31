import { chance } from '../../../core/random';
import { mix } from '../far3d';
import { Sculptor } from '../sculptor';
import { COMBE_COURSE } from './course';
import { treeHeight, type Course, type Feature } from './track';

/** Irregular, overlapping boughs with rounded caps and a dark skirt under the snow. */
export function drawSpruce(o: Sculptor, tree: Feature, close: boolean, course: Course = COMBE_COURSE) {
  const { x, s, size, tone } = tree;
  const height = treeHeight(tree) / size;
  const seed = Math.round(s * 413 + x * 7);
  const bend = (tone - .38) * 1.9;
  o.at(x, course.ground(x, s) - .11, -s, tone * 6.28, size);
  o.paint(0x4c4942).ring(.19, 0, .105, height * .51, 5);
  const tiers = close ? 8 : 5;
  const spokes = close ? 14 : 8;
  const rings = [[.08, .005, 1], [.42, .46, .63], [.76, .63, .34], [1, .05, -0.02], [.60, -.14, -.13]];
  for (let tier = 0; tier < tiers; tier++) {
    const level = .11 + tier * .77 / tiers + .045 * (chance(seed, tier, 83) - .5);
    const crown = (1 - level) ** .91 * (1.68 + tone * .56);
    const y = height * level;
    const uplift = height * (tier === tiers - 1 ? .25 : .15);
    const snow = mix(0xc4d9ed, 0xf9f9f1, chance(seed, tier, 3));
    const foliage = mix(0x16382f, 0x2c564a, tone);
    const first = o.vertices;
    for (const [spread, cap, lift] of rings) {
      for (let i = 0; i < spokes; i++) {
        const a = i / spokes * 2 * Math.PI + tier * .79;
        const [dx, dz] = [Math.cos(a), Math.sin(a)];
        const lobe = (i % 2 ? .67 : 1.13) + .47 * chance(seed + tier, i, 17);
        const width = spread * crown * lobe;
        const twist = chance(seed + tier * 11, i, 78) - .5;
        const rim = cap === .05;
        o.paint(cap < 0 ? foliage : rim ? mix(foliage, snow, .08 + (i % 2) * .43) : snow);
        o.vertex(bend * level ** 2 + dx * width + bend * lift * .25,
          y + uplift * lift + cap * crown * .20 - width * .17 + .40 * (lobe - 1) + twist * width * .42,
          dz * width, dx * spread, cap < 0 ? -.82 : rim ? .16 : .76, dz * spread);
      }
    }
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < spokes; i++) {
      const a = first + j * spokes + i;
      const b = first + j * spokes + (i + 1) % spokes;
      o.triangle(a, b, b + spokes);
      o.triangle(a, b + spokes, a + spokes);
    }
  }
}
