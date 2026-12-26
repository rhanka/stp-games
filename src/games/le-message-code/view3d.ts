import { bake } from '../../gl3d/bake';
import type { Mood } from '../../gl3d/moods';
import { fit, lathe, type Mesh } from '../../gl3d/shapes';
import type { Camera, Renderer3D, SceneLook } from '../../gl3d/types';
import type { Layout } from './layout';
import { ALPHA_SIZE } from './rules';
import { type DrawState, hex, P } from './view2d';

const MOOD_NIGHT: Mood = {
  key: { direction: [-0.46, 0.78, 0.42], color: [1.05, 1.01, 0.93], soft: 0.09 },
  shadow: 0.66,
  sky: [0.22, 0.28, 0.28],
  bounce: [0.16, 0.14, 0.12],
  rim: { direction: [0.5, 0.45, -0.7], color: [0.38, 0.52, 0.46] },
  window: { direction: [0.0, 0.8, -0.6], outer: 0.9, inner: 0.985, color: [1.22, 1.18, 1.06] },
  occlusion: { radius: 0.46, strength: 0.78 },
  exposure: 1.08,
  saturation: 1.05,
  vignette: 0.22,
  shine: 0.34,
  backdrop: { top: [0.02, 0.04, 0.035], middle: [0.04, 0.08, 0.065], bottom: [0.025, 0.035, 0.03], horizon: 0.38 },
};

const MOOD_DAY: Mood = {
  key: { direction: [-0.52, 0.72, 0.44], color: [1.28, 1.24, 1.17], soft: 0.1 },
  shadow: 0.62,
  sky: [0.4, 0.47, 0.5],
  bounce: [0.22, 0.2, 0.18],
  rim: { direction: [0.52, 0.42, -0.72], color: [0.42, 0.46, 0.42] },
  window: { direction: [-0.32, 0.7, -0.64], outer: 0.92, inner: 0.985, color: [1.38, 1.35, 1.28] },
  occlusion: { radius: 0.46, strength: 0.78 },
  exposure: 1.02,
  saturation: 1.06,
  vignette: 0.12,
  shine: 0.38,
  backdrop: { top: [0.1, 0.15, 0.14], middle: [0.18, 0.24, 0.22], bottom: [0.12, 0.15, 0.14], horizon: 0.38 },
};

const STAGE_MIN: readonly [number, number, number] = [-12, -1, -12];
const STAGE_MAX: readonly [number, number, number] = [12, 4, 12];

const LOOK_NIGHT: SceneLook = {
  mood: MOOD_NIGHT,
  background: P.woodNight,
  stage: { min: STAGE_MIN, max: STAGE_MAX },
  whole: true,
  set: 'le-message-code',
};

const LOOK_DAY: SceneLook = {
  mood: MOOD_DAY,
  background: P.woodDay,
  stage: { min: STAGE_MIN, max: STAGE_MAX },
  whole: true,
  set: 'le-message-code',
};

const SCALE = 0.02;
const GEAR_TEETH = 16;

interface DeskMeshes {
  lampBase: Mesh;
  lampShade: Mesh;
  gear: Mesh;
  brassRing: Mesh;
  ivoryCap: Mesh;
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

/** Curved emerald glass banker's lamp shade extruded along X with solid rim thickness. */
function buildLampShadeMesh(): Mesh {
  const halfL = 0.52;
  const rOut = 0.28;
  const thick = 0.032;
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

    // Side edge thickness bands on left (-halfL) and right (+halfL) lips.
    addQuad(pts, idx, p00, q00, q01, p01, -1, 0, 0);
    addQuad(pts, idx, p10, p11, q11, q10, 1, 0, 0);
  }
  // Front & back lip rim thickness faces.
  const bOut0 = [-halfL, rOut * Math.sin(tStart), -rOut * Math.cos(tStart)];
  const bOut1 = [halfL, rOut * Math.sin(tStart), -rOut * Math.cos(tStart)];
  const bIn0 = [-halfL, rIn * Math.sin(tStart), -rIn * Math.cos(tStart)];
  const bIn1 = [halfL, rIn * Math.sin(tStart), -rIn * Math.cos(tStart)];
  addQuad(pts, idx, bOut0, bOut1, bIn1, bIn0, 0, -Math.cos(tStart), -Math.sin(tStart));

