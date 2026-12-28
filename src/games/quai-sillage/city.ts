import { createRandom } from "../../core/random";
import type { Color } from "../../gl/types";
import { bake } from "../../gl3d/bake";
import { Pen } from "../../gl3d/loft";
import type { Renderer3D, Vec3 } from "../../gl3d/types";
import { ahead, HALF_ROAD, LENGTH, offsetAt, road, type RoadPoint } from "./track";

const ASPHALT: Color = [0.122, 0.159, 0.213, 1];
const WALK: Color = [0.213, 0.238, 0.283, 1];
const CONCRETE: Color = [0.198, 0.224, 0.266, 1];
const RAIL: Color = [0.26, 0.31, 0.38, 1];
const PAINT: Color = [0.72, 0.78, 0.80, 1];
const AMBER: Color = [1, 0.55, 0.24, 1];
const CYAN: Color = [0.32, 0.84, 1, 1];
const CHUNK = 25;

function at<T>(r: Renderer3D, point: RoadPoint, draw: () => T): T {
  r.push();
  r.translate(point.x, 0, point.z);
  r.rotateY(point.yaw);
  const result = draw();
  r.pop();
  return result;
}

function makeRoad() {
  const pen = new Pen<"road" | "walk">();
  const line = (s: number, offset: number, y: number) => {
    const p = road(s, offset);
    return [p.x, y, p.z];
  };
  for (let s = 0; s < LENGTH; s += 2) {
    const end = s + 2;
    const strip = (left: number, right: number, y: number) =>
      pen.face(line(s, left, y), line(s, right, y), line(end, right, y), line(end, left, y));
    pen.use("road");
    strip(-HALF_ROAD, HALF_ROAD, 0);
    pen.use("walk");
    strip(-HALF_ROAD - 3.3, -HALF_ROAD, 0.072);
    strip(HALF_ROAD, HALF_ROAD + 3.3, 0.072);
  }
  return pen.meshes();
}

const surfaces = makeRoad();

function asphalt(r: Renderer3D) {
  r.material("matte");
  r.box(0, -0.28, -56, 410, 0.4, 410, [0.070, 0.090, 0.126, 1], 0);
  for (const [kind, mesh] of surfaces) {
    r.material(kind === "road" ? "stone" : "matte");
    r.mesh(mesh, 0, 0, 0, kind === "road" ? ASPHALT : WALK);
  }
  r.material("matte");
  for (let s = 1; s < LENGTH; s += 4) {
    at(r, road(s), () => r.box(0, 0.017, 0, 0.106, 0.014, 2.0, PAINT, 0));
    for (const side of [-1, 1]) at(r, road(s, side * 5.18), () => {
      r.box(0, 0.019, 0, 0.079, 0.014, 3.96, [0.65, 0.59, 0.45, 1], 0);
      r.box(side * 0.57, 0.23, 0, 0.33, 0.32, 3.92, CONCRETE, 0);
      r.box(side * 0.58, 0.57, 0, 0.12, 0.104, 3.89, RAIL, 0);
      r.box(side * 0.58, 0.57, 1.87, 0.20, 0.55, 0.16, RAIL, 0);
    });
  }
  const random = createRandom(5291);
  for (let s = 2; s < LENGTH; s += 2.8) {
    const lane = (random() - 0.5) * 9.4;
    const lit = random();
    const p = road(s, lane);
    at(r, p, () => r.box(0, 0.008, 0, 0.10 + random() * 0.29, 0.005, 0.9 + random() * 2.75,
      [0.102 + lit * 0.038, 0.131 + lit * 0.049, 0.172 + lit * 0.060, 1], 0));
  }
  for (let x = -5; x < 5.3; x += 0.65) for (let row = 0; row < 2; row++) {
    at(r, road(0, x), () => r.box(0, 0.032, 0.65 * row, 0.63, 0.012, 0.62,
      (Math.round((x + 5) / 0.65) + row) % 2 ? PAINT : [0.21, 0.25, 0.31, 1], 0));
  }
}

interface CityLamp { s: number; at: Vec3; paint: Color; accent: boolean }

