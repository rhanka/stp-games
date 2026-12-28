import type { Color } from "../../gl/types";
import { bake } from "../../gl3d/bake";
import { Pen } from "../../gl3d/loft";
import { lathe } from "../../gl3d/shapes";
import type { Renderer3D } from "../../gl3d/types";

type Finish = "paint" | "glass" | "trim";
const rubber: Color = [0.038, 0.047, 0.059, 1];
const alloy: Color = [0.31, 0.38, 0.43, 1];
const red: Color = [1, 0.092, 0.17, 1];

function shell() {
  const pen = new Pen<Finish>();
  // 4.48 m long, 1.96 m wide, 1.21 m at the roof. Wheel centres are 2.72 m apart.
  const profile = [
    [-2.24, 0.79, 0.51, 0.20], [-2.08, 0.91, 0.60, 0.21],
    [-1.75, 0.95, 0.66, 0.26], [-1.63, 0.97, 0.68, 0.54], [-1.36, 0.98, 0.70, 0.69],
    [-1.09, 0.96, 0.72, 0.55], [-0.96, 0.93, 0.74, 0.23], [-0.55, 0.91, 0.75, 0.20],
    [0.46, 0.93, 0.77, 0.20], [0.95, 0.98, 0.81, 0.25], [1.09, 0.99, 0.82, 0.55],
    [1.36, 1.00, 0.82, 0.70], [1.63, 1.00, 0.80, 0.56], [1.79, 0.98, 0.78, 0.25],
    [2.11, 0.95, 0.74, 0.22], [2.24, 0.86, 0.63, 0.23],
  ];
  pen.use("paint").loft(...profile.map(([z, width, height, sill]) => [
    [-width * 0.84, sill, z], [width * 0.84, sill, z],
    [width, sill + (height - sill) * 0.48, z], [width * 0.95, height - 0.06, z],
    [width * 0.76, height, z], [-width * 0.76, height, z],
    [-width * 0.95, height - 0.06, z], [-width, sill + (height - sill) * 0.48, z],
  ]));
  const roof = [
    [-1.10, 0.71, 0.73, 0.66, 0.76], [-0.45, 0.55, 1.17, 0.68, 0.76],
    [-0.24, 0.54, 1.21, 0.70, 0.77], [0.40, 0.53, 1.19, 0.71, 0.79],
    [1.41, 0.70, 0.81, 0.75, 0.79],
  ];
  const roofRings = roof.map(([z, topWidth, top, baseWidth, base]) => [
    [-baseWidth, base, z], [baseWidth, base, z], [topWidth, top, z], [-topWidth, top, z],
  ]);
  pen.use("paint").loft(...roofRings);
  const panel = (from: number, to: number, lo: number, hi: number, offset: number) => {
    const [a, b, c, d] = [roofRings[from][3], roofRings[from][2], roofRings[to][2], roofRings[to][3]];
    const at = (u: number, v: number) => a.map((x, k) => (x + (b[k] - x) * u) * (1 - v) + (d[k] + (c[k] - d[k]) * u) * v);
    const p = at(lo, 0.055), q = at(hi, 0.055), r = at(hi, 0.945), t = at(lo, 0.945);
    for (const point of [p, q, r, t]) point[1] += offset;
    pen.use("glass").face(p, t, r, q);
  };
  panel(0, 1, 0.055, 0.945, 0.012);
  panel(3, 4, 0.08, 0.92, 0.012);
  for (const side of [-1, 1]) {
    const at = (z: number, width: number, h: number) => [side * width, h, z];
    const front = [at(-0.91, 0.697, 0.80), at(-0.41, 0.576, 1.14), at(0.27, 0.568, 1.15), at(0.27, 0.704, 0.82)];
    const quarter = [at(0.34, 0.699, 0.83), at(0.34, 0.566, 1.15), at(1.13, 0.704, 0.86)];
    for (const face of [front, quarter]) pen.use("glass").face(...(side > 0 ? face : face.reverse()));
  }
  return pen.meshes();
}

