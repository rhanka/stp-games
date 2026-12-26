import type { Faces } from '../../gl3d/faces';
import { MOODS, type Mood } from '../../gl3d/moods';
import { fit, lathe, type Mesh, plate } from '../../gl3d/shapes';
import type { Camera, Renderer3D, SceneLook, Vec3 } from '../../gl3d/types';
import { gridDims, type Layout, type MutableRect, slotRectInto } from './layout';
import { enamelOf, hangerOf, metalOf, shapeOf } from './rules';
import { buildOutline2D, CRESCENT_PTS, type DrawState, easeOut, P, STAR_PTS, SUN_PTS } from './view2d';

const PITCH = 1.08;
const SIN_P = Math.sin(PITCH);
const COS_P = Math.cos(PITCH);
const STAGE_MIN: readonly [number, number, number] = [-7, -1, -7];
const STAGE_MAX: readonly [number, number, number] = [7, 2, 7];

// Balanced evening key so polished gold gleams warm, silver stays cool, and blued steel reads blue.
const JEWEL_EVENING: Mood = {
  ...MOODS.evening,
  key: { direction: [-0.45, 0.82, -0.35], color: [1.9, 1.72, 1.48], soft: 0.08 },
  sky: [0.3, 0.34, 0.44],
  bounce: [0.28, 0.22, 0.18],
  rim: { direction: [0.6, 0.35, -0.68], color: [0.85, 1.15, 1.75] },
};

const lookDay: SceneLook = {
  mood: MOODS.day,
  lamp: { at: [-2.4, 2.5, -1.8], color: [1.4, 1.25, 1.0], reach: 7.0 },
  stage: { min: STAGE_MIN, max: STAGE_MAX },
  whole: true,
};
const lookNight: SceneLook = {
  mood: JEWEL_EVENING,
  lamp: { at: [-2.1, 2.2, -1.5], color: [1.45, 1.25, 0.98], reach: 6.2 },
  stage: { min: STAGE_MIN, max: STAGE_MAX },
  whole: true,
};

// Profile of a 0.24-thick jewel body: 0.07 wide rounded bevels, raised outer rim, recessed inner field.
// [scale, heightY, radialNormal, upNormal]
const OUTER_PROFILE: readonly (readonly [number, number, number, number])[] = [
  [0.90, -0.120, 0.00, -1.00],
  [0.90, -0.120, 0.30, -0.95],
  [0.95, -0.108, 0.60, -0.80],
  [0.985, -0.082, 0.87, -0.49],
  [1.00, -0.050, 1.00, 0.00],
  [1.00, 0.050, 1.00, 0.00],
  [0.985, 0.082, 0.87, 0.49],
  [0.95, 0.108, 0.60, 0.80],
  [0.90, 0.120, 0.22, 0.975],
];
const INNER_PROFILE: readonly (readonly [number, number, number, number])[] = [
  [0.84, 0.122, -0.10, 0.995],
  [0.80, 0.105, -0.78, 0.63],
  [0.77, 0.092, -0.15, 0.99],
];
// Smooth 32-sided raised bezel collar seating the 60% radius enamel cabochon.
const BEZEL_PROFILE: readonly (readonly [number, number, number, number])[] = [
  [0.595, 0.092, 0.60, 0.80],
  [0.585, 0.122, 0.90, 0.44],
  [0.568, 0.140, 0.25, 0.97],
  [0.538, 0.140, -0.25, 0.97],
  [0.522, 0.122, -0.90, 0.44],
  [0.515, 0.092, -0.60, 0.80],
];

function outlineNormals(pts: readonly [number, number][]): readonly [number, number][] {
  const n = pts.length;
  const out: [number, number][] = new Array(n);
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const next = pts[(i + 1) % n];
    const ox = next[1] - prev[1];
    const oz = next[0] - prev[0];
    const len = Math.hypot(ox, oz) || 1;
    out[i] = [ox / len, oz / len];
  }
  return out;
}

