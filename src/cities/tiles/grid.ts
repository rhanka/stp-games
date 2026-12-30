/** XYZ addresses share the spherical Web Mercator grid used by PMTiles. North is -z. */
export type Point = readonly [x: number, z: number];
export type Address = readonly [zoom: number, column: number, row: number];
export type Bounds = readonly [west: number, north: number, east: number, south: number];

const R = 6_378_137;
const WORLD = 2 * Math.PI * R;
const E2 = 6.6943799901413165e-3;

export function mercator(lon: number, lat: number): Point {
  return [R * lon * Math.PI / 180, -R * Math.asinh(Math.tan(lat * Math.PI / 180))];
}

export function geographic([x, z]: Point): Point {
  return [x / R * 180 / Math.PI, Math.atan(Math.sinh(-z / R)) * 180 / Math.PI];
}

export function tileBounds([zoom, column, row]: Address): Bounds {
  const step = WORLD / 2 ** zoom;
  return [column * step - WORLD / 2, row * step - WORLD / 2,
    (column + 1) * step - WORLD / 2, (row + 1) * step - WORLD / 2];
}

export function addressAt([x, z]: Point, zoom: number): Address {
  const step = WORLD / 2 ** zoom;
  return [zoom, Math.floor((x + WORLD / 2) / step), Math.floor((z + WORLD / 2) / step)];
}

/** Ground metres per projected metre, east and south on the WGS84 ellipsoid. */
export function metresAt([, z]: Point): Point {
  const latitude = Math.atan(Math.sinh(-z / R));
  const q = 1 - E2 * Math.sin(latitude) ** 2;
  const east = Math.cos(latitude) / Math.sqrt(q);
  return [east, east * (1 - E2) / q];
}

export const contains = ([x, z]: Point, [w, n, e, s]: Bounds): boolean => x >= w && x < e && z >= n && z < s;
export const intersects = (a: Bounds, b: Bounds): boolean => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];

export const PILOT_ZOOM = 17;
export const PILOT_BOX: Bounds = [66383, 45083, 66388, 45090]; // Exclusive east and south tile indices.
export const PILOT = tileBounds([PILOT_ZOOM, PILOT_BOX[0], PILOT_BOX[1]]).slice(0, 2)
  .concat(tileBounds([PILOT_ZOOM, PILOT_BOX[2], PILOT_BOX[3]]).slice(0, 2)) as unknown as Bounds;

export const PILOT_ORIGIN = mercator(2.332, 48.868);
/** Eastward view down Haussmann at Richelieu–Drouot, including its north flank. */
export const DROUOT_NEIGHBOURS: Address[] = [
  [17, 66387, 45082], [17, 66388, 45082], [17, 66389, 45082],
  [17, 66388, 45083], [17, 66389, 45083],
  [17, 66388, 45084], [17, 66389, 45084],
  [17, 66388, 45085], [17, 66389, 45085],
];
const WORLD_METRES = metresAt(PILOT_ORIGIN);
export const worldPoint = ([x, z]: Point): Point => [(x - PILOT_ORIGIN[0]) * WORLD_METRES[0], (z - PILOT_ORIGIN[1]) * WORLD_METRES[1]];
