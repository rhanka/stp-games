/**
 * Baked dark wood tabletop, recessed green felt tray with mitred walnut rails, brass line,
 * corner clasps, brass table lamp and porcelain teacup on a coaster.
 * Drawn outside any group via one `r3.still('mahjong-table', ...)` call so it costs one draw call.
 */
import { hex, mix } from '../../gl/color';
import type { Color } from '../../gl/types';
import { latheFaces, type Point2 } from '../../gl3d/faces';
import { fit, type Mesh } from '../../gl3d/shapes';
import { STUFFS, toneOf } from '../../gl3d/stuffs';
import type { Renderer3D } from '../../gl3d/types';
import type { Level } from './tileMesh';

export interface TableBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly key: string;
}

export const TRAY_PAD = 0.36;
export const RAIL_WIDTH = 0.22;
const RAIL_BOT = -0.04;
const RAIL_TOP = 0.14;
const RAIL_BEVEL = 0.024;
const TABLE_Y = -0.042;
const TABLE_THICK = 0.08;
const PLANK_COUNT = 7;
const PLANK_WIDTH = 7.0;
const TABLE_DEPTH = 36.0;
const FELT_TOP = -0.002;
const FELT_THICK = 0.04;
const BRASS_INSET = 0.075;
const BRASS_WIDTH = 0.032;
const BRASS_Y = 0.002;
const BRASS_H = 0.008;

/** Felt albedo tuned so DAY_MOOD renders near #24513a with fine woven grain. */
const FELT_ALBEDO: Color = hex(0x335a46);
/** Dark mahogany tabletop colour that fills every screen edge by day and in the evening. */
export const TABLE_WOOD_COLOR: Color = mix(STUFFS.mahogany.color, hex(0x1e110b), 0.22);
const TABLE_WOOD = { color: TABLE_WOOD_COLOR, material: 'polish', vary: 0.07 } as const;
const SEAM_WOOD: Color = hex(0x1b0f09);
const SHADE_DAY: Color = hex(0xe7d6b8);
const SHADE_EVENING: Color = hex(0xf6b96c);
const BULB_EVENING: Color = hex(0xffe1ad);
const CUP_PORCELAIN: Color = hex(0xf0ebe1);
const TEA_AMBER: Color = hex(0x88482c);
const COASTER_WOOD: Color = mix(STUFFS.walnut.color, hex(0x2a180e), 0.2);

/** Lower-left spot for the brass table lamp, outside the tray and clear of the page message. */
export function lampSpot(bounds: TableBounds): readonly [x: number, z: number] {
  return [bounds.minX - TRAY_PAD - RAIL_WIDTH - 0.95, Math.max(bounds.minZ + 2.2, bounds.maxZ - 1.15)];
}

/** Upper-right spot for the porcelain teacup on its coaster, outside the tray and above the buttons. */
export function cupSpot(bounds: TableBounds): readonly [x: number, z: number] {
  return [bounds.maxX + TRAY_PAD + RAIL_WIDTH + 0.88, bounds.minZ + 1.8];
}

interface Pt2 { readonly x: number; readonly z: number }
interface TrayMeshes { readonly rails: readonly Mesh[] }
interface PropMeshes {
  readonly lampBase: Mesh;
  readonly lampShade: Mesh;
  readonly lampBulb: Mesh;
  readonly coaster: Mesh;
  readonly cup: Mesh;
  readonly tea: Mesh;
}