  const fOut0 = [-halfL, rOut * Math.sin(tEnd), -rOut * Math.cos(tEnd)];
  const fOut1 = [halfL, rOut * Math.sin(tEnd), -rOut * Math.cos(tEnd)];
  const fIn0 = [-halfL, rIn * Math.sin(tEnd), -rIn * Math.cos(tEnd)];
  const fIn1 = [halfL, rIn * Math.sin(tEnd), -rIn * Math.cos(tEnd)];
  addQuad(pts, idx, fOut0, fIn0, fIn1, fOut1, 0, Math.cos(tEnd), Math.sin(tEnd));

  return fit({ points: pts, indices: idx }, [], []);
}

/** Unit-radius 16-tooth brass gear wheel with beveled edge and solid top/bottom. */
function buildGearWheelMesh(): Mesh {
  const rRoot = 0.9;
  const rTip = 1.08;
  const yLo = -0.05;
  const yHi = 0.05;
  const step = (Math.PI * 2) / GEAR_TEETH;
  const ring: { a: number; r: number }[] = [];
  for (let i = 0; i < GEAR_TEETH; i++) {
    const a = i * step;
    ring.push({ a: a + step * 0.0, r: rRoot });
    ring.push({ a: a + step * 0.16, r: rRoot });
    ring.push({ a: a + step * 0.25, r: rTip });
    ring.push({ a: a + step * 0.56, r: rTip });
    ring.push({ a: a + step * 0.65, r: rRoot });
  }
  const pts: number[][] = [];
  const idx: number[] = [];
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const pA = ring[i];
    const pB = ring[(i + 1) % n];
    const ax = Math.cos(pA.a) * pA.r;
    const az = -Math.sin(pA.a) * pA.r;
    const bx = Math.cos(pB.a) * pB.r;
    const bz = -Math.sin(pB.a) * pB.r;
    const ux = bx - ax;
    const uz = bz - az;
    const len = Math.hypot(ux, uz) || 1;
    // Outward normal: u x (0, 1, 0) = (-uz, 0, ux).
    addQuad(pts, idx, [ax, yLo, az], [bx, yLo, bz], [bx, yHi, bz], [ax, yHi, az], -uz / len, 0, ux / len);
    const tBase = pts.length;
    pts.push([0, yHi, 0, 0, 1, 0], [ax, yHi, az, 0, 1, 0], [bx, yHi, bz, 0, 1, 0]);
    idx.push(tBase, tBase + 1, tBase + 2);
  }
  return fit({ points: pts, indices: idx }, [], []);
}

let cachedMeshes: DeskMeshes | null = null;
function meshesOf(): DeskMeshes {
  if (cachedMeshes) return cachedMeshes;
  cachedMeshes = {
    lampBase: lathe([
      [0.0, 0.0], [0.42, 0.0], [0.4, 0.05], [0.33, 0.08], [0.24, 0.14], [0.14, 0.2], [0.08, 0.25], [0.0, 0.26],
    ], 24),
    lampShade: buildLampShadeMesh(),
    gear: buildGearWheelMesh(),
    brassRing: lathe([
      [0.84, -0.02], [1.04, -0.02], [1.06, 0.015], [1.03, 0.055], [0.96, 0.072], [0.89, 0.06], [0.86, 0.01], [0.84, -0.02],
    ], 24),
    ivoryCap: lathe([
      [0.0, 0.088], [0.58, 0.085], [0.8, 0.072], [0.9, 0.048], [0.92, 0.01], [0.92, -0.04], [0.0, -0.04],
    ], 20),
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
    (2 / (W * SCALE)), 0, 0, 0,
    0, (2 / (H * SCALE)), 0, 0,
    0, 0, -2 / (far - near), 0,
    0, 0, -(far + near) / (far - near), 1,
  ]);
  return { views: [{ projection: proj, view, area: { x: 0, y: 0, width: W, height: H } }] };
}

let staticLayout: Layout | null = null;
let staticDark = true;
let staticKey = '';

function wx(layout: Layout, x: number): number {
  return (x - layout.width / 2) * SCALE;
}
function wz(layout: Layout, y: number): number {
  return (y - layout.height / 2) * SCALE;
}

const FIBER_COLOR_DAY = hex(0xeee2c8);
const FIBER_COLOR_NIGHT = hex(0xe1d2b1);

