/**
 * Baked mahogany tabletop planks, recessed green felt tray with bevelled mitred walnut rails,
 * pinned brass corner plates, brass table lamp, and porcelain teacup on a saucer.
 * Geometry is baked via one `r3.still('mahjong-table', ...)` call; soft shadows and evening lamp
 * light pool are drawn separately via `drawTableEffects` because `r3.still` forbids translucency.
 */
import { hex, mix } from '../../gl/color';
import type { Color } from '../../gl/types';
import { latheFaces, type Point2 } from '../../gl3d/faces';
import { fit, type Mesh } from '../../gl3d/shapes';
import { STUFFS, toneOf } from '../../gl3d/stuffs';
import type { Renderer3D } from '../../gl3d/types';
import type { Level } from './tileMesh';
import type { TileSkin } from './view';

export interface TableBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly key: string;
}

export const TRAY_PAD = 0.36;
export const RAIL_WIDTH = 0.22;
export const TABLE_Y = -0.042;
export const FELT_TOP = -0.002;

const RAIL_BOT = -0.04;
const RAIL_TOP = 0.14;
const RAIL_BEVEL = 0.032;
const TABLE_THICK = 0.08;
const PLANK_COUNT = 11;
const PLANK_WIDTH = 3.8;
const PLANK_JOINT = 0.022;
const PLANK_BEVEL = 0.04;
const PLANK_DROP = 0.01;
const TABLE_DEPTH = 36.0;
const FELT_THICK = 0.04;
const BRASS_INSET = 0.075;
const BRASS_WIDTH = 0.032;
const BRASS_Y = 0.002;
const BRASS_H = 0.008;

/** Felt albedo tuned so DAY_MOOD renders near #24513a with fine woven grain. */
const FELT_ALBEDO: Color = hex(0x335a46);
/** Dark mahogany tabletop colour that fills every screen edge by day and in the evening. */
export const TABLE_WOOD_COLOR: Color = mix(STUFFS.mahogany.color, hex(0x1e110b), 0.22);
/** Soft warm dark-brown joint between planks so tone mapping never crushes it to pure black. */
const SEAM_WOOD: Color = mix(TABLE_WOOD_COLOR, hex(0x28130a), 0.38);
const PLANK_TONES: readonly Color[] = [
  mix(TABLE_WOOD_COLOR, hex(0x733c22), 0.26),
  mix(TABLE_WOOD_COLOR, hex(0x361a10), 0.32),
  mix(TABLE_WOOD_COLOR, hex(0x7c4527), 0.18),
  TABLE_WOOD_COLOR,
  mix(TABLE_WOOD_COLOR, hex(0x30170d), 0.36),
  mix(TABLE_WOOD_COLOR, hex(0x6b381f), 0.22),
];
const RAIL_BEVEL_LIGHT: Color = hex(0xc99666);
const RAIL_INNER_DARK: Color = hex(0x1b0e07);
const PIN_BRASS: Color = hex(0x6b4b1c);
const SHADE_DAY: Color = hex(0xefe4ce);
const SHADE_EVENING: Color = hex(0xf8cf8a);
const CUP_PORCELAIN: Color = hex(0xf2ede3);
const CUP_BLUE: Color = hex(0x23528c);
const TEA_DEEP: Color = hex(0x56210b);
const TEA_MID: Color = hex(0x883e18);
const TEA_RING: Color = hex(0xc47d31);
const LAMP_POOL_COLOR: Color = [1, 0.72, 0.34, 0.22];
const RAIL_SHADOW_SCALES = [1, 0.58, 0.26] as const;
const RAIL_SHADOW_STOPS: readonly Color[] = [
  [0.06, 0.04, 0.02, 0.08],
  [0.06, 0.04, 0.02, 0.1],
  [0.06, 0.04, 0.02, 0.12],
];
const OUTER_SHADOW_SCALES = [1] as const;
const OUTER_SHADOW_STOP: readonly Color[] = [[0.06, 0.04, 0.02, 0.11]];

interface CachedSpots {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly lamp: readonly [x: number, z: number];
  readonly cup: readonly [x: number, z: number];
}
const spotCache = new Map<string, CachedSpots>();

function spotsOf(bounds: TableBounds): CachedSpots {
  let spots = spotCache.get(bounds.key);
  if (!spots || spots.minX !== bounds.minX || spots.maxX !== bounds.maxX || spots.minZ !== bounds.minZ || spots.maxZ !== bounds.maxZ) {
    spots = {
      minX: bounds.minX,
      maxX: bounds.maxX,
      minZ: bounds.minZ,
      maxZ: bounds.maxZ,
      lamp: [bounds.minX - TRAY_PAD - RAIL_WIDTH - 0.95, Math.max(bounds.minZ + 2.2, bounds.maxZ - 1.15)],
      cup: [bounds.maxX + TRAY_PAD + RAIL_WIDTH + 0.88, bounds.minZ + 1.8],
    };
    spotCache.set(bounds.key, spots);
  }
  return spots;
}