const lamps: CityLamp[] = Array.from({ length: 24 }, (_, index) => {
  const s = (index + 0.7) * LENGTH / 24;
  const side = index % 2 ? -1 : 1;
  const p = road(s, side * 4.55);
  return { s, at: [p.x, 5.85, p.z], paint: side > 0 ? AMBER : CYAN, accent: false };
});
for (const s of [26, 51, 74, 227, 254, 275, 336, 369]) {
  const p = road(s, -5.7);
  lamps.push({ s, at: [p.x, 1.35, p.z], paint: s % 2 ? [1, 0.24, 0.38, 1] : CYAN, accent: true });
}

function lamp(r: Renderer3D, light: CityLamp) {
  if (light.accent) {
    r.glow(1);
    r.box(...light.at, 0.52, 0.11, 0.52, light.paint, 0);
    r.glow(0);
    return;
  }
  const side = light.paint === AMBER ? 1 : -1;
  at(r, road(light.s, side * 6.65), () => {
    r.box(0, 2.9, 0, 0.14, 5.8, 0.17, RAIL, 0);
    r.box(-side * 1.00, 5.87, 0, 2.16, 0.14, 0.16, RAIL, 0);
    r.box(-side * 2.0, 5.86, 0, 0.8, 0.14, 0.35, CONCRETE, 0);
    r.glow(0.92);
    r.box(-side * 2.1, 5.77, 0, 0.67, 0.09, 0.24, light.paint, 0);
    r.glow(0);
  });
}

function building(r: Renderer3D, s: number, side: number, index: number, detail: number) {
  const random = createRandom(index * 671 + 3347);
  const warehouse = side > 0 && (s < 88 || (s > 186 && s < 291));
  const h = warehouse ? 4.9 + 2.6 * random() : 9 + 17 * random();
  const width = warehouse ? 7.5 : 6.8 + 5.8 * random();
  const depth = 8.7 + 3.2 * random();
  const variant = random();
  const cladding: Color = [0.15 + variant * 0.065, 0.17 + variant * 0.038, 0.22 + variant * 0.062, 1];
  at(r, road(s, side * (10.2 + width / 2)), () => {
    r.box(0, h * 0.5, 0, width, h, depth, cladding, 0);
    r.box(0, h + 0.13, 0, width + 0.24, 0.34, depth + 0.29, [0.13, 0.15, 0.20, 1], 0);
    const face = -side * (width / 2 + 0.03);
    const floors = warehouse ? 1 : Math.max(2, Math.floor(h / 3.0));
    for (let floor = 0; floor < floors; floor++) {
      const y = warehouse ? h * 0.69 : 2.05 + floor * 2.85;
      const windows = detail === 0 ? 2 : 4;
      for (let i = 0; i < windows; i++) {
        const glass: Color = random() > 0.48 ? [0.74, 0.80, 0.88, 1] : [0.13, 0.19, 0.27, 1];
        const warm = random() > 0.84;
        r.glow(warm ? 0.65 : 0.26);
        const z = (i + 0.5 - windows * 0.5) * (depth - 1.7) / windows;
        r.box(face, y, z, 0.06, warehouse ? 0.63 : 0.9, 1.26, warm ? AMBER : glass, 0);
        // Cross-street faces remain readable when approached end-on.
        r.box(z * width / depth, y, depth * 0.5 + 0.04, 0.83, 0.75, 0.065, warm ? AMBER : glass, 0);
        r.glow(0);
      }
      if (detail) r.box(face - side * 0.04, y - 0.66, 0, 0.22, 0.14, depth - 0.38, RAIL, 0);
    }
    if (warehouse) {
      r.box(face, 1.52, 0, 0.07, 2.92, 4.45, [0.11, 0.16, 0.22, 1], 0);
      if (detail) for (let i = 0; i < 7; i++) r.box(face - side * 0.045, 0.43 + i * 0.35, 0, 0.09, 0.033, 4.34, RAIL, 0);
    } else if (detail > 1) {
      r.box(0, h + 1.18, 0, width * 0.55, 2.2, depth * 0.64, cladding, 0);
      r.box(0, h + 2.8, 0, 0.12, 3.6, 0.12, RAIL, 0);
      r.glow(0.8);
      r.box(0, h + 4.55, 0, 0.17, 0.15, 0.17, [0.94, 0.21, 0.29, 1], 0);
      r.glow(0);
    }
  });
}

