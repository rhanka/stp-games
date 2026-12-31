import { afterEach, describe, expect, it, vi } from 'vitest';
import { testTheme } from '../core/testing';
import type { Renderer } from '../gl/types';
import { bake } from './bake';
import { createPerspectiveCamera } from './camera';
import { multiply, orthographic, orbit, perspective, transformPoint } from './matrix';
import { develop, EVENING, GOLDEN } from './moods';
import { QUALITY_KEY } from './quality';
import { eyeOf, headingOf, widen } from './renderer';
import { lathe } from './shapes';
import { setup, VIEW } from './testContext';
import type { MutableVec3, Renderer3D, SceneLook } from './types';

afterEach(() => vi.unstubAllGlobals());

const camera = createPerspectiveCamera(VIEW, { distance: 10, area: { x: 0, y: 0, width: 100, height: 150 } });
const flat = (r: Renderer) => r.rect(0, 0, 10, 10, testTheme.accent);
const draw = (look?: SceneLook) => (r3: Renderer3D) => {
  r3.begin(camera, look);
  r3.shadow(0, 0, 0, 1, 1);
  r3.box(0, 0, 0, 1, 1, 1, testTheme.accent);
  r3.box(2, 0, 0, 1, 1, 1, testTheme.accent);
  r3.sphere(0, 1, 0, 1, [1, 1, 1, 0.5]);
};
const solid = draw();
const LAMP = { at: [1, 2, 3], color: [1, 0.5, 0.2], reach: 0.5 } as const;
/** Part of the lit fragment shader only. */
const LIGHTS = 'uniform vec3 keyColor';

it('asks for a depth buffer only for a scene', () => {
  expect(setup(false).getContext).toHaveBeenCalledWith('webgl2', expect.objectContaining({ depth: false }));
  expect(setup(true).getContext).toHaveBeenCalledWith('webgl2', expect.objectContaining({ depth: true }));
});

it('draws what is behind the scene, the scene in its area, then the 2D shapes over the whole canvas', () => {
  const { calls, named, renderer } = setup(true);
  calls.length = 0;
  renderer.frame(flat, solid);
  expect(named('drawElementsInstanced', 'drawArrays').map(({ name, args }) => [name, args.at(-1)])).toEqual([
    // The opaque shapes seen by the light, then from above.
    ['drawElementsInstanced', 2], ['drawElementsInstanced', 2],
    ['drawArrays', 3], ['drawElementsInstanced', 2], ['drawElementsInstanced', 1], ['drawElementsInstanced', 1], ['drawArrays', 6],
  ]);
  // The two maps, then one clear of the canvas, before the scene: the 2D renderer must not erase it.
  expect(named('clear').map(({ args }) => args)).toEqual([[2], [1], [3]]);
  expect(named('viewport').map(({ args }) => args)).toEqual([
    [0, 0, 1024, 1024], [0, 0, 256, 256], [0, 0, 200, 400], [0, 100, 200, 300], [0, 0, 200, 400],
  ]);
  expect(named('bindFramebuffer').at(-1)!.args).toEqual(['FRAMEBUFFER', null]);
});

it('follows a new logical size', () => {
  const { calls, named, renderer } = setup(true);
  renderer.setView({ width: 200, height: 200 });
  renderer.resize(200, 200, 1);
  calls.length = 0;
  renderer.frame(flat, solid);
  expect(named('viewport').map(({ args }) => args).slice(-3)).toEqual([[0, 0, 200, 200], [0, 50, 100, 150], [0, 0, 200, 200]]);
});

it('keeps the pixels of its canvas when only a 2D view is shown', () => {
  const { renderer, canvas } = setup(true);
  renderer.resize(1000, 800, 2);
  renderer.frame(flat, solid);
  const size = [canvas.width, canvas.height];
  expect(size[0]).toBeLessThan(2000);
  renderer.frame(flat);
  expect([canvas.width, canvas.height]).toEqual(size);
  renderer.setImage('auto');
  renderer.frame(flat, solid);
  expect([canvas.width, canvas.height]).toEqual(size);
});

it('gives the 2D renderer its state back', () => {
  const { calls, renderer } = setup(true);
  /** Value of the last call with this name before the 2D shapes are drawn. */
  const stateAt2D = () => {
    const before = calls.slice(0, calls.findLastIndex(({ name }) => name === 'drawArrays'));
    const last = (name: string) => before.findLast((call) => call.name === name)?.args;
    const enabled = (capability: string) =>
      before.findLast(({ name, args }) => (name === 'enable' || name === 'disable') && args[0] === capability)?.name;
    return {
      program: last('useProgram'), vertexArray: last('bindVertexArray'), buffer: last('bindBuffer'), depthMask: last('depthMask'),
      blending: last('blendEquation'), unit: last('activeTexture'), frame: last('bindFramebuffer'),
      capabilities: ['BLEND', 'DEPTH_TEST', 'CULL_FACE', 'POLYGON_OFFSET_FILL', 'SCISSOR_TEST'].map(enabled),
    };
  };
  renderer.frame(flat);
  const alone = stateAt2D();
  renderer.frame(flat, solid);
  const after = stateAt2D();
  expect([after.program, after.vertexArray, after.buffer]).toEqual([alone.program, alone.vertexArray, alone.buffer]);
  expect(after.depthMask).toEqual([true]);
  expect(after.capabilities).toEqual(['enable', 'disable', 'disable', 'disable', 'disable']);
  expect([after.blending, after.unit, after.frame]).toEqual([['FUNC_ADD'], ['TEXTURE0'], ['FRAMEBUFFER', null]]);
});

