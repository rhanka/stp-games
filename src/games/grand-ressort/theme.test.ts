import { expect, it } from 'vitest';
import { contrast } from '../../gl/color';
import type { Color } from '../../gl/types';
import type { Material } from '../../gl3d/materials';
import { shade } from '../../gl3d/moods';
import type { Vec3 } from '../../gl3d/types';
import { INK, NIGHT } from './theme';

const seen = (color: Color, normal: Vec3 = [0, 0, 1], material: Material = 'enamel', glow = 0): Color => {
  const lit = shade(NIGHT.mood, normal, color, { view: [0, 0.07, 1], material });
  return [0, 1, 2].map((i) => Math.min(1, lit[i] + color[i] * glow)).concat(1) as unknown as Color;
};

it('shows floors, dangers and the toy at 3:1 on what is behind them, in light and in the flat view', () => {
  const behind = (['far', 'farther', 'wheel', 'dial'] as const).map((name) => seen(INK[name], [0, 0, 1], 'matte'));
  const front: Record<string, Color> = {
    copper: seen(INK.copper), sand: seen(INK.sand), scarf: seen(INK.scarf, [0, 0, 1], 'cloth'), danger: seen(INK.danger, [0, 0, 1], 'enamel', 0.22), edge: seen(INK.edge, [0, 0, 1], 'polish', 0.12), ledge: seen(INK.ledge, [0, 0, 1], 'polish', 0.15),
    carrier: seen(INK.stripe, [0, 1, 0]), beetle: seen(INK.beetle), spring: seen(INK.spring, [0, 0, 1], 'enamel', 0.3), piece: seen(INK.piece, [0, 0, 1], 'satin'),
  };
  const worst = Object.entries(front).map(([name, color]) => [name, Math.min(...behind.map((back) => contrast(color, back)))] as const);
  console.log(worst.map(([name, value]) => `${name} ${value.toFixed(1)}`).join(', '));
  for (const [name, value] of worst) expect(value, name).toBeGreaterThanOrEqual(3);
  // In the music box: on its velvet, before the dress of the dancer, before the cylinder and the wall.
  for (const [name, material] of [['velvet', 'felt'], ['silk', 'cloth'], ['plume', 'ceramic'], ['bronze', 'satin'], ['plum', 'felt'], ['petrol', 'varnish'], ['lacquer', 'varnish']] as const) for (const toy of ['copper', 'sand'] as const) {
    const value = contrast(front[toy], seen(INK[name], [0, 0, 1], material));
    expect(value, `${toy} on ${name}`).toBeGreaterThanOrEqual(3);
  }
  // The toy on the bench itself, by the dark line around it.
  expect(contrast(seen(INK.eye, [0, 0, 1], 'matte'), seen(INK.edge, [0, 1, 0], 'polish', 0.12))).toBeGreaterThanOrEqual(3);
  expect(contrast(seen(INK.eye, [0, 0, 1], 'matte'), seen(INK.sand))).toBeGreaterThanOrEqual(3);
  for (const name of ['copper', 'sand', 'scarf', 'danger', 'edge', 'ledge', 'steel', 'beetle', 'spring', 'piece', 'belt', 'lamp'] as const) for (const back of ['air', 'far'] as const) expect(contrast(INK[name], INK[back]), `${name} on ${back}`).toBeGreaterThanOrEqual(3);
});