/** Lower-left spot for the brass table lamp, outside the tray and clear of the page message. */
export function lampSpot(bounds: TableBounds): readonly [x: number, z: number] {
  return spotsOf(bounds).lamp;
}

/** Upper-right spot for the porcelain teacup on its saucer, outside the tray and above the buttons. */
export function cupSpot(bounds: TableBounds): readonly [x: number, z: number] {
  return spotsOf(bounds).cup;
}

interface Pt2 { readonly x: number; readonly z: number }
interface RailMeshSet {
  readonly main: Mesh;
  readonly bevel: Mesh | null;
  readonly inner: Mesh | null;
}
interface TrayMeshes { readonly rails: readonly RailMeshSet[] }
interface PlankGrain {
  readonly mesh: Mesh;
  readonly lighter: boolean;
}
interface PlankMeshes {
  readonly top: Mesh;
  readonly bevels: Mesh;
  readonly grains: readonly (readonly PlankGrain[])[];
}
interface PropMeshes {
  readonly lampBase: Mesh;
  readonly lampShade: Mesh;
  readonly lampBottomRing: Mesh;
  readonly lampTopRing: Mesh;
  readonly saucer: Mesh;
  readonly saucerBlue: Mesh;
  readonly cup: Mesh;
  readonly cupHandle: Mesh;
  readonly cupBlueUpper: Mesh;
  readonly cupBlueLower: Mesh;
  readonly teaDeep: Mesh;
  readonly teaMid: Mesh;
  readonly teaRing: Mesh;
}

// Stepped flat brass foot, crisp 90-degree risers, thin stem, and socket hidden inside the shade.
const LAMP_FOOT: readonly Point2[] = [
  [0, 0], [0.42, 0], [0.42, 0.038], [0.3, 0.038],
  [0.3, 0.074], [0.135, 0.074], [0.135, 0.106], [0.068, 0.106],
  [0.042, 0.132], [0.042, 1.26], [0.065, 1.26], [0.065, 1.32], [0, 1.32],
];
// Smooth flared cream-parchment dome shade with closed wall thickness.
const LAMP_SHADE: readonly Point2[] = [
  [0.54, 1.26], [0.515, 1.335], [0.475, 1.41], [0.42, 1.485],
  [0.35, 1.555], [0.265, 1.615], [0.17, 1.66],
  [0.145, 1.66], [0.145, 1.62], [0.51, 1.26], [0.54, 1.26],
];
// Closed brass rim bead wrapping the bottom edge of the shade.
const LAMP_BOTTOM_RING: readonly Point2[] = [
  [0.525, 1.248], [0.556, 1.248], [0.566, 1.262],
  [0.556, 1.278], [0.532, 1.278], [0.525, 1.262], [0.525, 1.248],
];
// Brass top collar ring, recessed cap, and small turned finial closing the top cleanly.
const LAMP_TOP_RING: readonly Point2[] = [
  [0, 1.64], [0.14, 1.64], [0.14, 1.66], [0.192, 1.66], [0.192, 1.695],
  [0.142, 1.695], [0.125, 1.678], [0.055, 1.678], [0.032, 1.705],
  [0.048, 1.735], [0.038, 1.762], [0, 1.775],
];
// Matching porcelain saucer with raised rounded rim and flat well at y = 0.032.
const SAUCER: readonly Point2[] = [
  [0, 0], [0.24, 0], [0.25, 0.016], [0.37, 0.024], [0.44, 0.044], [0.485, 0.072],
  [0.495, 0.088], [0.482, 0.098], [0.464, 0.092], [0.422, 0.062], [0.355, 0.042], [0.245, 0.032], [0, 0.032],
];
// Thin cobalt rim stripe lying just proud of the inner saucer slope.
const SAUCER_BLUE: readonly Point2[] = [[0.462, 0.0935], [0.446, 0.0815]];
// Porcelain teacup seated inside the saucer well with a smooth rounded thin lip.
const CUP: readonly Point2[] = [
  [0.19, 0.028], [0.205, 0.028], [0.215, 0.062], [0.265, 0.125], [0.305, 0.215],
  [0.326, 0.32], [0.334, 0.415], [0.338, 0.468], [0.333, 0.481], [0.326, 0.486],
  [0.319, 0.481], [0.314, 0.466], [0.308, 0.412], [0.295, 0.34],
];
// Double cobalt pinstripe around the upper outer cup wall, offset outward to avoid z-fighting.
const CUP_BLUE_UPPER: readonly Point2[] = [[0.3375, 0.422], [0.3395, 0.448]];
const CUP_BLUE_LOWER: readonly Point2[] = [[0.334, 0.382], [0.335, 0.394]];
// Three concentric upward-facing tea rings from deep amber centre to lighter meniscus edge.
const TEA_DEEP_PROFILE: readonly Point2[] = [[0.255, 0.392], [0, 0.392]];
const TEA_MID_PROFILE: readonly Point2[] = [[0.285, 0.3935], [0.255, 0.392]];
const TEA_RING_PROFILE: readonly Point2[] = [[0.309, 0.397], [0.285, 0.3935]];
// Domed brass pin for corner plates, bottom tucked into the plate surface.
const PIN_PROFILE: readonly Point2[] = [[0.02, -0.002], [0.02, 0.003], [0.013, 0.008], [0, 0.01]];

