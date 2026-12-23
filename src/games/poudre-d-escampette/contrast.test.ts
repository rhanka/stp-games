// What is read over the slope: the words on their panels, and the skiers on the snow, at each hour.
import { describe, expect, it } from 'vitest';
import { advance, createRecordingRenderer, createTestContext, press } from '../../core/testing';
import { contrast, mix } from '../../gl/color';
import type { Color } from '../../gl/types';
import { moodOf, shade } from '../../gl3d/moods';
import { VIEW } from './controls';
import { paint } from './hero3d';
import module from './index';
import descente from './parts/descente';
import { type Hour, lookOf, SKIES } from './sky';

const snow = paint(0xffffff);

it('writes nothing on the bare snow', () => {
  const game = module.create({ ...createTestContext({ meta: module.meta, options: { vue: '3d' } }), part: descente });
  for (const started of [false, true]) {
    if (started) {
      press(game, 'primary');
      advance(game, 2);
    }
    const r = createRecordingRenderer(VIEW);
    game.render(r);
    const grounds: { x: number; y: number; width: number; height: number; color: Color }[] = [];
    let written = 0;
    for (const call of r.calls) {
      if (call.method === 'rect') grounds.push({ x: call.args[0], y: call.args[1], width: call.args[2], height: call.args[3], color: call.args[4] });
      if (call.method !== 'text') continue;
      const [text, x, y, , ink] = call.args;
      const ground = grounds.findLast((g) => x >= g.x && x <= g.x + g.width && y >= g.y && y <= g.y + g.height);
      expect(ground, text).toBeDefined();
      expect(contrast(ink, mix(snow, [ground!.color[0], ground!.color[1], ground!.color[2], 1], ground!.color[3])), text).toBeGreaterThan(4.5);
      written++;
    }
    expect(written).toBeGreaterThan(2);
  }
});

describe.each(Object.keys(SKIES) as Hour[])('at the hour %s', (hour) => {
  it('shows the darkest cloth of each skier on the snow, in the light and in a shadow', () => {
    const mood = moodOf(lookOf(hour));
    for (const lit of [1, 0]) {
      const seen = (color: Color) => shade(mood, [0, 1, 0], color, { lit, air: 1, material: 'felt' });
      for (const cloth of [0x2f58b8, 0x2b2d5b, 0x27486b, 0x3f7d5c].map(paint)) expect(contrast(seen(cloth), seen(snow))).toBeGreaterThan(2);
    }
  });
});