const LAMP_BASE: readonly Point2[] = [
  [0, 0], [0.44, 0], [0.46, 0.04], [0.42, 0.09], [0.22, 0.14],
  [0.14, 0.2], [0.075, 0.28], [0.075, 1.18], [0.16, 1.24], [0.08, 1.32], [0, 1.32],
];
const LAMP_SHADE: readonly Point2[] = [
  [0.54, 1.18], [0.56, 1.22], [0.38, 1.78], [0.36, 1.82],
  [0.32, 1.82], [0.34, 1.78], [0.51, 1.22], [0.54, 1.18],
];
const LAMP_BULB: readonly Point2[] = [[0, 1.22], [0.22, 1.22], [0.22, 1.32], [0, 1.32]];
const COASTER: readonly Point2[] = [[0, 0], [0.44, 0], [0.46, 0.03], [0.44, 0.05], [0, 0.05]];
const CUP: readonly Point2[] = [
  [0, 0.05], [0.22, 0.05], [0.25, 0.09], [0.33, 0.34], [0.34, 0.49],
  [0.32, 0.51], [0.29, 0.49], [0.27, 0.33], [0.19, 0.12], [0, 0.12],
];
const TEA: readonly Point2[] = [[0, 0.39], [0.285, 0.39], [0.285, 0.41], [0, 0.41]];

let propsCache: PropMeshes | null = null;
const trayCache = new Map<string, TrayMeshes>();

function propsOf(): PropMeshes {
  if (!propsCache) {
    propsCache = {
      lampBase: fit(latheFaces(LAMP_BASE, 12), [], []),
      lampShade: fit(latheFaces(LAMP_SHADE, 12), [], []),
      lampBulb: fit(latheFaces(LAMP_BULB, 8), [], []),
      coaster: fit(latheFaces(COASTER, 12), [], []),
      cup: fit(latheFaces(CUP, 12), [], []),
      tea: fit(latheFaces(TEA, 10), [], []),
    };
  }
  return propsCache;
}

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