const propsCache = new Map<number, PropMeshes>();
const trayCache = new Map<string, TrayMeshes>();
const cornerCache = new Map<string, Mesh>();
let plankCache: PlankMeshes | null = null;
let pinCache: Mesh | null = null;

/** Outward-facing quad whose winding is verified against the target normal. */
function pushQuad(
  points: number[][],
  indices: number[],
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  c: readonly [number, number, number],
  d: readonly [number, number, number],
  normal: readonly [number, number, number],
): void {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  const cx = uy * vz - uz * vy;
  const cy = uz * vx - ux * vz;
  const cz = ux * vy - uy * vx;
  const base = points.length;
  points.push(
    [a[0], a[1], a[2], normal[0], normal[1], normal[2]],
    [b[0], b[1], b[2], normal[0], normal[1], normal[2]],
    [c[0], c[1], c[2], normal[0], normal[1], normal[2]],
    [d[0], d[1], d[2], normal[0], normal[1], normal[2]],
  );
  if (cx * normal[0] + cy * normal[1] + cz * normal[2] >= 0) {
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  } else {
    indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
}

/** Graceful flattened porcelain teacup handle whose ends embed cleanly into the outer cup wall. */
function buildCupHandle(): Mesh {
  const segs = 14;
  const ring = 8;
  const rx = 0.022;
  const rz = 0.017;
  const p0x = 0.295;
  const p0y = 0.405;
  const p1x = 0.49;
  const p1y = 0.435;
  const p2x = 0.47;
  const p2y = 0.165;
  const p3x = 0.245;
  const p3y = 0.145;
  const points: number[][] = [];
  const indices: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const u = 1 - t;
    const px = u * u * u * p0x + 3 * u * u * t * p1x + 3 * u * t * t * p2x + t * t * t * p3x;
    const py = u * u * u * p0y + 3 * u * u * t * p1y + 3 * u * t * t * p2y + t * t * t * p3y;
    const tx = 3 * u * u * (p1x - p0x) + 6 * u * t * (p2x - p1x) + 3 * t * t * (p3x - p2x);
    const ty = 3 * u * u * (p1y - p0y) + 6 * u * t * (p2y - p1y) + 3 * t * t * (p3y - p2y);
    const tLen = Math.hypot(tx, ty) || 1;
    // Right-handed frame normal in XY paired with the triangle winding below produces outward normals.
    const nx = ty / tLen;
    const ny = -tx / tLen;
    for (let j = 0; j < ring; j++) {
      const a = (j * 2 * Math.PI) / ring;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const gnx = (ca / rx) * nx;
      const gny = (ca / rx) * ny;
      const gnz = sa / rz;
      const nLen = Math.hypot(gnx, gny, gnz) || 1;
      points.push([px + rx * ca * nx, py + rx * ca * ny, rz * sa, gnx / nLen, gny / nLen, gnz / nLen]);
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < ring; j++) {
      const next = (j + 1) % ring;
      const a = i * ring + j;
      const b = (i + 1) * ring + j;
      const c = (i + 1) * ring + next;
      const d = i * ring + next;
      indices.push(a, b, c, a, c, d);
    }
  }
  return fit({ points, indices }, [], []);
}

function propsOf(sides: number): PropMeshes {
  let props = propsCache.get(sides);
  if (!props) {
    props = {
      lampBase: fit(latheFaces(LAMP_FOOT, sides), [], []),
      lampShade: fit(latheFaces(LAMP_SHADE, sides), [], []),
      lampBottomRing: fit(latheFaces(LAMP_BOTTOM_RING, sides), [], []),
      lampTopRing: fit(latheFaces(LAMP_TOP_RING, sides), [], []),
      saucer: fit(latheFaces(SAUCER, sides), [], []),
      saucerBlue: fit(latheFaces(SAUCER_BLUE, sides), [], []),
      cup: fit(latheFaces(CUP, sides), [], []),
      cupHandle: buildCupHandle(),
      cupBlueUpper: fit(latheFaces(CUP_BLUE_UPPER, sides), [], []),
      cupBlueLower: fit(latheFaces(CUP_BLUE_LOWER, sides), [], []),
      teaDeep: fit(latheFaces(TEA_DEEP_PROFILE, sides), [], []),
      teaMid: fit(latheFaces(TEA_MID_PROFILE, sides), [], []),
      teaRing: fit(latheFaces(TEA_RING_PROFILE, sides), [], []),
    };
    propsCache.set(sides, props);
  }
  return props;
}

