/** What a player has to tell apart on the farm, measured on the colours of the screen. */
import { describe, expect, it } from 'vitest';
import { createRecordingRenderer, createTestContext, darkTestTheme, testTheme } from '../../core/testing';
import { contrast } from '../../gl/color';
import type { Color } from '../../gl/types';
import type { Material } from '../../gl3d/materials';
import { moodOf, shade } from '../../gl3d/moods';
import { RecordingRenderer3D } from '../../gl3d/testing';
import module from '.';
import { DOWN, HAY, POND, RUST } from './pieces';
import { ground } from './place';
import { PATH, PLANK } from './view';

const { meta } = module;
const start = (vue = '3d') => module.create(createTestContext({ meta, options: { vue } }));

describe.each([['light', testTheme], ['dark', darkTestTheme]])('%s theme', (_, theme) => {
  it('tells the fox, the geese and the paths apart from the board', () => {
    const mood = moodOf(ground.look(theme));
    const seen = (color: Color, material: Material) => shade(mood, [0, 1, 0], color, { material });
    const [fox, goose, board, path] = [seen(RUST, 'fur'), seen(DOWN, 'fur'), seen(PLANK, 'wood'), seen(PATH, 'matte')];
    expect(contrast(goose, board)).toBeGreaterThan(7);
    expect(contrast(fox, board)).toBeGreaterThan(3);
    expect(contrast(goose, fox)).toBeGreaterThan(2);
    expect(contrast(path, board)).toBeGreaterThan(3);
  });

  it('draws its place within the budget, in both views', () => {
    const { drawCalls, triangles } = new RecordingRenderer3D({ ...meta.view, theme }).record(start()).stats();
    expect(drawCalls).toBeLessThanOrEqual(40);
    expect(triangles).toBeLessThan(60_000);
    const r = Object.assign(createRecordingRenderer(meta.view), { theme });
    start('2d').render(r);
    // The barn is above the box, where only an upright screen shows it.
    expect(r.calls.some((call) => call.method === 'rect' && Number(call.args[1]) < 0)).toBe(true);
  });
});

it('tells the two tokens of the flat board apart', () => {
  expect(contrast(DOWN, POND)).toBeGreaterThan(4.5);
  expect(contrast(HAY, POND)).toBeGreaterThan(4.5);
  expect(contrast(HAY, PLANK)).toBeGreaterThan(4.5);
  expect(contrast(DOWN, PLANK)).toBeGreaterThan(4.5);
});

it('writes every word on ivory', () => {
  const r = createRecordingRenderer(meta.view);
  start().render(r);
  expect(r.texts()).toEqual(['Toi', 'Croquées : 0 sur 7', 'Ordinateur', 'En jeu : 17', 'Annuler', 'Indice', 'Glisse la table pour tourner autour du plateau.']);
});

it('swings the bell when a goose is taken, and stops it', () => {
  const bell = (glad: number, reducedMotion = false) => {
    const r = Object.assign(createRecordingRenderer(meta.view), { reducedMotion });
    ground.drawFlat(r, { x: 40, y: 80, cell: 48 }, glad);
    return JSON.stringify(r.calls);
  };
  expect(bell(0.5)).not.toBe(bell(Infinity));
  expect(bell(3)).toBe(bell(Infinity));
  expect(bell(0.5, true)).toBe(bell(Infinity, true));
});