it('compares depths in the shadow map only, and leaves the texture of the texts as it is', () => {
  const { calls } = setup(true);
  /** The parameters and the storage of each texture. A real card refuses every draw when they do not suit its sampler. */
  const textures = new Map<unknown, string[]>();
  const bound = new Map<unknown, unknown>();
  let unit: unknown = 'TEXTURE0';
  for (const { name, args } of calls) {
    if (name === 'activeTexture') [unit] = args;
    if (name === 'bindTexture') bound.set(unit, args[1]);
    if (!/^tex(Parameteri|Storage2D|Image2D)$/.test(name)) continue;
    const texture = bound.get(unit);
    textures.set(texture, [...(textures.get(texture) ?? []), ...args.map(String)]);
  }
  const compared = [...textures.values()].filter((said) => said.includes('TEXTURE_COMPARE_MODE'));
  expect(textures.size).toBe(4); // texts, grain, depths, heights
  expect(compared).toHaveLength(1);
  expect(compared[0]).toContain('DEPTH_COMPONENT24');
});

it('uploads only the instances of the frame', () => {
  const { calls, named, renderer } = setup(true);
  calls.length = 0;
  renderer.frame(flat, solid);
  expect(named('bufferData').map(({ args }) => args.at(-1))).toEqual([48, 24, 24]);
});

it('draws the maps again only when something opaque, the light or the frame of the maps has changed', () => {
  const { calls, named, renderer } = setup(true);
  const scene = (x: number, ghost: number, look?: SceneLook) => (r3: Renderer3D) => {
    r3.begin(camera, look);
    r3.box(0, 0, 0, 4, 1, 4, testTheme.surface);
    r3.box(x, 1, 0, 1, 1, 1, testTheme.accent);
    r3.sphere(ghost, 1, 0, 1, [1, 1, 1, 0.5]);
  };
  const maps = (draw: (r3: Renderer3D) => void) => {
    calls.length = 0;
    renderer.frame(flat, draw);
    return { drawn: named('generateMipmap').length, sent: named('bufferData').length };
  };
  expect(maps(scene(0, 0))).toEqual({ drawn: 1, sent: 2 });
  expect(maps(scene(0, 0))).toEqual({ drawn: 0, sent: 0 });
  expect(maps(scene(0, 1))).toEqual({ drawn: 0, sent: 1 }); // glass casts nothing
  expect(maps(scene(0.5, 1))).toEqual({ drawn: 1, sent: 1 });
  expect(maps(scene(0.5, 1, { light: [1, 1, 1] }))).toEqual({ drawn: 1, sent: 0 });
  expect(maps(scene(0.5, 1, { light: [1, 1, 1], stage: { min: [-1, 0, -1], max: [1, 2, 1] } }))).toEqual({ drawn: 1, sent: 0 });
});

it('clears the canvas even when the scene has no camera', () => {
  const { calls, named, renderer } = setup(true);
  calls.length = 0;
  renderer.frame(flat, () => {});
  expect(named('clear')).toHaveLength(1);
  expect(named('drawElementsInstanced')).toHaveLength(0);
});

it('builds its programs and buffers again after a lost context', () => {
  const { calls, canvas, named, renderer } = setup(true);
  renderer.frame(flat, solid);
  const created = () => named('createProgram', 'createBuffer', 'createVertexArray', 'createTexture', 'createFramebuffer').length;
  const first = created();
  calls.length = 0;
  canvas.dispatchEvent(new Event('webglcontextrestored'));
  expect(created()).toBe(first);
  renderer.frame(flat, solid);
  // Everything is sent and drawn again: the maps, then the scene.
  expect(named('drawElementsInstanced')).toHaveLength(2 + 3);
  expect(named('generateMipmap')).toHaveLength(2); // the grain and the heights
});