/** One chamfered mahogany plank top, soft edge bevels, and subtle longitudinal grain ribbons. */
function plankMeshesOf(): PlankMeshes {
  if (!plankCache) {
    const hw = (PLANK_WIDTH - PLANK_JOINT) / 2;
    const hz = TABLE_DEPTH / 2;
    const flatHw = hw - PLANK_BEVEL;
    const topPts: number[][] = [];
    const topIdx: number[] = [];
    pushQuad(topPts, topIdx, [-flatHw, TABLE_Y, -hz], [flatHw, TABLE_Y, -hz], [flatHw, TABLE_Y, hz], [-flatHw, TABLE_Y, hz], [0, 1, 0]);

    const bevPts: number[][] = [];
    const bevIdx: number[] = [];
    const bLen = Math.hypot(PLANK_BEVEL, PLANK_DROP);
    const bnx = PLANK_DROP / bLen;
    const bny = PLANK_BEVEL / bLen;
    const dropY = TABLE_Y - PLANK_DROP;
    pushQuad(bevPts, bevIdx, [-hw, dropY, -hz], [-flatHw, TABLE_Y, -hz], [-flatHw, TABLE_Y, hz], [-hw, dropY, hz], [-bnx, bny, 0]);
    pushQuad(bevPts, bevIdx, [flatHw, TABLE_Y, -hz], [hw, dropY, -hz], [hw, dropY, hz], [flatHw, TABLE_Y, hz], [bnx, bny, 0]);

    const grains: PlankGrain[][] = [];
    const zSegs = 2;
    const gy = TABLE_Y + 0.0006;
    for (let i = 0; i < PLANK_COUNT; i++) {
      const list: PlankGrain[] = [];
      for (let g = 0; g < 2; g++) {
        const s1 = (i * 0.618034 + g * 0.371966 + 0.13) % 1;
        const s2 = (i * 0.381966 + g * 0.718034 + 0.41) % 1;
        const side = g === 0 ? -1 : 1;
        const width = 0.28 + s1 * 0.3;
        const centerBase = side * (0.34 + s2 * 0.92);
        const drift = (s1 - 0.5) * 0.18;
        const gPts: number[][] = [];
        const gIdx: number[] = [];
        for (let k = 0; k < zSegs; k++) {
          const z0 = -hz + (k * TABLE_DEPTH) / zSegs;
          const z1 = -hz + ((k + 1) * TABLE_DEPTH) / zSegs;
          const x0 = centerBase + Math.sin((k / zSegs) * Math.PI * 1.5 + s2 * 6) * drift;
          const x1 = centerBase + Math.sin(((k + 1) / zSegs) * Math.PI * 1.5 + s2 * 6) * drift;
          const w0 = width * (0.9 + 0.2 * Math.sin(k * 2.1 + s1 * 5));
          const w1 = width * (0.9 + 0.2 * Math.sin((k + 1) * 2.1 + s1 * 5));
          pushQuad(gPts, gIdx, [x0 - w0 / 2, gy, z0], [x0 + w0 / 2, gy, z0], [x1 + w1 / 2, gy, z1], [x1 - w1 / 2, gy, z1], [0, 1, 0]);
        }
        list.push({ mesh: fit({ points: gPts, indices: gIdx }, [], []), lighter: (i + g) % 2 === 0 });
      }
      grains.push(list);
    }

    plankCache = {
      top: fit({ points: topPts, indices: topIdx }, [], []),
      bevels: fit({ points: bevPts, indices: bevIdx }, [], []),
      grains,
    };
  }
  return plankCache;
}

