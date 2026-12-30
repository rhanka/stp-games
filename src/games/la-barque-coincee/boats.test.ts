import { expect, it } from 'vitest';
import { createRecordingRenderer, darkTestTheme, testTheme } from '../../core/testing';
import { bake } from '../../gl3d/bake';
import { Pen } from '../../gl3d/loft';
import { MODEL_FLOATS } from '../../gl3d/renderer';
import { project } from '../../gl3d/picking';
import { Scene } from '../../gl3d/scene';
import { PETIT_PORT, PLAISANCE, VESSELS } from './boat-looks';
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
import { poses } from './view2d';

/** The level with the most boats, over the path and the days. */
function fullest(): string {
  let best = LEVELS[0];
  for (const level of [...LEVELS, ...DAYS]) {
    const board = level.split('|')[0];
    if (new Set(board.replace(/[.#/]/g, '')).size > new Set(best.split('|')[0].replace(/[.#/]/g, '')).size) best = level;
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
  const a = stills.stats();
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
  const b = plain.stats();
  const bm = movers(plain);
  console.log(`B plain + fixed scenery: ${b.drawCalls} calls, ${b.triangles} triangles | shadow redraw per moving frame: ${bm.calls} calls, ${bm.triangles} triangles`);

  // At the handoff, the previous harbour redrew 12,106 triangles of cast shadows on this board.
  expect(am.triangles).toBeLessThan(12_106);
  expect(h.boats.length).toBeGreaterThanOrEqual(10);
});

it('chooses distinct hulls for starting neighbours throughout the path and daily boards', () => {
  for (const level of [...LEVELS, ...DAYS]) {
    const h = harbour(readBoard(level.split('|')[0]));
    const types = fleet(h);
    expect(types).toHaveLength(h.boats.length);
    expect(types[0]).toBe('hero');
    expect(types).toEqual(fleet(h));
    for (let i = 1; i < types.length; i++) {
      const pool = h.boats[i].length === 2 ? VESSELS.slice(1,7) : VESSELS.slice(7);
      expect(pool).toContain(types[i]);
      for (let j = 0; j < i; j++) {
        if (neighbours(h,i,j)) expect(types[i]).not.toBe(types[j]);
      }
    }
  }
});

it('measures the production models and five reference harbours', () => {
  for (const type of VESSELS) {
    const scene = new Scene({ view: upright, theme: testTheme, reducedMotion: true });
    scene.begin(eye.camera!);
    scene.push();
    vesselModel(type).draw3d(scene);
    scene.pop();
    const { drawCalls, triangles } = scene.stats();
    const plan = createRecordingRenderer(upright);
    vesselModel(type).draw2d(plan, 180, 180, 43, false);
    console.log(`${type}: ${triangles} tris, ${drawCalls} calls, plan ${plan.calls.length} shapes`);
    expect(drawCalls).toBe(1);
  }
  for (const style of [PLAISANCE, PETIT_PORT]) for (const n of REFERENCE_LEVELS) {
    const h = harbour(readBoard(LEVELS[n-1].split('|')[0]));
    const view = harbourView(h, style);
    const eye = solidEye(upright,h.board.width,h.board.height,view);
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
    const moments = [pull, { ...land, time: 1.9 }, { ...land, time: 2.66 }];
    const show = (moment: typeof s) => {
      view.reset!(s);
      view.update!(pull);
      if (moment.time >= land.time) view.update!(land);
      view.update!(moment);
    };
    for (const [name, theme] of [['day',testTheme],['night',darkTestTheme]] as const) {
      const plan = createRecordingRenderer(upright);
      const { grid } = flatEye(upright,h.board.width,h.board.height,view);
      show(pull);
      view.draw2d({ ...plan, theme },pull,grid);
      console.log(`${style.id} level ${n} ${name}/2d: ${plan.calls.length} shapes`);
      for (const level of ['high','medium','low','plain'] as const) {
        const scene = new Scene({ view: upright, theme, reducedMotion: false, level });
        let drawCalls = 0, triangles = 0;
        for (const moment of moments) {
          show(moment);
          view.draw3d(scene,moment,look => scene.begin(eye.camera!,look));
          const stats = scene.stats();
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

function bounds(points: readonly (readonly number[])[]) {
  const x = points.map(p => p[0]), y = points.map(p => p[1]);
  return { left: Math.min(...x), top: Math.min(...y), right: Math.max(...x), bottom: Math.max(...y) };
}

it.each([PLAISANCE, PETIT_PORT])('keeps $name fittings inside their berths and apart at 360 px on all 60 levels', look => {
  const geometry = new Map(VESSELS.map(kind => {
    const scene = new Scene({ view: upright, theme: testTheme, reducedMotion: true });
    scene.begin(eye.camera!);
    vesselModel(kind, look).draw3d(scene);
    const { vertices, indices } = scene.batches.find(batch => batch.model)!.model!;
    const used = [...new Set(indices)];
    const solid = used.map(i => [...vertices.subarray(i * MODEL_FLOATS, i * MODEL_FLOATS + 3)]);
    const lookup = new Map(used.map((index, i) => [index, i]));
    const faces = Array.from({ length: indices.length / 3 }, (_, i) =>
      [...indices.subarray(i * 3, i * 3 + 3)].map(index => lookup.get(index)!));
    const renderer = createRecordingRenderer(upright);
    vesselModel(kind, look).draw2d(renderer, 0, 0, 1, false);
    // The first polygons are the contact shadow, outside the hull by design.
    const plan = renderer.calls.slice(vesselModel(kind, look).stations.length - 1).flatMap(call => {
      const coords = call.args[0] as number[];
      return Array.from({ length: coords.length / 2 }, (_, i) => coords.slice(i * 2, i * 2 + 2));
    });
    return [kind, { solid, plan, faces }] as const;
  }));
  const collisions = new Map<string, number>();
  for (const [n, level] of LEVELS.entries()) {
    const h = harbour(readBoard(level.split('|')[0]));
    const { width, height } = h.board;
    const camera = solidEye(upright, width, height, harbourView(h, look)).camera!;
    const kinds = fleet(h);
    const s = { from: h.start, to: h.start, t: 1, dir: 1 as const, chosen: -1, lost: false, joy: -1, time: 0 };
    for (const time of [null, 0.61, 1.77, 3.11]) {
      const boxes = poses(h, s, true).map(({ x, y, length, vertical }, i) => {
        const kind = kinds[i], { solid: vertices, plan, faces } = geometry.get(kind)!;
        const solid = time === null ? vertices : vertices.map(([u,v,w]) => {
          const { y, roll, pitch } = swell(look,i,time);
          const sin = Math.sin(roll), cos = Math.cos(roll);
          const tilted = u*Math.sin(pitch)+v*Math.cos(pitch);
          return [u*Math.cos(pitch)-v*Math.sin(pitch),y+tilted*cos-w*sin,tilted*sin+w*cos];
        });
        const berth = length / 2;
        for (const box of [bounds(plan), bounds(solid.map(([u,,v]) => [u,v]))]) {
          const label = `level ${n+1}, ${kind}`;
          expect(box.left, label).toBeGreaterThan(-berth);
          expect(box.right, label).toBeLessThan(berth);
          expect(box.top, label).toBeGreaterThan(-0.5);
          expect(box.bottom, label).toBeLessThan(0.5);
        }
        const screen = ([u, v, w]: readonly number[]) => {
          const point: [number, number, number] = [0,0,0];
          project(camera, x - width/2 + (vertical ? -w : u), v, y - height/2 + (vertical ? u : w), point);
          return point;
        };
        // One bounding interval per half-pixel row avoids filling the corners of
        // a long vertical boat's silhouette with a single screen-space box.
        const rows = new Map<number, { left: number; right: number }>();
        for (const face of faces) {
          const points = face.flatMap((j, k) => {
            const a = solid[j], b = solid[face[(k + 1) % 3]];
            const visible = a[1] >= 0 ? [screen(a)] : [];
            if ((a[1] >= 0) !== (b[1] >= 0)) {
              const t = a[1] / (a[1] - b[1]);
              visible.push(screen([a[0] + (b[0] - a[0]) * t, 0, a[2] + (b[2] - a[2]) * t]));
            }
            return visible;
          });
          if (points.length < 3) continue;
          const { top, bottom } = bounds(points);
          for (let row = Math.ceil(top * 2); row < bottom * 2; row++) {
            const at = row / 2;
            const hits = points.flatMap(([px, py], j) => {
              const [qx, qy] = points[(j + 1) % points.length];
              return (at >= Math.min(py, qy) && at < Math.max(py, qy)) ?
                [px + (qx - px) * (at - py) / (qy - py)] : [];
            });
            if (!hits.length) continue;
            const box = rows.get(row);
            rows.set(row, { left: Math.min(box?.left ?? Infinity, ...hits), right: Math.max(box?.right ?? -Infinity, ...hits) });
          }
        }
        return rows;
      });
      for (const [i, a] of boxes.entries()) for (const [j, b] of boxes.slice(0,i).entries()) {
        for (const [row, first] of a) {
          const second = b.get(row);
          if (!second) continue;
          const overlap = Math.min(first.right, second.right) - Math.max(first.left, second.left);
          const label = `level ${n+1}, ${kinds[i]} ${h.boats[i].vertical} / ${kinds[j]} ${h.boats[j].vertical}, t=${time}`;
          if (overlap > 0) collisions.set(label, Math.max(overlap, collisions.get(label) ?? 0));
        }
      }
    }
  }
  expect(Object.fromEntries(collisions)).toEqual({});
});
