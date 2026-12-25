import { hex, withAlpha } from '../../gl/color';
import type { Renderer, Color } from '../../gl/types';
import { hash } from '../../tiles/numbers';
import { type Jar } from './layout';
import { gold, paint, type Picture, gleam, sand, ink, white } from './sand';

export function flat(r: Renderer, pic: Picture) {
  const { radius: w, layer: h, spots, columns, layout: { board } } = pic.plan;
  const edge = hex(0xafeaf2);
  r.clear(r.theme.dark ? ink : hex(0x316873));
  for (let x = -200; x < r.width + 260; x += 46) r.rect(x, -400, 43, 1500, withAlpha(white, 0.047));
  for (const [i, spot] of spots.entries()) {
    const y = spot.y + spot.area.height - h * 0.2;
    if (i % columns === 0) {
      r.rect(board.x, y, board.width, 11, hex(0x8f5039), { radius: 4 });
      r.rect(board.x, y, board.width, 3, hex(0xffc180), { radius: 1 });
    }
    r.line(spot.x - w, y, spot.x + w, y, 6, withAlpha(ink, 0.47));
  }
  let jar: Jar;
  const point = (x: number, y: number) => [
    jar.x + jar.scale * (x * Math.cos(jar.turn) + y * Math.sin(jar.turn)),
    jar.foot + jar.scale * (x * Math.sin(jar.turn) - y * Math.cos(jar.turn)),
  ] as const;
  const line = (x: number, y: number, u: number, v: number, size: number, color: Color) => {
    if (x === u && y === v) r.circle(...point(x, y), size * jar.scale / 2, color);
    else r.line(...point(x, y), ...point(u, v), size * jar.scale, color);
  };
  paint(pic, {
    start(j) {
      jar = j;
      const y = j.size * h;
      r.poly([...point(-w, 0), ...point(w, 0), ...point(w, y), ...point(j.mouth, j.height),
        ...point(-j.mouth, j.height), ...point(-w, y)], withAlpha(edge, 0.19));
    },
    layer(y, high, k) {
      const a = w * 0.91;
      r.poly([...point(-a, y), ...point(a, y), ...point(a, y + high), ...point(-a, y + high)], sand[k]);
      for (let i = 0; i < 21; i++) r.circle(...point((hash(i + k) - 0.5) * a * 1.9, y + hash(31 * i + k) * high), 0.72, gleam[k]);
      line(-a, y + high, a, y + high, 1.35, gleam[k]);
    },
    mound(y, high, k) {
      r.poly([...point(-w * 0.86, y), ...point(0, y + high), ...point(w * 0.86, y)], sand[k]);
    },
    stroke: line,
    finish() {
      const { mouth, height, size } = jar;
      const y = h * size;
      for (const d of [-1, 1]) {
        line(d * w, 0, d * w, y, 2.5, edge);
        line(d * w, y, d * mouth, height, 2.5, edge);
      }
      line(-w, -2, w, -2, 5, edge);
      line(-mouth, height, mouth, height, h * 0.22, jar.narrow ? gold : edge);
      line(-mouth * 0.89, height, mouth * 0.7, height, 1.3, white);
      line(-w * 0.8, h * 0.6, -w * 0.8, y - h * 0.14, 3, withAlpha(white, 0.63));
      for (let i = 1; i <= size; i++) line(w * 0.77, i * h, w * 0.96, i * h, 1.6, white);
    },
    grain(x, y, size, color) { r.circle(x, y, size, color); },
  }, r.reducedMotion);
}