it('sets every uniform that its shaders declare, with the right type, whatever the look', () => {
  for (const look of [undefined, { mood: GOLDEN }, { light: [1, 1, 0], fog: { near: 5, far: 9 } }, { lamps: [LAMP, LAMP] }] satisfies (SceneLook | undefined)[]) {
    for (const broken of [undefined, LIGHTS]) {
      const { calls, named, renderer, sources } = setup(true, broken);
      calls.length = 0;
      renderer.frame(flat, draw(look));
      const drawn = new Set(named('useProgram').map(({ args }) => args[0]));
      expect(drawn.size).toBe(broken ? 3 : 6); // with the one of the 2D renderer
      for (const program of drawn) {
        const declared = [...sources.get(program)!.matchAll(/^uniform (\w+) (\w+)(?:\[\d+\])?;/gm)].map(([, type, name]) => `${type.replace(/^sampler.*/, 'sampler')} ${name}`);
        const set = calls.flatMap(({ name, args }) => {
          const at = args[0] as { program?: unknown; uniform?: string } | undefined;
          if (!name.startsWith('uniform') || !at || at.program !== program) return [];
          expect(args.slice(1).flat().every((value) => typeof value !== 'number' || Number.isFinite(value))).toBe(true);
          const type = {
            uniformMatrix3fv: 'mat3', uniformMatrix4fv: 'mat4', uniform1f: 'float', uniform1i: 'sampler', uniform2f: 'vec2', uniform3f: 'vec3', uniform3fv: 'vec3', uniform4f: 'vec4', uniform4fv: 'vec4',
          }[name];
          return [`${type} ${at.uniform}`];
        });
        expect(declared.filter((uniform) => uniform !== 'sampler atlas' && uniform !== 'mat3x4 joints' && !set.includes(uniform))).toEqual([]);
      }
    }
  }
});

describe('a scene with models', () => {
  const look = { shadows: 0, stage: { min: [-4, -1, -4] as const, max: [4, 3, 4] as const }, lamps: [{ at: [0, 0, 0] as [number, number, number], color: [1, 1, 1] as const, reach: 1 }] };
  const scenery = vi.fn((r3: Renderer3D) => {
    r3.box(0, 0, 0, 1, 1, 1, testTheme.accent);
    r3.sphere(0, 1, 0, 1, testTheme.accent);
  });
  const scene = (at = 0, state = 0) => (r3: Renderer3D) => {
    r3.begin(camera, look);
    r3.still('scenery', bake, scenery, state);
    r3.push();
    r3.translate(at, 0, 0);
    r3.still('cart', bake, (r) => r.box(0, 0, 0, 1, 1, 1, testTheme.accent));
    r3.pop();
    r3.sphere(at, 0, 0, 1, testTheme.accent);
    r3.shadow(at, 0, 0, 1, 1);
    r3.halo(at, 0, 0, 1, testTheme.accent);
  };
  const start = () => {
    scenery.mockClear();
    look.shadows = 0;
    const test = setup(true);
    /** The draw calls of a frame: how many triangles each. */
    const frame = (at?: number, state?: number) => {
      test.calls.length = 0;
      test.renderer.frame(flat, scene(at, state));
      return test.named('drawElementsInstanced').map(({ args }) => [args[2], args[1] as number / 3, args[4]]);
    };
    return { ...test, frame };
  };
  const MODELS = [['UNSIGNED_INT', 44 + 196, 1], ['UNSIGNED_INT', 44, 1]];
  const OTHERS = [['UNSIGNED_SHORT', 196, 1], ['UNSIGNED_SHORT', 2, 2]];

  it('draws each of them by one call, and their shadows alone, once', () => {
    const { frame } = start();
    expect(frame()).toEqual([...MODELS, ...MODELS, ...OTHERS.slice(0, 1), ...MODELS, ...OTHERS.slice(1)]);
    expect(frame(1)).toEqual([...OTHERS.slice(0, 1), ...MODELS, ...OTHERS.slice(1)]);
    look.shadows = 1;
    // The cart throws its shadow from another place; the shadows of the scenery are copied from their own maps.
    expect(frame(1)).toEqual([MODELS[1], MODELS[1], ...OTHERS.slice(0, 1), ...MODELS, ...OTHERS.slice(1)]);
    expect(frame(2)).toHaveLength(4);
    expect(scenery).toHaveBeenCalledOnce();
  });

  it('draws the shadows of the scenery again when it is another one, and keeps them for the next moves', () => {
    const { frame, named } = start();
    frame();
    expect(named('blitFramebuffer').map(({ args }) => [args[2], args[8]])).toEqual([[1024, 2], [256, 1]]);
    // Into the maps of the scenery, then into those that the scene reads.
    expect(named('clear').map(({ args }) => args)).toEqual([[2], [1], [3]]);
    expect(frame(0, 1).slice(0, 4)).toEqual([...MODELS, ...MODELS]);
    look.shadows = 1;
    expect(frame(3, 1).slice(0, 3)).toEqual([MODELS[1], MODELS[1], OTHERS[0]]);
    expect(named('blitFramebuffer')).toHaveLength(2);
    expect(named('createFramebuffer')).toEqual([]);
  });

  it('forgets the models and the meshes of another set, and none in ten rounds of the same one', () => {
    const { named, renderer, calls } = setup(true);
    const cone = lathe([[1, 0], [0, 1]], 5);
    const drawn = vi.fn((r: Renderer3D) => r.box(0, 0, 0, 1, 1, 1, testTheme.accent));
    const looks = Object.fromEntries(['island', 'moon'].map((set) => [set, { ...look, set }]));
    /** Each round brings new functions, as a game that begins again. */
    const round = (set: string, at: number) => renderer.frame(flat, (r3: Renderer3D) => {
      r3.begin(camera, looks[set]);
      r3.still('scenery', bake, (r) => drawn(r));
      r3.mesh(cone, at, 0, 0, testTheme.accent);
      r3.mesh(cone, at, 0, 0, [1, 1, 1, 0.5]);
    });
    const left = (kind: string) => named(`create${kind}`).length - named(`delete${kind}`).length;
    round('island', 0);
    const [buffers, arrays] = [left('Buffer'), left('VertexArray')];
    for (let i = 1; i < 10; i++) round('island', i);
    expect([left('Buffer'), left('VertexArray')]).toEqual([buffers, arrays]);
    expect(drawn).toHaveBeenCalledOnce();
    round('moon', 0);
    expect(drawn).toHaveBeenCalledTimes(2);
    expect([left('Buffer'), left('VertexArray')]).toEqual([buffers, arrays]);
    calls.length = 0;
    round('moon', 0);
    expect(named('drawElementsInstanced')).toEqual([]);
    renderer.dispose();
  });

  it('makes a model again for another state only, and frees the old one', () => {
    const { frame, named } = start();
    frame();
    expect(frame(0, 1)).toHaveLength(4 + 4);
    expect(scenery).toHaveBeenCalledTimes(2);
    expect(named('deleteBuffer')).toHaveLength(3);
    expect(named('deleteVertexArray')).toHaveLength(1);
    expect(frame(1, 1)).toHaveLength(4);
    expect(scenery).toHaveBeenCalledTimes(2);
  });

  it('keeps the discs where the real shadows are, and draws again when a lamp changes', () => {
    const { frame, named } = start();
    frame();
    expect(named('uniform1f').find(({ args }) => (args[0] as { uniform: string }).uniform === 'mapped')!.args[1]).toBe(0);
    expect(frame()).toEqual([]);
    look.lamps[0].at[1] = 2;
    expect(frame()).toHaveLength(4);
  });

  it('shows them again after a lost context, without drawing them again', () => {
    const { canvas, frame, named } = start();
    frame();
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(named('bufferData').filter(({ args }) => args[2] === 'STATIC_DRAW').length).toBeGreaterThanOrEqual(6);
    expect(frame(1)).toHaveLength(8);
    expect(scenery).toHaveBeenCalledOnce();
  });
});

