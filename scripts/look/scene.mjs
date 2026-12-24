// Draws a scene on a plain array of pixels with the formulas of src/gl3d/shaders.ts, for look.mjs. Slower than a graphics card, and it needs neither one nor a browser.
import { trianglesOf, INSTANCE_FLOATS } from '../../src/gl3d/scene';
import { widen } from '../../src/gl3d/renderer';
import { backdropOf, moodOf, unit as unitOf } from '../../src/gl3d/moods';
import { buildNoise, GRAINS, MATERIALS, SURFACES } from '../../src/gl3d/materials';
import { createFit, fitMaps } from '../../src/gl3d/shadows';

const noise = buildNoise();
const tex = (channel, u, v) => {
  const x = (u - Math.floor(u)) * 256, y = (v - Math.floor(v)) * 256, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const at = (i, j) => noise[(((y0 + j) & 255) * 256 + ((x0 + i) & 255)) * 3 + channel] / 255;
  return (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy;
};
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const SHADOW = 1024, HEIGHT = 256;

/** Every triangle of the scene: `each(shape, corners, instance)`, a corner has its world place, its normal, its local place and normal. */
function walk(batches, each) {
  for (const batch of batches) {
    if (batch.count === 0) continue;
    const { vertices, indices, first, count } = trianglesOf(batch), d = batch.data;
    for (let n = 0; n < batch.count * INSTANCE_FLOATS; n += INSTANCE_FLOATS) {
      const [w, h, z, r] = [d[n + 12], d[n + 13], d[n + 14], d[n + 15]], size = [w, h, z];
      const row = (k) => [d[n + 4 * k], d[n + 4 * k + 1], d[n + 4 * k + 2], d[n + 4 * k + 3]], rows = [row(0), row(1), row(2)];
      const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      const turn = [cross(rows[1], rows[2]), cross(rows[2], rows[0]), cross(rows[0], rows[1])];
      const made = new Map();
      const corner = (index) => {
        let c = made.get(index);
        if (!c) {
          const at = index * 6, normal = [vertices[at + 3], vertices[at + 4], vertices[at + 5]];
          const local = [0, 1, 2].map((a) => vertices[at + a] * (size[a] - 2 * r) + normal[a] * r);
          const own = r > 0 ? normal : normal.map((v, a) => v / size[a]);
          c = { world: rows.map((m) => m[0] * local[0] + m[1] * local[1] + m[2] * local[2] + m[3]), normal: unitOf(turn.map((m) => m[0] * own[0] + m[1] * own[1] + m[2] * own[2])), local, own: unitOf(own), raw: [vertices[at], vertices[at + 1], vertices[at + 2]] };
          made.set(index, c);
        }
        return c;
      };
      const instance = { color: [d[n + 16], d[n + 17], d[n + 18], d[n + 19]], linear: [linear(d[n + 16]), linear(d[n + 17]), linear(d[n + 18])], material: SURFACES[MATERIALS[d[n + 20]]], seed: d[n + 21], glow: d[n + 22], kind: d[n + 23], size, centre: rows.map((m) => m[3]) };
      for (let i = first; i < first + count; i += 3) each(batch, [corner(indices[i]), corner(indices[i + 1]), corner(indices[i + 2])], instance);
    }
  }
}

function raster(p, wide, high, plot) {
  const [a, b, c] = p, area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (area === 0) return;
  const x0 = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]) - 0.5)), x1 = Math.min(wide - 1, Math.floor(Math.max(a[0], b[0], c[0]) - 0.5));
  const y0 = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) - 0.5)), y1 = Math.min(high - 1, Math.floor(Math.max(a[1], b[1], c[1]) - 0.5));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = x + 0.5, py = y + 0.5;
    const u = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area, v = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area, w = 1 - u - v;
    if (u >= 0 && v >= 0 && w >= 0) plot(y * wide + x, u, v, w);
  }
}

