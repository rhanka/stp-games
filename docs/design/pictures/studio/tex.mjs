// Textures and outlines taken from my own SVG drawings.
import { lin } from './core.mjs';
import { sharp } from './sharp.mjs';
const LUT = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
export const T = { r: 0, g: 0, b: 0, a: 0 };
export async function texture(svg, w, h) {
  const { data } = await sharp(Buffer.from(svg)).resize(w, h, { fit: 'fill' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { w, h, data };
}
/** u, v in 0..1, from the top left. Linear colours in T. */
export function pick(t, u, v) {
  const x = Math.min(Math.max(u * t.w - 0.5, 0), t.w - 1.001), y = Math.min(Math.max(v * t.h - 0.5, 0), t.h - 1.001);
  const xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, d = t.data, o = (yi * t.w + xi) * 4, p = o + 4, q = o + t.w * 4, s = q + 4;
  const a = (1 - fx) * (1 - fy), b = fx * (1 - fy), c = (1 - fx) * fy, e = fx * fy;
  T.r = LUT[d[o]] * a + LUT[d[p]] * b + LUT[d[q]] * c + LUT[d[s]] * e;
  T.g = LUT[d[o + 1]] * a + LUT[d[p + 1]] * b + LUT[d[q + 1]] * c + LUT[d[s + 1]] * e;
  T.b = LUT[d[o + 2]] * a + LUT[d[p + 2]] * b + LUT[d[q + 2]] * c + LUT[d[s + 2]] * e;
  T.a = (d[o + 3] * a + d[p + 3] * b + d[q + 3] * c + d[s + 3] * e) / 255;
  return T;
}
/** Signed distance to the edge of what is opaque, in pixels: negative inside. Exact transform in two passes. */
export function outline(t, level = 128) {
  const { w, h, data } = t, INF = 1e12;
  const pass = (inside) => {
    const g = new Float64Array(w * h);
    for (let i = 0; i < w * h; i++) g[i] = (data[i * 4 + 3] >= level) === inside ? 0 : INF;
    const n = Math.max(w, h), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
    const one = (len) => { let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 1; q < len; q++) { let s; do { const r = v[k]; s = (f[q] + q * q - f[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k >= 0); k++; v[k] = q; z[k] = s; z[k + 1] = INF; } k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const r = v[k]; d[q] = (q - r) * (q - r) + f[r]; } };
    for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = g[y * w + x]; one(h); for (let y = 0; y < h; y++) g[y * w + x] = d[y]; }
    for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = g[y * w + x]; one(w); for (let x = 0; x < w; x++) g[y * w + x] = d[x]; }
    return g;
  };
  const a = pass(true), b = pass(false), out = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = Math.sqrt(a[i]) - Math.sqrt(b[i]) + (a[i] > 0 ? -0.5 : 0.5);
  // the steps of the pixels are smoothed away
  for (let k = 0; k < 2; k++) for (const [sx, sy] of [[1, 0], [0, w]]) { const c = Float32Array.from(out); const st = sx || sy; for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { const i = y * w + x; if (Math.abs(c[i]) < 12) out[i] = (c[i - 2 * st] + 2 * c[i - st] + 2 * c[i] + 2 * c[i + st] + c[i + 2 * st]) / 8; } }
  return { w, h, d: out };
}
export function dist(o, u, v) {
  const x = u * o.w - 0.5, y = v * o.h - 0.5, cx = Math.min(Math.max(x, 0), o.w - 1.001), cy = Math.min(Math.max(y, 0), o.h - 1.001);
  const xi = cx | 0, yi = cy | 0, fx = cx - xi, fy = cy - yi, i = yi * o.w + xi, d = o.d;
  const q = (d[i] * (1 - fx) + d[i + 1] * fx) * (1 - fy) + (d[i + o.w] * (1 - fx) + d[i + o.w + 1] * fx) * fy;
  const ex = x - cx, ey = y - cy;
  return ex || ey ? Math.max(q, 0) + Math.sqrt(ex * ex + ey * ey) : q;
}
export { lin };
