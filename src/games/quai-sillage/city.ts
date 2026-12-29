import { createRandom } from "../../core/random";
import type { Color } from "../../gl/types";
import { bake } from "../../gl3d/bake";
import { Pen } from "../../gl3d/loft";
import type { Renderer3D, Vec3 } from "../../gl3d/types";
import { ahead, BRIDGE, HALF_ROAD, LENGTH, offsetAt, road, TUNNEL, type RoadPoint } from "./track";

const ASPHALT: Color = [0.185, 0.225, 0.29, 1];
const WALK: Color = [0.43, 0.48, 0.55, 1];
const RAIL: Color = [0.26, 0.33, 0.43, 1];
const PAINT: Color = [0.84, 0.88, 0.86, 1];
const AMBER: Color = [1, 0.64, 0.33, 1];
const CYAN: Color = [0.38, 0.88, 1, 1];
const TUNNEL_TILE: Color = [0.25, 0.40, 0.48, 1];
const TILE_INSET: Color = [0.11, 0.23, 0.32, 1];
const STEEL: Color = [0.27, 0.32, 0.49, 1];
const ARCH: Color = [0.23, 0.24, 0.46, 1];
const SEA: Color = [0.13, 0.28, 0.42, 1];
const CHUNK = 25;
const CHUNKS = LENGTH / CHUNK;

function at(r: Renderer3D, point: RoadPoint, draw: () => void) {
  r.push();
  r.translate(point.x, 0, point.z);
  r.rotateY(point.yaw);
  draw();
  r.pop();
}

function inside(s: number, stretch: { start: number; end: number }, margin = 0) {
  return s >= stretch.start - margin && s <= stretch.end + margin;
}

function surface(r: Renderer3D, from: number) {
  const pen = new Pen<"road" | "walk">();
  const line = (s: number, offset: number, y: number) => {
    const p = road(s, offset);
    return [p.x, y, p.z];
  };
  for (let d = 0; d < CHUNK; d += 2.5) {
    const s = from + d, end = s + 2.5;
    const strip = (left: number, right: number, y: number) =>
      pen.face(line(s, left, y), line(s, right, y), line(end, right, y), line(end, left, y));
    pen.use("road");
    strip(-HALF_ROAD, HALF_ROAD, 0);
    pen.use("walk");
    strip(-7.35, -HALF_ROAD, 0.08);
    strip(HALF_ROAD, 7.35, 0.08);
  }
  for (const [kind, mesh] of pen.meshes()) {
    r.material(kind === "road" ? "satin" : "matte");
    r.mesh(mesh, 0, 0, 0, kind === "road" ? ASPHALT : WALK);
  }

  r.material("matte");
  for (let d = 2.5; d < CHUNK; d += 5) at(r, road(from + d), () => {
    r.box(0, 0.013, 0, 0.11, 0.01, 2.28, PAINT, 0);
    for (const side of [-1, 1]) {
      r.box(side * 5.36, 0.02, 0, 0.09, 0.012, 4.96, [0.78, 0.69, 0.53, 1], 0);
      r.box(side * 5.75, 0.24, 0, 0.24, 0.41, 4.94, WALK, 0);
      r.box(side * 5.82, 0.55, 0, 0.14, 0.10, 4.94, RAIL, 0);
      r.box(side * 5.82, 0.38, 2.45, 0.18, 0.66, 0.15, RAIL, 0);
    }
  });
  const random = createRandom(1421 + from);
  for (let i = 0; i < 9; i++) {
    at(r, road(from + 2 + random() * (CHUNK - 4), (random() - 0.5) * 9.5), () => {
      r.box(0, 0.008, 0, 0.09 + random() * 0.33, 0.005, 0.8 + random() * 2.4,
        [0.20, 0.24, 0.31, 1], 0);
    });
  }
}

interface StreetLight { s: number; side: number; at: Vec3; paint: Color; ceiling: boolean }