function addRing(
  faces: Faces,
  pts: readonly [number, number][],
  norms: readonly [number, number][],
  scale: number,
  y: number,
  rn: number,
  un: number,
  cx = 0,
  cz = 0,
): number {
  const start = faces.points.length;
  for (let i = 0; i < pts.length; i++) {
    const [ox, oz] = norms[i];
    const nx = ox * rn, ny = un, nz = oz * rn;
    const nl = Math.hypot(nx, ny, nz) || 1;
    faces.points.push([cx + pts[i][0] * scale, y, cz - pts[i][1] * scale, nx / nl, ny / nl, nz / nl]);
  }
  return start;
}

function stitchRings(faces: Faces, aStart: number, bStart: number, n: number) {
  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    const a = aStart + i, b = aStart + next, c = bStart + next, d = bStart + i;
    faces.indices.push(a, b, c, a, c, d);
  }
}

function addCap(faces: Faces, ringStart: number, n: number, y: number, up: number) {
  const center = faces.points.length;
  faces.points.push([0, y, 0, 0, up, 0]);
  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    if (up > 0) faces.indices.push(center, ringStart + i, ringStart + next);
    else faces.indices.push(center, ringStart + next, ringStart + i);
  }
}

// Smooth half-sphere bead merged into gold body mesh (zero extra draw calls).
function addBead(faces: Faces, bx: number, by: number, bz: number, rad: number) {
  const segs = 8;
  const lat = [0, Math.PI / 6, Math.PI / 3];
  const starts: number[] = [];
  for (let k = 0; k < lat.length; k++) {
    const cp = Math.cos(lat[k]), sp = Math.sin(lat[k]);
    const st = faces.points.length;
    starts.push(st);
    for (let i = 0; i < segs; i++) {
      const t = (i * Math.PI * 2) / segs;
      const nx = cp * Math.cos(t), ny = sp, nz = -cp * Math.sin(t);
      faces.points.push([bx + nx * rad, by + ny * rad, bz + nz * rad, nx, ny, nz]);
    }
  }
  for (let k = 0; k < starts.length - 1; k++) stitchRings(faces, starts[k], starts[k + 1], segs);
  const pole = faces.points.length;
  faces.points.push([bx, by + rad, bz, 0, 1, 0]);
  const top = starts[starts.length - 1];
  for (let i = 0; i < segs; i++) faces.indices.push(top + i, top + ((i + 1) % segs), pole);
}

const CIRCLE_32: readonly [number, number][] = Array.from({ length: 32 }, (_, i) => {
  const a = (i * Math.PI * 2) / 32;
  return [Math.cos(a), Math.sin(a)];
});
const CIRCLE_32_NORMS = outlineNormals(CIRCLE_32);

function buildBodyMesh(shape: number, metal: number): Mesh {
  const mod = buildOutline2D(shape, metal);
  const base = buildOutline2D(shape, 1);
  const modN = outlineNormals(mod);
  const baseN = outlineNormals(base);
  const n = mod.length;
  const faces: Faces = { points: [], indices: [] };

  const rings: number[] = [];
  for (let k = 0; k < OUTER_PROFILE.length; k++) {
    const [s, y, rn, un] = OUTER_PROFILE[k];
    rings.push(addRing(faces, mod, modN, s, y, rn, un));
  }
  for (let k = 0; k < INNER_PROFILE.length; k++) {
    const [s, y, rn, un] = INNER_PROFILE[k];
    rings.push(addRing(faces, base, baseN, s, y, rn, un));
  }
  addCap(faces, rings[0], n, -0.120, -1);
  for (let k = 0; k < rings.length - 1; k++) stitchRings(faces, rings[k], rings[k + 1], n);
  addCap(faces, rings[rings.length - 1], n, 0.092, 1);

  // Raised 32-sided bezel collar around the enamel well.
  const ez = shape === 0 ? 0.12 : shape === 2 ? -0.06 : 0;
  const bezelRings: number[] = [];
  for (let k = 0; k < BEZEL_PROFILE.length; k++) {
    const [s, y, rn, un] = BEZEL_PROFILE[k];
    bezelRings.push(addRing(faces, CIRCLE_32, CIRCLE_32_NORMS, s, y, rn, un, 0, ez));
  }
  for (let k = 0; k < bezelRings.length - 1; k++) stitchRings(faces, bezelRings[k], bezelRings[k + 1], 32);

  // Gold: 24 regular true half-sphere beads aligned with the 24 scalloped rim lobes.
  if (metal === 0) {
    for (let i = 0; i < 24; i++) {
      const pt = mod[i * 6];
      addBead(faces, pt[0] * 0.92, 0.106, -pt[1] * 0.92, 0.048);
    }
  }
  return fit(faces, [], []);
}

