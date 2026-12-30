/** Architectural detail fitted to the two IGN volumes of the Palais Garnier. */
import { dim, hex, type Mason, type V } from '../mason';
import type { Theme } from '../theme';
import { mercator, worldPoint, type Point } from './grid';
import { distance, offset, toward } from './plan';
import { at } from './streets';

export const OPERA_FRONT = 'BATIMENT0000000253245873';
export const LANDMARK_SEED = 1024;
export const OPERA_ROOF = 'BATIMENT0000000253245869';
const origin = worldPoint(mercator(2.3319, 48.87148));
const cos = 0.965, sin = 0.262;
const up: V = [0, 1, 0];
const forward: V = [sin, 0, cos];
const point = (x: number, y: number, z: number): V => [origin[0] + cos * x + sin * z, y, origin[1] - sin * x + cos * z];
export const OPERA_VIEW_TARGET = point(3, 16, 12);

export function operaFront(m: Mason, theme: Theme, height: number) {
  const stone = theme.night ? hex(0x827493) : hex(0xd5c4a6);
  const pale = theme.night ? hex(0x9886ab) : hex(0xe3d3b9);
  const gold = theme.night ? hex(0xffc56d) : hex(0xe2ab44);
  const dark = theme.night ? hex(0x26324a) : hex(0x62574b);
  const shadow = theme.night ? hex(0x73506b) : hex(0x927d60);
  const enameled = theme.night ? hex(0xcb8960) : hex(0x343c43);
  const arcadeBack = theme.night ? hex(0x7a4d49) : hex(0x272a2c);
  const masonry = () => m.use(theme.wall, theme.night ? 0 : 0.13, LANDMARK_SEED);
  const face = (paint: typeof stone, left: number, right: number, low: number, high: number, depth: number) =>
    m.face(paint, forward, point(left, low, depth), point(right, low, depth), point(right, high, depth), point(left, high, depth));
  const box = (paint: typeof stone, x: number, y: number, z: number, w: number, h: number, d: number) =>
    m.box(paint, point(x, y, z), [w, h, d], Math.atan2(sin, cos));
  m.base = point(3, 0, 10);
  masonry();
  for (let i = 0; i < 4; i++) {
    const edge = 16.6 - i * 1.35;
    box(dim(pale, 0.89), 3, 0.13 + i * 0.32, (edge + 7) / 2, 59.5 - i * 0.55, 0.33, edge - 7);
  }

  // The portico opens into a dark arcade. The backing sits against the IGN wall.
  const center = 2.8;
  const pitch = 7.05;
  const back = 11.19, arcade = 14.25;
  box(stone, center, 12.84, 9.21, 55.8, 23.78, 3.76);
  for (const [low, high, depth] of [[8.51, 8.74, arcade + 0.08], [23.93, 24.18, 11.27]]) {
    face(pale, center - 25.8, center + 25.8, low, high, depth);
  }
  for (let bay = -3; bay <= 3; bay++) {
    const x = center + bay * pitch;
    const radius = 2.04, spring = 5.2;
    m.use('enamel', theme.night ? 0.63 : 0, LANDMARK_SEED);
    face(arcadeBack, x - radius - 0.08, x + radius + 0.08, 1.02, 7.33, back);
    masonry();
    const arch = (i: number, r: number, z: number) =>
      point(x + Math.cos(i * Math.PI / 10) * r, spring + Math.sin(i * Math.PI / 10) * r, z);
    const inner = radius - 0.12;
    for (let i = 0; i < 10; i++) {
      const a = arch(i, radius, arcade), b = arch(i + 1, radius, arcade);
      m.face(stone, forward, a, b, [b[0], 8.85, b[2]], [a[0], 8.85, a[2]]);
      m.face(pale, forward, arch(i, inner, arcade), arch(i + 1, inner, arcade),
        arch(i + 1, radius + 0.24, arcade + 0.04), arch(i, radius + 0.24, arcade + 0.04));
      m.face(dim(shadow, 0.77), [0, -1, 0], arch(i, inner, arcade), arch(i + 1, inner, arcade),
        arch(i + 1, inner, back), arch(i, inner, back));
    }
    for (const sign of [-1, 1]) {
      const edge = x + sign * inner;
      face(stone, edge, x + sign * pitch / 2, 1, spring, arcade);
      face(stone, x + sign * radius, x + sign * pitch / 2, spring, 8.85, arcade);
      m.face(shadow, [-sign * cos, 0, sign * sin], point(edge, 1, arcade), point(edge, spring, arcade),
        point(edge, spring, back), point(edge, 1, back));
      box(pale, x + sign * (radius + 0.29), spring, arcade, 0.55, 0.32, 0.57);
    }
    m.face(dim(pale, 0.79), up, point(x - inner, 1.34, arcade), point(x + inner, 1.34, arcade),
      point(x + inner, 1.34, back), point(x - inner, 1.34, back));
    face(dim(pale, 0.64), x - 0.095, x + 0.095, 1.34, 7.23, back + 0.04);
    face(dim(pale, 0.64), x - 1.89, x + 1.89, 4.56, 4.76, back + 0.04);
    m.use('brass', theme.night ? 0.7 : 0.11, LANDMARK_SEED);
    m.turn(gold, point(x, 6.05, arcade - 0.85), [[0.17, 0], [0.36, 0.16], [0.36, 0.86], [0.12, 1.12]], 6);

    // Recessed tall windows, a gilded medallion and paired stone columns.
    m.use('enamel', theme.night ? 0.75 : 0, LANDMARK_SEED);
    face(enameled, x - 2.55, x + 2.55, 10.5, 18.3, 11.18);
    m.use('satin', 0, LANDMARK_SEED);
    for (const y of [13.25, 16.15]) face(dark, x - 2.45, x + 2.45, y, y + 0.15, 11.25);
    for (const offset of [-1.22, 0, 1.22]) face(dark, x + offset - 0.075, x + offset + 0.075, 10.5, 18.3, 11.25);
    for (const sign of [-1, 1]) {
      const y = 9.85;
      const column = x + sign * 2.77;
      masonry();
      m.turn(pale, point(column, y, 11.83), [[0.67, 0], [0.62, 0.26], [0.46, 0.42], [0.39, 7.25], [0.65, 7.85], [0.61, 8.00]], 8);
      box(stone, column, y + 8.05, 11.74, 1.39, 0.32, 1.25);
    }
    m.use('brass', theme.night ? 0.5 : 0.06, LANDMARK_SEED);
    face(gold, x - 0.5, x + 0.5, 18.4, 19.39, 11.25);
  }
  for (const sign of [-1, 1]) {
    const x = center + sign * 25.6;
    masonry();
    box(stone, x, 11.55, 10.55, 7.5, 21.1, 3.7);
    box(pale, x, 20.4, 11.08, 8.6, 0.74, 3.4);
    face(dark, x - 1.65, x + 1.65, 11.12, 17.5, 12.52);
    for (const dx of [-2.75, 2.75]) box(pale, x + dx, 12.64, 12.37, 0.69, 12.64, 0.51);
    box(pale, x, 9.35, 12.55, 7.8, 0.39, 0.91);
    box(shadow, x, 4.38, 12.42, 3.1, 4.55, 0.37);
    face(dark, x - 1.14, x + 1.14, 2.2, 6.35, 12.62);
    const plinth = Math.max(23.3, height - 0.4);
    box(pale, x, plinth, 12.15, 6.1, 1.5, 3.65);
    box(shadow, x, plinth + 0.86, 12.15, 6.4, 0.29, 3.85);
    const y = plinth + 1.02, z = 12.28;
    m.use('brass', theme.night ? 0.62 : 0.16, LANDMARK_SEED);
    m.turn(gold, point(x, y, z), [[1.03, 0], [0.84, 0.88], [0.56, 1.78], [0.70, 2.62],
      [0.31, 2.94], [0.42, 3.2], [0.33, 3.79], [0.04, 4.02]], 9);
    for (const side of [-1, 1]) {
      const wing = (u: number, dy: number, dz: number) => point(x + u * side, y + dy, z + dz);
      m.face(gold, forward, wing(0.4, 1.52, 0.33), wing(2.94, 3.26, -0.35), wing(2.52, 2.14, 0.23), wing(1.08, 0.94, 0.35));
      m.face(dim(gold, 0.78), up, wing(0.4, 1.52, 0.33), wing(2.94, 3.26, -0.35), wing(1.3, 1.46, -0.55));
      m.turn(gold, wing(1.89, 0, 0.62), [[0.66, 0], [0.54, 0.44], [0.36, 1.05], [0.33, 1.56], [0.2, 1.98], [0, 2.08]], 7);
    }
  }

  masonry();
  box(pale, center, 9.13, (back + arcade) / 2, 57.8, 0.77, arcade - back + 0.8);
  box(stone, center, 19.64, 10.54, 58, 1.03, 3.22);
  m.use('brass', theme.night ? 0.46 : 0.06, LANDMARK_SEED);
  for (const x of [center - 16, center, center + 16]) {
    box(gold, x, 19.64, 12.18, 1.6, 0.45, 0.16);
  }
  masonry();
  face(pale, -22.12, 27.72, 20.05, 24.2, 11.25);
  for (let i = 0; i < 7; i++) {
    const x = center + (i - 3) * pitch;
    face(shadow, x - 1.75, x + 1.75, 21.1, 23.6, 11.28);
    box(pale, x, 21.05, 11.27, 3.65, 0.3, 0.48);
  }
  box(pale, center, height - 0.48, 10.75, 51.6, 0.62, 2.55);
  m.use('brass', theme.night ? 0.4 : 0.07, LANDMARK_SEED);
  for (let i = 0; i < 23; i++) m.turn(gold, point(center + (i - 11) * 2.13, height - 0.18, 10.98), [[0.4, 0], [0.28, 0.53], [0, 0.97]], 4);
}