const lamps: StreetLight[] = [];
function addLamp(s: number, side: number, ceiling = false) {
  const p = road(s, side * (ceiling ? 1.8 : 4.7));
  lamps.push({ s, side, at: [p.x, ceiling ? 5.48 : 6.1, p.z], paint: side > 0 ? AMBER : CYAN, ceiling });
}
for (let s = 13, i = 0; s < LENGTH; s += 18, i++) {
  if (!inside(s, TUNNEL, 2)) addLamp(s, i % 2 ? -1 : 1);
}
for (let s = TUNNEL.start + 4; s < TUNNEL.end; s += 8) {
  addLamp(s, -1, true);
  addLamp(s, 1, true);
}

function lamp(r: Renderer3D, light: StreetLight) {
  const { side, ceiling, s } = light;
  if (!ceiling) at(r, road(s, side * 6.75), () => {
    r.box(0, 3.1, 0, 0.13, 6.2, 0.15, RAIL, 0);
    r.box(-side * 1.03, 6.13, 0, 2.2, 0.13, 0.15, RAIL, 0);
  });
  r.glow(1.1);
  r.box(...light.at, ceiling ? 1.27 : 0.68, 0.08, ceiling ? 0.29 : 0.43, light.paint, 0);
  r.glow(0);
}

function building(r: Renderer3D, s: number, side: number, index: number, detail: boolean) {
  const random = createRandom(index * 671 + 3347);
  const h = 6 + 20 * random() ** 1.7;
  const width = 8 + random() * 5, depth = 10 + random() * 3;
  const palette: Color[] = [[0.45, 0.36, 0.37, 1], [0.38, 0.41, 0.55, 1], [0.49, 0.44, 0.45, 1], [0.28, 0.41, 0.47, 1]];
  const paint = palette[Math.floor(random() * palette.length)];
  at(r, road(s, side * (10.5 + width / 2 + 3 * random())), () => {
    r.box(0, h * 0.5, 0, width, h, depth, paint, 0);
    r.box(0, h + 0.05, 0, width + 0.3, 0.3, depth + 0.3, RAIL, 0);
    const face = -side * (width / 2 + 0.04);
    const floors = Math.floor(h / 3);
    for (let floor = 0; floor < floors; floor++) {
      const y = 2.03 + floor * 2.82;
      const count = detail ? 4 : 2;
      for (let i = 0; i < count; i++) {
        const light = random();
        const shade: Color = light < 0.22 ? [0.92, 0.65, 0.36, 1]
          : light < 0.63 ? [0.49, 0.66, 0.81, 1] : [0.19, 0.26, 0.37, 1];
        const z = (i + 0.5 - count * 0.5) * depth / count;
        r.glow(light < 0.63 ? 0.65 : 0.1);
        r.box(face, y, z, 0.08, 1.16, 0.9, shade, 0);
        r.box(z * width / depth, y, depth * 0.5 + 0.04, 0.84, 1.16, 0.08, shade, 0);
        r.glow(0);
      }
      if (detail) {
        r.box(face - side * 0.052, y - 0.79, 0, 0.14, 0.17, depth + 0.07, paint, 0);
        r.box(0, y - 0.79, depth * 0.5 + 0.055, width, 0.17, 0.14, paint, 0);
      }
    }
    r.box(face, 1.23, -depth * 0.28, 0.11, 2.43, 1.63, TILE_INSET, 0);
    if (h > 15) {
      r.box(0, h + 0.9, 0, width * 0.58, 1.8, depth * 0.63, paint, 0);
      r.box(0, h + 1.98, 0, width * 0.63, 0.25, depth * 0.67, RAIL, 0);
    } else if (detail) {
      r.box(face - side * 0.54, 2.92, 0, 1.16, 0.15, depth * 0.83, paint, 0);
    }
  });
}