const body = shell();
const tyre = lathe([[0, -0.147], [0.26, -0.147], [0.33, -0.115], [0.358, -0.063], [0.358, 0.073],
  [0.33, 0.122], [0.269, 0.148], [0, 0.148]], 18);
const rim = lathe([[0, -0.03], [0.237, -0.03], [0.24, 0.018], [0.195, 0.028], [0, 0.022]], 18);

function model(r: Renderer3D, paint: Color, brake: boolean): void {
  const finishes = { paint, glass: [0.072, 0.117, 0.165, 1] as Color, trim: rubber };
  const materials = { paint: "enamel", glass: "glass", trim: "rubber" } as const;
  for (const [role, mesh] of body) {
    r.material(materials[role]);
    r.mesh(mesh, 0, 0, 0, finishes[role]);
  }
  r.material("matte");
  r.box(0, 0.373, 2.176, 1.74, 0.24, 0.14, rubber, 0.025);
  r.box(0, 0.235, 2.215, 1.62, 0.11, 0.18, rubber, 0.018);
  r.box(0, 0.345, -2.17, 1.63, 0.20, 0.15, rubber, 0.018);
  r.box(0, 0.548, 2.234, 1.68, 0.155, 0.045, [0.074, 0.076, 0.111, 1], 0.026);
  r.box(0, 0.686, 2.13, 1.73, 0.052, 0.24, paint, 0.018);
  r.push();
  r.translate(0, 1.03, 0.87);
  r.rotateX(0.36);
  r.box(0, 0, 0, 1.05, 0.009, 0.021, [0.14, 0.21, 0.28, 1], 0);
  r.box(0, 0, 0.14, 1.10, 0.009, 0.012, [0.14, 0.21, 0.28, 1], 0);
  r.pop();
  for (const sign of [-1, 1]) {
    r.box(sign * 0.70, 0.29, 2.266, 0.24, 0.095, 0.05, alloy, 0.020);
    r.box(sign * 0.93, 0.81, -0.71, 0.24, 0.098, 0.215, paint, 0.029);
    r.box(sign * 0.92, 0.245, 0, 0.095, 0.105, 1.82, rubber, 0.019);
    r.glow(brake ? 2.45 : 1.12);
    r.box(sign * 0.58, 0.574, 2.262, 0.49, 0.046, 0.028, red, 0.013);
    r.box(sign * 0.77, 0.54, 2.263, 0.077, 0.09, 0.031, red, 0.014);
    r.glow(1.12);
    r.box(sign * 0.67, 0.503, -2.25, 0.30, 0.060, 0.055, [0.76, 0.92, 1, 1], 0.022);
    r.glow(0);
    for (const axle of [-1.36, 1.36]) {
      r.push();
      r.translate(sign * 0.85, 0.356, axle);
      r.rotateZ(-sign * Math.PI / 2);
      r.material("rubber");
      r.mesh(tyre, 0, 0, 0, rubber);
      r.material("steel");
      r.mesh(rim, 0, 0.155, 0, alloy);
      r.pop();
    }
  }
}

export function drawCar(r: Renderer3D, paint: Color, rival: boolean, brake: boolean, boost: boolean, mix = 0) {
  if (mix >= 0 && mix < 1) r.shadow(0, 0.044, 0, 2.58, 4.92);
  r.push();
  r.material("satin", mix);
  r.still(`wake-car-${rival}-${brake}`, bake, (modelRenderer) => model(modelRenderer, paint, brake));
  if (mix >= 0 && (brake || boost)) {
    for (const side of [-1, 1]) {
      if (brake) r.halo(side * 0.64, 0.57, 2.30, 0.83, [1, 0.07, 0.13, 0.56]);
      if (boost) r.halo(side * 0.70, 0.30, 2.39, 0.72, [0.25, 0.63, 1, 0.59]);
    }
  }
  r.pop();
}