/** Builds one mitred walnut rail trapezoid with optional soft top chamfers. */
function mitredRail(i0: Pt2, i1: Pt2, o0: Pt2, o1: Pt2, bevel: boolean): Mesh {
  const points: number[][] = [];
  const indices: number[] = [];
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
  const side = (p0: Pt2, p1: Pt2, y0: number, y1: number) => {
    const [nx, nz] = edgeNormal(p0, p1);
    pushQuad(points, indices, [p0.x, y0, p0.z], [p1.x, y0, p1.z], [p1.x, y1, p1.z], [p0.x, y1, p0.z], [nx, 0, nz]);
  };
  const topY = bevel ? RAIL_TOP - RAIL_BEVEL : RAIL_TOP;
  side(i0, i1, RAIL_BOT, topY);
  side(o0, o1, RAIL_BOT, topY);
  side(i0, o0, RAIL_BOT, RAIL_TOP);
  side(i1, o1, RAIL_BOT, RAIL_TOP);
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
        points,
        indices,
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
  pushQuad(points, indices, [ti0.x, RAIL_TOP, ti0.z], [ti1.x, RAIL_TOP, ti1.z], [to1.x, RAIL_TOP, to1.z], [to0.x, RAIL_TOP, to0.z], [0, 1, 0]);
  return fit({ points, indices }, [], []);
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

/** Draws the entire baked mahjong table, tray, brass line and optional lamp and teacup. */
export function drawTable3D(sub: Renderer3D, bounds: TableBounds, dark: boolean, level: Level): void {
  const innerW = bounds.maxX - bounds.minX + 2 * TRAY_PAD;
  const innerD = bounds.maxZ - bounds.minZ + 2 * TRAY_PAD;
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cz = (bounds.minZ + bounds.maxZ) / 2;
  const fullTableW = PLANK_COUNT * PLANK_WIDTH;
  const plain = level === 'plain';
  const showProps = level === 'high' || level === 'medium';

  // Full-bleed dark wood tabletop planks extending to every screen edge.
  if (plain) {
    sub.material('matte', 0);
    sub.box(cx, TABLE_Y - TABLE_THICK / 2, cz, fullTableW, TABLE_THICK, TABLE_DEPTH, TABLE_WOOD_COLOR, 0);
  } else {
    sub.material('matte', 0);
    sub.box(cx, TABLE_Y - 0.02, cz, fullTableW, 0.02, TABLE_DEPTH, SEAM_WOOD, 0);
    const halfCount = (PLANK_COUNT - 1) / 2;
    for (let i = 0; i < PLANK_COUNT; i++) {
      sub.material(TABLE_WOOD.material, i);
      sub.box(cx + (i - halfCount) * PLANK_WIDTH, TABLE_Y - TABLE_THICK / 2, cz, PLANK_WIDTH - 0.04, TABLE_THICK, TABLE_DEPTH, toneOf(TABLE_WOOD, i), 0);
    }
  }

  // Green baize felt recessed inside the tray.
  sub.material('felt', 0);
  sub.box(cx, FELT_TOP - FELT_THICK / 2, cz, innerW, FELT_THICK, innerD, FELT_ALBEDO, 0);

  // Brass inlay line framing the green felt.
  const lineW = innerW - 2 * BRASS_INSET;
  const lineD = innerD - 2 * BRASS_INSET;
  const halfLineX = (lineW - BRASS_WIDTH) / 2;
  const halfLineZ = (lineD - BRASS_WIDTH) / 2;
  sub.material('brass', 0);
  sub.box(cx, BRASS_Y, cz - halfLineZ, lineW, BRASS_H, BRASS_WIDTH, STUFFS.brass.color, 0);
  sub.box(cx, BRASS_Y, cz + halfLineZ, lineW, BRASS_H, BRASS_WIDTH, STUFFS.brass.color, 0);
  sub.box(cx - halfLineX, BRASS_Y, cz, BRASS_WIDTH, BRASS_H, lineD - 2 * BRASS_WIDTH, STUFFS.brass.color, 0);
  sub.box(cx + halfLineX, BRASS_Y, cz, BRASS_WIDTH, BRASS_H, lineD - 2 * BRASS_WIDTH, STUFFS.brass.color, 0);

  // Four mitred walnut rails.
  const { rails } = trayMeshesOf(bounds, showProps);
  for (let i = 0; i < rails.length; i++) {
    sub.material('polish', i);
    sub.mesh(rails[i], 0, 0, 0, toneOf(STUFFS.walnut, i));
  }

  if (!showProps) return;

  // Four flush brass L-clasps sitting inside the flat top of the mitred corners.
  const ihw = innerW / 2;
  const ihd = innerD / 2;
  const midX = ihw + RAIL_WIDTH / 2;
  const midZ = ihd + RAIL_WIDTH / 2;
  const arm = 0.22;
  const claspW = 0.06;
  const claspY = RAIL_TOP + 0.005;
  sub.material('brass', 0);
  for (let sx = -1; sx <= 1; sx += 2) {
    for (let sz = -1; sz <= 1; sz += 2) {
      sub.box(cx + sx * (midX - arm / 2), claspY, cz + sz * midZ, arm + claspW, 0.01, claspW, STUFFS.brass.color, 0);
      sub.box(cx + sx * midX, claspY, cz + sz * (midZ - arm / 2 - claspW / 2), claspW, 0.01, arm, STUFFS.brass.color, 0);
    }
  }

  // Quiet brass lamp on the left and porcelain teacup on a coaster on the upper-right.
  const props = propsOf();
  const [lx, lz] = lampSpot(bounds);
  const [tx, tz] = cupSpot(bounds);
  sub.material('brass', 1);
  sub.mesh(props.lampBase, lx, TABLE_Y, lz, STUFFS.brass.color);
  sub.material('cloth', 0);
  sub.glow(dark ? 0.55 : 0);
  sub.mesh(props.lampShade, lx, TABLE_Y, lz, dark ? SHADE_EVENING : SHADE_DAY);
  sub.material('matte', 0);
  sub.glow(dark ? 0.95 : 0);
  sub.mesh(props.lampBulb, lx, TABLE_Y, lz, dark ? BULB_EVENING : SHADE_DAY);
  sub.glow(0);

  sub.material('polish', 2);
  sub.mesh(props.coaster, tx, TABLE_Y, tz, COASTER_WOOD);
  sub.material('ceramic', 0);
  sub.mesh(props.cup, tx, TABLE_Y, tz, CUP_PORCELAIN);
  sub.material('enamel', 0);
  sub.mesh(props.tea, tx, TABLE_Y, tz, TEA_AMBER);
}
