import { expect, it } from 'vitest';
import { resolveOptions } from '../../core/options';
import { createRandom } from '../../core/random';
import { advance, createRecordingRenderer, createTestContext, STEP, testTheme } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import game from './index';
import { driver, finish, PAINTS, was } from './paint';
import { createRace, LEVEL_RULES, PILOTS, stepRace } from './rules';
import { SHAPES } from './vehicles';

it('gives every shape the same start, steering help, speed and path', () => {
  expect(LEVEL_RULES.facile.help).toBe(1);
  const paths = SHAPES.map(shape => {
    const race = createRace(createRandom(7), 'potager', 'facile', driver(shape));
    const player = race.karts[0];
    expect(player.rank).toBe(3);
    const path = [];
    for (let i = 0; i < 20 / STEP; i++) {
      stepRace(race, { steer: Math.sin(i / 40), brake: false, drift: false, bonus: false }, STEP);
      if (i % 30 === 0) path.push([player.x, player.z, player.speed, player.steer]);
    }
    expect(path[1][3]).toBeGreaterThan(0);
    return path;
  });
  for (const path of paths.slice(1)) expect(path).toEqual(paths[0]);
});

it('opens every earlier choice on its own shape, with the same countdown and driving rules for all finishes', () => {
  const { meta } = game;
  expect(PILOTS.map(p => resolveOptions(meta, { pilote: p }).pilote)).toEqual([...SHAPES]);
  for (const pilot of PILOTS) for (const couleur of PAINTS) {
    const options = { pilote: was[pilot], couleur };
    const solid = game.create(createTestContext({ meta, options }));
    const flat = game.create(createTestContext({ meta, options: { ...options, vue: '2d' } }));
    const scene = createRecordingRenderer3D(meta.view).record(solid);
    expect(scene.stats().triangles).toBeLessThanOrEqual(60_000);
    expect(scene.stats().drawCalls).toBeLessThanOrEqual(40);
    const body = finish(testTheme,couleur).body;
    expect(scene.shapes('mesh').some(piece => String(piece.color) === String(body.map(Math.fround)))).toBe(true);
    const r = createRecordingRenderer(meta.view);
    flat.render(r);
    expect(r.texts().includes('3')).toBe(true);
    expect(r.calls.some(c => c.method === 'circle' && c.args[0] === 180 && c.args[1] === 330 && String(c.args[3]) === String(body))).toBe(true);
    advance(solid, 4);
    advance(flat, 4);
    expect(solid.status.value).toBe(flat.status.value);
    solid.dispose();
    flat.dispose();
  }
});
