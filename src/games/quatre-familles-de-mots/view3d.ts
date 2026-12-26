import { bake } from '../../gl3d/bake';
import type { Mood } from '../../gl3d/moods';
import { fit, lathe, type Mesh } from '../../gl3d/shapes';
import type { Camera, Renderer3D, SceneLook } from '../../gl3d/types';
import { bannerRect, type Layout, slotRect } from './layout';
import { MAX_SEALS, MAX_STARS } from './rules';
import { type DrawState, P, TIER_COLORS } from './view2d';

const MOOD_NIGHT: Mood = {
  key: { direction: [-0.46, 0.78, 0.42], color: [1.06, 1.02, 0.94], soft: 0.09 },
  shadow: 0.64,
  sky: [0.22, 0.27, 0.28],
  bounce: [0.16, 0.14, 0.12],
  rim: { direction: [0.5, 0.45, -0.7], color: [0.38, 0.5, 0.46] },
  window: { direction: [0.0, 0.8, -0.6], outer: 0.9, inner: 0.985, color: [1.2, 1.16, 1.06] },
  occlusion: { radius: 0.46, strength: 0.75 },
  exposure: 1.08,
  saturation: 1.04,
  vignette: 0.2,
  shine: 0.34,
  backdrop: { top: [0.025, 0.035, 0.032], middle: [0.045, 0.075, 0.062], bottom: [0.025, 0.032, 0.028], horizon: 0.38 },
};

const MOOD_DAY: Mood = {
  key: { direction: [-0.52, 0.72, 0.44], color: [1.26, 1.22, 1.16], soft: 0.1 },
  shadow: 0.6,
  sky: [0.4, 0.46, 0.5],
  bounce: [0.22, 0.2, 0.18],
  rim: { direction: [0.52, 0.42, -0.72], color: [0.42, 0.46, 0.42] },
  window: { direction: [-0.32, 0.7, -0.64], outer: 0.92, inner: 0.985, color: [1.34, 1.32, 1.26] },
  occlusion: { radius: 0.46, strength: 0.75 },
  exposure: 1.02,
  saturation: 1.05,
  vignette: 0.1,
  shine: 0.38,
  backdrop: { top: [0.1, 0.14, 0.13], middle: [0.17, 0.23, 0.21], bottom: [0.12, 0.15, 0.14], horizon: 0.38 },
};

const STAGE_MIN: readonly [number, number, number] = [-12, -1, -12];
const STAGE_MAX: readonly [number, number, number] = [12, 4, 12];

const LOOK_NIGHT: SceneLook = {
  mood: MOOD_NIGHT,
  background: P.woodNight,
  stage: { min: STAGE_MIN, max: STAGE_MAX },
  whole: true,
  set: 'quatre-familles-de-mots',
};

const LOOK_DAY: SceneLook = {
  mood: MOOD_DAY,
  background: P.woodDay,
  stage: { min: STAGE_MIN, max: STAGE_MAX },
  whole: true,
  set: 'quatre-familles-de-mots',
};

const SCALE = 0.02;

interface DeskMeshes {
  lampBase: Mesh;
  lampShade: Mesh;
}