/** Flush L-shaped brass plate sized to sit cleanly inside the flat top of a mitred rail corner. */
function cornerPlateOf(sx: number, sz: number): Mesh {
  const key = `${sx},${sz}`;
  let mesh = cornerCache.get(key);
  if (!mesh) {
    const hw = 0.064;
    const arm = 0.28;
    const y0 = RAIL_TOP - 0.002;
    const y1 = RAIL_TOP + 0.008;
    const pts: number[][] = [];
    const idx: number[] = [];
    // X-arm including the outer corner square.
    const xOut = sx * hw;
    const xIn = -sx * arm;
    const zOut = sz * hw;
    const zMid = -sz * hw;
    const zIn = -sz * arm;
    const xMid = -sx * hw;
    const boxTop = (x0: number, x1: number, z0: number, z1: number) => {
      pushQuad(pts, idx, [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0]);
    };
    const skirt = (x0: number, z0: number, x1: number, z1: number, nx: number, nz: number) => {
      pushQuad(pts, idx, [x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0], [nx, 0, nz]);
    };
    boxTop(xOut, xIn, zOut, zMid);
    boxTop(xOut, xMid, zMid, zIn);
    skirt(xOut, zOut, xIn, zOut, 0, sz);
    skirt(xIn, zOut, xIn, zMid, -sx, 0);
    skirt(xIn, zMid, xMid, zMid, 0, -sz);
    skirt(xMid, zMid, xMid, zIn, -sx, 0);
    skirt(xMid, zIn, xOut, zIn, 0, -sz);
    skirt(xOut, zIn, xOut, zOut, sx, 0);
    mesh = fit({ points: pts, indices: idx }, [], []);
    cornerCache.set(key, mesh);
  }
  return mesh;
}

function pinMeshOf(): Mesh {
  return (pinCache ??= fit(latheFaces(PIN_PROFILE, 6), [], []));
}

/** Builds one mitred walnut rail trapezoid separated into main body, lighter upper bevels, and darker inner side. */
function mitredRail(i0: Pt2, i1: Pt2, o0: Pt2, o1: Pt2, bevel: boolean): RailMeshSet {
  const mainPts: number[][] = [];
  const mainIdx: number[] = [];
  const bevPts: number[][] = [];
  const bevIdx: number[] = [];
  const inPts: number[][] = [];
  const inIdx: number[] = [];
  const mx = (i0.x + i1.x + o0.x + o1.x) / 4;
  const mz = (i0.z + i1.z + o0.z + o1.z) / 4;
  const edgeNormal = (p0: Pt2, p1: Pt2): readonly [number, number] => {
    const dx = p1.x - p0.x;
    const dz = p1.z - p0.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len;
    const nz = dx / len;
    return nx * ((p0.x + p1.x) / 2 - mx) + nz * ((p0.z + p1.z) / 2 - mz) < 0 ? [-nx, -nz] : [nx, nz];
  };
  const side = (pts: number[][], idx: number[], p0: Pt2, p1: Pt2, y0: number, y1: number) => {
    const [nx, nz] = edgeNormal(p0, p1);
    pushQuad(pts, idx, [p0.x, y0, p0.z], [p1.x, y0, p1.z], [p1.x, y1, p1.z], [p0.x, y1, p0.z], [nx, 0, nz]);
  };
  const topY = bevel ? RAIL_TOP - RAIL_BEVEL : RAIL_TOP;
  if (bevel) side(inPts, inIdx, i0, i1, RAIL_BOT, topY);
  else side(mainPts, mainIdx, i0, i1, RAIL_BOT, topY);
  side(mainPts, mainIdx, o0, o1, RAIL_BOT, topY);
  side(mainPts, mainIdx, i0, o0, RAIL_BOT, RAIL_TOP);
  side(mainPts, mainIdx, i1, o1, RAIL_BOT, RAIL_TOP);

  const lerp = (a: Pt2, b: Pt2, t: number): Pt2 => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
  const t = bevel ? RAIL_BEVEL / RAIL_WIDTH : 0;
  const ti0 = lerp(i0, o0, t);
  const ti1 = lerp(i1, o1, t);
  const to0 = lerp(o0, i0, t);
  const to1 = lerp(o1, i1, t);
  if (bevel) {
    const bevelFace = (b0: Pt2, b1: Pt2, u0: Pt2, u1: Pt2) => {
      const [nx, nz] = edgeNormal(b0, b1);
      pushQuad(
        bevPts,
        bevIdx,
        [b0.x, topY, b0.z],
        [b1.x, topY, b1.z],
        [u1.x, RAIL_TOP, u1.z],
        [u0.x, RAIL_TOP, u0.z],
        [nx * Math.SQRT1_2, Math.SQRT1_2, nz * Math.SQRT1_2],
      );
    };
    bevelFace(i0, i1, ti0, ti1);
    bevelFace(o0, o1, to0, to1);
  }
  pushQuad(mainPts, mainIdx, [ti0.x, RAIL_TOP, ti0.z], [ti1.x, RAIL_TOP, ti1.z], [to1.x, RAIL_TOP, to1.z], [to0.x, RAIL_TOP, to0.z], [0, 1, 0]);
  return {
    main: fit({ points: mainPts, indices: mainIdx }, [], []),
    bevel: bevel ? fit({ points: bevPts, indices: bevIdx }, [], []) : null,
    inner: bevel ? fit({ points: inPts, indices: inIdx }, [], []) : null,
  };
}

