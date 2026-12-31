import { chance } from '../../../core/random';
import type { Model } from '../../../gl3d/renderer';
import type { Renderer3D } from '../../../gl3d/types';
import { mix } from '../far3d';
import { Sculptor } from '../sculptor';
import { drawPine } from '../works3d';
import { centre, ground, LENGTH, LIPS, snow, STRIP, treesAt } from './course';

const COLUMNS = [-110, -82, -63, -49, -38, -30, -26, ...Array.from({ length: 49 }, (_, i) => i - 24), 26, 30, 38, 49, 63, 82, 110];
const SNOW = {
  groomed: { pale: 0xeaf4fd, shade: 0xc6d9eb, material: 'satin' },
  powder: { pale: 0xf9fcff, shade: 0xc9dcf2, material: 'felt' },
  ice: { pale: 0xa5d5e9, shade: 0x619abc, material: 'enamel' },
  crust: { pale: 0xe6e9ee, shade: 0xa5b4c2, material: 'stone' },
} as const;

const gate = (o: Sculptor, s: number, across: number, color: number) => {
  const x = centre(s) + across;
  o.at(x, ground(x, s), -s);
  o.paint(0x32506a, 'satin').box(0, 0.86, 0, 0.05, 1.72, 0.05);
  o.paint(color, 'cloth').box(across < 0 ? -0.22 : 0.22, 1.34, 0, 0.44, 0.44, 0.055);
  o.paint(0xfff4dc, 'matte').box(across < 0 ? -0.22 : 0.22, 1.22, 0, 0.44, 0.07, 0.06);
};

function build(k: number): Model {
  const o = new Sculptor();
  const s0 = k * STRIP;
  const end = s0 + STRIP;
  // Keep an exact row at each lip even when it falls between the regular samples.
  const rows = [...Array.from({ length: STRIP + 1 }, (_, i) => s0 + i),
    ...LIPS.filter((s) => s > s0 && s < end).flatMap((s) => [s - 0.3, s + 0.3])].sort((a, b) => a - b);
  const width = COLUMNS.length;
  rows.forEach((s, j) => {
    const c = centre(s);
    COLUMNS.forEach((u, i) => {
      const x = c + u;
      const surface = snow(x - 0.45, s - 0.45);
      const paint = SNOW[surface];
      const nx = (ground(x - 0.4, s) - ground(x + 0.4, s)) / 0.8;
      const nz = (ground(x, s + 0.4) - ground(x, s - 0.4)) / 0.8;
      const ripples = Math.sin(u * 2.9 + s * 0.51) * Math.sin(s * 0.33 + u * 0.43);
      const valley = Math.abs(u) < 27;
      const belt = 0.5 + 0.5 * Math.sin(x * 1.14 + Math.sin(s * 0.075) * 0.68);
      const wind = 0.5 + 0.5 * Math.sin(x * 0.42 + s * 0.33 + Math.sin(x * 0.74) * 0.93);
      const dirt = chance(i, Math.floor(s), 34);
      const tone = surface === 'ice' ? 0.3 + 0.34 * wind : surface === 'groomed' ? 0.16 + 0.32 * belt
        : surface === 'powder' ? 0.28 + 0.29 * wind + 0.24 * nx : 0.14 + 0.42 * wind + 0.19 * dirt;
      const tinted = mix(paint.pale, paint.shade, tone);
      const rock = !valley && Math.abs(nx) > 0.56 && ripples > -0.37;
      o.paint(rock ? mix(0x7286a2, 0xadb9c9, 0.43 + 0.43 * ripples) : tinted, rock ? 'stone' : paint.material);
      const n = o.vertex(x, ground(x, s), -s, nx, 1, nz);
      if (i && j) {
        o.triangle(n, n - 1, n - width - 1);
        o.triangle(n - width, n, n - width - 1);
      }
    });
  });

  for (const { x, s, size, tone } of treesAt(k)) drawPine(o, x, ground(x, s), -s, size, tone);
  for (let s = Math.ceil(s0 / 25) * 25; s < end && s < LENGTH - 12; s += 25) {
    if (s < 9 || LIPS.some((lip) => Math.abs(lip - s) < 15)) continue;
    const shift = 2.4 * Math.sin(s / 27);
    gate(o, s, shift - 7.5, 0xf55954);
    gate(o, s, shift + 7.5, 0x18b7c0);
  }
  for (const lip of LIPS) if (lip >= s0 && lip < end) {
    for (const side of [-1, 1]) gate(o, lip, side * 6.5, 0xffa73e);
  }
  if (LENGTH >= s0 && LENGTH < end) {
    for (const side of [-1, 1]) {
      const x = centre(LENGTH) + side * 10;
      o.at(x, ground(x, LENGTH), -LENGTH);
      o.paint(0x18556b).box(0, 2.15, 0, 0.25, 4.3, 0.28);
    }
    o.at(centre(LENGTH), ground(centre(LENGTH) + 10, LENGTH) + 3.85, -LENGTH);
    for (let i = 0; i < 20; i++) for (let row = 0; row < 2; row++) {
      o.paint((i + row) % 2 ? 0x174960 : 0xf5f6e9, 'cloth').box(i - 9.5, row * 0.37, 0, 1, 0.37, 0.13);
    }
  }
  return o.model();
}

const NOTHING = () => {};

export function createLand() {
  const slots = Array.from({ length: 9 }, (_, i) => ({
    name: `descent-snow-${i}`,
    strip: Infinity,
    model: undefined as Model | undefined,
  }));
  const at = (k: number) => slots[(k + slots.length) % slots.length];
  function prepare(s: number, count: number) {
    const here = Math.floor(s / STRIP);
    for (let k = here - 1; k <= here + 6 && count > 0; k++) {
      const slot = at(k);
      if (slot.strip === k) continue;
      slot.model = build(k);
      slot.strip = k;
      count--;
    }
  }
  prepare(0, 8);
  return {
    prepare,
    draw(r: Renderer3D, s: number) {
      const here = Math.floor(s / STRIP);
      for (let k = here - 1; k <= here + 6; k++) {
        const slot = at(k);
        if (slot.strip === k) r.still(slot.name, () => slot.model!, NOTHING, k);
      }
    },
  };
}