interface Meshes {
  readonly bodies: readonly Mesh[];
  readonly dome: Mesh;
  readonly motifs: readonly [Mesh, Mesh, Mesh];
  readonly dishRim: Mesh;
  readonly dishFelt: Mesh;
  readonly hangerRing: Mesh;
}

let cachedMeshes: Meshes | null = null;
function meshesOf(): Meshes {
  if (cachedMeshes) return cachedMeshes;
  const bodies: Mesh[] = [];
  for (let i = 0; i < 9; i++) bodies.push(buildBodyMesh(i % 3, Math.floor(i / 3)));
  // Smooth 32-sided glossy enamel cabochon dome (60% of disc radius).
  const dome = lathe([[0.525, 0], [0.525, 0.02], [0.49, 0.048], [0.40, 0.072], [0.26, 0.088], [0.12, 0.095], [0, 0.097]], 32);
  // Single clean plate meshes for each engraved relief sign.
  const motifs: [Mesh, Mesh, Mesh] = [
    plate(STAR_PTS, 0.044, 0.006),
    plate(CRESCENT_PTS, 0.044, 0.004),
    plate(SUN_PTS, 0.044, 0.004),
  ];
  // Turned 28-sided brass dish with soft rounded lip and recessed velvet liner.
  const dishRim = lathe([
    [0, -0.12], [0.88, -0.12], [0.98, -0.10], [1.06, -0.055],
    [1.08, -0.005], [1.04, 0.038], [0.96, 0.048], [0.90, 0.030],
    [0.86, -0.032], [0.82, -0.052], [0, -0.052],
  ], 28);
  const dishFelt = lathe([[0, -0.050], [0.84, -0.050], [0.82, -0.022], [0, -0.022]], 28);
  // Smooth 24-sided circular ring hanger (Difficile).
  const hangerRing = lathe([
    [0.25, -0.055], [0.27, -0.03], [0.27, 0.03], [0.25, 0.055],
    [0.18, 0.055], [0.16, 0.03], [0.16, -0.03], [0.18, -0.055], [0.25, -0.055],
  ], 24);
  cachedMeshes = { bodies, dome, motifs, dishRim, dishFelt, hangerRing };
  return cachedMeshes;
}

const FLYING3D: boolean[] = Array<boolean>(12).fill(false);
const TMP_RECT3D: MutableRect = { x: 0, y: 0, width: 0, height: 0 };

export interface TrayCam {
  readonly camera: Camera;
  readonly cx: number;
  readonly cy: number;
  readonly scale: number;
}

