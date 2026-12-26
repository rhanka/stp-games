// What a player must tell apart on the boards of tiles, in the light of their places: by day and in the evening, in the light and in a shadow.
import { describe, expect, it } from 'vitest';
import type { GameModule } from '../core/contract';
import { createRecordingRenderer, createTestContext, darkTestTheme, testTheme } from '../core/testing';
import { C as GARDEN } from '../games/bloc-qui-roule/view2d';
import { C as QUAY } from '../games/caisses-au-quai/view2d';
import { C as PEGS } from '../games/dernier-pion/view2d';
import { C as PORT } from '../games/la-barque-coincee/view2d';
import { C as ICE } from '../games/sur-la-glace/view2d';
import { contrast, mix } from '../gl/color';
import type { Color } from '../gl/types';
import type { Material } from '../gl3d/materials';
import { moodOf, shade } from '../gl3d/moods';
import { RecordingRenderer3D } from '../gl3d/testing';

const modules = Object.fromEntries(Object.values(import.meta.glob<GameModule>(
  '../games/{caisses-au-quai,sur-la-glace,bloc-qui-roule,dernier-pion,la-barque-coincee}/index.ts', { import: 'default', eager: true })).map((module) => [module.meta.id, module]));

type Paint = readonly [Color, Material];
/**
 * What it is, on what, and the least contrast in the light; seven tenths of it in a shadow. The colours and materials are those of view3d.ts.
 * 3: a sign that says a rule. 2: a thing that stands out by its colour. Less: its shape and its shadow show it too. The four pegs differ by their hats.
 */
const PAIRS: Readonly<Record<string, readonly (readonly [string, Paint, readonly Paint[], number])[]>> = {
  'caisses-au-quai': [
    ['the cross on its mark', [QUAY.markEdge, 'matte'], [[QUAY.mark, 'matte']], 3],
    ['the edge of a mark on the quay', [QUAY.markEdge, 'matte'], QUAY.plank.map((plank) => [plank, 'wood']), 2],
    ['the hoop of a barrel on the quay', [QUAY.hoop, 'steel'], QUAY.plank.map((plank) => [plank, 'wood']), 2],
    ['a crate and its slats', [QUAY.crate, 'wood'], [[QUAY.slat, 'wood']], 1.3],
    ['the seal of a crate on its mark', [QUAY.tick, 'enamel'], [[QUAY.mark, 'enamel']], 2],
    ['the ring under the otter', [QUAY.eye, 'matte'], [[QUAY.jersey, 'matte'], ...QUAY.plank.map((plank): Paint => [plank, 'wood'])], 3],
    ['the fur of the otter on the quay', [QUAY.fur, 'fur'], QUAY.plank.map((plank) => [plank, 'wood']), 1.5],
  ],
  'la-barque-coincee': [
    ['the sail against its mast', [PORT.sail, 'cloth'], [[PORT.ink, 'wood']], 3],
    ['the oars on the deck', [PORT.ink, 'varnish'], [[PORT.deck, 'varnish']], 3],
    ['the ring on a rock', [PORT.sail, 'stone'], [[PORT.rock, 'stone']], 3],
  ],
  'sur-la-glace': [
    ['the penguin on the ice', [ICE.back, 'satin'], ICE.ice.map((ice) => [ice, 'ceramic']), 3],
    ['a fir on the ice', [ICE.fir, 'leaf'], ICE.ice.map((ice) => [ice, 'ceramic']), 2],
    ['a fish on the ice', [ICE.fish, 'enamel'], ICE.ice.map((ice) => [ice, 'ceramic']), 1.5],
    ['the cracks of thin ice', [ICE.crack, 'matte'], [[ICE.thin, 'ceramic']], 3],
    ['water where the ice has gone', [ICE.water, 'water'], ICE.ice.map((ice) => [ice, 'ceramic']), 3],
    ['a closed door of the igloo', [ICE.door, 'matte'], [[ICE.igloo, 'matte']], 3],
  ],
  'bloc-qui-roule': [
    ['the end of the block on the slabs', [GARDEN.end, 'enamel'], GARDEN.slab.map((slab) => [slab, 'stone']), 2],
    ['a slab on the grass', [GARDEN.slab[1], 'stone'], [[GARDEN.grass, 'grass'], [GARDEN.grassNight, 'grass']], 1.5],
    ['a slab of clay among the others', [GARDEN.clay, 'matte'], GARDEN.slab.map((slab) => [slab, 'stone']), 1.5],
    ['the hole of the pot', [GARDEN.hole, 'matte'], [[GARDEN.pot, 'enamel']], 3],
    ['a button on its slab', [GARDEN.red, 'enamel'], GARDEN.slab.map((slab) => [slab, 'stone']), 2],
  ],
  'dernier-pion': [
    ['an empty hole', [PEGS.hole, 'matte'], [[PEGS.light, 'wood']], 2],
    ['a tile on the board', [PEGS.light, 'wood'], [[PEGS.board, 'wood']], 1.2],
    ['the face of a peg on the wood', [PEGS.face, 'ceramic'], [[PEGS.light, 'wood']], 1.5],
  ],
};

describe.each(Object.keys(PAIRS))('%s', (id) => {
  describe.each([['light', testTheme], ['dark', darkTestTheme]] as const)('%s theme', (_name, theme) => {
    const { create, meta } = modules[id];
    const game = () => create(createTestContext({ meta, options: { vue: '3d' } }));

    it('tells the things of its rules apart, in the light and in a shadow', () => {
      const mood = moodOf(new RecordingRenderer3D({ ...meta.view, theme }).record(game()).look);
      for (const lit of [1, 0]) {
        const seen = ([color, material]: Paint) => shade(mood, [0, 1, 0], color, { lit, air: lit ? 1 : 0.8, material });
        for (const [what, thing, grounds, least] of PAIRS[id]) {
          for (const ground of grounds) expect(contrast(seen(thing), seen(ground)), `${what}, ${lit ? 'lit' : 'in a shadow'}`).toBeGreaterThan(least * (lit ? 1 : 0.7));
        }
      }
    });

    it('writes only on its own panels, whatever the scene behind them', () => {
      const r = Object.assign(createRecordingRenderer(meta.view), { theme });
      game().render(r);
      const grounds: { x: number; y: number; width: number; height: number; color: Color }[] = [];
      let written = 0;
      for (const call of r.calls) {
        if (call.method === 'rect' && !call.args[5]?.stroke) grounds.push({ x: call.args[0], y: call.args[1], width: call.args[2], height: call.args[3], color: call.args[4] });
        if (call.method !== 'text') continue;
        const [text, x, y, , ink] = call.args;
        const ground = grounds.findLast((g) => x >= g.x && x <= g.x + g.width && y >= g.y && y <= g.y + g.height);
        expect(ground, text).toBeDefined();
        const { color } = ground!;
        const worst = Math.min(...[[0, 0, 0, 1], [1, 1, 1, 1]].map((far) => contrast(ink, mix(far as unknown as Color, [color[0], color[1], color[2], 1], color[3]))));
        expect(worst, text).toBeGreaterThan(4.5);
        written++;
      }
      expect(written).toBeGreaterThan(4);
    });
  });
});