it.each([
  ['the lights', LIGHTS],
  ['the backdrop', 'gl_VertexID'],
  ['the shadow map', 'max(shadowFrom.z'],
  ['a framebuffer', 'framebuffer'],
])('keeps the simple rendering when %s cannot work, and says so once', (_, broken) => {
  const { calls, canvas, named, onSimple, renderer } = setup(true, broken);
  const left = (kind: string) => named(`create${kind}`).length - named(`delete${kind}`).length;
  expect(['Program', 'Texture', 'Framebuffer'].map(left)).toEqual([3, 1, 0]); // the 2D renderer, the discs, the simple rendering
  expect(onSimple).toHaveBeenCalledOnce();
  expect(onSimple.mock.calls[0][0]).toBeInstanceOf(Error);
  calls.length = 0;
  renderer.frame(flat, solid);
  expect(named('drawElementsInstanced', 'drawArrays').map(({ args }) => args.at(-1))).toEqual([2, 1, 1, 6]);
  canvas.dispatchEvent(new Event('webglcontextrestored'));
  expect(onSimple).toHaveBeenCalledOnce();
  expect(setup(true).onSimple).not.toHaveBeenCalled();
});

it.each([
  ['the depths', (args: unknown[]) => args[2] === 'DEPTH_COMPONENT24', 1],
  ['the heights', (args: unknown[]) => args[2] === 'R8', 2],
  ['the grain, after both maps', (args: unknown[]) => args[2] === 'RGB8', 3],
])('leaves no object behind when the memory ends at %s, and draws without the maps', (_, when, textures) => {
  const { calls, named, onSimple, renderer } = setup(true, undefined, { call: 'texStorage2D', when });
  expect(onSimple).toHaveBeenCalledOnce();
  expect(named('createTexture')).toHaveLength(textures + 1); // with the one of the texts
  const left = (kind: string) => named(`create${kind}`).length - named(`delete${kind}`).filter(({ args }) => args[0]).length;
  expect(['Program', 'Texture', 'Framebuffer'].map(left)).toEqual([3, 1, 0]);
  expect(named('activeTexture').at(-1)!.args).toEqual(['TEXTURE0']); // where the 2D renderer binds its texts

  calls.length = 0;
  renderer.frame(flat, solid);
  expect(named('bindFramebuffer')).toEqual([]);
  expect(named('drawElementsInstanced', 'drawArrays').map(({ args }) => args.at(-1))).toEqual([2, 1, 1, 6]);
  renderer.dispose();
  expect(['Program', 'Buffer', 'VertexArray'].map((kind) => named(`delete${kind}`).length > 0)).toEqual([true, true, true]);
});