function drawStaticDesk(r: Renderer3D) {
  const layout = staticLayout!;
  const dark = staticDark;
  const m = meshesOf();
  const totalW = layout.width * SCALE + 6;
  const totalD = layout.height * SCALE + 6;
  const blotterW = layout.width * SCALE - 0.16;
  const blotterD = layout.height * SCALE - 0.16;

  // Walnut desk frame & green leather blotter with dark beveled rim and stitched perimeter.
  r.material('wood');
  r.box(0, -0.35, 0, totalW, 0.26, totalD, dark ? P.woodNight : P.woodDay, 0);
  r.material('matte');
  r.box(0, -0.19, 0, blotterW + 0.08, 0.08, blotterD + 0.08, dark ? P.leatherRimNight : P.leatherRimDay, 0.04);
  r.material('felt');
  r.box(0, -0.175, 0, blotterW, 0.08, blotterD, dark ? P.baizeNight : P.baizeDay, 0.03);

  // Stitched ochre border running around the inside edge of the leather blotter.
  r.material('matte');
  const stCol = dark ? P.stitchNight : P.stitchDay;
  const sx = blotterW * 0.5 - 0.16;
  const sz = blotterD * 0.5 - 0.16;
  const step = 0.28;
  for (let x = -sx + 0.12; x <= sx - 0.12; x += step) {
    r.box(x, -0.132, -sz, 0.12, 0.012, 0.025, stCol, 0);
    r.box(x, -0.132, sz, 0.12, 0.012, 0.025, stCol, 0);
  }
  for (let z = -sz + 0.12; z <= sz - 0.12; z += step) {
    r.box(-sx, -0.132, z, 0.025, 0.012, 0.12, stCol, 0);
    r.box(sx, -0.132, z, 0.025, 0.012, 0.12, stCol, 0);
  }
  // Four corner leather protectors with tiny brass rivets.
  const cCol = dark ? P.leatherCornerNight : P.leatherCornerDay;
  for (const cxS of [-1, 1]) {
    for (const czS of [-1, 1]) {
      r.material('matte');
      r.box(cxS * (blotterW * 0.5 - 0.18), -0.13, czS * (blotterD * 0.5 - 0.18), 0.34, 0.025, 0.34, cCol, 0.02);
      r.material('brass');
      r.cylinder(cxS * (blotterW * 0.5 - 0.14), -0.112, czS * (blotterD * 0.5 - 0.14), 0.036, 0.02, P.brassHi);
    }
  }

  // Cream cotton paper strip resting slightly raised with subtle edge bevel and light grain bands.
  const st = layout.strip;
  const scx = wx(layout, st.x + st.width / 2);
  const scz = wz(layout, st.y + st.height / 2);
  const sw = st.width * SCALE;
  const sd = st.height * SCALE;
  r.material('matte');
  r.box(scx, -0.105, scz, sw + 0.02, 0.04, sd + 0.02, dark ? P.paperEdgeNight : P.paperEdgeDay, 0.02);
  r.box(scx, -0.08, scz, sw, 0.06, sd, dark ? P.paperNight : P.paperDay, 0.02);
  const fCol = dark ? FIBER_COLOR_NIGHT : FIBER_COLOR_DAY;
  for (let i = 0; i < 6; i++) {
    const fz = scz - sd * 0.38 + (i * sd * 0.76) / 5;
    r.box(scx, -0.049, fz, sw * 0.94, 0.004, 0.018, fCol, 0);
  }

  // Two sculpted brass clips with wire handles clamping the top edge of the paper strip.
  const clipOff = layout.wide ? 32 : 29;
  for (const offset of [clipOff, st.width - clipOff]) {
    const cx = wx(layout, st.x + offset);
    const cz = wz(layout, st.y + 3);
    r.material('brass');
    r.box(cx, -0.02, cz, 0.44, 0.09, 0.24, P.brassDark, 0.02);
    r.box(cx, 0.035, cz + 0.02, 0.4, 0.06, 0.19, P.brass, 0.02);
    r.box(cx, 0.068, cz + 0.02, 0.34, 0.025, 0.09, P.brassHi, 0.01);
    r.cylinder(cx, 0.08, cz + 0.02, 0.055, 0.04, P.brassHi);
    // Twin wire handle loops rising behind the clip edge.
    r.box(cx - 0.1, 0.05, cz - 0.16, 0.035, 0.035, 0.18, P.brassDark, 0.008);
    r.box(cx + 0.1, 0.05, cz - 0.16, 0.035, 0.035, 0.18, P.brassDark, 0.008);
    r.box(cx, 0.05, cz - 0.24, 0.22, 0.035, 0.035, P.brassHi, 0.008);
  }

  // True banker's lamp: curved emerald glass shade, brass foot/arm/end-caps, and warm glowing bulb inside.
  if (layout.wide && st.x >= 148) {
    const isBigLeft = st.x >= 220;
    const lbx = wx(layout, isBigLeft ? 108 : 74);
    const lbz = wz(layout, isBigLeft ? 216 : 168);
    const shx = wx(layout, isBigLeft ? 118 : 82);
    const shz = wz(layout, isBigLeft ? 194 : 132);
    // Stepped turned brass foot.
    r.material('brass');
    r.mesh(m.lampBase, lbx, -0.135, lbz, P.brass);
    r.cylinder(lbx - 0.08, 0.18, lbz - 0.22, 0.05, 0.56, P.brass);
    r.box(lbx + 0.04, 0.44, lbz - 0.34, 0.32, 0.06, 0.08, P.brassHi, 0.02);
    // Arched emerald green glass shade facing toward the paper strip.
    r.push();
    r.translate(shx, 0.44, shz);
    r.rotateY(isBigLeft ? 0.32 : 0.48);
    r.scale(isBigLeft ? 1.45 : 1.32, 1.0, 1.0);
    r.material('glass');
    r.mesh(m.lampShade, 0, 0, 0, dark ? P.lampShadeNight : P.lampShadeDay);
    r.material('matte');
    r.glow(0.88);
    r.cylinder(0, 0.04, 0.02, 0.075, 0.72, P.lampBulb);
    r.glow(0);
    r.material('brass');
    r.push(); r.translate(-0.54, 0.05, 0.02); r.rotateZ(Math.PI / 2); r.cylinder(0, 0, 0, 0.18, 0.06, P.brass); r.pop();
    r.push(); r.translate(0.54, 0.05, 0.02); r.rotateZ(Math.PI / 2); r.cylinder(0, 0, 0, 0.18, 0.06, P.brass); r.pop();
    r.pop();
  } else if (!layout.wide) {
    // Upright: wide emerald glass shade crowning the top edge, partly out of the stage.
    const shz = wz(layout, 12);
    r.material('brass');
    r.cylinder(scx - 1.18, 0.24, shz - 0.34, 0.06, 0.62, P.brass);
    r.cylinder(scx + 1.18, 0.24, shz - 0.34, 0.06, 0.62, P.brass);
    r.push();
    r.translate(scx, 0.26, shz);
    r.scale(2.2, 0.92, 1.0);
    r.material('glass');
    r.mesh(m.lampShade, 0, 0, 0, dark ? P.lampShadeNight : P.lampShadeDay);
    r.material('matte');
    r.glow(0.92);
    r.box(0, 0.03, 0.16, 0.86, 0.08, 0.08, P.lampBulb, 0.02);
    r.glow(0);
    r.material('brass');
    r.push(); r.translate(-0.54, 0.04, 0.0); r.rotateZ(Math.PI / 2); r.cylinder(0, 0, 0, 0.17, 0.05, P.brassHi); r.pop();
    r.push(); r.translate(0.54, 0.04, 0.0); r.rotateZ(Math.PI / 2); r.cylinder(0, 0, 0, 0.17, 0.05, P.brassHi); r.pop();
    r.pop();
  }

  // Black lacquer keyboard plate with raised rim & four slotted brass corner screws.
  const kb = layout.kbd;
  const kcx = wx(layout, kb.x + kb.width / 2);
  const kcz = wz(layout, kb.y + kb.height / 2);
  r.material('polish');
  r.box(kcx, -0.09, kcz, kb.width * SCALE, 0.12, kb.height * SCALE, P.lacquer, 0.04);
  r.material('brass');
  const screwDx = kb.width * SCALE * 0.475;
  const screwDz = kb.height * SCALE * 0.455;
  for (const sxS of [-1, 1]) {
    for (const szS of [-1, 1]) {
      r.cylinder(kcx + sxS * screwDx, -0.02, kcz + szS * screwDz, 0.048, 0.03, P.brassHi);
    }
  }

  // Twenty-six beveled brass bezel rings and dark recessed sockets seated on the lacquer plate.
  for (let i = 0; i < ALPHA_SIZE; i++) {
    const k = layout.keys[i];
    const kx = wx(layout, k.x + k.width / 2);
    const kz = wz(layout, k.y + k.height / 2);
    const rad = Math.min(k.width, k.height) * 0.45 * SCALE;
    r.material('matte');
    r.cylinder(kx, -0.015, kz, rad * 0.94, 0.04, P.lacquer);
    r.material('brass');
    r.push();
    r.translate(kx, -0.005, kz);
    r.scale(rad, 1, rad);
    r.mesh(m.brassRing, 0, 0, 0, P.brass);
    r.pop();
  }

  // Fixed brass index pointer bracket just above 12 o'clock of the rotating gear wheel.
  const wcx = wx(layout, layout.wheel.cx);
  const wcz = wz(layout, layout.wheel.cy - layout.wheel.r - 3);
  r.material('brass');
  r.cone(wcx, 0.08, wcz, 0.075, 0.14, P.brassHi);
}

