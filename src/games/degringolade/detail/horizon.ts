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
      draw(site) {
        if (!site.defer) return draw(site, walls);
        site.defer(Array.from({ length: Math.ceil(walls.length / 12) }, (_, i) =>
          () => draw(site, walls.slice(i * 12, (i+1) * 12))));
      },
    };
  });
}

function draw({ m }: Site, rows: number[][]) {
  const stone = [0xb6a68d, 0xc5bca9, 0xb6b3ac, 0xada197, 0xd5c1a5].map(hex);
  for (const [x, z, a, b, base, height, flags] of rows) {
    const w = Math.hypot(a - x, b - z);
    const nx = (b - z) / w, nz = (x - a) / w, out: V = [nx, 0, nz];
    const back = flags & 2 ? .42 : 0;
    const at = (u: number, h: number, step = 0): V =>
      [x + (a - x) * u - nx * (back-step), base + h, z + (b - z) * u - nz * (back-step)];
    const tint = stone[Math.floor(chance(x, z) * stone.length)];
    const floors = flags >> 3;
    const top = height - back, eaves = top - (floors ? .38 : Math.min(3.2, top * .15));
    m.base = at(0, 0);
    m.use('matte');
    // The round corners on the place de l'Opéra are a chain of 1.6–2 m
    // chords. Dropping one opening per chord left a blank cylinder.
    const windows = !(flags & 1) && (floors || w > 1.48) && height > 5;
    const shop = windows && !!(flags & 4), foot = shop ? Math.min(eaves * .3, 4.15) : 0;
    const bays = Math.max(1, Math.round(w / 3.3)), n = Math.ceil(bays / 3);
    // On the far side of George V a whole bay can cover one pixel.
    // Downsampling in both axes then loses the floor lines as well.
    // Keep the glazing in horizontal strips around the rounded corner.
    if (floors && w < 2.5) {
      const stone = hex(0xddd2be), glass = hex(0x364c60);
      m.face(stone, out, at(0,-.1), at(1,-.1), at(1,top), at(0,top));
      for (let i = 0; i < floors; i++) {
        const lo = eaves * (i + .13) / floors, hi = eaves * (i + .84) / floors;
        m.face(glass, out, at(.07,lo,.12), at(.93,lo,.12), at(.93,hi,.12), at(.07,hi,.12));
      }
      continue;
    }
    if (shop) {
      for (const h of [foot, eaves-3.4]) {
        m.face(dim(tint,.51),out,at(0,h,.16),at(1,h,.16),at(1,h+.46,.16),at(0,h+.46,.16));
      }
    }
    for (let j = 0; j < n; j++) {
      const lo = j / n, hi = (j + 1) / n;
      const low = shop ? foot : -.1;
      if (shop) {
        m.face(hex(0xe9e2db),out,at(lo,-.1),at(hi,-.1),at(hi,foot),at(lo,foot));
        texture(m,897,722,Math.round(bays/n)*42,43);
      }
      // Continue tall elevations in groups fitting the six-row atlas.
      const rows = floors || Math.max(1, Math.min(6, Math.round((eaves-foot) / 3.2)));
      for (let k=0;k<rows;k+=6) {
        const count = Math.min(rows-k,6);
        const h = (i: number) => low + (eaves-low)*i/rows;
        m.face(tint, out, at(lo,h(k)), at(hi,h(k)), at(hi,h(k+count)), at(lo,h(k+count)));
        if (windows) texture(m, 1, 1, Math.round(bays / n) * 128 - 2, count * 128 - 2);
      }
    }
    // Behind the gardens the dormers still break up the long dark band
    // of slate. Use the existing roof face. Keep flat and recent envelopes plain.
    const attic = windows && !floors && w >= 2.8 && height >= 12;
    const slate = attic ? hex(0xf5f2ea) : hex(0x52627a);
    m.face(dim(slate, .82 + .32 * chance(z, x)), out, at(0, eaves), at(1, eaves), at(1, top), at(0, top));
    if (attic) texture(m, 897, 420, Math.min(6, Math.round(w / 4.1)) * 21 - 1, 31);
  }
}