it('finds the eye in the matrices of a camera', () => {
  const view = new Float32Array(16);
  const projection = new Float32Array(16);
  const out = new Float64Array(4);
  orbit(view, 1, 2, 3, 0.7, 0.5, 10);
  const back = [Math.sin(0.7) * Math.cos(0.5), Math.sin(0.5), Math.cos(0.7) * Math.cos(0.5)];
  perspective(projection, 0.7, 0.6, 1, 50);
  const eye = eyeOf(out, { projection, view });
  [1, 2, 3].forEach((target, i) => expect(eye[i]).toBeCloseTo(target + back[i] * 10, 2));
  expect(eye[3]).toBe(1);
  orthographic(projection, 8, 12, 0, 100);
  eyeOf(out, { projection, view });
  back.forEach((value, i) => expect(eye[i]).toBeCloseTo(value, 4));
  expect(eye[3]).toBe(0);
});

const DRAWS = ['clear', 'drawArrays', 'drawElementsInstanced', 'bufferData', 'bufferSubData'];

it('does not draw a frame that is equal to the last one', () => {
  const { calls, canvas, named, renderer } = setup(true);
  const rig = createPerspectiveCamera(VIEW, { distance: 10 });
  const looks: SceneLook[] = [{}, { mood: GOLDEN }];
  const state = { look: 0, box: 0, text: 0 };
  const works = (change: () => void) => {
    change();
    calls.length = 0;
    expect(renderer.frame(
      (r) => r.rect(state.text, 0, 10, 10, testTheme.accent),
      (r3) => {
        r3.begin(rig, looks[state.look]);
        r3.box(state.box, 0, 0, 1, 1, 1, testTheme.accent);
      },
    )).toBe(true);
    return named(...DRAWS).length > 0;
  };
  const same = () => {};
  expect(works(same)).toBe(true);
  expect(works(same)).toBe(false);
  for (const change of [
    () => state.box++,
    () => state.text++,
    () => state.look++,
    () => rig.moveTo(0, 0.5, 0),
    () => (renderer.theme = { ...testTheme }),
    () => renderer.resize(120, 240, 2),
    () => renderer.setView({ width: 100, height: 200 }),
    () => canvas.dispatchEvent(new Event('webglcontextrestored')),
  ]) {
    expect(works(change), String(change)).toBe(true);
    expect(works(same), String(change)).toBe(false);
  }
});

it('follows a background and a fog written again in the same look, down to the backdrop', () => {
  const { calls, named, renderer } = setup(true);
  const background: [number, number, number, number] = [0.2, 0.4, 0.6, 1];
  const fog = { near: 5, far: 9 };
  const look: SceneLook = { background, fog };
  const middle = () => {
    calls.length = 0;
    renderer.frame(flat, (r3) => {
      r3.begin(camera, look);
      r3.box(0, 0, 0, 1, 1, 1, testTheme.accent);
    });
    return named('uniform3f').findLast(({ args }) => (args[0] as { uniform?: string }).uniform === 'backMiddle')?.args.slice(1) as number[] | undefined;
  };
  const day = middle()!;
  expect(middle()).toBeUndefined(); // the same frame is not drawn again
  background[0] = 0.8;
  const dusk = middle()!;
  expect(dusk[0]).toBeGreaterThan(day[0] + 0.5);
  expect(dusk.slice(1)).toEqual(day.slice(1));
  fog.far = 7;
  expect(middle()).toEqual(dusk);
  expect(middle()).toBeUndefined();
});

it('always draws without a scene, and draws every shape when they do not fit in one batch', () => {
  const { calls, named, renderer } = setup(true);
  const many = (r: Renderer) => {
    for (let i = 0; i < 3000; i++) flat(r);
  };
  for (let i = 0; i < 2; i++) {
    calls.length = 0;
    renderer.frame(many, solid);
    expect(named('drawArrays').slice(-2).map(({ args }) => args[2])).toEqual([12288, 18000 - 12288]);
    expect(named('drawArrays')[0].args[2]).toBe(3); // the backdrop, before them
    calls.length = 0;
    renderer.frame(flat);
    expect(named('drawArrays')).toHaveLength(1);
  }
});

it('goes down one quality when the frames are slow: fewer pixels, then no maps and the discs', () => {
  let now = 0;
  vi.stubGlobal('performance', { now: () => now });
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) });
  const { calls, canvas, named, onSimple, renderer, sources } = setup(true);
  let x = 0;
  const play = (frames: number) => {
    for (let i = 0; i < frames; i++) {
      now += 30;
      x += 0.01;
      renderer.frame(flat, (r3) => {
        r3.begin(camera);
        r3.box(x, 0, 0, 1, 1, 1, testTheme.accent);
      });
    }
  };
  const programs = () => named('createProgram').length - named('deleteProgram').length;
  const first = programs();
  play(1);
  expect(canvas.width).toBe(200);
  play(40);
  expect(canvas.width).toBe(150);
  expect(JSON.parse(kept.get(QUALITY_KEY)!)).toMatchObject({ level: 'medium' });
  expect(programs()).toBe(first);
  play(41);
  expect(canvas.width).toBe(125);
  calls.length = 0;
  play(1);
  expect(named('bindFramebuffer')).toEqual([]);
  const lit = [...sources.values()].findLast((source) => source.includes('keyColor'))!;
  expect(lit).toContain('#define TAPS 0');
  const mapped = named('uniform1f').filter(({ args }) => (args[0] as { uniform?: string } | undefined)?.uniform === 'mapped');
  expect(mapped.map(({ args }) => args[1])).toEqual([0]);
  play(100);
  expect(canvas.width).toBe(125);
  expect(onSimple).not.toHaveBeenCalled();
});

