import { dim, hex } from '../../../cities/mason';
import { frame, limestone, row, sides, stages, trim } from './streets/architecture';
import data from './streets/data/etoileSites.json';
import { piece } from './streets/monument';
import { group } from './streets/arc';
import type { Sites } from './streets/part';

export default {
  objects: data.objects,
  sites: [{ at: [2.51, 24.59], draw(site, y, parts) {
    const { m, detail } = site, close = detail > 1;
    const jobs = parts.map(part => () => piece(site, part, y));
    for (const [i, index] of [7, 16, 12, 3].entries()) jobs.push(() => {
      const [, x, z, w, depth, h, base, angle] = parts[index];
      const { at, box, out } = frame(site, x, y + base, z, angle + (i < 2 ? 0 : 180));
      group(site, at, out, i, w, h, depth / 2);
      for (const h of [-.42, -.16, 11.32]) box(trim, 0, h, .46, 9.39, .19, 1.08);
      if (close) row(11, 10.24, (u, j) => {
        const h = 21.4 + Math.cos(j) * .5;
        m.turn(limestone, at(u, h, .49), [[.43, 0], [.29, 1.44], [.39, 2.02], [.21, 2.28], [0, 2.63]], 5);
      });
    });
    const [, x, z, , , , , angle] = parts[18];
    for (const k of sides) jobs.push(() => {
      const f = frame(site, x, y, z, angle + (k < 0 ? 180 : 0));
      row(11, 43.2, u => {
        m.turn(dim(limestone, .77), f.at(u, 44.02, 11.54), [[.13, 0], [.8, .38], [.33, 1.21], [0, 1.69]], 6);
        if (close) f.box(trim, u, 47.03, 11.45, 3.47, .21, .81);
      });
      row(close ? 55 : 22, 44.71, (u, i) => {
        f.box(i % 2 ? limestone : hex(0xb4a78f), u, 34.67, 11.15, close ? .67 : 1.54, 2.57, .29);
        if (close) m.turn(trim, f.at(u, 35.68, 11.42), [[.32, 0], [.27, .56], [0, .78]], 5);
      });
    });
    stages(site, jobs);
  } }],
} satisfies Sites;