function trayMeshesOf(bounds: TableBounds, bevel: boolean): TrayMeshes {
  const key = `${bounds.key}:${bevel ? 1 : 0}`;
  let tray = trayCache.get(key);
  if (!tray) {
    const cx = (bounds.minX + bounds.maxX) / 2;
    const cz = (bounds.minZ + bounds.maxZ) / 2;
    const ihw = (bounds.maxX - bounds.minX) / 2 + TRAY_PAD;
    const ihd = (bounds.maxZ - bounds.minZ) / 2 + TRAY_PAD;
    const ohw = ihw + RAIL_WIDTH;
    const ohd = ihd + RAIL_WIDTH;
    const iTL: Pt2 = { x: cx - ihw, z: cz - ihd };
    const iTR: Pt2 = { x: cx + ihw, z: cz - ihd };
    const iBR: Pt2 = { x: cx + ihw, z: cz + ihd };
    const iBL: Pt2 = { x: cx - ihw, z: cz + ihd };
    const oTL: Pt2 = { x: cx - ohw, z: cz - ohd };
    const oTR: Pt2 = { x: cx + ohw, z: cz - ohd };
    const oBR: Pt2 = { x: cx + ohw, z: cz + ohd };
    const oBL: Pt2 = { x: cx - ohw, z: cz + ohd };
    tray = {
      rails: [
        mitredRail(iTL, iTR, oTL, oTR, bevel),
        mitredRail(iBL, iBR, oBL, oBR, bevel),
        mitredRail(iTL, iBL, oTL, oBL, bevel),
        mitredRail(iTR, iBR, oTR, oBR, bevel),
      ],
    };
    trayCache.set(key, tray);
  }
  return tray;
}

function drawStraightShadow(
  r3: Renderer3D,
  quad: Mesh,
  wx: number,
  wy: number,
  wz: number,
  reach: number,
  span: number,
  turn: number,
  scales: readonly number[],
  stops: readonly Color[],
): void {
  for (let i = 0; i < stops.length; i++) {
    r3.push();
    r3.translate(wx, wy, wz);
    if (turn !== 0) r3.rotateY(turn);
    r3.scale(reach * scales[i], 1, span);
    r3.mesh(quad, 0, 0, 0, stops[i]);
    r3.pop();
  }
}

