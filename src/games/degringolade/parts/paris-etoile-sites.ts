import { dim, hex, type V } from '../../../cities/mason';
import { frame, limestone, row, sides, trim } from './streets/architecture';
import data from './streets/data/etoileSites.json';
import { piece } from './streets/monument';
import studies from './streets/reliefs.json';
import type { Sites } from './streets/part';

// Cropped tonal studies credited in reliefs.json. Keep the original aspect of
// the measured stone panels, without projecting the photographer's sky,
// framing, cornices or masonry onto the rest of the monument.
const tone = (i: number, x: number, y: number) => {
  const j = Math.max(0, Math.min(79, y)) * 64 + Math.max(0, Math.min(63, x));
  return (studies[i].samples.charCodeAt(j >> 1) - 48 >> (j % 2 ? 0 : 3)) & 7;
};
let sheet: ImageBitmap | undefined;
async function prepare() {
  if (sheet || typeof OffscreenCanvas === 'undefined' && typeof document === 'undefined') return;
  const canvas = typeof OffscreenCanvas === 'undefined' ? document.createElement('canvas') : new OffscreenCanvas(256, 80);
  canvas.width = 256;
  canvas.height = 80;
  const g = canvas.getContext('2d')!;
  for (let i = 0; i < 4; i++) for (let x = 0; x < 64; x++) for (let y = 0; y < 80; y++) {
    const v = 92 + 23 * tone(i, x, y);
    g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
    g.fillRect(i * 64 + x, y, 1, 1);
  }
  if ('transferToImageBitmap' in canvas) sheet = canvas.transferToImageBitmap();
  else sheet = await createImageBitmap(canvas);
}

// Approximate volume in metres. Each group has its own masses. Smooth
// over small folds, which are carried by the higher frequency tonal field.
const masses = [
  [[.49, .65, .15, .36], [.73, .62, .16, .31], [.28, .78, .16, .18], [.49, .23, .39, .19]],
  [[.45, .71, .16, .34], [.67, .68, .14, .32], [.22, .61, .14, .29], [.53, .26, .31, .18]],
  [[.51, .73, .17, .33], [.28, .5, .21, .18], [.73, .48, .19, .22], [.53, .19, .24, .21]],
  [[.49, .74, .17, .28], [.23, .8, .15, .22], [.73, .61, .23, .29], [.51, .26, .26, .19]],
];

export default {
  prepare, objects: data.objects,
  sites: [{ at: [2.51, 24.59], draw(site, y, parts) {
    const { m, detail } = site, close = detail > 1;
    for (const part of parts) piece(site, part, y);
    for (const [i, index] of [7, 16, 12, 3].entries()) {
      const [, x, z, w, depth, h, base, angle] = parts[index];
      const { at, box, out } = frame(site, x, y + base, z, angle + (i < 2 ? 0 : 180));
      m.use('matte');
      const cols = close ? 16 : 4, rows = close ? 20 : 5;
      const p = (u: number, v: number): V => {
        const a = u / cols, b = v / rows;
        const bulge = Math.max(0, ...masses[i].map(([x, y, w, h]) => 1 - ((a - x) / w) ** 2 - ((b - y) / h) ** 2));
        const edge = Math.min(1, a * 9, b * 9, (1 - a) * 9, (1 - b) * 9);
        const px = Math.round(a * 63), py = Math.round(b * 79);
        const high = (tone(i, px, py) + tone(i, px, py - 1) + tone(i, px, py + 1)) / 21;
        return at((a - .5) * w, (1 - b) * h, depth / 2 + .052 + edge * (.61 * bulge + high * .27));
      };
      const du = 62 / cols, dv = 78 / rows;
      for (let v = 0; v < rows; v++) for (let u = 0; u < cols; u++) {
        m.face(trim, out, p(u, v + 1), p(u + 1, v + 1), p(u + 1, v), p(u, v));
        if (sheet) m.tile(sheet, i * 64 + 1 + u * du, 1 + v * dv, du, dv);
      }
      for (const h of [-.42, -.16, 11.32]) box(trim, 0, h, .46, 9.39, .19, 1.08);
      if (close) row(11, 10.24, (u, j) => {
        const h = 21.4 + Math.cos(j) * .5;
        m.turn(limestone, at(u, h, .49), [[.43, 0], [.29, 1.44], [.39, 2.02], [.21, 2.28], [0, 2.63]], 5);
      });
    }
    const [, x, z, , , , , angle] = parts[18];
    for (const k of sides) {
      const f = frame(site, x, y, z, angle + (k < 0 ? 180 : 0));
      row(11, 43.2, u => {
        m.turn(dim(limestone, .77), f.at(u, 44.02, 11.54), [[.13, 0], [.8, .38], [.33, 1.21], [0, 1.69]], 6);
        if (close) f.box(trim, u, 47.03, 11.45, 3.47, .21, .81);
      });
      row(close ? 55 : 22, 44.71, (u, i) => {
        f.box(i % 2 ? limestone : hex(0xb4a78f), u, 34.67, 11.15, close ? .67 : 1.54, 2.57, .29);
        if (close) m.turn(trim, f.at(u, 35.68, 11.42), [[.32, 0], [.27, .56], [0, .78]], 5);
      });
    }
  } }],
} satisfies Sites;
