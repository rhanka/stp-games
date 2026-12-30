import { Mason, hex } from '../mason';
import { PARIS_POINTS } from '../places/parisPoints';
import { geographic, mercator, PILOT_ORIGIN, metresAt, worldPoint, type Point } from './grid';
import { distance, offset, segmentDistance, toward } from './plan';
import { ASPHALT, PAVEMENT, at } from './streets';

const RAD = Math.PI / 180;
const N = 0.725607765053267;
const C = 11754255.426096;
const E = 0.0818191910428158;

/** Inverse EPSG:2154. The Paris line is in the rotated Lambert-93 frame of paris.mjs. */
export function lambertLonLat(east: number, north: number): Point {
  const x = east - 700_000;
  const y = 12_655_612.049876 - north;
  const isometric = -Math.log(Math.hypot(x, y) / C) / N;
  let latitude = 2 * Math.atan(Math.exp(isometric)) - Math.PI / 2;
  for (let i = 0; i < 6; i++) {
    const sin = E * Math.sin(latitude);
    latitude = 2 * Math.atan(Math.exp(isometric) * ((1 + sin) / (1 - sin)) ** (E / 2)) - Math.PI / 2;
  }
  return [3 + Math.atan2(x, y) / N / RAD, latitude / RAD];
}

export function kartLonLat(x: number, z: number): Point {
  const [r, f] = [0.9642, 0.2652];
  const scale = r * r + f * f;
  return lambertLonLat(651090 + (r * x + f * z) / scale, 6863364 + (f * x - r * z) / scale);
}

export const kartLine = PARIS_POINTS.map(([x, , z]) => worldPoint(mercator(...kartLonLat(x, z))));

export interface Carriageway {
  readonly points: readonly Point[];
  readonly width: number;
  readonly name?: string;
}
export interface Deviation {
  readonly from: number;
  readonly to: number;
  readonly length: number;
  readonly max: number;
  readonly at: number;
  readonly lonLat: Point;
  readonly nearest: string;
}
export interface RouteAudit {
  readonly samples: number;
  readonly metres: number;
  readonly outside: number;
  readonly deviations: readonly Deviation[];
  /** One character per published sample, with 0 on asphalt, 1 within 1 m and 2 further out. */
  readonly flags: string;
}

export function auditRoute(line: readonly Point[], streets: readonly Carriageway[]): RouteAudit {
  const segments = streets.flatMap(({ points, width, name }) =>
    points.slice(1).map((b, i) => ({ a: points[i], b, half: width / 2, name: name ?? 'Unnamed IGN carriageway' })));
  const samples = line.map((p) => {
    let clearance = Infinity;
    let name = 'Outside the source area';
    for (const segment of segments) {
      const air = segmentDistance(p, segment.a, segment.b) - segment.half;
      if (air >= clearance) continue;
      clearance = air;
      name = segment.name;
    }
    return { clearance, name };
  });
  const deviations: Deviation[] = [];
  const length = line.map((a, i) => distance(a, line[(i + 1) % line.length]));
  const metres = length.reduce((a, b) => a + b, 0);
  const [mx, mz] = metresAt(PILOT_ORIGIN);
  const origin = samples.findIndex((sample) => sample.clearance <= 1);
  // Start at an on-road sample so a deviation spanning the lap seam has one entry.
  let i = origin < 0 ? 0 : (origin + 1) % line.length;
  let remaining = line.length;
  let outside = 0;
  while (remaining > 0) {
    const from = i;
    let travelled = 0, summit = i, count = 0;
    while (remaining && samples[i].clearance > 1) {
      if (samples[i].clearance > samples[summit].clearance) summit = i;
      travelled += length[i];
      count++;
      remaining--;
      i = (i + 1) % line.length;
    }
    if (count) {
      const [x, z] = line[summit];
      const to = (i + line.length - 1) % line.length;
      deviations.push({ from, to, length: travelled, max: samples[summit].clearance, at: summit,
        lonLat: geographic([PILOT_ORIGIN[0] + x / mx, PILOT_ORIGIN[1] + z / mz]), nearest: samples[summit].name });
      outside += travelled;
    }
    if (remaining) {
      remaining--;
      i = (i + 1) % line.length;
    }
  }
  deviations.sort((a, b) => a.from - b.from);
  return { samples: line.length, metres, outside, deviations,
    flags: samples.map(({ clearance }) => clearance > 1 ? '2' : clearance > 0 ? '1' : '0').join('') };
}

export function kartModel(flags: string) {
  if (flags.length !== kartLine.length) throw new Error('Kart audit must match the published samples');
  const m = new Mason();
  m.use('enamel', 0.65);
  const side = (i: number): Point => {
    const [dx, dz] = toward(kartLine[(i + kartLine.length - 1) % kartLine.length], kartLine[(i + 1) % kartLine.length]);
    return [dz, -dx];
  };
  for (let i = 0; i < kartLine.length; i++) {
    const j = (i + 1) % kartLine.length;
    const a = kartLine[i], b = kartLine[j];
    const y0 = (flags[i] === '0' ? ASPHALT : PAVEMENT) + 0.025;
    const y1 = (flags[j] === '0' ? ASPHALT : PAVEMENT) + 0.025;
    const paint = flags[i] === '2' ? hex(0xf45c57) : hex(0x42928e);
    const left = side(i), right = side(j), half = 0.27;
    m.face(paint, [0, 1, 0], at(offset(a, left, half), y0), at(offset(b, right, half), y1),
      at(offset(b, right, -half), y1), at(offset(a, left, -half), y0));
  }
  return m.model();
}
