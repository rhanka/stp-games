/**
 * What is far away and never comes closer: the five horns of the range, a moon between them, a sea of clouds. It is sculpted here as a model,
 * then painted once on a strip of picture. Only scripts/cornes-horizon.mjs runs this file: no player downloads it.
 */
import { STRIP_OF_SKY } from './far';
import { SUN } from './light';
import { chance, clamp, ease } from '../ribbon';
import { mix, Shaper, type Vec } from './tailor';

const { sin, cos, abs, max, min, hypot, floor, PI } = Math, TAU = PI * 2;
const noise = (x: number, seed: number) => { const i = floor(x), t = ease(x - i); return chance(i, 3, seed) * (1 - t) + chance(i + 1, 3, seed) * t; };
/** Around a peak the noise closes on itself: `cells` around it, `y` along its height. */
const around = (u: number, cells: number, y: number, seed: number) => {
  const x = u * cells, i = floor(x), t = ease(x - i), j = floor(y), w = ease(y - j), at = (a: number, b: number) => chance(((a % cells) + cells) % cells, b, seed);
  return (at(i, j) * (1 - t) + at(i + 1, j) * t) * (1 - w) + (at(i, j + 1) * (1 - t) + at(i + 1, j + 1) * t) * w;
};
const normal = (at: (u: number, v: number) => Vec, u: number, v: number): Vec => {
  const e = .006, [a, b, c, d] = [at(u + e, v), at(u - e, v), at(u, min(1, v + e)), at(u, max(0, v - e))], p = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], q = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
  const n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], l = hypot(...n) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
};

/** From left to right: angle from the way of the start, distance, height, width, how far the tip leans, faces. */
const HORNS = [[-1.0, 290, 128, 66, -34, 4], [-.52, 318, 158, 74, 40, 5], [-.06, 350, 205, 92, -62, 4], [.42, 322, 146, 72, 44, 5], [.9, 296, 120, 62, -30, 4]] as const;

function sculpt() {
  const o = new Shaper(260000);
  // The light of the evening is painted on what is far: warm on the faces that see the sun, violet on the others.
  const lit = (n: Vec) => clamp((n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]) * 1.35 + .04, 0, 1);
  const tone = (snow: number, light: number) => mix(mix(0x3b3372, 0x7f78d2, snow), mix(0xa85a52, 0xffc08e, snow), light);

  // The sea of clouds: banks one behind the other, as on a stage, each with its round tops.
  for (const [i, [r, low, high, cells]] of ([[150, -74, 17, 30], [212, -76, 24, 34], [300, -76, 33, 38], [410, -74, 44, 42]] as const).entries()) {
    const top = (u: number) => {
      let most = 0;
      for (const [many, big] of [[cells, 1], [cells * 2.6, .62]] as const) for (let k = -1; k <= 1; k++) {
        const x = u * many, j = floor(x) + k, c = j + .2 + .6 * chance(j, i, 71), w = .55 + .6 * chance(j, i, 72), d = (x - c) / w;
        if (abs(d) < 1) most = max(most, big * Math.sqrt(1 - d * d) * (.35 + .75 * chance(j, i, 73)));
      }
      return most;
    };
    o.put().net(620, 12, (u, v) => { const a = (u - .5) * 4.9; return [sin(a) * (r - 7 * v), low + high * (.25 + .9 * top(u)) * v, -cos(a) * (r - 7 * v)]; },
      (u, v) => mix(mix(0x8a72c6, 0xb58fd0, i / 3), mix(0xffc9a8, 0xffe9d6, top(u)), v ** 1.5), false, .62);
  }
  // A low chain behind, then the five horns in front of it.
  const chain = (u: number, v: number): Vec => {
    const a = (u - .5) * 4.6, peak = (.3 + .7 * (1 - abs(noise(u * 31, 21) * 2 - 1))) * (40 + 34 * noise(u * 8, 22)) + 7 * noise(u * 112, 23), r = 430 - 46 * (1 - v) * (.6 + .8 * noise(u * 62, 24));
    return [sin(a) * r, peak * v ** .9 - 44, -cos(a) * r];
  };
  o.put().net(130, 3, chain, (u, v) => tone(v > .3 + .6 * noise(u * 90, 25) ? 1 : .15, lit(normal(chain, u, v))), false, .5);
  for (const [i, [angle, away, high, wide, lean, faces]] of HORNS.entries()) {
    const [rx, rz] = [cos(angle), sin(angle)], seed = i * 9 + 40;
    const at = (u: number, v: number): Vec => {
      // Flat faces with a sharp edge between them, crags on each, ledges that hold the snow; the upper half leans like a horn.
      const a = -u * TAU, q = (((u * faces + .31 * i) % 1) + 1) % 1, face = cos(PI / faces) / cos((q - .5) * TAU / faces);
      const crag = (around(u, 11, v * 5, seed) - .5) * .42 + (around(u, 29, v * 13, seed + 1) - .5) * .26 + (around(u, 58, v * 24, seed + 2) - .5) * .12;
      const r = wide * (1 - v) ** 1.16 * (face * 1.16 + crag) + .7, x = cos(a) * r + lean * v ** 2.1, z = sin(a) * r * .9;
      return [sin(angle) * away + rx * x - rz * z, high * v - high * .34, -cos(angle) * away + rz * x + rx * z];
    };
    // A wide net on purpose: its colours melt into one another, and the peaks stay soft. A finer one made hard dark patches.
    o.put().net(50, 20, at, (u, v) => {
      const n = normal(at, u, v), ledge = around(u, 29, v * 13, seed + 1), snow = clamp((n[1] - .2) * 3.4 + (ledge - .5) * 5 + (v - .35) * 1.4 + .4, 0, 1);
      // Two clear tones, as a painter would put them.
      return tone(snow, ease((lit(n) - .12) / .5));
    }, false, .55);
  }
  // The moon that rises across from the evening sun, between two horns: not behind the numbers, when the run goes straight.
  const [ma, md, mr] = [.66, 470, 27];
  o.put(sin(ma) * md, 142, -cos(ma) * md, 0, -ma, 0).net(90, 20, (u, v) => [cos(u * TAU) * mr * v, sin(u * TAU) * mr * v, 0], (u, v) => mix(0xfff8ea, 0xe9cfe0, clamp((around(u, 7, v * 3, 31) - .45) * 2.6 * v, 0, 1)), true, 1.9);
  return o.model();
}


