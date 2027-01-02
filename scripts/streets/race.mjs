// Full grid and chase camera for paired timing runs. Use the built-in kart
// shapes with no optional network downloads. Only the 3D frame is timed.
import game from '../../src/games/degringolade/index';
import { advance, createTestContext, testTheme } from '../../src/core/testing';
import { SceneRenderer } from '../../src/gl3d/renderer';
import { streets } from '../../src/games/degringolade/parts/streets/part';
import { assemble } from '../../src/games/degringolade/parts/streets/layout';
import { id, sections, sites } from 'review-data';

export const ready = sites.prepare?.();
const part = streets('paris-' + id, assemble(sections), 'B', sites);
export const length = part.circuit.path.length;
const width = 480, height = 640;
const canvas = document.createElement('canvas');
canvas.width = width;
canvas.height = height;
const gl = canvas.getContext('webgl2', { alpha: false, preserveDrawingBuffer: true, antialias: true });
gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
const renderer = new SceneRenderer(gl, { view: { width, height }, theme: testTheme, reducedMotion: false, level: 'high' });
export function run(frames) {
  const ctx = createTestContext({ seed: 2, meta: game.meta });
  const race = game.create({ ...ctx, options: { ...ctx.options, circuit: part.circuit.id, tours: '1' }, part });
  const times = [], pixel = new Uint8Array(4);
  try {
    for (let i = -12; i < frames && !race.outcome.value; i++) {
      if (i >= 0) advance(race, 100 / frames);
      const start = performance.now();
      renderer.record(scene => race.render3d(scene), testTheme, false);
      renderer.draw(width, height, 50, { left: 0, top: 0, scale: 1 });
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      if (i >= 0) times.push(performance.now() - start);
      if (gl.getError()) throw Error('WebGL error at frame ' + i);
    }
    if (!times.length) throw Error('No kart frame');
    return times;
  } finally { race.dispose?.() }
}