it('gets its quality back at the start of the next round of the same view, never before', () => {
  let now = 0;
  vi.stubGlobal('performance', { now: () => now });
  const { canvas, named, renderer, sources } = setup(true);
  const play = (frames: number, each: number) => {
    for (let i = 0; i < frames; i++) {
      now += each;
      renderer.frame(flat, (r3) => {
        r3.begin(camera);
        r3.box(now, 0, 0, 1, 1, 1, testTheme.accent);
      });
    }
  };
  const programs = () => named('createProgram').length - named('deleteProgram').length;
  const first = programs();
  renderer.newRound();
  play(100, 30);
  expect([renderer.level, canvas.width]).toEqual(['low', 125]);
  play(400, 16);
  expect(renderer.level).toBe('low');
  now += 20_000; // the end panel
  renderer.newRound();
  expect([renderer.level, canvas.width]).toEqual(['high', 200]);
  expect([...sources.values()].findLast((source) => source.includes('keyColor'))).toContain('#define TAPS 8');
  expect(programs()).toBe(first);
  play(400, 16);
  expect(renderer.level).toBe('high');
});

it('leaves the lights and the materials on a device far too slow, without a word: the third frame has the plain colours', () => {
  let now = 0;
  vi.stubGlobal('performance', { now: () => now });
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
  const { calls, canvas, named, onSimple, renderer, sources } = setup(true);
  const play = () => {
    calls.length = 0;
    now += 1500;
    renderer.frame(flat, (r3) => {
      r3.begin(camera);
      r3.box(now, 0, 0, 1, 1, 1, testTheme.accent);
    });
    expect(named('drawElementsInstanced').length, 'something is drawn at each frame').toBeGreaterThan(0);
  };
  play();
  play();
  expect(canvas.width).toBe(200);
  play();
  expect(canvas.width).toBe(125);
  expect(named('bindFramebuffer')).toEqual([]);
  expect(named('shaderSource').some(({ args }) => String(args[1]).includes('keyColor'))).toBe(false);
  expect([...sources.values()].at(-1)).toContain('uniform float ambient');
  play();
  expect(named('createProgram')).toEqual([]);
  expect(canvas.width).toBe(125);
  expect(onSimple).not.toHaveBeenCalled();
});

describe('the sky of a device too slow for the lights', () => {
  const night: SceneLook = { mood: { ...EVENING, backdrop: { top: [0.01, 0.015, 0.024], middle: [0.034, 0.049, 0.062], bottom: [0.016, 0.032, 0.038], horizon: 0.5 } } };
  /** What the canvas is cleared with, on a device that has refused the lights, then on one that has them. */
  const cleared = (look: SceneLook | undefined, lights: boolean) => {
    const { named, renderer } = lights ? setup(true) : setup(true, LIGHTS);
    renderer.frame(flat, draw(look));
    const last = (name: string) => named('uniform3f').findLast(({ args }) => (args[0] as { uniform?: string }).uniform === name)?.args.slice(1);
    return { color: named('clearColor').at(-1)!.args as number[], behind: last('behind'), fog: last('fogColor') };
  };

  it('is that of the backdrop of the scene, never the paper of the page', () => {
    const { color, behind } = cleared(night, false);
    const real = develop(night.mood!, night.mood!.backdrop!.middle);
    for (let i = 0; i < 3; i++) expect(Math.abs(color[i] - real[i])).toBeLessThan(0.06);
    expect(Math.max(...color.slice(0, 3))).toBeLessThan(0.3);
    expect(color).not.toEqual([...testTheme.background]);
    // The sides of the scene melt into the same colour, and so does its mist.
    expect(behind).toEqual(color.slice(0, 3));
    expect(cleared({ ...night, fog: { near: 5, far: 20 } }, false).fog).toEqual(color.slice(0, 3));
  });

  it('is the background of a game that says one, and that of the page for a scene that says nothing', () => {
    expect(cleared({ ...night, background: [0.2, 0.4, 0.6, 1] }, false).color).toEqual([0.2, 0.4, 0.6, 1]);
    expect(cleared(undefined, false).color).toEqual([...testTheme.background.slice(0, 3), 1]);
  });

  it('changes nothing where the lights are', () => {
    expect(cleared(night, true).color).toEqual([...testTheme.background.slice(0, 3), 1]);
  });
});