/** Draws the entire baked mahjong table, tray, optional brass corners, and two props per look. */
export function drawTable3D(
  sub: Renderer3D,
  bounds: TableBounds,
  dark: boolean,
  level: Level,
  showProps = level === 'high' || level === 'medium',
  skin?: TileSkin,
): void {
  const innerW = bounds.maxX - bounds.minX + 2 * TRAY_PAD;
  const innerD = bounds.maxZ - bounds.minZ + 2 * TRAY_PAD;
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cz = (bounds.minZ + bounds.maxZ) / 2;
  const fullTableW = PLANK_COUNT * PLANK_WIDTH;
  const plain = level === 'plain';
  const detail = level === 'high' || level === 'medium';

  // Full-bleed tabletop planks extending to every screen edge.
  if (plain) {
    sub.material('matte', 0);
    sub.box(cx, TABLE_Y - TABLE_THICK / 2, cz, fullTableW, TABLE_THICK, TABLE_DEPTH, skin ? (dark ? skin.evening.wood : skin.day.wood) : TABLE_WOOD_COLOR, 0);
  } else {
    const seam = skin ? skin.seamWood : SEAM_WOOD;
    const tones = skin ? skin.plankTones : PLANK_TONES;
    const plankMat = skin ? skin.plankMaterial : 'polish';
    sub.material('matte', 0);
    sub.box(cx, TABLE_Y - PLANK_DROP - 0.01, cz, fullTableW, 0.02, TABLE_DEPTH, seam, 0);
    const planks = plankMeshesOf();
    const halfCount = (PLANK_COUNT - 1) / 2;
    for (let i = 0; i < PLANK_COUNT; i++) {
      const px = cx + (i - halfCount) * PLANK_WIDTH;
      const tone = tones[i % tones.length];
      sub.material(plankMat, i);
      sub.mesh(planks.top, px, 0, cz, tone);
      sub.mesh(planks.bevels, px, 0, cz, mix(tone, seam, 0.42));
      for (const grain of planks.grains[i]) {
        const gColor = skin
          ? grain.lighter ? mix(tone, skin.railBevelLight, 0.1) : mix(tone, seam, 0.14)
          : grain.lighter ? mix(tone, hex(0x7c4527), 0.12) : mix(tone, hex(0x28130a), 0.14);
        sub.mesh(grain.mesh, px, 0, cz, gColor);
      }
    }
  }

  // Cloth or stone mat recessed inside the tray.
  sub.material(skin ? skin.matMaterial : 'felt', 0);
  sub.box(cx, FELT_TOP - FELT_THICK / 2, cz, innerW, FELT_THICK, innerD, skin ? (dark ? skin.evening.table : skin.day.table) : FELT_ALBEDO, 0);

  // Inlay line framing the mat.
  const lineW = innerW - 2 * BRASS_INSET;
  const lineD = innerD - 2 * BRASS_INSET;
  const halfLineX = (lineW - BRASS_WIDTH) / 2;
  const halfLineZ = (lineD - BRASS_WIDTH) / 2;
  const trim = skin ? skin.trimColor : STUFFS.brass.color;
  sub.material('brass', 0);
  sub.box(cx, BRASS_Y, cz - halfLineZ, lineW, BRASS_H, BRASS_WIDTH, trim, 0);
  sub.box(cx, BRASS_Y, cz + halfLineZ, lineW, BRASS_H, BRASS_WIDTH, trim, 0);
  sub.box(cx - halfLineX, BRASS_Y, cz, BRASS_WIDTH, BRASS_H, lineD - 2 * BRASS_WIDTH, trim, 0);
  sub.box(cx + halfLineX, BRASS_Y, cz, BRASS_WIDTH, BRASS_H, lineD - 2 * BRASS_WIDTH, trim, 0);

  // Four mitred rails with lighter upper bevels and darker inner sides.
  const { rails } = trayMeshesOf(bounds, detail);
  for (let i = 0; i < rails.length; i++) {
    const baseRail = skin ? (dark ? skin.evening.trayRail : skin.day.trayRail) : toneOf(STUFFS.walnut, i);
    const railColor = skin && i % 2 === 1 ? mix(baseRail, skin.railBevelLight, 0.08) : baseRail;
    sub.material(skin ? skin.railMaterial : 'polish', i);
    sub.mesh(rails[i].main, 0, 0, 0, railColor);
    if (rails[i].bevel) sub.mesh(rails[i].bevel!, 0, 0, 0, mix(railColor, skin ? skin.railBevelLight : RAIL_BEVEL_LIGHT, 0.28));
    if (rails[i].inner) sub.mesh(rails[i].inner!, 0, 0, 0, mix(railColor, skin ? skin.railInnerDark : RAIL_INNER_DARK, 0.48));
  }

  if (!detail) return;
  if (skin) {
    if (showProps) skin.drawProps?.(sub, bounds, dark, level);
    return;
  }

  // Four flush brass L-plates laid squarely on the mitred corners, each fastened with two tiny pins.
  const midX = innerW / 2 + RAIL_WIDTH / 2;
  const midZ = innerD / 2 + RAIL_WIDTH / 2;
  const pin = pinMeshOf();
  for (let sx = -1; sx <= 1; sx += 2) {
    for (let sz = -1; sz <= 1; sz += 2) {
      const cornerX = cx + sx * midX;
      const cornerZ = cz + sz * midZ;
      sub.material('brass', 0);
      sub.mesh(cornerPlateOf(sx, sz), cornerX, 0, cornerZ, STUFFS.brass.color);
      sub.material('brass', 1);
      sub.mesh(pin, cornerX - sx * 0.19, RAIL_TOP + 0.008, cornerZ, PIN_BRASS);
      sub.mesh(pin, cornerX, RAIL_TOP + 0.008, cornerZ - sz * 0.19, PIN_BRASS);
    }
  }

  if (!showProps) return;

  // Smooth brass table lamp on the left and porcelain teacup on its saucer on the upper-right.
  const props = propsOf(level === 'high' ? 32 : 28);
  const [lx, lz] = lampSpot(bounds);
  const [tx, tz] = cupSpot(bounds);

  sub.material('brass', 1);
  sub.mesh(props.lampBase, lx, TABLE_Y, lz, STUFFS.brass.color);
  sub.mesh(props.lampBottomRing, lx, TABLE_Y, lz, STUFFS.brass.color);
  sub.mesh(props.lampTopRing, lx, TABLE_Y, lz, STUFFS.brass.color);
  sub.material('satin', 0);
  sub.glow(dark ? 0.48 : 0);
  sub.mesh(props.lampShade, lx, TABLE_Y, lz, dark ? SHADE_EVENING : SHADE_DAY);
  sub.glow(0);

  sub.material('ceramic', 0);
  sub.mesh(props.saucer, tx, TABLE_Y, tz, CUP_PORCELAIN);
  sub.mesh(props.saucerBlue, tx, TABLE_Y, tz, CUP_BLUE);
  sub.mesh(props.cup, tx, TABLE_Y, tz, CUP_PORCELAIN);
  sub.mesh(props.cupHandle, tx, TABLE_Y, tz, CUP_PORCELAIN);
  sub.mesh(props.cupBlueUpper, tx, TABLE_Y, tz, CUP_BLUE);
  sub.mesh(props.cupBlueLower, tx, TABLE_Y, tz, CUP_BLUE);
  sub.material('enamel', 0);
  sub.mesh(props.teaDeep, tx, TABLE_Y, tz, TEA_DEEP);
  sub.mesh(props.teaMid, tx, TABLE_Y, tz, TEA_MID);
  sub.mesh(props.teaRing, tx, TABLE_Y, tz, TEA_RING);
}