export function trayCamera(layout: Layout, traySize: 9 | 12): TrayCam {
  const { width: W, height: H, velvet } = layout;
  const { cols } = gridDims(layout.wide, traySize);
  const cx = velvet.x + velvet.width / 2;
  const cy = velvet.y + velvet.height / 2;
  const scale = velvet.width / cols;
  const near = 0.5, far = 45, dist = 18;
  const view = new Float32Array([
    1, 0, 0, 0,
    0, COS_P, SIN_P, 0,
    0, -SIN_P, COS_P, 0,
    0, 0, -dist, 1,
  ]);
  const projection = new Float32Array([
    (2 * scale) / W, 0, 0, 0,
    0, (2 * scale) / H, 0, 0,
    0, 0, -2 / (far - near), 0,
    (2 * cx) / W - 1, 1 - (2 * cy) / H, -(far + near) / (far - near), 1,
  ]);
  return { camera: { views: [{ projection, view, area: { x: 0, y: 0, width: W, height: H } }] }, cx, cy, scale };
}

const toWX = (cam: TrayCam, px: number): number => (px - cam.cx) / cam.scale;
const toWZ = (cam: TrayCam, py: number): number => (py - cam.cy) / (cam.scale * SIN_P);

function drawPendant3D(
  r: Renderer3D,
  meshes: Meshes,
  id: number,
  wx: number,
  wz: number,
  yBase: number,
  radW: number,
  features: 3 | 4,
  lifted: number,
) {
  const sh = shapeOf(id), mt = metalOf(id), en = enamelOf(id), hg = hangerOf(id);
  const col = P.metals[mt];
  const offZ = features === 4 ? (radW * 0.14) / SIN_P : 0;
  const sz = radW * (1 + lifted * 0.08);
  const py = yBase + 0.12 * sz + lifted * 0.36;
  const pz = wz + offZ;
  r.shadow(wx + 0.02 + lifted * 0.08, yBase + 0.005, pz + 0.04 + lifted * 0.06, sz * 2.18, (sz * 2.18) / SIN_P);
  r.push();
  r.translate(wx, py, pz);
  r.scale(sz, sz, sz / SIN_P);
  // Polished metal body: 0.24 thick, 0.07 wide rounded bevel, raised rim, hollow field, bezel collar (+ 24 beads on gold).
  r.material('steel');
  r.mesh(meshes.bodies[sh + mt * 3], 0, 0, 0, col);
  // Hanger at top (Difficile only), pointing along -z (up on screen).
  if (features === 4) {
    const hz = -1.08;
    if (hg === 0) {
      r.mesh(meshes.hangerRing, 0, 0.0, hz - 0.02, col);
    } else if (hg === 1) {
      r.push(); r.translate(-0.22, 0.01, hz); r.rotateY(0.32); r.box(0, 0, 0, 0.28, 0.08, 0.22, col, 0.04); r.pop();
      r.push(); r.translate(0.22, 0.01, hz); r.rotateY(-0.32); r.box(0, 0, 0, 0.28, 0.08, 0.22, col, 0.04); r.pop();
      r.sphere(0, 0.02, hz, 0.11, P.metalHis[mt]);
    } else {
      r.box(-0.14, 0.01, hz, 0.09, 0.08, 0.44, col, 0.03);
      r.box(0.14, 0.01, hz, 0.09, 0.08, 0.44, col, 0.03);
      r.box(0, 0.01, hz - 0.19, 0.34, 0.08, 0.09, col, 0.03);
      r.box(0, 0.01, hz + 0.19, 0.34, 0.08, 0.09, col, 0.03);
    }
  }
  // Glossy 32-sided vitreous enamel cabochon dome (60% of radius).
  const ez = sh === 0 ? 0.12 : sh === 2 ? -0.06 : 0;
  r.material('ceramic');
  r.mesh(meshes.dome, 0, 0.095, ez, P.enamelBg[en]);
  // Relief inlay seated cleanly into the dome: ivory star, ivory crescent, gold 8-ray sun.
  r.material(en === 2 ? 'steel' : 'ceramic');
  r.push();
  r.translate(0, 0.186, ez);
  r.rotateX(-Math.PI / 2);
  r.mesh(meshes.motifs[en], 0, 0, 0, P.enamelGlow[en]);
  r.pop();
  r.pop();
}

