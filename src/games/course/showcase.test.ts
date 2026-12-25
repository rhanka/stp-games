import { expect, it } from 'vitest';
import { resolveOptions } from '../../core/options';
import { createRecordingRenderer } from '../../core/testing';
import { project } from '../../gl3d/picking';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import type { MutableVec3 } from '../../gl3d/types';
import game from './index';
import { SHAPES, vehicle } from './vehicles';

it('frames the plinth and the full sweep of each body on tall and wide stages', () => {
  const view = game.createShowcase!();
  const point: MutableVec3 = [0, 0, 0];
  for (const [width, height] of [[299, 149], [316, 189], [352, 204], [360, 228], [380, 189], [760, 500]]) {
    const scene = createRecordingRenderer3D({ width, height });
    for (const pilote of SHAPES) {
      const options = resolveOptions(game.meta, { pilote });
      scene.record({ render3d: r => view.draw3d(r, options, 0) });
      const visible = (x: number, y: number, z: number) => project(scene.camera!, x, y, z, point);
      expect(visible(0, -0.191, 1.76)).toBe(true);
      for (const [, { vertices, size, centre }] of vehicle(pilote).body) {
        // The nearest and furthest points of each orbit bound its height on the screen.
        let inside = true;
        for (let i = 0; i < vertices.length; i += 6) {
          const radius = Math.hypot(vertices[i] * size[0] + centre[0], vertices[i + 2] * size[2] + centre[2]);
          const y = vertices[i + 1] * size[1] + centre[1];
          inside &&= visible(0, y, radius) && visible(0, y, -radius) && visible(radius, y, 0);
        }
        expect(inside, pilote).toBe(true);
      }
    }
  }
});

it('shows each shape on the plinth and in a flat plate with the same paint and no writing', () => {
  const view = game.createShowcase!();
  const r = createRecordingRenderer({ width: 360, height: 204 });
  const scene = createRecordingRenderer3D(r);
  for (const pilote of SHAPES) {
    const options = resolveOptions(game.meta, { pilote, couleur: 'vert' });
    expect(view.describe(options, '3-6').value).toBe(pilote);
    const angle = (32 * Math.PI) / 180;
    scene.record({ render3d: (r) => view.draw3d(r, options, angle) });
    expect(scene.stats().triangles).toBeLessThanOrEqual(3200);
    expect(scene.shapes('shadow').length).toBe(1);
    r.reset();
    view.draw2d(r, options, angle);
    expect(r.texts()).toEqual([]);
    expect(r.calls.length).toBeGreaterThan(500);
    const points = r.calls.flatMap((c) => (c.method === 'poly' ? (c.args[0] as number[]) : []));
    expect(points.every((p, i) => p >= 0 && p <= (i % 2 ? r.height : r.width))).toBe(true);
  }
});

it('paints the shapes, colour marks and tracks as different pictures', () => {
  const view = game.createShowcase!();
  for (const id of ['pilote','couleur','circuit']) {
    const choices = game.meta.options!.find(o => o.id === id)!.choices;
    const pictures = new Set(choices.map(({value}) => {
      const r = createRecordingRenderer({width:54,height:44});
      view.drawChoice!(r,id,value);
      expect(r.texts()).toEqual([]);
      return JSON.stringify(r.calls);
    }));
    expect(pictures.size).toBe(choices.length);
  }
});

it('starts with one star before seven or without an age and two from seven', () => {
  for (const age of [undefined, '3-6', '7-10', '11-14', '15'] as const) {
    const defaults = age && game.meta.showcase!.defaults?.[age];
    expect(resolveOptions(game.meta, defaults ?? {}, age).niveau).toBe(!age || age === '3-6' ? 'facile' : 'moyen');
  }
});
