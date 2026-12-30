import { expect, it } from 'vitest';
import { testTheme } from '../../core/testing';
import { bake } from '../../gl3d/bake';
import { Pen } from '../../gl3d/loft';
import { Scene, trianglesOf } from '../../gl3d/scene';
import { harbourView } from './view3d';
import { loftSections, symmetric } from '../../gl3d/sections';
import { lathe } from '../../gl3d/shapes';
import { solidEye } from '../../tiles/eye';
import { upright } from '../../tiles/layout';
import { readBoard } from '../../tiles/rules';
import { DAYS } from './parts/jour';
import { LEVELS } from './path';
import { harbour } from './rules';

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
  const plain = frame((r, i) => {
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

  // C: today's drawing, without any model: every solid is redrawn into the maps when anything moves.
  const today = new Scene({ view: { width: upright.width, height: upright.height }, theme: testTheme, reducedMotion: false });
  const view = harbourView(h);
  const shown = { from: h.start, to: h.start, t: 1, dir: 1 as const, chosen: -1, lost: false, joy: -1, time: 1 };
  today.begin(eye.camera!, { whole: true, stage: { min: [-8, -1, -9], max: [8, 2, 7] } });
  view.draw3d(today, shown, (look) => today.begin(eye.camera!, look));
  const c = today.stats();
  let redraw = 0, redrawCalls = 0;
  for (const batch of today.batches) {
    if (batch.translucent || batch.shape === 'shadow' || batch.count === 0) continue;
    redrawCalls++;
    redraw += (batch.count * trianglesOf(batch).count) / 3;
  }
  console.log(`C today: ${c.drawCalls} calls, ${c.triangles} triangles | shadow redraw per moving frame: ${redrawCalls} calls, ${redraw} triangles`);

  // The decision of the conductor: stills cost less than today, so the boats keep their real shadows.
  expect(am.triangles).toBeLessThan(redraw);
  expect(h.boats.length).toBeGreaterThanOrEqual(10);
});