it('frees everything at the end of the round', () => {
  for (const broken of [undefined, LIGHTS]) {
    const { named, renderer } = setup(true, broken);
    renderer.frame(flat, solid);
    renderer.dispose();
    for (const kind of ['Program', 'Buffer', 'VertexArray', 'Texture', 'Framebuffer']) {
      const created = named(`create${kind}`).length;
      expect(named(`delete${kind}`).filter(({ args }) => args[0]).length, kind).toBe(created);
    }
  }
});

it('keeps the picture of the box when the scene goes on around it', () => {
  const projection = new Float32Array(16);
  const view = new Float32Array(16);
  const wide = new Float32Array(16);
  const both = new Float64Array(16);
  const at: MutableVec3 = [0, 0, 0];
  const box = [30, 100, 230, 400];
  const larger = [0, 64, 266, 436];
  orbit(view, 0, 0, 0, 0.6, 0.8, 9);
  const pixel = (matrix: Float32Array, [left, bottom, right, top]: number[], point: readonly [number, number, number]) => {
    multiply(both, matrix, view);
    transformPoint(at, both, ...point);
    return [left + ((at[0] + 1) / 2) * (right - left), bottom + ((at[1] + 1) / 2) * (top - bottom), at[2]];
  };
  for (const project of [() => perspective(projection, 0.7, 2 / 3, 1, 50), () => orthographic(projection, 8, 12, 0, 40)]) {
    project();
    widen(wide, projection, larger, box);
    for (const point of [[0, 0, 0], [2, 1, -3], [-4, 0, 2]] as const) {
      const expected = pixel(projection, box, point);
      pixel(wide, larger, point).forEach((value, i) => expect(value).toBeCloseTo(expected[i], 2));
    }
  }
});

it('draws the scene and what is behind it around the box of the game, and stops it above the buttons', () => {
  const { calls, named, renderer } = setup(true);
  // A canvas of 200 x 400 CSS px, two pixels each; the box of 100 x 200 units is one CSS px per unit, 50 px from the left, 80 from the top.
  renderer.resize(200, 400, 2, { x: 50, y: 80, width: 100 });
  calls.length = 0;
  renderer.frame((r) => {
    r.rect(0, 150, 100, 50, testTheme.surface); // the ground of the buttons
    r.rect(0, 20, 100, 30, testTheme.accent); // a band in the middle of the box
  }, solid);
  // The area is 100 x 150: the passage is 12 % of 200 pixels. The bottom of the area is inside the box, 80 + 150 CSS px from the top.
  expect(named('viewport').map(({ args }) => args).slice(2)).toEqual([
    [0, 0, 400, 800], [100 - 24, 800 - 460, 200 + 48, 300 + 24], [0, 0, 400, 800],
  ]);
  const uniform = (name: string) => named('uniform4f').findLast(({ args }) => (args[0] as { uniform?: string }).uniform === name)!.args.slice(1);
  expect(uniform('box')).toEqual([100, 340, 300, 640]);
  expect(uniform('view')).toEqual([-50, -80, 200, 400]);
  const shapes = named('bufferSubData')[0].args[2] as Float32Array;
  const xs = (rect: number, axis: number) => Array.from({ length: 6 }, (_, i) => shapes[(rect * 6 + i) * 13 + axis]);
  const range = (values: number[]) => [Math.min(...values), Math.max(...values)].map(Math.round);
  expect(range(xs(0, 0))).toEqual([-50, 151]);
  expect(range(xs(0, 1))).toEqual([150, 321]);
  expect(range(xs(1, 0))).toEqual([-0, 101]);
});

it('tells the game what the controls leave', () => {
  const { renderer } = setup(true);
  const seen: unknown[] = [];
  const look = (r3: Renderer3D) => {
    r3.begin(camera);
    seen.push(r3.free);
  };
  renderer.frame(flat, look);
  renderer.setFree({ x: -10, y: 0, width: 120, height: 200 });
  renderer.frame(flat, look);
  expect(seen).toEqual([{ x: 0, y: 0, width: 100, height: 200 }, { x: -10, y: 0, width: 120, height: 200 }]);
});

it('keeps the lights around the eye of a look that asks for it, and with the scene otherwise', () => {
  const { calls, named, renderer } = setup(true);
  const seen = (yaw: number, follows: boolean) => {
    const eye = createPerspectiveCamera(VIEW, { distance: 10, yaw, area: { x: 0, y: 0, width: 100, height: 150 } });
    calls.length = 0;
    renderer.frame(flat, (r3) => {
      r3.begin(eye, { mood: EVENING, follows });
      r3.box(0, 0, 0, 1, 1, 1, testTheme.accent);
    });
    const [x, y, z] = named('uniform3f').find(({ args }) => (args[0] as { uniform?: string }).uniform === 'keyDir')!.args.slice(1) as number[];
    const { view } = eye.views[0];
    const heading = headingOf(eye.views[0]);
    // From the eye: across, up and towards it.
    return { heading, light: [x * view[0] + z * view[8], y, x * Math.sin(heading) + z * Math.cos(heading)] };
  };
  const [front, side] = [seen(0, true), seen(Math.PI / 2, true)];
  expect(Math.abs(side.heading - front.heading)).toBeCloseTo(Math.PI / 2, 5);
  side.light.forEach((value, i) => expect(value).toBeCloseTo(front.light[i], 5));
  expect(seen(Math.PI / 2, false).light[0]).not.toBeCloseTo(front.light[0], 1);
});

