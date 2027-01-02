import { chance, dim, hex, type V } from '../../../cities/mason';
import type { Site } from '../../../cities/street';
import type { Sites } from '../parts/streets/part';
import { texture } from '../parts/streets/surfaces';

/** Street walls visible from the course, including a distant continuation
 * of streets whose districts are no longer in the cache. Push that copy
 * just inside the mapped wall so it cannot cover a foreground shop. */
export function skyline(rows: number[][], lap = 0, sectors = 0): Sites['sites'] {
  if (!lap || !sectors) throw Error('Missing street horizon intervals');
  return Array.from({ length: sectors }, (_, i) => {
    const walls = rows.filter(w => w[7] & (1 << i));
    return {
      at: [0,0], detailedTo: 0,
      spans: [[i * lap / sectors, (i + 1) * lap / sectors - 1e-7]],
      draw: site => draw(site, walls),
    };
  });
}

function draw({ m }: Site, rows: number[][]) {
  const stone = [0xb6a68d, 0xc5bca9, 0xb6b3ac, 0xada197, 0xd5c1a5].map(hex);
  for (const [x, z, a, b, base, height, flags] of rows) {
    const w = Math.hypot(a - x, b - z);
    const nx = (b - z) / w, nz = (x - a) / w, out: V = [nx, 0, nz];
    const back = flags & 2 ? .42 : 0;
    const at = (u: number, h: number): V => [x + (a - x) * u - nx * back, base + h, z + (b - z) * u - nz * back];
    const tint = stone[Math.floor(chance(x, z) * stone.length)];
    const top = height - back, eaves = top - Math.min(3.2, top * .15);
    m.base = at(0, 0);
    m.use('matte');
    const bays = Math.max(1, Math.round(w / 3.3)), n = Math.ceil(bays / 3);
    for (let j = 0; j < n; j++) {
      const lo = j / n, hi = (j + 1) / n;
      m.face(tint, out, at(lo, -.1), at(hi, -.1), at(hi, eaves), at(lo, eaves));
      if (!(flags & 1) && w > 2.3 && height > 5)
        texture(m, 1, 1, Math.round(bays / n) * 128 - 2, Math.max(1, Math.min(6, Math.round(eaves / 3.2))) * 128 - 2);
    }
    m.face(dim(hex(0x52627a), .82 + .32 * chance(z, x)), out, at(0, eaves), at(1, eaves), at(1, top), at(0, top));
  }
}
