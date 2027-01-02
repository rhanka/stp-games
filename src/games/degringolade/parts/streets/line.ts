import type { Axis } from './layout';
import { placeAt, type Line, type Place, type Track } from '../../track';

const eye = {} as Place, target = {} as Place;

/** Follow the surveyed axis backwards through corners. A straight boom can
 * otherwise swing through the pavement or a wall on the outside of a turn. */
export function camera(out: [number, number, number], track: Track, s: number, d: number, own: number, back: number, around: number) {
  const along = Math.cos(around);
  const station = s - back * along;
  const across = d - back * Math.sin(around);
  const { edge } = track.circuit.streets!;
  const limit = edge(station, Math.sign(across)) - 1.45;
  placeAt(eye, track, station, Math.sign(across) * Math.min(Math.abs(across), Math.max(0, limit)));
  placeAt(target, track, s + Math.max(0, along) * 2.6, own);
  out[0] = eye.x;
  out[1] = eye.z;
  out[2] = Math.atan2(target.x - eye.x, eye.z - target.z);
  return out;
}

/** The survey vertices remain the reference for kerbs and distance. Only the unit tangent
 * uses a longer chord, so the camera and steering do not snap at a junction. */
export function measure(road: Axis[]) {
  const stations = [0];
  for (let i = 1; i < road.length; i++) stations.push(stations[i - 1] + Math.hypot(road[i][0] - road[i - 1][0], road[i][1] - road[i - 1][1]));
  const metres = stations.at(-1)!;
  const length = Math.round(metres);
  const table = () => new Float64Array(length);
  const x = table(), z = table(), high = table(), half = table(), wayX = table(), wayZ = table();
  const path: Line = { length, x, z, high, half, wayX, wayZ };
  const wrap = (i: number) => (i + length) % length;
  const left = table(), right = table(), pace = table();
  let k = 0;
  for (let i = 0; i < length; i++) {
    const s = i * metres / length;
    while (stations[k + 1] <= s) k++;
    const a = road[k], b = road[k + 1];
    const share = (s - stations[k]) / (stations[k + 1] - stations[k]);
    const lerp = (j: number) => a[j] + (b[j] - a[j]) * share;
    x[i] = lerp(0);
    z[i] = lerp(1);
    high[i] = lerp(3);
    half[i] = a[2] / 2;
    left[i] = a[4];
    right[i] = a[2] - left[i];
  }
  for (let i = 0; i < length; i++) {
    const a = wrap(i - 9), b = wrap(i + 9);
    const dx = x[b] - x[a], dz = z[b] - z[a], d = Math.hypot(dx, dz);
    wayX[i] = dx / d;
    wayZ[i] = dz / d;
  }
  // Limit the driven band near a pinch and close it progressively before a turn.
  for (let i = 0; i < length; i++) {
    const a = wrap(i - 5), b = wrap(i + 5);
    const bend = Math.hypot(wayX[a] - wayX[b], wayZ[a] - wayZ[b]) / 10;
    pace[i] = Math.min(74, Math.sqrt(30 / bend), half[i] * 8);
    // Use the kart's low-speed lock where a 17 m slide cannot fit.
    if (bend > 1 / 17) pace[i] = Math.min(pace[i], 12);
    if (bend > 0.045) left[i] = right[i] = Math.min(2.5, left[i], right[i]);
  }
  for (let i = 2 * length - 1; i >= 0; i--) {
    const a = i % length, b = (i + 1) % length;
    pace[a] = Math.min(pace[a], Math.sqrt(pace[b] ** 2 + 42));
    for (const side of [left, right]) side[a] = Math.min(side[a], side[b] + 0.32);
  }
  for (let i = 0; i < length * 2; i++) for (const side of [left, right]) {
    const a = i % length;
    side[a] = Math.min(side[a], side[wrap(a - 1)] + 0.45);
  }
  const edge = (s: number, side: number) => {
    const v = side < 0 ? left : right;
    const i = Math.floor(s);
    return Math.min(v[wrap(i - 2)], v[wrap(i)], v[wrap(i + 2)]);
  };
  return { path, edge, pace, stations };
}