function gantry(r: Renderer3D, s: number) {
  at(r, road(s), () => {
    for (const side of [-1, 1]) {
      r.box(side * 7.7, 4.22, 0, 0.48, 8.43, 0.72, RAIL, 0);
      r.box(side * 7.7, 1.06, 0, 0.62, 2.1, 0.93, CONCRETE, 0);
    }
    for (const z of [-0.7, 0.7]) for (const y of [7.44, 8.48]) {
      r.box(0, y, z, 16.08, 0.21, 0.21, RAIL, 0);
    }
    for (let i = 0; i < 14; i++) {
      r.push();
      r.translate((i - 6.5) * 1.12, 7.96, 0.73);
      r.rotateZ(i % 2 ? 0.78 : -0.78);
      r.box(0, 0, 0, 0.12, 1.57, 0.13, RAIL, 0);
      r.pop();
    }
    r.box(0, 7.28, 0, 5.7, 0.75, 0.72, [0.09, 0.13, 0.19, 1], 0);
    r.glow(1);
    r.box(0, 7.07, 0.37, 5.32, 0.08, 0.06, s > 40 ? AMBER : CYAN, 0);
    r.glow(0);
  });
}

function section(r: Renderer3D, index: number, detail: number) {
  const s = index * CHUNK;
  r.material("matte");
  for (const light of lamps) if (light.s >= s && light.s < s + CHUNK) lamp(r, light);
  for (const side of [-1, 1]) for (let i = 0; i < 2; i++) building(r, s + 6 + i * 12, side, index * 4 + (side > 0 ? 2 : 0) + i, detail);
  if (index === 0 || index === 9) gantry(r, s + 16);
  if (index % 4 === 3 || index % 4 === 0) {
    for (let i = 0; i < 3; i++) {
      at(r, road(s + 3 + i * 5, 5.96), () => {
        r.box(0, 0.88, 0, 0.12, 0.94, 0.14, RAIL, 0);
        r.box(0, 1.44, 0, 0.096, 0.65, 1.27, [0.12, 0.15, 0.20, 1], 0);
        for (const z of [-0.29, 0.24]) for (const sign of [-1, 1]) {
          r.push();
          r.translate(-0.062, 1.44 + sign * 0.127, z);
          r.rotateX(sign * 0.72);
          r.glow(0.5);
          r.box(0, 0, 0, 0.04, 0.10, 0.32, AMBER, 0);
          r.glow(0);
          r.pop();
        }
      });
    }
  }
}

export function street(r: Renderer3D, s: number, tier: number, eye: Vec3) {
  r.still("wake-road", bake, asphalt);
  for (let i = 0; i < LENGTH / CHUNK; i++) {
    const distance = ahead(s, (i + 0.5) * CHUNK);
    if (distance < -32 || distance > 135) continue;
    const detail = tier > 0 && distance < 75 ? tier : 0;
    r.still(`wake-city-${i}-${detail}`, bake, (target) => section(target, i, detail));
  }
  for (const light of lamps) {
    const distance = ahead(s, light.s);
    if (distance < -9 || distance > 110) continue;
    const [x, y, z] = light.at;
    const [red, green, blue] = light.paint;
    const pool = road(light.s + 1, light.accent ? -4.4 : (light.paint === AMBER ? 3.05 : -3.05));
    r.push();
    r.translate(pool.x, 0.032, pool.z);
    r.rotateY(pool.yaw);
    r.scale(0.66, 1, 1.8);
    r.halo(0, 0, 0, light.accent ? 3.45 : 5.2, [red, green, blue, light.accent ? 0.23 : 0.24], true);
    r.pop();
    if (tier === 0) continue;
    r.halo(x, y, z, light.accent ? 1.12 : 1.58, [red, green, blue, 0.41]);
    // Intersect the sightline to the mirrored lamp with the asphalt plane.
    const ray = eye[1] / (eye[1] + y);
    const rx = eye[0] + (x - eye[0]) * ray;
    const rz = eye[2] + (z - eye[2]) * ray;
    if (Math.abs(offsetAt(rx, rz)) > HALF_ROAD - 0.9) continue;
    const yaw = Math.atan2(eye[0] - x, eye[2] - z);
    r.push();
    r.translate(rx, 0.041, rz);
    r.rotateY(yaw);
    r.scale(0.34, 1, tier > 1 ? 3.65 : 2.3);
    r.halo(0, 0, 0, 1.25, [red, green, blue, 0.44], true);
    if (tier > 1) {
      r.halo(-0.77, 0, 0.14, 0.47, [red, green, blue, 0.27], true);
      r.halo(0.66, 0, -0.25, 0.53, [red, green, blue, 0.30], true);
    }
    r.pop();
  }
}