/**
 * Draws translucent shadows and the evening warm lamp light pool outside `r3.still`.
 * Uses `r3.shadow`, `r3.halo`, and the shared `shadowQuad` mesh so zero draw calls are added.
 */
export function drawTableEffects(
  r3: Renderer3D,
  bounds: TableBounds,
  dark: boolean,
  level: Level,
  showProps: boolean,
  shadowQuad: Mesh,
  skin?: TileSkin,
): void {
  if (level === 'plain') return;
  const innerW = bounds.maxX - bounds.minX + 2 * TRAY_PAD;
  const innerD = bounds.maxZ - bounds.minZ + 2 * TRAY_PAD;
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cz = (bounds.minZ + bounds.maxZ) / 2;
  const ihw = innerW / 2;
  const ihd = innerD / 2;
  const ohw = ihw + RAIL_WIDTH;
  const ohd = ihd + RAIL_WIDTH;
  const innerY = FELT_TOP + 0.0012;
  const outerY = TABLE_Y + 0.002;

  r3.push();
  r3.material('matte', 0);
  r3.glow(0);
  // Inner rail shadows falling onto the green felt.
  drawStraightShadow(r3, shadowQuad, cx - ihw, innerY, cz, 0.22, innerD, 0, RAIL_SHADOW_SCALES, RAIL_SHADOW_STOPS);
  drawStraightShadow(r3, shadowQuad, cx + ihw, innerY, cz, 0.12, innerD, Math.PI, RAIL_SHADOW_SCALES, RAIL_SHADOW_STOPS);
  drawStraightShadow(r3, shadowQuad, cx, innerY, cz - ihd, 0.13, innerW, -Math.PI / 2, RAIL_SHADOW_SCALES, RAIL_SHADOW_STOPS);
  drawStraightShadow(r3, shadowQuad, cx, innerY, cz + ihd, 0.2, innerW, Math.PI / 2, RAIL_SHADOW_SCALES, RAIL_SHADOW_STOPS);
  // Subtle outer contact shadows grounding the walnut tray on the wood tabletop.
  drawStraightShadow(r3, shadowQuad, cx + ohw, outerY, cz, 0.16, innerD + 2 * RAIL_WIDTH, 0, OUTER_SHADOW_SCALES, OUTER_SHADOW_STOP);
  drawStraightShadow(r3, shadowQuad, cx - ohw, outerY, cz, 0.1, innerD + 2 * RAIL_WIDTH, Math.PI, OUTER_SHADOW_SCALES, OUTER_SHADOW_STOP);
  drawStraightShadow(r3, shadowQuad, cx, outerY, cz - ohd, 0.16, innerW + 2 * RAIL_WIDTH, Math.PI / 2, OUTER_SHADOW_SCALES, OUTER_SHADOW_STOP);
  drawStraightShadow(r3, shadowQuad, cx, outerY, cz + ohd, 0.1, innerW + 2 * RAIL_WIDTH, -Math.PI / 2, OUTER_SHADOW_SCALES, OUTER_SHADOW_STOP);
  r3.pop();

  if (!showProps || (level !== 'high' && level !== 'medium')) return;
  if (skin) {
    skin.propShadows?.(r3, bounds, dark);
    return;
  }

  const lamp = lampSpot(bounds);
  const cup = cupSpot(bounds);
  const lx = lamp[0];
  const lz = lamp[1];
  const tx = cup[0];
  const tz = cup[1];

  // Soft round shader shadows at the foot of the lamp and saucer, with zero polygon edges.
  r3.shadow(lx + 0.09, TABLE_Y + 0.0025, lz - 0.07, 1.38, 1.38);
  r3.shadow(lx + 0.02, TABLE_Y + 0.003, lz - 0.02, 0.94, 0.94);
  if (dark) r3.halo(lx, TABLE_Y + 0.006, lz, 3.8, LAMP_POOL_COLOR, true);

  r3.shadow(tx + 0.07, TABLE_Y + 0.0025, tz - 0.05, 1.24, 1.24);
  r3.shadow(tx + 0.015, TABLE_Y + 0.003, tz - 0.015, 0.88, 0.88);
}