it('sends the triangles of a mesh once, whatever the number of its copies', () => {
  const cone = lathe([[0, 0], [1, 0], [0, 2]], 12);
  const { calls, named, renderer } = setup(true);
  const cones = (count: number) => renderer.frame(flat, (r3) => {
    r3.begin(camera);
    for (let i = 0; i < count; i++) r3.mesh(cone, i, 0, 0, testTheme.accent);
  });
  cones(1);
  expect(named('bufferData').filter(({ args }) => args[1] === cone.vertices)).toHaveLength(1);
  calls.length = 0;
  cones(5);
  expect(named('bufferData').filter(({ args }) => args[1] === cone.vertices)).toHaveLength(0);
  const copies = named('drawElementsInstanced').filter(({ args }) => args[1] === cone.indices.length);
  expect(copies.length).toBeGreaterThan(0);
  for (const { args } of copies) expect(args[4]).toBe(5);
});

it('goes on to the sides of the canvas with a whole scene', () => {
  const { calls, named, renderer } = setup(true);
  renderer.resize(200, 400, 2, { x: 50, y: 80, width: 100 });
  calls.length = 0;
  renderer.frame(flat, draw({ whole: true }));
  const areas = named('viewport').map(({ args }) => args);
  // The area of the camera stops 50 units over the bottom of the box: the scene stays above it.
  expect(areas).toContainEqual([0, 800 - 460, 400, 460]);
});

it('stays at its quality when a phone holds the frames but has little to do', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  try {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
    const { canvas, named, renderer } = setup(true);
    for (let i = 0; i < 200; i++) {
      renderer.frame(flat, (r3) => {
        r3.begin(camera);
        r3.box(i / 100, 0, 0, 1, 1, 1, testTheme.accent);
      });
      vi.advanceTimersByTime(33);
    }
    expect(canvas.width).toBe(200);
    expect(named('fenceSync').length).toBeGreaterThan(150);
    renderer.dispose();
    expect(named('deleteSync')).toHaveLength(named('fenceSync').length);
  } finally {
    vi.useRealTimers();
  }
});

it('is not ready for one more frame while the card has three to finish, and never waits for a flat view', () => {
  const { calls, renderer } = setup(true);
  /** Frames that the card has finished, of all those sent. */
  let done = 0;
  const { gl } = renderer as unknown as { gl: WebGL2RenderingContext };
  const ends: unknown[] = [];
  const slow = new Proxy(gl, {
    get: (target, name) => (name === 'fenceSync' ? () => { ends.push({}); return ends.at(-1); }
      : name === 'clientWaitSync' ? (end: unknown) => (ends.indexOf(end) < done ? 'CONDITION_SATISFIED' : 'TIMEOUT_EXPIRED') : Reflect.get(target, name)),
  });
  Object.assign(renderer, { gl: slow });
  let x = 0;
  const next = () => renderer.frame(flat, (r3) => {
    r3.begin(camera);
    r3.box(x++, 0, 0, 1, 1, 1, testTheme.accent);
  });
  for (const ready of [true, true, false]) {
    next();
    expect(renderer.ready()).toBe(ready);
  }
  done = 1;
  expect(renderer.ready()).toBe(true);
  // A frame that must be drawn, whatever waits: a new size, the end of the round.
  for (let i = 0; i < 5; i++) next();
  expect(renderer.ready()).toBe(false);
  done = ends.length;
  expect(renderer.ready()).toBe(true);
  done = 0;
  const sent = ends.length;
  for (let i = 0; i < 5; i++) renderer.frame(flat);
  expect(ends).toHaveLength(sent);
  expect(renderer.ready()).toBe(true);
  calls.length = 0;
  renderer.dispose();
});

it('redraws a stationary scene when just the joints move', () => {
  const { renderer, named } = setup(true);
  const joints = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
  const model = (batches: Parameters<typeof bake>[0]) => ({ ...bake(batches), joints });
  const posed = (r: Renderer3D) => {
    r.begin(camera);
    r.still('jointed', model, into => into.box(0, 0, 0, 1, 1, 1, testTheme.accent));
  };
  renderer.frame(flat, posed);
  const drawn = () => named('uniformMatrix3x4fv').length;
  const first = drawn();
  expect(first).toBeGreaterThan(0);
  renderer.frame(flat, posed);
  expect(drawn()).toBe(first);
  joints[3] = 0.1;
  renderer.frame(flat, posed);
  expect(drawn()).toBeGreaterThan(first);
});
