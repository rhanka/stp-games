import { readFile } from 'node:fs/promises';
import { expect, it, vi } from 'vitest';
import { createRecordingRenderer, darkTestTheme, testTheme } from '../../core/testing';
import { bake } from '../../gl3d/bake';
import { Pen } from '../../gl3d/loft';
import { MODEL_FLOATS } from '../../gl3d/renderer';
import { project } from '../../gl3d/picking';
import { Scene } from '../../gl3d/scene';
import type { StageCamera } from '../../gl3d/stage';
import type { MutableVec3 } from '../../gl3d/types';
import { PETIT_PORT, PLAISANCE, VESSELS } from './boat-looks';
import { boatMesh } from './boat-meshes';
import { vesselModel } from './boats';
import { fleet, neighbours } from './fleet';
import { REFERENCE_LEVELS } from './reference-levels';
import { harbourView, swell } from './view3d';
import { loftSections, symmetric } from '../../gl3d/sections';
import { lathe } from '../../gl3d/shapes';
import { flatEye, solidEye } from '../../tiles/eye';
import { upright } from '../../tiles/layout';
import { readBoard } from '../../tiles/rules';
import { DAYS } from './parts/jour';
import { LEVELS } from './path';
import { harbour } from './rules';
import { poses, type Pose } from './view2d';
import { sceneStats } from '../../gl3d/testing';

