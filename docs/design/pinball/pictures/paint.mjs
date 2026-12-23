/** Painter for the pictures on the floors: filled shapes with soft edges, in linear colours. */
import { hex } from './render.mjs';
const ring = (x, y, r, n = 28) => Array.from({ length: n }, (_, i) => [x + Math.cos((i * 2 * Math.PI) / n) * r, y + Math.sin((i * 2 * Math.PI) / n) * r]);
export class Sheet {
  // units: w x h, k pixels per unit
  constructor(w, h, k, base) {
    this.k = k;
    this.W = Math.round(w * k);
    this.H = Math.round(h * k);
    this.w = w;
    this.h = h;
    this.data = new Float32Array(this.W * this.H * 3);
    const c = typeof base === 'string' ? hex(base) : base;
    for (let i = 0; i < this.W * this.H; i++) this.data.set(c, i * 3);
  }
  fill(contours, color, alpha = 1) {
    const c = typeof color === 'string' ? hex(color) : color,
      { k, W, H } = this;
    const SS = 4;
    let y0 = 1e9,
      y1 = -1e9;
    const E = [];
    for (const q of contours)
      for (let i = 0; i < q.length; i++) {
        const a = q[i],
          b = q[(i + 1) % q.length];
        const ax = a[0] * k,
          ay = a[1] * k,
          bx = b[0] * k,
          by = b[1] * k;
        y0 = Math.min(y0, ay);
        y1 = Math.max(y1, ay);
        if (ay !== by) E.push(ay < by ? [ax, ay, bx, by, 1] : [bx, by, ax, ay, -1]);
      }
    const cov = new Float32Array(W + 1);
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(H - 1, Math.ceil(y1)); y++) {
      cov.fill(0);
      let any = false;
      for (let s = 0; s < SS; s++) {
        const sy = y + (s + 0.5) / SS;
        const X = [];
        for (const e of E) if (sy >= e[1] && sy < e[3]) X.push([e[0] + ((e[2] - e[0]) * (sy - e[1])) / (e[3] - e[1]), e[4]]);
        X.sort((a, b) => a[0] - b[0]);
        let w = 0;
        for (let i = 0; i + 1 < X.length; i++) {
          w += X[i][1];
          if (w === 0) continue;
          const a = Math.max(0, X[i][0]),
            b = Math.min(W, X[i + 1][0]);
          if (b <= a) continue;
          any = true;
          const ia = Math.floor(a),
            ib = Math.min(W - 1, Math.floor(b));
          if (ia === ib) cov[ia] += b - a;
          else {
            cov[ia] += ia + 1 - a;
            for (let x = ia + 1; x < ib; x++) cov[x] += 1;
            cov[ib] += b - ib;
          }
        }
      }
      if (any)
        for (let x = 0; x < W; x++) {
          const q = Math.min(1, cov[x] / SS) * alpha;
          if (q > 0) {
            const o = (y * W + x) * 3;
            for (let i = 0; i < 3; i++) this.data[o + i] += (c[i] - this.data[o + i]) * q;
          }
        }
    }
    return this;
  }
  rect(x, y, w, h, color, r = 0, alpha = 1) {
    if (!r)
      return this.fill(
        [
          [
            [x, y],
            [x + w, y],
            [x + w, y + h],
            [x, y + h],
          ],
        ],
        color,
        alpha,
      );
    const o = [];
    for (const [cx, cy, a0] of [
      [x + w - r, y + r, -90],
      [x + w - r, y + h - r, 0],
      [x + r, y + h - r, 90],
      [x + r, y + r, 180],
    ])
      for (let i = 0; i <= 8; i++) {
        const a = ((a0 + (i / 8) * 90) * Math.PI) / 180;
        o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
    return this.fill([o], color, alpha);
  }
  circle(x, y, r, color, alpha = 1) {
    return this.fill([ring(x, y, r, 36)], color, alpha);
  }
  line(x0, y0, x1, y1, w, color, alpha = 1) {
    const l = Math.hypot(x1 - x0, y1 - y0) || 1,
      nx = ((-(y1 - y0) / l) * w) / 2,
      ny = (((x1 - x0) / l) * w) / 2;
    return this.fill(
      [
        [
          [x0 + nx, y0 + ny],
          [x1 + nx, y1 + ny],
          [x1 - nx, y1 - ny],
          [x0 - nx, y0 - ny],
        ],
      ],
      color,
      alpha,
    );
  }
  mips() {
    const out = [{ W: this.W, H: this.H, d: this.data }];
    for (;;) {
      const a = out.at(-1);
      if (Math.min(a.W, a.H) < 4) break;
      const W = a.W >> 1,
        H = a.H >> 1,
        d = new Float32Array(W * H * 3);
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++)
          for (let c = 0; c < 3; c++)
            d[(y * W + x) * 3 + c] =
              (a.d[(2 * y * a.W + 2 * x) * 3 + c] +
                a.d[(2 * y * a.W + 2 * x + 1) * 3 + c] +
                a.d[((2 * y + 1) * a.W + 2 * x) * 3 + c] +
                a.d[((2 * y + 1) * a.W + 2 * x + 1) * 3 + c]) /
              4;
      out.push({ W, H, d });
    }
    this.m = out;
    return this;
  }
}
/** Bilinear read at one mip level: u to the right, v down. */
export const read = (sheet, u, v, lod, out) => {
  const m = sheet.m[Math.max(0, Math.min(sheet.m.length - 1, Math.round(lod)))];
  let x = Math.min(m.W - 1.001, Math.max(0, u * m.W - 0.5)),
    y = Math.min(m.H - 1.001, Math.max(0, v * m.H - 0.5));
  const x0 = x | 0,
    y0 = y | 0;
  x -= x0;
  y -= y0;
  for (let c = 0; c < 3; c++)
    out[c] =
      (m.d[(y0 * m.W + x0) * 3 + c] * (1 - x) + m.d[(y0 * m.W + x0 + 1) * 3 + c] * x) * (1 - y) +
      (m.d[((y0 + 1) * m.W + x0) * 3 + c] * (1 - x) + m.d[((y0 + 1) * m.W + x0 + 1) * 3 + c] * x) * y;
  return out;
};