function tunnel(r: Renderer3D, s: number) {
  const start = Math.max(s, TUNNEL.start), end = Math.min(s + CHUNK, TUNNEL.end);
  if (end <= start) return;
  const depth = end - start;
  at(r, road((start + end) / 2), () => {
    r.box(0, 5.95, 0, 14.8, 0.85, depth, TILE_INSET, 0);
    for (const side of [-1, 1]) {
      r.box(side * 6.7, 2.87, 0, 0.65, 5.74, depth, TUNNEL_TILE, 0);
      r.box(side * 6.35, 0.97, 0, 0.11, 0.65, depth, TILE_INSET, 0);
      r.glow(0.62);
      r.box(side * 6.34, 1.55, 0, 0.09, 0.11, depth, side > 0 ? AMBER : CYAN, 0);
      r.glow(0);
    }
    for (let d = Math.ceil(start / 8) * 8; d < end; d += 8) {
      const z = (start + end) / 2 - d;
      r.box(0, 5.56, z, 13.7, 0.24, 0.68, RAIL, 0);
      for (const side of [-1, 1]) r.box(side * 6.24, 2.8, z, 0.23, 5.6, 0.64, RAIL, 0);
    }
  });
  for (const endWall of [TUNNEL.start, TUNNEL.end]) if (endWall >= s && endWall < s + CHUNK) {
    at(r, road(endWall), () => {
      r.box(0, 6.04, 0, 15.3, 1.3, 1.15, TUNNEL_TILE, 0);
      for (const side of [-1, 1]) r.box(side * 7, 3.0, 0, 1.1, 6, 1.15, TUNNEL_TILE, 0);
      r.glow(1.2);
      r.box(0, 5.73, 0.6, 13.1, 0.16, 0.09, CYAN, 0);
      r.glow(0);
    });
  }
}

function bridge(r: Renderer3D, s: number) {
  const start = Math.max(s, BRIDGE.start), end = Math.min(s + CHUNK, BRIDGE.end);
  if (end <= start) return;
  const centre = (start + end) / 2;
  at(r, road(centre), () => {
    r.box(0, -0.43, 0, 15, 0.82, end - start, STEEL, 0);
    r.material("water");
    r.box(0, -2.1, 0, 225, 0.2, end - start, SEA, 0);
    r.material("matte");
  });
  const tower = (BRIDGE.start + BRIDGE.end) / 2;
  if (tower >= s && tower < s + CHUNK) at(r, road(tower), () => {
    for (const side of [-1, 1]) {
      r.box(side * 6.95, 7.65, 0, 0.65, 15.3, 1.1, STEEL, 0);
      r.box(side * 6.95, 0.9, 0, 0.95, 1.8, 1.55, WALK, 0);
      r.glow(0.65);
      r.box(side * 6.95, 9.15, 0.6, 0.14, 11.9, 0.1, AMBER, 0);
      r.glow(0);
    }
    r.box(0, 12.5, 0, 14.3, 0.7, 0.9, STEEL, 0);
    for (const side of [-1, 1]) {
      r.push();
      r.translate(side * 5.55, 11.92, 0);
      r.rotateZ(-side * 0.72);
      r.box(0, 0, 0, 0.33, 3.48, 0.39, STEEL, 0);
      r.pop();
    }
  });
  for (let d = Math.ceil(start / 9) * 9; d < end; d += 9) at(r, road(d), () => {
    const length = 1.2 + 12.7 * (1 - Math.abs(d - tower) / ((BRIDGE.end - BRIDGE.start) / 2));
    for (const side of [-1, 1]) {
      r.box(side * 6.72, length / 2, 0, 0.11, length, 0.11, STEEL, 0);
      r.push();
      r.translate(side * 6.72, length, 0);
      r.rotateX(d > tower ? -0.16 : 0.16);
      r.box(0, 0, 0, 0.16, 0.16, 9.12, AMBER, 0);
      r.pop();
    }
  });
}