const CORNER_POS: readonly Vec3[] = [[-1, 0, -1], [1, 0, -1], [-1, 0, 1], [1, 0, 1]];

export function drawTray3D(r: Renderer3D, cam: TrayCam, layout: Layout, s: DrawState) {
  const dark = r.theme.dark;
  const meshes = meshesOf();
  r.begin(cam.camera, dark ? lookNight : lookDay);
  const { tray, velvet, nests } = layout;
  const tx = toWX(cam, tray.x + tray.width / 2), tz = toWZ(cam, tray.y + tray.height / 2);
  const tw = tray.width / cam.scale, td = tray.height / (cam.scale * SIN_P);
  const vw = velvet.width / cam.scale, vd = velvet.height / (cam.scale * SIN_P);
  // Warm polished walnut table (surface at y = -0.12).
  r.material('polish');
  r.box(0, -0.19, 0, 26, 0.14, 24, dark ? P.tableNight : P.tableDay, 0);
  r.shadow(tx + 0.08, -0.116, tz + 0.12, tw * 1.04, td * 1.04);
  // Soft rounded walnut tray base and 4 bevelled rails (stays inside top/bottom screen edges).
  r.material('varnish');
  r.box(tx, -0.08, tz, tw, 0.08, td, P.frameDark, 0.04);
  const fh = 0.14, fwX = (tw - vw) / 2, fwZ = (td - vd) / 2;
  r.box(tx, 0.01, tz - (vd + fwZ) / 2, tw, fh, fwZ, P.frameMid, 0.05);
  r.box(tx, 0.01, tz + (vd + fwZ) / 2, tw, fh, fwZ, P.frameMid, 0.05);
  r.box(tx - (vw + fwX) / 2, 0.01, tz, fwX, fh, vd, P.frameMid, 0.05);
  r.box(tx + (vw + fwX) / 2, 0.01, tz, fwX, fh, vd, P.frameMid, 0.05);
  // Deep velvet bed (top surface at y = 0.00).
  r.material('felt');
  r.box(tx, -0.03, tz, vw, 0.06, vd, dark ? P.velvetNight : P.velvetDay, 0.01);
  // Soft brass inner fillet trim and flush rounded corner brackets with domed rivets.
  r.material('brass');
  const trimT = 0.026, trimH = 0.022, trimY = 0.072;
  r.box(tx, trimY, tz - vd / 2 - trimT / 2, vw + trimT * 2, trimH, trimT, P.cornerBrass, 0.008);
  r.box(tx, trimY, tz + vd / 2 + trimT / 2, vw + trimT * 2, trimH, trimT, P.cornerBrass, 0.008);
  r.box(tx - vw / 2 - trimT / 2, trimY, tz, trimT, trimH, vd, P.cornerBrass, 0.008);
  r.box(tx + vw / 2 + trimT / 2, trimY, tz, trimT, trimH, vd, P.cornerBrass, 0.008);
  const wArm = 0.36, tArm = 0.12;
  for (let i = 0; i < 4; i++) {
    const [sx, , sz] = CORNER_POS[i];
    r.box(tx + sx * (tw / 2 - wArm / 2), 0.078, tz + sz * (td / 2 - tArm / 2), wArm, 0.032, tArm, P.cornerBrass, 0.014);
    r.box(tx + sx * (tw / 2 - tArm / 2), 0.078, tz + sz * (td / 2 - wArm / 2), tArm, 0.032, wArm, P.cornerBrass, 0.014);
    r.sphere(tx + sx * (tw / 2 - tArm / 2), 0.095, tz + sz * (td / 2 - tArm / 2), 0.026, P.cornerHi);
  }
  // 3 turned 28-sided brass dishes with recessed velvet liners.
  for (let i = 0; i < 3; i++) {
    const n = nests[i];
    const nx = toWX(cam, n.x + n.width / 2), nz = toWZ(cam, n.y + n.height / 2);
    const nr = (Math.min(n.width, n.height) * 0.46) / cam.scale;
    r.shadow(nx + 0.03, -0.115, nz + 0.04, nr * 2.35, (nr * 2.35) / SIN_P);
    r.push();
    r.translate(nx, 0, nz);
    r.scale(nr, 1, nr / SIN_P);
    r.material('brass');
    r.mesh(meshes.dishRim, 0, 0, 0, P.cornerBrass);
    r.material('felt');
    r.mesh(meshes.dishFelt, 0, 0, 0, dark ? P.velvetDeepNight : P.velvetDeepDay);
    r.pop();
    if (s.phase === 'good') r.halo(nx, 0.04, nz, nr * 2.8, P.goodHalo, true);
  }
  for (let i = 0; i < 12; i++) FLYING3D[i] = false;
  for (let i = 0; i < s.flights.length; i++) FLYING3D[s.flights[i].slot] = true;
  // Tray pendants.
  for (let i = 0; i < s.traySize; i++) {
    const sr = slotRectInto(layout, s.traySize, i, TMP_RECT3D);
    const wx = toWX(cam, sr.x + sr.width / 2), wz = toWZ(cam, sr.y + sr.height / 2);
    const radW = (Math.min(sr.width, sr.height) * (s.features === 4 ? 0.35 : 0.4)) / cam.scale;
    if (s.hintLit.includes(i) && !s.selected.includes(i)) r.halo(wx, 0.02, wz, radW * 2.9, P.hintHalo, true);
    if (s.selected.includes(i) || FLYING3D[i]) continue;
    const isRefill = s.phase === 'refill' && s.refillSlots.includes(i);
    const lift = isRefill ? (r.reducedMotion ? 0 : 1 - easeOut(s.phaseT)) : 0;
    drawPendant3D(r, meshes, s.tray[i], wx, wz, 0.0, radW, s.features, lift);
  }
  // Stationary pendants in dishes.
  for (let ni = 0; ni < s.selected.length; ni++) {
    const slot = s.selected[ni];
    if (FLYING3D[slot]) continue;
    const n = nests[ni];
    const nx = toWX(cam, n.x + n.width / 2), nz = toWZ(cam, n.y + n.height / 2);
    const nr = (Math.min(n.width, n.height) * (s.features === 4 ? 0.33 : 0.37)) / cam.scale;
    const lift = s.phase === 'good' && !r.reducedMotion ? 0.4 + s.phaseT * 0.4 : 0;
    if (s.phase === 'good') {
      r.push(); r.glow(0.45);
      drawPendant3D(r, meshes, s.tray[slot], nx, nz, -0.022, nr, s.features, lift);
      r.pop();
    } else {
      drawPendant3D(r, meshes, s.tray[slot], nx, nz, -0.022, nr, s.features, lift);
    }
  }
  // Active flights.
  for (let i = 0; i < s.flights.length; i++) {
    const fl = s.flights[i];
    const sr = slotRectInto(layout, s.traySize, fl.slot, TMP_RECT3D);
    const n = nests[fl.nest];
    const ax = toWX(cam, sr.x + sr.width / 2), az = toWZ(cam, sr.y + sr.height / 2);
    const bx = toWX(cam, n.x + n.width / 2), bz = toWZ(cam, n.y + n.height / 2);
    const ar = (Math.min(sr.width, sr.height) * (s.features === 4 ? 0.35 : 0.4)) / cam.scale;
    const br = (Math.min(n.width, n.height) * (s.features === 4 ? 0.33 : 0.37)) / cam.scale;
    const k = r.reducedMotion ? 1 : easeOut(fl.t);
    const u = fl.toNest ? k : 1 - k;
    const lift = r.reducedMotion ? 0 : Math.sin(k * Math.PI) * 1.1;
    drawPendant3D(r, meshes, s.tray[fl.slot], ax + (bx - ax) * u, az + (bz - az) * u, 0.0, ar + (br - ar) * u, s.features, lift);
  }
}
