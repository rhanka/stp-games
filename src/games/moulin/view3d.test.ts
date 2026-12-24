/** What a player has to tell apart in the yard of the mill, measured on the colours of the screen. */
import { describe, expect, it } from 'vitest';
import { createRecordingRenderer, createTestContext, darkTestTheme, testTheme } from '../../core/testing';
import { contrast } from '../../gl/color';
import type { Color } from '../../gl/types';
import type { Material } from '../../gl3d/materials';
import { moodOf, shade } from '../../gl3d/moods';
import { WOODS } from '../../gl3d/places/table';
import { RecordingRenderer3D } from '../../gl3d/testing';
import module from '.';
import { ground } from './place';
import { CUT, STONE } from './view';

const { meta } = module;
const start = (vue = '3d') => module.create(createTestContext({ meta, options: { vue } }));

describe.each([['light', testTheme], ['dark', darkTestTheme]])('%s theme', (_, theme) => {
  it('tells both sides and the lines apart from the board', () => {
    const mood = moodOf(ground.look(theme));
    const seen = (color: Color, material: Material) => shade(mood, [0, 1, 0], color, { material });
    const [light, dark, board, line] = [seen(WOODS.boxwood, 'turned'), seen(WOODS.ebony, 'turned'), seen(STONE, 'matte'), seen(CUT, 'matte')];
    expect(contrast(light, dark)).toBeGreaterThan(8);
    expect(contrast(light, board)).toBeGreaterThan(2.7);
    expect(contrast(dark, board)).toBeGreaterThan(3);
    expect(contrast(line, board)).toBeGreaterThan(3);
  });

  it('draws its place within the budget, in both views', () => {
    const { drawCalls, triangles } = new RecordingRenderer3D({ ...meta.view, theme }).record(start()).stats();
    expect(drawCalls).toBeLessThanOrEqual(40);
    expect(triangles).toBeLessThan(60_000);
    const r = Object.assign(createRecordingRenderer(meta.view), { theme });
    start('2d').render(r);
    // The mill is above the box, where only an upright screen shows it.
    expect(r.calls.some((call) => call.method === 'poly' && Number((call.args[0] as readonly number[])[1]) < 0)).toBe(true);
  });
});

it('writes every word on ivory', () => {
  const r = createRecordingRenderer(meta.view);
  start().render(r);
  expect(r.texts()).toEqual(['Toi', 'À poser : 9', 'Ordinateur', 'À poser : 9', 'Annuler', 'Indice', 'Glisse la table pour tourner autour du plateau.']);
});

it('turns the sails when a piece is taken, and stops them', () => {
  const sails = (glad: number, reducedMotion = false) => {
    const r = Object.assign(createRecordingRenderer(meta.view), { reducedMotion });
    ground.drawFlat(r, { x: 40, y: 80, cell: 48 }, glad);
    return JSON.stringify(r.calls.filter(({ method }) => method === 'poly'));
  };
  expect(sails(0.5)).not.toBe(sails(Infinity));
  expect(sails(3)).toBe(sails(Infinity));
  expect(sails(0.5, true)).toBe(sails(Infinity, true));
});