export function operaRoof(m: Mason, theme: Theme, ring: readonly Point[], height: number) {
  // The round auditorium and the rectangular stage house are one survey polygon.
  // The arc meets the stage house at vertices 2 and 40 of this checked-in feature.
  const dome = ring.slice(2, 41);
  const stage = [ring[0], ring[1], ring[2], ring[40], ring[41], ring[42]];
  const center = dome.reduce<Point>(([x, z], p) => [x + p[0] / dome.length, z + p[1] / dome.length], [0, 0]);
  const stone = theme.walls[0], bronze = hex(theme.night ? 0x4a9a86 : 0x449d82);
  const eaves = height - 15.2;
  const wall = (a: Point, b: Point, ay: number, by: number) => {
    m.use(theme.wall, theme.night ? 0.17 : 0.13, LANDMARK_SEED);
    m.face(stone, [b[1] - a[1], 0, a[0] - b[0]], at(a, 23), at(b, 23), at(b, by), at(a, ay));
  };
  const stripe = (p: Point, scale: number, y: number): V =>
    [center[0] + (p[0] - center[0]) * scale, y, center[1] + (p[1] - center[1]) * scale];
  const domeTop = height + 1.1;
  const bands = [[1, eaves], [0.97, eaves + 4.4], [0.83, eaves + 8.6], [0.63, height - 2.9], [0.31, height + 0.4], [0, domeTop]];
  dome.forEach((a, i) => {
    const b = dome[(i + 1) % dome.length];
    if (i + 1 < dome.length) wall(a, b, eaves, eaves);
    m.use('satin', theme.night ? 0.10 : 0, LANDMARK_SEED);
    for (let j = 1; j < bands.length; j++) {
      const [r, y] = bands[j - 1], [inner, high] = bands[j];
      m.face(dim(bronze, i % 3 ? 1 : 0.74), up, stripe(a, r, y), stripe(b, r, y), stripe(b, inner, high), stripe(a, inner, high));
    }
  });
  m.use('brass', theme.night ? 0.57 : 0.13, LANDMARK_SEED);
  const crown = hex(0xd3ab5e);
  m.turn(crown, at(center, domeTop - 0.23), [[1.62, 0], [1.62, 0.46], [1.13, 0.62]], 10);
  m.use('enamel', theme.night ? 0.64 : 0, LANDMARK_SEED);
  m.turn(hex(theme.night ? 0xe6af6c : 0x294749), at(center, domeTop + 0.35), [[0.99, 0], [0.99, 1.51]], 10);
  m.use('brass', theme.night ? 0.57 : 0.13, LANDMARK_SEED);
  for (let i = 0; i < 10; i++) {
    const angle = i * Math.PI / 5;
    m.turn(crown, [center[0] + Math.cos(angle) * 1.03, domeTop + 0.36, center[1] + Math.sin(angle) * 1.03],
      [[0.13, 0], [0.13, 1.52]], 4);
  }
  m.turn(crown, at(center, domeTop + 1.82), [[1.26, 0], [1.26, 0.24], [0.92, 0.42],
    [0.61, 0.85], [0.27, 1.2], [0.10, 1.68], [0, 2.02]], 10);
  const ridge: [Point, Point] = [
    [(stage[0][0] + stage[5][0]) / 2, (stage[0][1] + stage[5][1]) / 2],
    [(stage[1][0] + stage[4][0]) / 2, (stage[1][1] + stage[4][1]) / 2],
  ];
  const low = height - 8.8;
  const stageWall = (a: Point, b: Point) => {
    wall(a, b, low, low);
    const [dx, dz] = toward(a, b);
    const outward: Point = [dz, -dx];
    const normal: V = [dz, 0, -dx];
    const length = distance(a, b);
    const position = (u: number, y: number, depth: number) => at(offset(offset(a, [dx, dz], u), outward, depth), y);
    const face = (paint: typeof stone, l: number, r: number, bottom: number, top: number, depth: number) =>
      m.face(paint, normal, position(l, bottom, depth), position(r, bottom, depth), position(r, top, depth), position(l, top, depth));
    const trim = theme.trim, blind = dim(stone, 0.70);
    const box = (paint: typeof stone, mid: number, y: number, depth: number, wide: number, tall: number, deep: number) =>
      m.box(paint, position(mid, y, depth), [wide, tall, deep], Math.atan2(-dz, dx));
    m.use('matte', theme.night ? 0 : 0.10, LANDMARK_SEED);
    for (const [y, h, depth] of [[24.1, 0.24, 0.21], [27.0, 0.33, 0.27], [low - 1.0, 0.25, 0.19], [low - 0.46, 0.52, 0.46]]) {
      box(trim, length / 2, y, depth / 2, length + depth, h, depth);
    }
    const count = Math.round(length / 4.4);
    for (let i = 0; i < count; i++) {
      const u = (i + 0.5) * length / count;
      const base = 27.48, spring = low - 3.22, r = 0.93;
      face(blind, u - r, u + r, base, spring, 0.019);
      for (let j = 0; j < 6; j++) {
        const atAngle = (k: number, radius: number, depth: number) =>
          position(u + radius * Math.cos(k * Math.PI / 6), spring + radius * Math.sin(k * Math.PI / 6), depth);
        m.face(blind, normal, position(u, spring, 0.019), atAngle(j, r, 0.019), atAngle(j + 1, r, 0.019));
        m.face(trim, normal, atAngle(j, r, 0.079), atAngle(j + 1, r, 0.079),
          atAngle(j + 1, r + 0.19, 0.079), atAngle(j, r + 0.19, 0.079));
      }
      for (const side of [-1, 1]) box(trim, u + side * (r + 0.095), (base + spring) / 2, 0.04, 0.19, spring - base, 0.13);
      box(trim, u, base, 0.09, 2.3, 0.19, 0.27);
    }
  };
  for (const [a, b, c] of [[0, 1, 2], [3, 4, 5]]) {
    stageWall(stage[a], stage[b]);
    stageWall(stage[b], stage[c]);
  }
  const zinc = theme.roof.paints[0];
  m.use(theme.roof.material, 0, LANDMARK_SEED);
  m.face(zinc, up, at(stage[0], low), at(stage[1], low), at(ridge[1], height), at(ridge[0], height));
  m.face(zinc, up, at(stage[4], low), at(stage[5], low), at(ridge[0], height), at(ridge[1], height));
  for (const [a, b, c] of [[0, 5, 0], [1, 4, 1]]) {
    stageWall(stage[a], stage[b]);
    m.use(theme.wall, theme.night ? 0 : 0.13, LANDMARK_SEED);
    m.face(stone, [stage[b][1] - stage[a][1], 0, stage[a][0] - stage[b][0]], at(stage[a], low), at(stage[b], low), at(ridge[c], height));
  }
}
