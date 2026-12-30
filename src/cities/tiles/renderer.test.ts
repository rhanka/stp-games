import { expect, it } from 'vitest';
import { Mason } from '../mason';
import { testTheme } from '../../core/testing';
import { createPerspectiveCamera } from '../../gl3d/camera';
import { QUALITIES, type Meter } from '../../gl3d/quality';
import { SHADOW_FRAGMENT } from '../../gl3d/shaders';
import { fakeContext, VIEW } from '../../gl3d/testContext';
import { LOOKS } from './look';
import { Scene } from '../../gl3d/scene';
import { TileRenderer } from './renderer';

const stripComments = (source: string) => source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
const varyings = (source: string, direction: 'in' | 'out') =>
  [...source.matchAll(new RegExp(`^(flat )?${direction} (\\w+) (\\w+);`, 'gm'))]
    .map(([, flat, type, name]) => `${flat ?? ''}${type} ${name}`).sort();

const types = 'bool int uint float vec2 vec3 vec4 mat2 mat3 mat4'.split(' ');
const builtins = `abs clamp cos distance dot exp floor fract fwidth length max min mix mod normalize pow reflect sin
  smoothstep sqrt step texture textureLod gl_FragCoord break continue discard else false for if return true`.split(/\s+/);

/** Check name resolution for these sources, including references in conditional shader branches. */
function checkFragment(source: string) {
  const globals = [...source.matchAll(/^(?:flat )?(?:in|out|uniform|const) \w+ (\w+)\b/gm)].map(([, name]) => name);
  const macros = [...source.matchAll(/^#define (\w+)/gm)].map(([, name]) => name);
  const functions = [...source.matchAll(/^\w+ (\w+)\(([^)]*)\) \{([^\n]*\}|[\s\S]*?^\})/gm)];
  expect(functions.map(([, name]) => name)).toContain('main');
  const shared = [...types, ...builtins, ...globals, ...macros, ...functions.map(([, name]) => name)];
  for (const [, name, params, body] of functions) {
    const locals = [...`${params};${body}`.matchAll(new RegExp(`\\b(?:${types.join('|')})\\s+(\\w+)`, 'g'))]
      .map(([, local]) => local);
    const known = new Set([...shared, ...locals]);
    const words = body.replace(/^#.*$/gm, '').replace(/\b\d+(?:\.\d*)?(?:e[+-]?\d+)?u?/gi, '')
      .replace(/\.\w+/g, '').match(/\b[A-Za-z_]\w*\b/g) ?? [];
    expect([...new Set(words.filter((word) => !known.has(word)))], `${name}: undeclared GLSL names`).toEqual([]);
  }
}

// Exercise the city paint assembly with the shared shadow options as well.
class ShadowTileRenderer extends TileRenderer {
  override get quality() { return QUALITIES[this.level]; }
}

const variants = [
  ['high', 'tiles'], ['medium', 'tiles'], ['low', 'tiles'], ['plain', 'tiles'],
  ['high', 'shadow maps'], ['medium', 'shadow maps'],
] as const;

it.each(variants)('resolves every fragment function at %s quality with %s', (level, mode) => {
  const { gl, calls } = fakeContext();
  const init = { view: VIEW, theme: testTheme, reducedMotion: true };
  const meter: Meter = { level, begin: () => false, add: () => false, end: () => {} };
  const Renderer = mode === 'shadow maps' ? ShadowTileRenderer : TileRenderer;
  const renderer = new Renderer(gl as WebGL2RenderingContext, init, new Scene(init), meter);
  const sources = () => calls.filter(({ name }) => name === 'shaderSource').map(({ args }) => args[1] as string);
  const assembled = sources();
  expect(renderer.failure).toBeUndefined();
  expect(assembled).toContainEqual(expect.stringContaining(level === 'plain' ? 'in float vFog;' : 'vec3 zincPaint('));
  expect(assembled.includes(SHADOW_FRAGMENT)).toBe(mode === 'shadow maps');
  for (let i = 0; i < assembled.length; i += 2) {
    const [vertex, fragment] = assembled.slice(i, i + 2).map(stripComments);
    expect(varyings(vertex, 'out')).toEqual(varyings(fragment, 'in'));
    checkFragment(fragment);
    if (fragment.includes('vec3 zincPaint(')) {
      expect(fragment).toContain('precision highp int;');
      expect(fragment).toContain('(h - lo) / max(0.001, hi - lo)');
      expect(vertex).toMatch(/\bvBayPhase = own\.w;/);
      expect(fragment).toContain('length(eye.xyz - vWorld) - fog.x');
    }
  }

  const camera = createPerspectiveCamera(VIEW, { distance: 10, area: { x: 0, y: 0, ...VIEW } });
  for (const { mood } of Object.values(LOOKS)) {
    renderer.record((scene) => scene.begin(camera, { mood }), testTheme, true);
    renderer.draw(VIEW.width, VIEW.height, 0, { left: 0, top: 0, scale: 1 });
    expect(sources()).toEqual(assembled); // Day, night and 1900 only change uniforms.
  }
});

it('releases GPU buffers as soon as a streamed tile is forgotten', () => {
  const { gl, calls } = fakeContext();
  const init = { view: VIEW, theme: testTheme, reducedMotion: true };
  const scene = new Scene(init);
  const meter: Meter = { level: 'low', begin: () => false, add: () => false, end: () => {} };
  const renderer = new TileRenderer(gl as WebGL2RenderingContext, init, scene, meter);
  const camera = createPerspectiveCamera(VIEW, { distance: 10, area: { x: 0, y: 0, ...VIEW } });
  const masonry = new Mason();
  masonry.box([1, 1, 1], [0, 0, 0], [1, 1, 1]);
  const model = masonry.model();
  renderer.record(() => {
    scene.begin(camera);
    scene.stillModel('tile-1', model);
  }, testTheme, true);
  renderer.draw(VIEW.width, VIEW.height, 0, { left: 0, top: 0, scale: 1 });
  calls.length = 0;
  renderer.record(() => {
    scene.begin(camera);
    scene.forgetStill('tile-1');
  }, testTheme, true);
  expect(calls.map(({ name }) => name)).toContain('deleteBuffer');
  expect(scene.batches.some((batch) => batch.model === model)).toBe(false);
  renderer.dispose();
});

it('retires a still forgotten between frames before uploading the same model again', () => {
  const { gl, calls } = fakeContext();
  const init = { view: VIEW, theme: testTheme, reducedMotion: true };
  const scene = new Scene(init);
  const meter: Meter = { level: 'low', begin: () => false, add: () => false, end: () => {} };
  const renderer = new TileRenderer(gl as WebGL2RenderingContext, init, scene, meter);
  const camera = createPerspectiveCamera(VIEW, { distance: 10, area: { x: 0, y: 0, ...VIEW } });
  const masonry = new Mason();
  masonry.box([1, 1, 1], [0, 0, 0], [1, 1, 1]);
  const model = masonry.model();
  const record = (show: boolean) => renderer.record(() => {
    scene.begin(camera);
    if (show) scene.stillModel('grand-road-features', model);
  }, testTheme, true);
  const draw = () => renderer.draw(VIEW.width, VIEW.height, 0, { left: 0, top: 0, scale: 1 });
  const made = () => calls.filter(({ name }) => name === 'createBuffer').map(({ made }) => made);
  const deleted = () => calls.filter(({ name }) => name === 'deleteBuffer').map(({ args }) => args[0]);
  try {
    calls.length = 0;
    record(true);
    draw();
    const retired = made();
    expect(retired).toHaveLength(3);

    calls.length = 0;
    scene.forgetStill('grand-road-features');
    record(true);
    draw();
    const replacement = made();
    expect(deleted()).toEqual([retired[2], retired[0], retired[1]]);
    expect(calls.findLastIndex(({ name }) => name === 'deleteBuffer')).toBeLessThan(calls.findIndex(({ name }) => name === 'createBuffer'));
    expect(replacement).toHaveLength(3);
    expect(calls.some(({ name }) => name === 'drawElementsInstanced')).toBe(true);

    calls.length = 0;
    scene.forgetStill('grand-road-features');
    record(false);
    expect(deleted()).toEqual([replacement[2], replacement[0], replacement[1]]);
    expect(made()).toEqual([]);
  } finally {
    renderer.dispose();
  }
});