/** The strip: degrees on each side of the way of the start, and from the highest to the lowest. far.ts bends it around the eye. */
const DEG = PI / 180, FLOATS = 10;
/** Paints the model as seen from its middle, with its depths: four bytes for each point. */
const mix1 = (a: number, b: number, t: number) => a + (b - a) * t;
export function paintHorizon(width: number, height: number): Uint8ClampedArray<ArrayBuffer> {
  const { side, top, bottom } = STRIP_OF_SKY, many = 2, [w, h] = [width * many, height * many];
  const { vertices, indices } = sculpt(), bytes = new Uint8Array(vertices.buffer, vertices.byteOffset), count = vertices.length / FLOATS;
  const at = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const [x, y, z] = vertices.subarray(i * FLOATS, i * FLOATS + 3), flat = hypot(x, z);
    at.set([(Math.atan2(x, -z) / DEG / side + 1) / 2 * w, (top - Math.atan2(y, flat) / DEG) / (top - bottom) * h, hypot(x, y, z)], i * 3);
  }
  const depth = new Float32Array(w * h).fill(Infinity), color = new Float32Array(w * h * 3);
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i], indices[i + 1], indices[i + 2]], [ax, ay, az] = at.subarray(a * 3, a * 3 + 3), [bx, by, bz] = at.subarray(b * 3, b * 3 + 3), [cx, cy, cz] = at.subarray(c * 3, c * 3 + 3);
    if (max(ax, bx, cx) - min(ax, bx, cx) > w / 2) continue; // behind the eye, where the strip ends
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (abs(area) < 1e-6) continue;
    for (let y = max(0, Math.ceil(min(ay, by, cy) - .5)); y <= min(h - 1, max(ay, by, cy) - .5); y++) for (let x = max(0, Math.ceil(min(ax, bx, cx) - .5)); x <= min(w - 1, max(ax, bx, cx) - .5); x++) {
      const [px, py] = [x + .5, y + .5], u = ((bx - px) * (cy - py) - (cx - px) * (by - py)) / area, v = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / area, k = 1 - u - v;
      if (u < -1e-4 || v < -1e-4 || k < -1e-4) continue;
      const d = u * az + v * bz + k * cz, to = y * w + x;
      if (d >= depth[to]) continue;
      depth[to] = d;
      // The air between: what is far takes the colour of the evening, more of it low down. The moon is above it.
      const latitude = top - (top - bottom) * y / h, air = d > 455 ? 0 : clamp((d - 240) / 120, 0, .4) * clamp(1.5 - latitude / 50, .5, 1), grain = 1 + .05 * (chance(x >> 1, y >> 1, 5) - .5);
      for (let j = 0; j < 3; j++) color[to * 3 + j] = (u * bytes[a * 40 + 20 + j] + v * bytes[b * 40 + 20 + j] + k * bytes[c * 40 + 20 + j]) * grain * (1 - air) + [252, 166, 172][j] * air;
    }
  }
  const out = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const sum = [0, 0, 0, 0];
    for (let j = 0; j < many; j++) for (let i = 0; i < many; i++) {
      const from = (y * many + j) * w + x * many + i;
      if (depth[from] === Infinity) continue;
      sum[3]++;
      for (let k = 0; k < 3; k++) sum[k] += color[from * 3 + k];
    }
    // Between two banks of clouds lies the next one, in the shade.
    const low = (y / height - .655) / .345;
    if (!sum[3] && low > 0) out.set([mix1(214, 128, low), mix1(150, 104, low), mix1(190, 186, low), 255], (y * width + x) * 4);
    if (sum[3]) out.set([sum[0] / sum[3], sum[1] / sum[3], sum[2] / sum[3], low > 0 ? 255 : sum[3] / many / many * 255], (y * width + x) * 4);
  }
  // Just over the crests the picture goes on with their colour, unseen: no dark line when it is made smaller.
  for (let x = 0; x < width; x++) for (let y = height - 2; y >= 0; y--) {
    const to = (y * width + x) * 4;
    if (!out[to + 3]) { out[to] = out[to + width * 4]; out[to + 1] = out[to + width * 4 + 1]; out[to + 2] = out[to + width * 4 + 2]; }
  }
  return out;
}
