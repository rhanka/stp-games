import { expect, it } from 'vitest';
import { resolveOptions } from '../../core/options';
import { createRecordingRenderer } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import game from './index';
import { SHAPES } from './vehicles';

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