/** The level with the most boats, over the path and the days. */
function fullest(): string {
  let best = LEVELS[0];
  let most = 0;
  for (const level of [...LEVELS, ...DAYS]) {
    const board = level.split('|')[0];
    const count = new Set(board.replace(/[.#/]/g, '')).size;
    if (count > most) {
      best = level;
      most = count;
    }
  }
  return best;
}

/** A placeholder hull of about 140 triangles, and fittings of about 200, as the design budgets them. */
function placeholder() {
  const pen = new Pen<'hull'>();
  const ring = (w: number, y: number) => symmetric([[0, -0.1], [w * 0.6, -0.06], [w, 0], [w, y], [w - 0.03, y], [w * 0.7, -0.05], [0, -0.05]]);
  loftSections(pen, 'hull', [[-0.9, ring(0.02, 0.2)], [-0.4, ring(0.3, 0.17)], [0.2, ring(0.32, 0.16)], [0.7, ring(0.2, 0.2)], [0.9, ring(0.02, 0.24)]]);
  const [[, hull]] = pen.meshes();
  const mast = lathe([[0, 0], [0.02, 0], [0.02, 0.7], [0, 0.7]], 8);
  return { hull, mast };
}

const level = fullest();
const h = harbour(readBoard(level.split('|')[0]));
const eye = solidEye(upright, h.board.width, h.board.height, { rim: 0.32, high: 0.45 });

/** One frame of `boats` moving boats, each in its own group, drawn by `draw`. */
function frame(draw: (r: Scene, i: number) => void, move: number) {
  const scene = new Scene({ view: { width: upright.width, height: upright.height }, theme: testTheme, reducedMotion: false });
  scene.begin(eye.camera!, { whole: true, stage: { min: [-8, -1, -9], max: [8, 2, 7] } });
  for (let i = 0; i < h.boats.length; i++) {
    scene.push();
    scene.translate((i % 5) - 2 + move * 0.01 * i, 0, Math.floor(i / 5) - 2);
    draw(scene, i);
    scene.pop();
  }
  return scene;
}

/** What the shadow maps would redraw in a frame where the boats moved: the models that are not fixed. */
function movers(scene: Scene) {
  let calls = 0, triangles = 0;
  for (const batch of scene.batches) {
    if (!batch.model || batch.count === 0 || batch.fixed) continue;
    calls++;
    triangles += (batch.count * batch.model.indices.length) / 3;
  }
  return { calls, triangles };
}

it('measures fourteen moving boats before the eleven are built', () => {
  const { hull, mast } = placeholder();
  console.log(`level: ${level} | ${h.boats.length} boats`);
  const hullTris = hull.indices.length / 3;
  console.log(`placeholder hull: ${hullTris} triangles`);

  // A: every boat is a still of its own, inside its moving group.
  const stills = frame((r, i) => {
    r.still(`boat-${i}`, bake, (m) => {
      m.mesh(hull, 0, 0, 0, [0.8, 0.2, 0.2, 1]);
      m.mesh(mast, 0, 0.2, 0, [0.9, 0.9, 0.8, 1]);
      for (let k = 0; k < 8; k++) m.box(-0.6 + k * 0.17, 0.2, 0, 0.12, 0.04, 0.5, [0.6, 0.4, 0.2, 1], 0);
    });
  }, 1);
  const a = sceneStats(stills);
  const am = movers(stills);
  console.log(`A stills: ${a.drawCalls} calls, ${a.triangles} triangles | shadow redraw per moving frame: ${am.calls} calls, ${am.triangles} triangles`);

  // B: the boats are plain meshes with an explicit shadow, and the scenery is one fixed still.
  const plain = frame((r) => {
    r.shadow(0, 0.004, 0, 1.8, 0.7);
    r.mesh(hull, 0, 0, 0, [0.8, 0.2, 0.2, 1]);
    r.mesh(mast, 0, 0.2, 0, [0.9, 0.9, 0.8, 1]);
    for (let k = 0; k < 8; k++) r.box(-0.6 + k * 0.17, 0.2, 0, 0.12, 0.04, 0.5, [0.6, 0.4, 0.2, 1], 0);
  }, 1);
  // The scenery, baked once outside any group.
  plain.still('scenery', bake, (m) => {
    for (let k = 0; k < 40; k++) m.box(k * 0.2 - 4, 0.1, -3, 0.19, 0.26, 0.3, [0.7, 0.7, 0.65, 1], 0.03);
  });
  const b = sceneStats(plain);
  const bm = movers(plain);
  console.log(`B plain + fixed scenery: ${b.drawCalls} calls, ${b.triangles} triangles | shadow redraw per moving frame: ${bm.calls} calls, ${bm.triangles} triangles`);

  // At the handoff, the previous harbour redrew 12,106 triangles of cast shadows on this board.
  expect(am.triangles).toBeLessThan(12_106);
  expect(h.boats.length).toBeGreaterThanOrEqual(10);
});

it('chooses distinct hulls for starting neighbours throughout the path and daily boards', () => {
  const short = VESSELS.slice(1,6), long = VESSELS.slice(6);
  for (const level of [...LEVELS, ...DAYS]) {
    const h = harbour(readBoard(level.split('|')[0]));
    const types = fleet(h);
    expect(types).toHaveLength(h.boats.length);
    expect(types[0]).toBe('hero');
    expect(types).toEqual(fleet(h));
    for (let i = 1; i < types.length; i++) {
      const pool = h.boats[i].length === 2 ? short : long;
      expect(pool).toContain(types[i]);
      for (let j = 0; j < i; j++) {
        if (neighbours(h,i,j)) expect(types[i]).not.toBe(types[j]);
      }
    }
  }
});

it('measures the production models and five reference harbours', () => {
  for (const type of VESSELS) {
    const model = vesselModel(type);
    const scene = new Scene({ view: upright, theme: testTheme, reducedMotion: true });
    scene.begin(eye.camera!);
    scene.push();
    model.draw3d(scene);
    scene.pop();
    const { drawCalls, triangles } = sceneStats(scene);
    const plan = createRecordingRenderer(upright);
    model.draw2d(plan, 180, 180, 43, false);
    console.log(`${type}: ${triangles} tris, ${drawCalls} calls, plan ${plan.calls.length} shapes`);
    expect(drawCalls).toBe(1);
  }
  for (const style of [PLAISANCE, PETIT_PORT]) for (const n of REFERENCE_LEVELS) {
    const h = harbour(readBoard(LEVELS[n-1].split('|')[0]));
    const view = harbourView(h, style);
    const eye = solidEye(upright,h.board.width,h.board.height,view);
    const { grid } = flatEye(upright,h.board.width,h.board.height,view);
    const s = { from: h.start, to: h.start, t: 1, dir: 1 as const, chosen: -1, lost: false, joy: -1, time: 1 };
    const moving = h.boats.findIndex((_, i) => {
      const { lo, hi } = h.range(h.start,i);
      return lo < hi;
    });
    const { lo, hi } = h.range(h.start,moving);
    const direction = +h.start[moving] < hi ? 1 : -1;
    const boat = h.boats[moving];
    const cell = boat.cells[+h.start[moving]];
    const pull = { ...s, pull: { cell, offset: direction * 0.55 }, time: 1.06 };
    const next = h.slide(h.start,moving,boat.vertical ? 0 : direction,boat.vertical ? direction : 0);
    expect(lo).toBeLessThan(hi);
    expect(next).not.toBe(h.start);
    const land = { ...s, from: next, to: next, time: 1.15 };
    const moments = [pull, land, { ...land, time: 1.9 }, { ...land, time: 2.66 }];
    for (const [name, theme] of [['day',testTheme],['night',darkTestTheme]] as const) {
      const plan = createRecordingRenderer(upright);
      view.draw2d({ ...createRecordingRenderer(upright), theme },s,grid);
      view.draw2d({ ...plan, theme },pull,grid);
      console.log(`${style.id} level ${n} ${name}/2d: ${plan.calls.length} shapes`);
      for (const level of ['high','medium','low','plain'] as const) {
        const scene = new Scene({ view: upright, theme, reducedMotion: false, level });
        const tierView = harbourView(h, style);
        tierView.draw3d(scene,s,look => scene.begin(eye.camera!,look));
        let drawCalls = 0, triangles = 0;
        for (const moment of moments) {
          tierView.draw3d(scene,moment,look => scene.begin(eye.camera!,look));
          const stats = sceneStats(scene);
          drawCalls = Math.max(drawCalls,stats.drawCalls);
          triangles = Math.max(triangles,stats.triangles);
        }
        const shadow = movers(scene);
        console.log(`${style.id} level ${n} ${name}/${level}: ${triangles} tris, ${drawCalls} calls, shadow ${shadow.triangles}/${shadow.calls}`);
        expect(drawCalls).toBeLessThanOrEqual(25);
        expect(triangles).toBeLessThanOrEqual({ high: 35_000, medium: 20_000, low: 15_000, plain: 15_000 }[level]);
      }
    }
  }
});

function bounds(points: readonly (readonly number[])[], depth = 1) {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const point of points) {
    left = Math.min(left, point[0]);
    top = Math.min(top, point[depth]);
    right = Math.max(right, point[0]);
    bottom = Math.max(bottom, point[depth]);
  }
  return { left, top, right, bottom };
}

/** Clip each face at the waterline, then combine its intersections with each half-pixel row. */
function silhouette(camera: StageCamera, { x, y, vertical }: Pose, width: number, height: number,
  vertices: readonly (readonly number[])[], faces: readonly (readonly number[])[]) {
  const screen = (u: number, v: number, w: number, point: MutableVec3) => {
    point[0] = point[1] = point[2] = 0;
    project(camera, x - width/2 + (vertical ? -w : u), v, y - height/2 + (vertical ? u : w), point);
    return point;
  };
  const projected = vertices.map(([u, v, w]) => v >= 0 ? screen(u, v, w, [0, 0, 0]) : null);
  const points: MutableVec3[] = [];
  const crossings: MutableVec3[] = [[0, 0, 0], [0, 0, 0]];
  const rows = new Map<number, { left: number; right: number }>();
  for (const face of faces) {
    points.length = 0;
    let crossing = 0;
    for (let k = 0; k < face.length; k++) {
      const j = face[k], next = face[(k + 1) % face.length];
      const a = projected[j], b = projected[next];
      if (a) points.push(a);
      if ((a === null) !== (b === null)) {
        const [u, v, w] = vertices[j], [p, q, r] = vertices[next];
        const t = v / (v - q);
        points.push(screen(u + (p - u) * t, 0, w + (r - w) * t, crossings[crossing++]));
      }
    }
    if (points.length < 3) continue;
    for (let j = 0; j < points.length; j++) {
      const [px, py] = points[j], [qx, qy] = points[(j + 1) % points.length];
      const end = Math.max(py, qy) * 2;
      for (let row = Math.ceil(Math.min(py, qy) * 2); row < end; row++) {
        const hit = px + (qx - px) * (row / 2 - py) / (qy - py);
        const span = rows.get(row);
        if (span) {
          span.left = Math.min(span.left, hit);
          span.right = Math.max(span.right, hit);
        } else rows.set(row, { left: hit, right: hit });
      }
    }
  }
  return rows;
}

it.each([PLAISANCE, PETIT_PORT])('keeps $name fittings inside their berths and apart at 360 px on all 60 levels', look => {
  const geometry = new Map(VESSELS.map(kind => {
    const model = vesselModel(kind, look);
    const scene = new Scene({ view: upright, theme: testTheme, reducedMotion: true });
    scene.begin(eye.camera!);
    model.draw3d(scene);
    const { vertices, indices } = scene.batches.find(batch => batch.model)!.model!;
    const used = [...new Set(indices)];
    const solid = used.map(i => [...vertices.subarray(i * MODEL_FLOATS, i * MODEL_FLOATS + 3)]);
    const lookup = new Map(used.map((index, i) => [index, i]));
    const faces = Array.from({ length: indices.length / 3 }, (_, i) =>
      [...indices.subarray(i * 3, i * 3 + 3)].map(index => lookup.get(index)!));
    const renderer = createRecordingRenderer(upright);
    model.draw2d(renderer, 0, 0, 1, false);
    // The first polygons are the contact shadow, outside the hull by design.
    const plan = renderer.calls.slice(model.stations.length - 1).flatMap(call => {
      const coords = call.args[0] as number[];
      return Array.from({ length: coords.length / 2 }, (_, i) => coords.slice(i * 2, i * 2 + 2));
    });
    return [kind, { solid, plan: bounds(plan), faces }] as const;
  }));
  const cameras = new Map<string, StageCamera>();
  const fittings = new Map<string, { berth: ReturnType<typeof bounds>; rows: ReturnType<typeof silhouette> }>();
  const collisions = new Map<string, number>();
  for (const [n, level] of LEVELS.entries()) {
    const h = harbour(readBoard(level.split('|')[0]));
    const { width, height } = h.board;
    const view = harbourView(h, look);
    const cameraKey = `${width},${height},${view.rim},${view.high},${view.pitch}`;
    let camera = cameras.get(cameraKey);
    if (!camera) {
      camera = solidEye(upright, width, height, view).camera!;
      cameras.set(cameraKey, camera);
    }
    const kinds = fleet(h);
    const s = { from: h.start, to: h.start, t: 1, dir: 1 as const, chosen: -1, lost: false, joy: -1, time: 0 };
    const positions = poses(h, s, true);
    for (const time of [null, 0.61, 1.77, 3.11]) {
      const boxes = positions.map((pose, i) => {
        const { x, y, length, vertical } = pose;
        const kind = kinds[i], { solid: vertices, plan, faces } = geometry.get(kind)!;
        // A repeated berth with the same camera, hull and swell has the same silhouette.
        const key = `${cameraKey},${kind},${x},${y},${vertical},${time},${time === null ? 0 : i}`;
        let fitting = fittings.get(key);
        if (!fitting) {
          let solid = vertices;
          if (time !== null) {
            const { y, roll, pitch } = swell(look, i, time);
            const sin = Math.sin(roll), cos = Math.cos(roll);
            const rise = Math.sin(pitch), run = Math.cos(pitch);
            solid = vertices.map(([u, v, w]) => {
              const tilted = u * rise + v * run;
              return [u * run - v * rise, y + tilted * cos - w * sin, tilted * sin + w * cos];
            });
          }
          fitting = { berth: bounds(solid, 2), rows: silhouette(camera, pose, width, height, solid, faces) };
          fittings.set(key, fitting);
        }
        const berth = length / 2;
        const label = `level ${n+1}, ${kind}`;
        for (const box of [plan, fitting.berth]) {
          expect(box.left, label).toBeGreaterThan(-berth);
          expect(box.right, label).toBeLessThan(berth);
          expect(box.top, label).toBeGreaterThan(-0.5);
          expect(box.bottom, label).toBeLessThan(0.5);
        }
        return fitting.rows;
      });
      for (const [i, a] of boxes.entries()) for (let j = 0; j < i; j++) {
        const b = boxes[j];
        for (const [row, first] of a) {
          const second = b.get(row);
          if (!second) continue;
          const overlap = Math.min(first.right, second.right) - Math.max(first.left, second.left);
          if (overlap > 0) {
            const label = `level ${n+1}, ${kinds[i]} ${h.boats[i].vertical} / ${kinds[j]} ${h.boats[j].vertical}, t=${time}`;
            collisions.set(label, Math.max(overlap, collisions.get(label) ?? 0));
          }
        }
      }
    }
  }
  expect(Object.fromEntries(collisions)).toEqual({});
});

it('keeps the shipped fleets in their berths and within budget on the 14-boat studio board', async () => {
  const h = harbour(readBoard('.kggbi./hkmmbi./hllebjj/.aae..d/.c.e..d/.cnn..d/.cfff..'));
  const kinds = fleet(h);
  expect(kinds).toHaveLength(14);
  expect(new Set(kinds)).toEqual(new Set(VESSELS));
  const fetchAsset = vi.fn(async (path: string) => new Response(await readFile(new URL('../../../public/' + path, import.meta.url))));
  vi.stubGlobal('location', { href: 'https://example.test/' });
  const network = { onLine: true };
  vi.stubGlobal('navigator', network);
  vi.stubGlobal('fetch', fetchAsset);
  vi.stubGlobal('createImageBitmap', async () => ({ width: 512, height: 512 }));
  try {
    for (const style of [PETIT_PORT, PLAISANCE]) {
      const view = harbourView(h, style);
      const eye = solidEye(upright, h.board.width, h.board.height, view);
      const shown = { from: h.start, to: h.start, t: 1, dir: 1 as const, chosen: -1, lost: false, joy: -1, time: 1 };
      const scene = new Scene({ view: upright, theme: testTheme, reducedMotion: false, level: 'high' });
      const firstDraw = () => view.draw3d(scene, shown, look => scene.begin(eye.camera!, look));
      firstDraw();
      expect(scene.batches.some(({ model }) => model?.atlas)).toBe(false);
      const fallback = scene.batches.filter(({ shape, fixed }) => shape === 'still' && !fixed);
      await vi.waitFor(() => expect(kinds.every(kind => boatMesh(style, kind))).toBe(true));
      network.onLine = false;
      firstDraw();
      expect(scene.batches.some(({ model }) => model?.atlas)).toBe(true);
      expect(scene.dropped).toEqual(expect.arrayContaining(fallback));
      expect(fallback.length).toBeGreaterThan(0);
      network.onLine = true;
      const atlas = boatMesh(style, 'hero')!.day.atlas;
      const positions = poses(h, shown, true);
      const outlines = kinds.map((kind, i) => {
        const { day, sides } = boatMesh(style, kind)!;
        expect(day.atlas).toBe(atlas);
        for (const side of sides) expect(side.length).toBeGreaterThan(2);
        const vertices = Array.from({ length: day.vertices.length / MODEL_FLOATS }, (_, i) =>
          [...day.vertices.subarray(i * MODEL_FLOATS, i * MODEL_FLOATS + 3)]);
        const faces = Array.from({ length: day.indices.length / 3 }, (_, i) =>
          [...day.indices.subarray(i * 3, i * 3 + 3)]);
        const { roll, pitch } = swell(style, i, 1);
        const berth = h.boats[i].length / 2;
        for (const [x, y, z] of vertices) {
          expect(Math.abs(x) + Math.abs(y * pitch)).toBeLessThan(berth);
          expect(Math.abs(z) + Math.abs((y + x * pitch) * roll)).toBeLessThan(0.5);
        }
        return silhouette(eye.camera!, positions[i], h.board.width, h.board.height, vertices, faces);
      });
      for (const other of outlines.slice(1)) for (const [row, red] of outlines[0]) {
        const obstacle = other.get(row);
        if (obstacle) expect(Math.min(red.right, obstacle.right)).toBeLessThanOrEqual(Math.max(red.left, obstacle.left));
      }
      for (const [theme, light] of [[testTheme, 'day'], [darkTestTheme, 'night']] as const) {
        for (const [level, cap] of [['high', 35_000], ['medium', 20_000], ['low', 15_000], ['plain', 15_000]] as const) {
          const scene = new Scene({ view: upright, theme, reducedMotion: false, level });
          const begin = (look: Parameters<Scene['begin']>[1]) => scene.begin(eye.camera!, look);
          view.draw3d(scene, shown, begin);
          const boat = h.boats[1];
          const pull = { cell: boat.cells[+h.start[1]], offset: 0.35 };
          view.draw3d(scene, { ...shown, time: 1.08, pull, chosen: 1 }, begin);
          const { drawCalls, triangles } = sceneStats(scene);
          console.log(`${style.id} 14 boats ${light}/${level}: ${triangles} triangles, ${drawCalls} calls`);
          expect(triangles).toBeLessThanOrEqual(cap);
          expect(drawCalls).toBeLessThanOrEqual(25);
        }
      }
    }
    expect(fetchAsset.mock.calls.filter(([path]) => path.endsWith('/atlas.png'))).toHaveLength(2);
  } finally {
    vi.unstubAllGlobals();
  }
});