/** `place`: left, top and pixels for one unit of the box of the game. */
export function paintScene(scene, out, wide, high, place) {
  const { look, theme } = scene, mood = moodOf(look), [eye] = scene.camera.views, light = unitOf(mood.key.direction);
  const m = new Float32Array(16);
  widen(m, eye.projection, [0, 0, wide, high], [place.left, high - place.top - scene.height * place.unit, place.left + scene.width * place.unit, high - place.top]);
  // As in drawView: a scene stops sharply where its area ends inside the box.
  const end = eye.area.y + eye.area.height, foot = end < scene.height ? Math.min(high, Math.round(place.top + end * place.unit)) : high;
  const solids = scene.batches.filter(({ shape, translucent }) => !translucent && shape !== 'shadow');
  // The eye, from the two matrices: a point sent far behind the near plane.
  const V = eye.view, seenBy = (w) => [0, 1, 2].map((r) => V[r] * w[0] + V[4 + r] * w[1] + V[8 + r] * w[2] + V[12 + r]);
  const w3 = eye.projection[11], persp = Math.abs(w3) > 1e-9, ez = persp ? -eye.projection[15] / w3 : 0;
  const ex = 0, ey = 0;
  const e = [ex - V[12], ey - V[13], ez - V[14]], eyeAt = [0, 1, 2].map((r) => V[4 * r] * e[0] + V[4 * r + 1] * e[1] + V[4 * r + 2] * e[2]);
  const back = [V[2], V[6], V[10]];
  const project = (world) => { const s = seenBy(world), c = [0, 1, 2, 3].map((r) => m[r] * s[0] + m[4 + r] * s[1] + m[8 + r] * s[2] + m[12 + r]); return [((c[0] / c[3] + 1) / 2) * wide, ((1 - c[1] / c[3]) / 2) * high, c[2] / c[3], c[3]]; };

  const stage = look.stage ?? { min: [-12, -1, -12], max: [12, 4, 12] }, fit = createFit();
  fitMaps(fit, stage, mood.key.direction);
  const axes = [0, 1, 2].map((i) => [fit.axes[i], fit.axes[3 + i], fit.axes[6 + i]]), to = (p) => axes.map((a) => a[0] * p[0] + a[1] * p[1] + a[2] * p[2]);
  const shadow = new Float32Array(SHADOW * SHADOW).fill(1e9), heights = new Float32Array(HEIGHT * HEIGHT).fill(0), texel = fit.side / SHADOW;
  walk(solids, (_, corners, own) => {
    if (own.glow <= 0.5) {
      const p = corners.map(({ world }) => { const l = to(world); return [(l[0] - fit.shadowFrom[0]) / texel, (l[1] - fit.shadowFrom[1]) / texel, Math.max(fit.shadowFrom[2] - l[2], 0)]; });
      raster(p, SHADOW, SHADOW, (at, u, v, w) => { shadow[at] = Math.min(shadow[at], u * p[0][2] + v * p[1][2] + w * p[2][2]); });
    }
    const h = corners.map(({ world }) => [((world[0] - fit.heightFrom[0]) / fit.heightSide) * HEIGHT, ((world[2] - fit.heightFrom[1]) / fit.heightSide) * HEIGHT, clamp((world[1] - fit.low) / fit.range)]);
    raster(h, HEIGHT, HEIGHT, (at, u, v, w) => { heights[at] = Math.max(heights[at], u * h[0][2] + v * h[1][2] + w * h[2][2]); });
  });
  const blur = (metres) => {
    const r = Math.max(1, Math.round((metres / fit.heightSide) * HEIGHT * 0.5));
    let from = heights;
    for (const step of [1, HEIGHT]) {
      const to = new Float32Array(HEIGHT * HEIGHT);
      for (let i = 0; i < to.length; i++) { let sum = 0; for (let k = -r; k <= r; k++) sum += from[clamp(i + k * step, 0, to.length - 1)]; to[i] = sum / (2 * r + 1); }
      from = to;
    }
    return from;
  };
  const { radius, strength } = mood.occlusion, [nearMap, farMap] = [blur(radius * 0.6), blur(radius * 1.1)];
  const inside = (u, v) => 1 - smooth(0.43, 0.49, Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)));
  const readHeight = (map, x, z) => { const i = Math.floor(((x - fit.heightFrom[0]) / fit.heightSide) * HEIGHT), j = Math.floor(((z - fit.heightFrom[1]) / fit.heightSide) * HEIGHT); return i < 0 || j < 0 || i >= HEIGHT || j >= HEIGHT ? 0 : map[j * HEIGHT + i]; };
  const hiddenBy = (above, r) => clamp(above / r) * (1 - smooth(2.5, 4.5, above));
  const DISC = [[-0.94, -0.4], [0.35, -0.93], [0.9, 0.38], [-0.34, 0.93], [0, 0], [-0.45, 0.28], [0.42, -0.26], [0.2, 0.5]];

  const develop = (c, x, y) => {
    const qx = (x / wide) * 2 - 1, qy = (y / high) * 2 - 1, gain = mood.exposure * (1 - mood.vignette * clamp((0.6 * qx * qx + 0.75 * qy * qy - 0.25) / 1.1));
    let [r, g, b] = c.map((v) => v * gain);
    const grey = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    [r, g, b] = [r, g, b].map((v) => Math.max(0, grey + (v - grey) * mood.saturation));
    const low = Math.min(r, g, b), off = low < 0.08 ? low - 6.25 * low * low : 0.04;
    [r, g, b] = [r - off, g - off, b - off];
    const peak = Math.max(r, g, b);
    if (peak > 0.76) { const top = 1 - 0.0576 / (peak - 0.52), k = 1 - 1 / (0.15 * (peak - top) + 1); [r, g, b] = [r, g, b].map((v) => ((v * top) / peak) * (1 - k) + top * k); }
    return [r, g, b].map((v) => { v = Math.max(0, v); return v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055; });
  };
  const wall = backdropOf(look, theme);
  const wallAt = (x, y) => {
    const [qx, qy] = [x / wide, y / high];
    const a = smooth(0, wall.horizon, qy), b = smooth(wall.horizon, 1, qy);
    let c = [0, 1, 2].map((i) => { const t = wall.top[i] + (wall.middle[i] - wall.top[i]) * a; return t + (wall.bottom[i] - t) * b; });
    if (wall.glow) { const dx = ((qx - wall.glow.x) * wide) / high / wall.glow.radius, dy = (qy - wall.glow.y) / wall.glow.radius, k = Math.exp(-2 * (dx * dx + dy * dy)); c = c.map((v, i) => v + wall.glow.color[i] * k); }
    return c;
  };
  const seen = (c, x, y) => (wall.light ? develop(c, x, y) : c);
  const shade = (n, world, local, own, i, x, y) => {
    let base = i.linear;
    const { gloss, sharpness, metal = 0, sheen = 0, leaf = 0, grain, amount = 0, scale: s = 1 } = i.material;
    const v = persp ? unitOf([eyeAt[0] - world[0], eyeAt[1] - world[1], eyeAt[2] - world[2]]) : back;
    if (grain) {
      const side = own.map(Math.abs), at = side[1] >= Math.max(side[0], side[2]) ? [local[0], local[2]] : side[2] >= side[0] ? [local[0], local[1]] : [local[2], local[1]], h = i.seed * 0.6180339, [wx, , wz] = world;
      let t = 0;
      if (grain === 'wood') { const wave = tex(2, at[0] * 0.11 * s + h, at[1] * 0.35 * s + h * 1.7); t = (tex(0, at[0] * 0.1 * s + h * 3.1, at[1] * 1.15 * s + wave * 0.35 + h) - 0.5) * 1.35 + (tex(1, at[0] * 0.45 * s + h, at[1] * 7.5 * s) - 0.5) * 0.42; }
      else if (grain === 'turned') t = (tex(0, local[1] * 0.16 * s + h, (local[0] * 0.9 + local[2] * 0.55) * 1.3 * s + h * 2.3) - 0.5) * 1.3 + (tex(1, local[1] * 0.6 * s + h, (local[0] + local[2] * 0.7) * 7 * s) - 0.5) * 0.35;
      else if (grain === 'felt') t = (tex(1, wx * 2.1 * s, wz * 2.1 * s) - 0.5) * 0.9 + (tex(1, wx * 5.3 * s, wz * 5.3 * s) - 0.5) * 0.7 + (tex(2, wx * 0.12, wz * 0.12) - 0.5) * 0.7;
      else if (grain === 'blotch') t = (tex(0, at[0] * 0.9 * s + h, at[1] * 0.9 * s + h) - 0.5) * 1.4 + (tex(1, at[0] * 2.4 * s + h, at[1] * 2.4 * s + h) - 0.5) * 0.6;
      else if (grain === 'stone') t = (tex(0, at[0] * 0.5 * s + h, at[1] * 0.5 * s + h) - 0.5) * 1.1 + (tex(1, at[0] * 1.9 * s + h, at[1] * 1.9 * s + h) - 0.5) * 0.7;
      else if (grain === 'fine') t = tex(1, at[0] * 3 * s + h, at[1] * 3 * s + h) - 0.5;
      else if (grain === 'grass') t = (tex(2, wx * 0.045 * s, wz * 0.06 * s) - 0.5) * 1.5 + (tex(0, wx * 0.35 * s, wz * 0.5 * s) - 0.5) * 0.7 + (tex(1, wx * 2.6 * s, wz * 1.6 * s) - 0.5) * 0.45;
      else if (grain === 'water') { const a = tex(0, wx * 0.16, wz * 1.1), b = tex(0, wx * 0.3 + 0.6, wz * 1.9 + 0.3); n = unitOf([n[0] + (b - 0.5) * 0.16, n[1], n[2] + (a - 0.5) * 0.34]); t = (a - 0.5) * 1.2; }
      else t = (tex(1, at[0] * 1.1 + h, at[1] * 6.5) - 0.5) * 1.1 + (tex(0, at[0] * 0.9 + h, at[1] * 4) - 0.5) * 0.8;
      const tone = Math.max(1 + 2 * amount * t, 0.05), bend = grain === 'wood' || grain === 'turned' ? [0.85, 1.1, 1.35] : grain === 'grass' || grain === 'blotch' ? [1.35, 0.95, 0.8] : [1, 1, 1];
      base = base.map((c, k) => c * tone ** bend[k]);
    }
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], facing = dot(n, light), edge = clamp(1 - dot(n, v));
    let lit = 0;
    if (facing > 0) {
      const p = to(world.map((c, k) => c + n[k] * texel * 1.5)), ln = to(n), slope = [-ln[0] / Math.max(facing, 0.35), -ln[1] / Math.max(facing, 0.35)];
      for (const [dx, dy] of DISC) {
        const [ox, oy] = [dx * mood.key.soft, dy * mood.key.soft], i = Math.floor((p[0] + ox - fit.shadowFrom[0]) / texel), j = Math.floor((p[1] + oy - fit.shadowFrom[1]) / texel);
        const deep = fit.shadowFrom[2] - p[2] - slope[0] * ox - slope[1] * oy - texel * 0.6;
        lit += i < 1 || j < 1 || i >= SHADOW - 1 || j >= SHADOW - 1 || shadow[j * SHADOW + i] >= deep ? 1 : 0;
      }
      lit = 1 - mood.shadow * (1 - lit / 8) * inside((p[0] - fit.shadowFrom[0]) / fit.side, (p[1] - fit.shadowFrom[1]) / fit.side);
    }
    const below = fit.low - world[1] - fit.range * 0.002;
    const hidden = hiddenBy(readHeight(nearMap, world[0] + n[0] * radius * 0.45, world[2] + n[2] * radius * 0.45) * fit.range + below, radius * 0.9) * 0.62 + hiddenBy(readHeight(farMap, world[0] + n[0] * radius * 0.9, world[2] + n[2] * radius * 0.9) * fit.range + below, radius * 1.2) * 0.5;
    const air = (1 + 0.5 * Math.min(n[1], 0)) * (1 - strength * Math.min(hidden, 1));
    const pool = mood.pool ? 1 + (mood.pool.rest - 1) * smooth(mood.pool.full, mood.pool.end, Math.hypot(world[0], world[2])) : 1;
    const low = Math.min(...i.linear), shine = mood.shine * (low < 0.04 ? 0.4 * Math.sqrt(low) - low : 0.04), up = n[1] * 0.5 + 0.5, behind = Math.max(0, dot(n, unitOf(mood.rim.direction))) * (0.25 + 0.75 * edge * edge) * air;
    const half = Math.max(0, dot(n, unitOf([light[0] + v[0], light[1] + v[1], light[2] + v[2]]))), spot = facing > 0 ? half ** sharpness * (sharpness + 8) * 0.04 * lit * gloss : 0;
    const nv = dot(n, v), r = [0, 1, 2].map((k) => 2 * nv * n[k] - v[k]), pane = smooth(mood.window.outer, mood.window.inner, dot(r, unitOf(mood.window.direction))), sky = clamp(r[1] * 0.8 + 0.35);
    const lamps = look.lamps ?? (look.lamp ? [look.lamp] : []);
    const rgb = [0, 1, 2].map((k) => {
      const key = mood.key.color[k] * pool, b = base[k];
      let c = (b + shine) * (1 - metal) * (key * Math.max(facing + (1 - facing) * leaf * 0.35, 0) * lit + (mood.bounce[k] + (mood.sky[k] - mood.bounce[k]) * up) * air);
      for (const lamp of lamps) { const way = lamp.at.map((p, q) => p - world[q]), near = 1 + dot(way, way) / (lamp.reach * lamp.reach); c += (b * (1 - metal) * lamp.color[k] * Math.max(dot(n, unitOf(way)), 0) * air) / (near * near); }
      c += b * [1.25, 1.1, 0.45][k] * key * leaf * Math.max(0.35 - 0.75 * dot(v, light), 0) * (0.35 + 0.65 * lit) * 0.5;
      c += (b + 0.06) * sheen * edge ** 3 * air * (mood.sky[k] + key * lit * 0.5) + (b * 0.7 + 0.12) * mood.rim.color[k] * behind;
      if (gloss > 0) {
        const f0 = 0.045 + (b - 0.045) * metal, room = (mood.bounce[k] * 0.8 + (mood.sky[k] * 1.3 - mood.bounce[k] * 0.8) * sky) * smooth(0.3, 0.5, gloss) + mood.window.color[k] * pane;
        c += f0 * key * spot + (f0 + (Math.max(gloss, f0) - f0) * edge ** 5 * 0.9) * room * (0.35 + 0.65 * air) * (0.35 + 0.65 * gloss) * (1 + 0.35 * metal);
      }
      return c + i.linear[k] * i.glow;
    });
    if (mood.haze && persp) {
      const away = Math.hypot(...world.map((c, k) => c - eyeAt[k])), k = Math.min(1 - Math.exp(-Math.max(away - mood.haze.start, 0) * mood.haze.density), mood.haze.most), sun = Math.max(-dot(v, light), 0) ** 6;
      for (let q = 0; q < 3; q++) rgb[q] += (mood.haze.color[q] + mood.haze.sun[q] * sun - rgb[q]) * k;
    }
    return develop(rgb, x, y);
  };

  const depth = new Float32Array(wide * high).fill(1);
  const hold = new Array(wide * high);
  const at2 = (list, u, v, w) => [0, 1, 2].map((k) => u * list[0][k] + v * list[1][k] + w * list[2][k]);
  const draw = (batches, plot) => walk(batches, (batch, corners, own) => {
    const p = corners.map(({ world }) => project(world));
    if (p.some((q) => q[3] <= 0.01)) return;
    if ((p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]) >= 0) return;
    raster(p, wide, foot, (at, u, v, w) => {
      const z = u * p[0][2] + v * p[1][2] + w * p[2][2];
      if (z < -1 || z >= depth[at]) return;
      // Straight lines on the screen are not straight in depth.
      const q = [u / p[0][3], v / p[1][3], w / p[2][3]], sum = q[0] + q[1] + q[2];
      plot(at, z, q[0] / sum, q[1] / sum, q[2] / sum, corners, own, batch);
    });
  });
  draw(solids, (at, z, u, v, w, corners, own) => { depth[at] = z; hold[at] = [u, v, w, corners, own]; });
  const lights = wall.lights ?? [], pane = wall.window;
  for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) {
    const at = y * wide + x, kept = hold[at];
    let c;
    if (kept) {
      const [u, v, w, corners, own] = kept;
      c = shade(unitOf(at2(corners.map((k) => k.normal), u, v, w)), at2(corners.map((k) => k.world), u, v, w), at2(corners.map((k) => k.local), u, v, w), at2(corners.map((k) => k.own), u, v, w), own, x, y);
    } else {
      let back = wallAt(x, y);
      const [vx, vy] = [(x - place.left) / place.unit, (y - place.top) / place.unit];
      if (pane) {
        const off = [Math.abs(vx - pane.x) / pane.halfWidth, Math.abs(vy - pane.y) / pane.halfHeight], edge = (1 - smooth(0.88, 1.12, off[0])) * (1 - smooth(0.88, 1.12, off[1])), bars = smooth(0.01, 0.075, off[0]) * smooth(0.01, 0.075, (off[1] * pane.halfHeight) / pane.halfWidth), t = smooth(-1, 1, (vy - pane.y) / pane.halfHeight);
        back = back.map((v, k) => v + (pane.top[k] + (pane.bottom[k] - pane.top[k]) * t - v) * edge * (0.1 + 0.9 * bars));
      }
      for (const l of lights) { const d = Math.hypot(vx - l.x, vy - l.y) / l.radius, k = l.soft ? Math.exp(-2 * d * d) : 1 - smooth(0.86, 1, d); back = back.map((v, q) => v + l.color[q] * k); }
      c = seen(back, x, y);
    }
    out.set(c.map((v) => clamp(v)), at * 3);
  }
  // Discs of light, and soft shadows where there are no real ones; then glass.
  const discs = scene.batches.filter(({ shape }) => shape === 'shadow');
  for (const batch of discs) for (let n = 0; n < batch.count * INSTANCE_FLOATS; n += INSTANCE_FLOATS) {
    const d = batch.data, kind = d[n + 23];
    if (kind < 1.5 && kind > 0.5) {
      walk([{ ...batch, data: d.subarray(n, n + INSTANCE_FLOATS), count: 1 }], (_, corners, own) => {
        const p = corners.map(({ world }) => project(world));
        if (p.some((q) => q[3] <= 0.01)) return;
        raster(p, wide, foot, (at, u, v, w) => {
          if (u * p[0][2] + v * p[1][2] + w * p[2][2] > depth[at] + 1e-3) return;
          const [rx, , rz] = at2(corners.map((k) => k.raw), u, v, w), k = (1 - smooth(0, 1, Math.hypot(rx, rz) * 2)) * own.color[3];
          for (let q = 0; q < 3; q++) out[at * 3 + q] = Math.min(1, out[at * 3 + q] + own.color[q] * k);
        });
      });
    } else if (kind > 1.5) {
      const c = project([d[n + 3], d[n + 7], d[n + 11]]), r = (d[n + 12] / 2) * Math.abs((m[5] / c[3]) * high) / 2, color = d.subarray(n + 16, n + 20);
      if (c[3] <= 0.01) continue;
      for (let y = Math.max(0, Math.floor(c[1] - r)); y < Math.min(high, c[1] + r); y++) for (let x = Math.max(0, Math.floor(c[0] - r)); x < Math.min(wide, c[0] + r); x++) {
        const at = y * wide + x, k = (1 - smooth(0, 1, Math.hypot(x - c[0], y - c[1]) / r)) * color[3];
        if (c[2] - 0.01 > depth[at]) continue;
        for (let q = 0; q < 3; q++) out[at * 3 + q] = Math.min(1, out[at * 3 + q] + color[q] * k);
      }
    }
  }
  draw(scene.batches.filter(({ translucent, shape }) => translucent && shape !== 'shadow'), (at, _z, u, v, w, corners, own) => {
    const c = shade(unitOf(at2(corners.map((k) => k.normal), u, v, w)), at2(corners.map((k) => k.world), u, v, w), at2(corners.map((k) => k.local), u, v, w), at2(corners.map((k) => k.own), u, v, w), own, at % wide, Math.floor(at / wide));
    for (let q = 0; q < 3; q++) out[at * 3 + q] += (clamp(c[q]) - out[at * 3 + q]) * own.color[3];
  });
}