export function drawDesk3D(r: Renderer3D, camera: Camera, layout: Layout, s: DrawState) {
  const dark = r.theme.dark;
  const m = meshesOf();
  const st = layout.strip;
  if (layout !== staticLayout || dark !== staticDark) {
    staticLayout = layout;
    staticDark = dark;
    const k0 = layout.keys[0];
    const b0 = layout.buttons.erase;
    staticKey = [
      dark ? 'n' : 'd',
      Math.round(layout.width),
      Math.round(layout.height),
      layout.wide ? 1 : 0,
      Math.round(st.x),
      Math.round(st.y),
      Math.round(st.width),
      Math.round(st.height),
      Math.round(layout.kbd.x),
      Math.round(layout.kbd.y),
      Math.round(layout.kbd.width),
      Math.round(layout.kbd.height),
      Math.round(k0.x),
      Math.round(k0.y),
      Math.round(k0.width),
      Math.round(k0.height),
      Math.round(layout.wheel.cx),
      Math.round(layout.wheel.cy),
      Math.round(layout.wheel.r),
      Math.round(b0.y),
      Math.round(b0.height),
    ].join(':');
  }

  r.begin(camera, dark ? LOOK_NIGHT : LOOK_DAY);
  r.still('desk', bake, drawStaticDesk, staticKey);

  // Soft warm pool of banker's lamp light cast onto the cream paper strip.
  const scx = wx(layout, st.x + (layout.wide ? st.width * 0.28 : st.width * 0.5));
  const scz = wz(layout, st.y + (layout.wide ? st.height * 0.5 : st.height * 0.26));
  r.halo(scx, -0.035, scz, Math.max(st.width, st.height) * SCALE * 0.62, dark ? P.lampPoolNight : P.lampPoolDay, true);

  // Dynamic domed ivory keycaps inside brass rings: physically depress when tapped.
  r.material('ceramic');
  for (let i = 0; i < ALPHA_SIZE; i++) {
    const k = layout.keys[i];
    const kx = wx(layout, k.x + k.width / 2);
    const kz = wz(layout, k.y + k.height / 2);
    const rad = Math.min(k.width, k.height) * 0.43 * SCALE;
    const down = s.pressedKey === i;
    const used = s.round.pairs.includes(i);
    r.push();
    r.translate(kx, down ? 0.005 : 0.056, kz);
    r.scale(rad, down ? 0.62 : 1.0, rad);
    r.mesh(m.ivoryCap, 0, 0, 0, used ? (dark ? P.ivoryUsedNight : P.ivoryUsedDay) : (dark ? P.ivoryNight : P.ivoryDay));
    r.pop();
  }

  // Real toothed brass gear cipher wheel turning one notch per letter written.
  const wcx = wx(layout, layout.wheel.cx);
  const wcz = wz(layout, layout.wheel.cy);
  const wr = layout.wheel.r * SCALE;
  r.push();
  r.translate(wcx, 0.025, wcz);
  r.rotateY(-s.wheelAngle);
  r.material('brass');
  r.push();
  r.scale(wr, 1.0, wr);
  r.mesh(m.gear, 0, 0, 0, P.brass);
  r.pop();
  r.material('polish');
  r.cylinder(0, 0.052, 0, wr * 0.56, 0.03, P.lacquer);
  r.material('brass');
  r.box(0, 0.068, 0, wr * 1.02, 0.02, wr * 0.14, P.brass, 0.005);
  r.box(0, 0.068, 0, wr * 0.14, 0.02, wr * 1.02, P.brass, 0.005);
  r.cylinder(0, 0.08, 0, wr * 0.2, 0.04, P.brassHi);
  r.pop();

  // Warm gliding light ribbon across the paper strip when solved.
  if (s.round.msgWon && s.glideT < 1 && !r.reducedMotion) {
    const gx = wx(layout, st.x + st.width * s.glideT);
    r.halo(gx, 0.08, wz(layout, st.y + st.height * 0.5), st.height * SCALE * 1.15, P.winRibbon, true);
  }
}