function addQuad(
  pts: number[][],
  idx: number[],
  a: number[],
  b: number[],
  c: number[],
  d: number[],
  nx: number,
  ny: number,
  nz: number,
) {
  const base = pts.length;
  pts.push(
    [a[0], a[1], a[2], nx, ny, nz],
    [b[0], b[1], b[2], nx, ny, nz],
    [c[0], c[1], c[2], nx, ny, nz],
    [d[0], d[1], d[2], nx, ny, nz],
  );
  idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

function buildLampShadeMesh(): Mesh {
  const halfL = 0.5;
  const rOut = 0.26;
  const thick = 0.03;
  const rIn = rOut - thick;
  const segs = 12;
  const tStart = Math.PI * 0.12;
  const tEnd = Math.PI * 0.96;
  const pts: number[][] = [];
  const idx: number[] = [];
  for (let i = 0; i < segs; i++) {
    const t0 = tStart + ((tEnd - tStart) * i) / segs;
    const t1 = tStart + ((tEnd - tStart) * (i + 1)) / segs;
    const tm = (t0 + t1) * 0.5;
    const ny = Math.sin(tm);
    const nz = -Math.cos(tm);
    const p00 = [-halfL, rOut * Math.sin(t0), -rOut * Math.cos(t0)];
    const p01 = [-halfL, rOut * Math.sin(t1), -rOut * Math.cos(t1)];
    const p11 = [halfL, rOut * Math.sin(t1), -rOut * Math.cos(t1)];
    const p10 = [halfL, rOut * Math.sin(t0), -rOut * Math.cos(t0)];
    addQuad(pts, idx, p00, p01, p11, p10, 0, ny, nz);
    const q00 = [-halfL, rIn * Math.sin(t0), -rIn * Math.cos(t0)];
    const q01 = [-halfL, rIn * Math.sin(t1), -rIn * Math.cos(t1)];
    const q11 = [halfL, rIn * Math.sin(t1), -rIn * Math.cos(t1)];
    const q10 = [halfL, rIn * Math.sin(t0), -rIn * Math.cos(t0)];
    addQuad(pts, idx, q00, q10, q11, q01, 0, -ny, -nz);
    addQuad(pts, idx, p00, q00, q01, p01, -1, 0, 0);
    addQuad(pts, idx, p10, p11, q11, q10, 1, 0, 0);
  }
  return fit({ points: pts, indices: idx }, [], []);
}

let cachedMeshes: DeskMeshes | null = null;
function meshesOf(): DeskMeshes {
  if (cachedMeshes) return cachedMeshes;
  cachedMeshes = {
    lampBase: lathe([
      [0.0, 0.0], [0.4, 0.0], [0.38, 0.05], [0.3, 0.09], [0.18, 0.16], [0.08, 0.24], [0.0, 0.24],
    ], 24),
    lampShade: buildLampShadeMesh(),
  };
  return cachedMeshes;
}

/** Orthographic camera aligned 1:1 with logical layout pixels so 2D & 3D hit testing match exactly. */
export function deskCamera(layout: Layout): Camera {
  const { width: W, height: H } = layout;
  const near = 0.5;
  const far = 40;
  const dist = 16;
  const view = new Float32Array([
    1, 0, 0, 0,
    0, 0, 1, 0,
    0, -1, 0, 0,
    0, 0, -dist, 1,
  ]);
  const proj = new Float32Array([
    2 / (W * SCALE), 0, 0, 0,
    0, 2 / (H * SCALE), 0, 0,
    0, 0, -2 / (far - near), 0,
    0, 0, -(far + near) / (far - near), 1,
  ]);
  return { views: [{ projection: proj, view, area: { x: 0, y: 0, width: W, height: H } }] };
}

let staticLayout: Layout | null = null;
let staticDark = true;
let staticKey = '';

const wx = (layout: Layout, x: number): number => (x - layout.width / 2) * SCALE;
const wz = (layout: Layout, y: number): number => (y - layout.height / 2) * SCALE;

function drawStaticTray(r: Renderer3D): void {
  const layout = staticLayout!;
  const dark = staticDark;
  const m = meshesOf();
  const totalW = layout.width * SCALE + 6;
  const totalD = layout.height * SCALE + 6;
  const blotterW = layout.width * SCALE - 0.16;
  const blotterD = layout.height * SCALE - 0.16;

  // Walnut desk table & green felt desk mat with brass corner rivets.
  r.material('wood');
  r.box(0, -0.34, 0, totalW, 0.24, totalD, dark ? P.woodNight : P.woodDay, 0);
  r.material('felt');
  r.box(0, -0.18, 0, blotterW, 0.08, blotterD, dark ? P.baizeNight : P.baizeDay, 0.03);

  // Stitched ochre border along desk mat.
  r.material('matte');
  const stCol = dark ? P.stitchNight : P.stitchDay;
  const sx = blotterW * 0.5 - 0.14;
  const sz = blotterD * 0.5 - 0.14;
  for (let x = -sx + 0.12; x <= sx - 0.12; x += 0.34) {
    r.box(x, -0.135, -sz, 0.13, 0.01, 0.025, stCol, 0);
    r.box(x, -0.135, sz, 0.13, 0.01, 0.025, stCol, 0);
  }

  // Mahogany outer tray frame and dark recessed inner bed.
  const tr = layout.tray;
  const tcx = wx(layout, tr.x + tr.width * 0.5);
  const tcz = wz(layout, tr.y + tr.height * 0.5);
  const tw = tr.width * SCALE;
  const td = tr.height * SCALE;
  r.material('wood');
  r.box(tcx, -0.09, tcz, tw, 0.14, td, dark ? P.trayOuterNight : P.trayOuterDay, 0.04);
  r.material('felt');
  r.box(tcx, -0.03, tcz, tw - 0.18, 0.04, td - 0.18, dark ? P.trayInnerNight : P.trayInnerDay, 0.02);

  // Four corner brass rivets on tray frame.
  r.material('brass');
  for (const rx of [-1, 1]) {
    for (const rz of [-1, 1]) {
      r.cylinder(tcx + rx * (tw * 0.5 - 0.16), -0.01, tcz + rz * (td * 0.5 - 0.16), 0.045, 0.04, P.brassHi);
    }
  }

  // Header & seal nameplate dark mahogany plaques.
  const hb = layout.headerBar;
  const sb = layout.sealBar;
  r.material('wood');
  r.box(wx(layout, hb.x + hb.width * 0.5), -0.04, wz(layout, hb.y + hb.height * 0.5), hb.width * SCALE, 0.09, hb.height * SCALE, dark ? P.headerNight : P.headerDay, 0.025);
  r.box(wx(layout, sb.x + sb.width * 0.5), -0.04, wz(layout, sb.y + sb.height * 0.5), sb.width * SCALE, 0.09, sb.height * SCALE, dark ? P.headerNight : P.headerDay, 0.025);

  // Banker's lamp on wide screens (placed clear of the status toast and buttons).
  if (layout.wide && tr.x >= 148) {
    const bigLeft = tr.x >= 220;
    const lbx = wx(layout, bigLeft ? 108 : 74);
    const lbz = wz(layout, bigLeft ? 206 : 162);
    r.material('brass');
    r.mesh(m.lampBase, lbx, -0.13, lbz, P.brass);
    r.cylinder(lbx - 0.06, 0.18, lbz - 0.2, 0.045, 0.52, P.brass);
    r.push();
    r.translate(lbx + 0.14, 0.42, lbz - 0.34);
    r.rotateY(0.32);
    r.scale(bigLeft ? 1.38 : 1.18, 1.0, 1.0);
    r.material('glass');
    r.mesh(m.lampShade, 0, 0, 0, dark ? P.lampShadeNight : P.lampShadeDay);
    r.material('matte');
    r.glow(0.86);
    r.cylinder(0, 0.03, 0.02, 0.07, 0.68, P.lampBulb);
    r.glow(0);
    r.pop();
  }
}

export function drawDesk3D(r: Renderer3D, camera: Camera, layout: Layout, s: DrawState): void {
  const dark = r.theme.dark;
  const tr = layout.tray;
  if (layout !== staticLayout || dark !== staticDark) {
    staticLayout = layout;
    staticDark = dark;
    staticKey = [
      dark ? 'n' : 'd',
      Math.round(layout.width),
      Math.round(layout.height),
      layout.wide ? 1 : 0,
      Math.round(tr.x),
      Math.round(tr.y),
      Math.round(tr.width),
      Math.round(tr.height),
      Math.round(layout.headerBar.y),
      Math.round(layout.sealBar.y),
    ].join(':');
  }

  r.begin(camera, dark ? LOOK_NIGHT : LOOK_DAY);
  r.still('tray', bake, drawStaticTray, staticKey);

  const barShake = s.barShakeT > 0 && !r.reducedMotion ? Math.sin(s.barShakeT * 34) * 0.07 * s.barShakeT : 0;
  const wrongShake = s.shakeT > 0 && !r.reducedMotion ? Math.sin(s.shakeT * 38) * 0.08 * s.shakeT : 0;

  // Soft warm lamp pool falling across the tray (especially evocative by evening).
  r.halo(
    wx(layout, tr.x + (layout.wide ? tr.width * 0.28 : tr.width * 0.5)),
    0.16,
    wz(layout, tr.y + tr.height * 0.35),
    Math.max(tr.width, tr.height) * SCALE * 0.62,
    dark ? P.lampPoolNight : P.lampPoolDay,
    true,
  );

  // Solved family inlaid banners with brass clasps (dynamic so static bake stays fixed).
  const solvedRows = s.solvedOrder.length;
  for (let row = 0; row < solvedRows; row++) {
    const famIdx = s.solvedOrder[row];
    const fam = s.round.board.families[famIdx];
    const tc = TIER_COLORS[fam.tier];
    const b = bannerRect(layout, row);
    const bx = wx(layout, b.x + b.width * 0.5) + barShake;
    const bz = wz(layout, b.y + b.height * 0.5);
    const bw = b.width * SCALE;
    const bd = b.height * SCALE;
    r.material('enamel');
    r.box(bx, 0.05, bz, bw, 0.09, bd, dark ? tc.bgNight : tc.bgDay, 0.03);
    r.material('brass');
    r.box(bx - bw * 0.5 + 0.12, 0.065, bz, 0.16, 0.11, bd * 0.55, P.brass, 0.02);
    r.box(bx + bw * 0.5 - 0.12, 0.065, bz, 0.16, 0.11, bd * 0.55, P.brass, 0.02);
  }

  // Unsolved bevelled walnut & ivory word plaques.
  for (let i = 0; i < s.remaining.length; i++) {
    const wIdx = s.remaining[i];
    const isSel = s.round.selected.includes(wIdx);
    const isPressed = s.pressedSlot === i;
    const isShaken = s.shakenSet.includes(wIdx);
    const pr = slotRect(layout, solvedRows, i);
    const px = wx(layout, pr.x + pr.width * 0.5) + barShake + (isShaken ? wrongShake : 0);
    const pz = wz(layout, pr.y + pr.height * 0.5);
    const pw = pr.width * SCALE;
    const pd = pr.height * SCALE;
    const lift = isPressed ? -0.02 : isSel ? 0.08 : 0.0;

    r.material('wood');
    r.box(px, 0.015 + lift * 0.5, pz, pw, 0.075, pd, dark ? P.ivoryBevelNight : P.ivoryBevelDay, 0.03);
    if (isSel) {
      r.material('brass');
      r.glow(0.18);
      r.box(px, 0.045 + lift, pz, pw + 0.03, 0.04, pd + 0.03, P.selRim, 0.025);
      r.glow(0);
    }
    r.material('ceramic');
    r.box(
      px, 0.065 + lift, pz, pw - 0.06, 0.055, pd - 0.06,
      isSel ? (dark ? P.selNight : P.selDay) : (dark ? P.ivoryNight : P.ivoryDay),
      0.025,
    );
  }

  // Small brass pedestals for seals & stars in the nameplate bar (overlay paints the crisp discs).
  const sb = layout.sealBar;
  const sealSpacing = layout.wide ? Math.min(28, (sb.width - 16) / MAX_SEALS) : 52;
  const sealStartX = sb.x + (sb.width - (MAX_SEALS - 1) * sealSpacing) * 0.5;
  r.material('brass');
  for (let i = 0; i < MAX_SEALS; i++) {
    r.cylinder(wx(layout, sealStartX + i * sealSpacing), 0.01, wz(layout, sb.y + sb.height * 0.5), 0.14, 0.03, P.brassDark);
  }
  const hb = layout.headerBar;
  const starSpacing = layout.wide ? 20 : 28;
  const starStartX = hb.x + hb.width - starSpacing * (MAX_STARS - 0.5) - 10;
  for (let i = 0; i < MAX_STARS; i++) {
    r.cylinder(wx(layout, starStartX + i * starSpacing), 0.01, wz(layout, hb.y + hb.height * 0.5), 0.09, 0.025, P.brassDark);
  }
}
