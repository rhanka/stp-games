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
const width = __DRIVER_STUDY__ ? 412 : 480, height = __DRIVER_STUDY__ ? 900 : 640;
const canvas = document.createElement('canvas');
canvas.width = width;
canvas.height = height;
const gl = canvas.getContext('webgl2', { alpha: false, preserveDrawingBuffer: true, antialias: true });
gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
const renderer = new SceneRenderer(gl, { view: { width, height }, theme: testTheme, reducedMotion: false, level: 'high' });

// The lesson start puts the player at a chosen station and holds the grid
// still. Keep the game's normal eye, shadow box, field of view and road.
export function photo(s) {
  const ctx = createTestContext({ seed: 2, meta: game.meta });
  const circuit = { ...part.circuit, lessons: { photo: s / length } };
  const race = game.create({ ...ctx, options: { ...ctx.options, circuit: circuit.id, tours: '1' },
    prepared: 'photo', part: { ...part, circuit } });
  try {
    race.fit({ width, height, wide: false, over: { left: 0, right: 0 } });
    let eye;
    // Allow the asynchronous district cache to settle before the still.
    for (let i = 0; i < 40; i++) renderer.record(scene => {
      race.render3d(scene);
      eye = scene.camera.sight;
    }, testTheme, false);
    renderer.draw(width, height, 50, { left: 0, top: 0, scale: 1 });
    if (gl.getError()) throw Error('WebGL error at station ' + s);
    const { x, z, lookX, lookZ } = eye;
    const heading = (360 + Math.atan2(lookX, -lookZ) * 180 / Math.PI) % 360;
    return { s, x, z, heading, width, height, webp: canvas.toDataURL('image/webp', .9) };
  } finally { race.dispose?.() }
}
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
