import { hex, mix } from '../../gl/color';
import type { Color } from '../../gl/types';
import { kind, type State } from './rules';
import { type Flight, type Jar, type Plan, poses } from './layout';

export const ink = hex(0x101c30), white = hex(0xfffaf1), gold = hex(0xffbf43);
export const sand = [gold, hex(0x174d9b), hex(0xff8068), hex(0x006351), hex(0xdcafff),
  hex(0x8b2348), hex(0x89ebc5), hex(0x532d8b), hex(0xffed99), hex(0x464351)];
export const mark = sand.map((_, i) => i % 2 ? white : ink);
export const gleam = sand.map(c => mix(c, white, 0.55));

/** Paths on the face of a layer. Short, thick strokes keep the nine
 * patterns distinct even on a small grey screen. */
type Stroke = (x: number, y: number, u: number, v: number, width: number, color: Color, inside?: boolean) => void;
export function pattern(stroke: Stroke, k: number, radius: number, y: number, h: number) {
  const line = (x: number, a: number, u: number, b: number, width = 0.13) =>
    stroke(x * radius, y + a * h, u * radius, y + b * h, h * width, mark[k]);
  if (k === 9) {
    line(-0.15, 0.19, 0, 0.32);
    line(0, 0.32, 0.16, 0.19);
    line(0.16, 0.19, 0, 0, 0.14);
    line(0, 0, 0, -0.09);
    line(0, -0.3, 0, -0.3, 0.14);
    return;
  }
  if (k === 3) {
    for (let i = 0; i < 6; i++) line(-0.66 + i * 0.22, i % 2 ? 0.15 : -0.15, -0.44 + i * 0.22, i % 2 ? -0.15 : 0.15);
    return;
  }
  for (const x of [-0.46, 0, 0.46]) {
    switch (k) {
      case 0: line(x, 0, x, 0, 0.32); break;
      case 1: line(x - 0.11, -0.22, x + 0.11, 0.22, 0.17); break;
      case 2:
        for (const d of [-1, 1]) line(x - 0.135, d * 0.19, x + 0.135, -d * 0.19);
        break;
      case 4:
        for (const d of [-1, 1]) for (const e of [-1, 1]) line(x, d * 0.25, x + e * 0.15, 0, 0.105);
        break;
      case 5:
        for (const d of [-1, 1]) line(x - 0.235, d * 0.15, x + 0.235, d * 0.15);
        break;
      case 6: line(x, -0.23, x, 0.23); line(x - 0.16, 0, x + 0.16, 0); break;
      case 7:
        for (const d of [-1, 1]) line(x + d * 0.15, -0.18, x, 0.17);
        break;
      case 8:
        for (const d of [-1, 1]) {
          line(x - 0.16, d * 0.21, x + 0.16, d * 0.21);
          line(x + d * 0.16, -0.21, x + d * 0.16, 0.21);
        }
        break;
    }
  }
}

export interface Picture {
  plan: Plan;
  state: State;
  flight?: Flight;
}
export interface Painter {
  start(jar: Jar): void;
  layer(y: number, height: number, k: number): void;
  mound(y: number, height: number, k: number): void;
  stroke: Stroke;
  finish(): void;
  grain(x: number, y: number, size: number, color: Color): void;
}

export function paint({ plan, state, flight }: Picture, painter: Painter, calm: boolean) {
  const f = calm ? undefined : flight;
  const { jars, grains } = poses(plan, state, f);
  const { radius, layer } = plan;
  const draw = (jar: Jar, i: number) => {
    painter.start(jar);
    for (let j = 0; j < jar.fill; j++) {
      const h = Math.min(1, jar.fill - j) * layer;
      const k = kind(jar.sand[j]);
      if (h < 0.12) continue;
      painter.layer(j * layer, h, k);
      if (h > layer * 0.55) pattern(painter.stroke, k, radius, j * layer + h / 2, h);
    }
    if (jar.heap > 0) painter.mound(jar.fill * layer, layer * jar.heap * 0.38, kind(jar.sand.at(-1)!));
    // Sand sliding along the lower wall inside the tipped jar.
    if (f?.from === i && jar.lift > 0.83 && jar.fill > f.before.jars[i].length - f.amount) {
      const side = Math.sign(jar.turn);
      const k = kind(jar.sand.at(-1)!);
      const y = layer * (jar.fill - 0.05);
      const wall = radius * side * 0.78, lip = jar.mouth * side * 0.73;
      const shoulder = jar.size * layer;
      painter.stroke(wall, y, wall, shoulder, layer * 0.19, sand[k], true);
      painter.stroke(wall, shoulder, lip, shoulder + 0.31 * layer, layer * 0.17, sand[k], true);
      painter.stroke(lip, shoulder + 0.31 * layer, lip, jar.height, layer * 0.14, sand[k], true);
    }
    painter.finish();
  };
  jars.forEach((jar, i) => { if (i !== f?.from && i !== f?.to) draw(jar, i); });
  if (!f) return;
  const k = kind(f.before.jars[f.from].at(-1)!);
  // The flat view lays the receiving rim across the stream.
  for (const g of grains) painter.grain(g.x, g.y, g.radius, g.light ? gleam[k] : sand[k]);
  draw(jars[f.to], f.to);
  draw(jars[f.from], f.from);
}
