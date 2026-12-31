import { expect, it } from 'vitest';
import { RecordingRenderer3D } from '../../gl3d/testing';
import { createCamera, readLevel } from '../../platform';
import { LEVELS } from './levels';
import { createToy } from './toy';
import { createScene3D } from './view3d';

it('refreshes the jerboa shadow for movement at most every other update and uses one kind of shadow', () => {
  const level = readLevel(LEVELS[0]);
  const area = { x: 0, y: 0, width: 360, height: 480 };
  for (const quality of ['high', 'medium', 'low', 'plain'] as const) {
    const state = createToy(level, 'normal');
    state.hero.ground = true;
    const camera = createCamera(state);
    const scene = createScene3D(level, state);
    const renderer = new RecordingRenderer3D({ ...area, level: quality });
    const draw = () => renderer.record({
      render3d: (r) => scene.draw(r, camera, { ...area, tile: 32 }, area.width / 2, area),
    });
    const shadows = () => draw().look!.shadows!;
    const cast = quality === 'high' || quality === 'medium';
    const start = shadows();
    expect(renderer.shapes('shadow').filter(({ size }) => Math.abs(size[0] - 0.9) < 0.001)).toHaveLength(cast ? 0 : 1);
    state.steps++;
    state.hero.x += 0.25;
    expect(shadows()).toBe(start);
    state.steps++;
    state.hero.x += 0.25;
    const moved = shadows();
    if (cast) expect(moved).toBeGreaterThan(start);
    else expect(moved).toBe(start);
    state.steps += 2;
    expect(shadows()).toBe(moved);
  }
});