function finishArch(r: Renderer3D) {
  at(r, road(0), () => {
    for (const side of [-1, 1]) {
      r.box(side * 6.85, 3.73, 0, 0.86, 7.46, 1.08, ARCH, 0);
      r.box(side * 6.45, 3.52, 0.58, 0.17, 5.95, 0.14, CYAN, 0);
    }
    r.box(0, 7.03, 0, 14.55, 1.3, 1.08, ARCH, 0);
    r.glow(0.88);
    r.box(0, 7.73, 0, 14.15, 0.14, 0.88, AMBER, 0);
    r.glow(0);
    for (let i = 0; i < 16; i++) for (let row = 0; row < 2; row++) {
      const color = (i + row) % 2 ? PAINT : ARCH;
      r.box((i - 7.5) * 0.69, 0.032, row * 0.65, 0.69, 0.012, 0.65, color, 0);
      r.box((i - 7.5) * 0.68, 6.8 + row * 0.48, 0.56, 0.68, 0.48, 0.07, color, 0);
    }
  });
}

function section(r: Renderer3D, index: number, detail: boolean) {
  const s = index * CHUNK;
  surface(r, s);
  for (const light of lamps) if (light.s >= s && light.s < s + CHUNK) lamp(r, light);
  tunnel(r, s);
  bridge(r, s);
  const middle = s + CHUNK / 2;
  if (!inside(middle, BRIDGE, 20) && !inside(middle, TUNNEL, 10)) {
    for (const side of [-1, 1]) for (let j = 0; j < 2; j++) {
      building(r, s + 6 + 12 * j, side, 4 * index + (side > 0 ? 2 : 0) + j, detail);
    }
  }
  if (index === 0) finishArch(r);
}

export function street(r: Renderer3D, s: number, tier: number, eye: Vec3) {
  r.material("matte");
  r.box(0, -2.6, -155, 410, 0.4, 580, [0.19, 0.23, 0.32, 1], 0);
  for (let i = 0; i < CHUNKS; i++) {
    const distance = ahead(s, (i + 0.5) * CHUNK);
    if (distance < -31 || distance > 150) continue;
    const detail = tier > 0 && distance < 81;
    r.still(`wake-city-${i}-${Number(detail)}`, bake, (target) => section(target, i, detail));
  }
  for (const light of lamps) {
    const distance = ahead(s, light.s);
    if (distance < -11 || distance > 115) continue;
    const [x, y, z] = light.at;
    const [red, green, blue] = light.paint;
    const pool = road(light.s, light.side * (light.ceiling ? 1.2 : 3.85));
    r.push();
    r.translate(pool.x, 0.032, pool.z);
    r.rotateY(pool.yaw);
    r.scale(light.ceiling ? 0.48 : 0.72, 1, light.ceiling ? 1.19 : 1.82);
    r.halo(0, 0, 0, light.ceiling ? 2.9 : 4.8, [red, green, blue, light.ceiling ? 0.22 : 0.25], true);
    r.pop();
    r.halo(x, y, z, light.ceiling ? 1.19 : 1.55, [red, green, blue, 0.45]);

    // Intersect the sightline to the mirrored lamp with the asphalt plane.
    const ray = eye[1] / (eye[1] + y);
    const rx = eye[0] + (x - eye[0]) * ray;
    const rz = eye[2] + (z - eye[2]) * ray;
    if (Math.abs(offsetAt(rx, rz)) > HALF_ROAD - 0.75) continue;
    r.push();
    r.translate(rx, 0.039, rz);
    r.rotateY(Math.atan2(eye[0] - x, eye[2] - z));
    r.scale(0.28, 1, tier > 0 ? 3.55 : 2.15);
    r.halo(0, 0, 0, 1.31, [red, green, blue, 0.53], true);
    if (tier === 2) r.halo(0.65, 0, 0.23, 0.43, [red, green, blue, 0.34], true);
    r.pop();
  }
}
