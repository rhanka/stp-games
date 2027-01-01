import { afterEach, describe, expect, it, vi } from 'vitest';
import { QUALITIES } from '../../gl3d/quality';
import type { Scene } from '../../gl3d/scene';
import { BACKDROP_FRAGMENT, BACKDROP_VERTEX, DISC_FRAGMENT, DISC_VERTEX, LIT_VERTEX, litFragment, PLAIN_FRAGMENT, PLAIN_VERTEX } from '../../gl3d/shaders';
import { createStageCamera } from '../../gl3d/stage';
import { setup, VIEW } from '../../gl3d/testContext';
import { withoutNotes } from '../../shell/build/shaders';
import { RecordingRenderer3D } from '../../gl3d/testing';
import { BALLS } from './kit';
import { compile } from './physics';
import { createRound } from './rules';
import { plain } from './scenes/plain';
import { FLOORS, mirrored, SteelRenderer, steelSeed, WIRE } from './steel3d';
import { TABLES } from './tables';
import { PARTS } from './testing/parts';
import { steel } from './testing/steel';
import { createView3D } from './view3d';

/** The names that a piece of shader declares twice in one scope. Of `#if` and `#else`, only one is compiled: a name may stand in both. */
function twice(text: string): string[] {
  const wrong: string[] = [];
  let scopes = [new Set<string>()];
  const copy = () => scopes.map((names) => new Set(names));
  const choices: { before: Set<string>[]; other: Set<string>[] }[] = [];
  for (const [word, , name] of text.matchAll(/^#(?:if|else|endif)|[{}]|\b(float|int|bool|vec\d|mat\d) (\w+)(?= ?[=;,])/gm)) {
    if (word === '#if') choices.push({ before: copy(), other: [] });
    else if (word === '#else') {
      const choice = choices.at(-1)!;
      [choice.other, scopes] = [scopes, choice.before];
    } else if (word === '#endif') {
      // After both, the names of the one and of the other are taken.
      choices.pop()!.other.forEach((names, i) => names.forEach((one) => scopes[i].add(one)));
    } else if (word === '{') scopes.push(new Set());
    else if (word === '}') scopes.pop();
    else if (scopes.at(-1)!.has(name)) wrong.push(name);
    else scopes.at(-1)!.add(name);
  }
  return wrong;
}

describe('the ball of steel', () => {
  it('is added to the shader with the lights, as written and as built, at every level', () => {
    for (const quality of Object.values(QUALITIES)) for (const text of [litFragment(quality), withoutNotes(litFragment(quality))]) {
      const more = mirrored(text);
      expect(more).toContain('vOwn.y > 32767.0');
      // What it reads is there, with the same names, before the place where it is put.
      const before = text.slice(0, text.search(/vec3 mirror ?=/));
      const inner = before.slice(before.lastIndexOf('gls>0.0') < 0 ? before.lastIndexOf('gls > 0.0') : before.lastIndexOf('gls>0.0'));
      for (const name of ['f0', 'r', 'room']) expect(inner).toMatch(new RegExp(`vec3 ${name} ?=`));
      expect(before.slice(before.indexOf('void main()'))).toMatch(/vec3 key ?=/);
      for (const name of ['sky', 'bounce', 'keyColor']) expect(before).toMatch(new RegExp(`uniform vec3 ${name};`));
      expect(before).toMatch(/flat in vec3 vOwn;/);
      expect(before).toMatch(/\bin vec3 vWorld;/);
      if (quality.reads > 0) {
        expect(before).toMatch(/uniform sampler2D heights;/);
        expect(before).toMatch(/uniform vec4 heightBox;/);
        expect(before).toMatch(/uniform float heightRange;/);
        expect(before).toMatch(/float ins\(vec2 /);
      }
      expect(text.split(/vec3 mirror ?=/)).toHaveLength(2);
      // It comes after the window, and nothing adds to the room between it and the mirror.
      expect(more.slice(more.indexOf('vOwn.y > 32767.0'))).not.toMatch(/windowColor/);
      expect(text.slice(text.search(/vec3 mirror ?=/))).not.toMatch(/room ?[+*-]?= /);
      // The directives stand alone on their line.
      expect(more.split('\n').filter((line) => /#(if|endif)/.test(line) && !/^\s*#/.test(line))).toEqual([]);
    }
  });
  it('is a cheap one in the simplest drawing: by its normal alone, and no map is read', () => {
    for (const built of [(text: string) => text, withoutNotes]) {
      const [vertex, fragment] = [mirrored(built(PLAIN_VERTEX)), mirrored(built(PLAIN_FRAGMENT))];
      expect(vertex.split('flat out vec3 vBack;')).toHaveLength(2);
      expect(vertex).toContain('vBack = own.y > 32767.0');
      expect(fragment.split('flat in vec3 vBack;')).toHaveLength(2);
      expect(fragment.indexOf('vBack != vec3(0.0)')).toBeGreaterThan(fragment.search(/vec3 rgb ?=/));
      expect(fragment).not.toMatch(/texture|sampler/);
    }
  });
  it('leaves the other shaders as they are', () => {
    for (const text of [LIT_VERTEX, DISC_VERTEX, DISC_FRAGMENT, BACKDROP_VERTEX, BACKDROP_FRAGMENT]) expect(mirrored(text)).toBe(text);
  });
  it('has a floor for each table that is played', () => {
    for (const [id, { scene, table }] of Object.entries(PARTS)) {
      const floor = scene(compile(table, 'classic')).floorRGB ?? FLOORS[id];
      expect(floor, id).toHaveLength(3);
      expect(floor.every((channel) => Number.isInteger(channel) && channel >= 0 && channel <= 31), id).toBe(true);
      expect(floor[2], id).toBeGreaterThan(0);
    }
  });
  it('uses the scene floor in the ball material and CPU mirror', () => {
    const world = compile(TABLES['treasure-island'], 'classic');
    const { id } = world.table;
    const scene = plain(world);
    const floorRGB = [4, 9, 9] as const;
    const view = createView3D(createRound(world), () => ({ ...scene, floorRGB }));
    const renderer = new RecordingRenderer3D().record({ render3d: (r) => view.render(r, null) });
    expect(steelSeed(id, floorRGB)).toBe(37161);
    expect(renderer.shapes().filter(({ material, seed }) => material === 'steel' && seed > 32767 && seed % 32 !== 0).map(({ seed }) => seed))
      .toEqual([37161, 37161, 37161]);
    const atFoot = { eye: [0, 1, 0.1] as const };
    expect(steel(scene.mood, id, [0, 0, 1], { ...atFoot, floorRGB })).not.toEqual(steel(scene.mood, id, [0, 0, 1], atFoot));
  });
  it('widens the light of what is thinner than some pixels, on every metal, and reads what changes between pixels outside any condition', () => {
    for (const quality of Object.values(QUALITIES)) for (const text of [litFragment(quality), withoutNotes(litFragment(quality))]) {
      const main = mirrored(text).slice(mirrored(text).indexOf('void main()'));
      const spot = main.match(/float spot ?= ?facing[^;]*;/)![0];
      expect(spot.match(/\bsharp\b/g)).toHaveLength(2);
      expect(spot).not.toContain('vSurface.y');
      expect(main.lastIndexOf('dFdy(')).toBeLessThan(main.search(/float facing ?=/));
      expect(main.lastIndexOf('dFdx(')).toBeLessThan(main.search(/float facing ?=/));
    }
  });
  it('is well formed once it is in its place, and declares no name twice in a scope', () => {
    expect(twice('{\n#if A\nfloat a = 1.0;\n#else\nfloat a = 0.0;\n#endif\n}')).toEqual([]);
    expect(twice('{\n#if A\nfloat a = 1.0;\n#endif\nfloat a = 0.0;\n}')).toEqual(['a']);
    expect(twice('{\n#if A\nfloat a = 1.0;\n#else\nfloat b = 0.0;\n#endif\nfloat a = 0.0;\n{ float b = 0.0; } }')).toEqual(['a']);
    expect(twice('{ float a = 1.0; { float a = 0.0; } float a = 2.0; }')).toEqual(['a']);
    const pairs = [...Object.values(QUALITIES).map((quality) => [LIT_VERTEX, litFragment(quality)]), [PLAIN_VERTEX, PLAIN_FRAGMENT]];
    for (const pair of pairs) for (const built of [(text: string) => text, withoutNotes]) {
      const [vertex, fragment] = pair.map((text) => mirrored(built(text)).replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, ''));
      for (const text of [vertex, fragment]) {
        expect(text.startsWith('#version 300 es\n')).toBe(true);
        expect(text.match(/^#if/gm)?.length).toBe(text.match(/^#endif/gm)?.length);
        for (const [open, close] of ['()', '{}', '[]']) expect(text.split(open).length).toBe(text.split(close).length);
        expect(twice(text.slice(text.indexOf('void main()')))).toEqual([]);
      }
      const passed = (text: string, way: string) => [...text.matchAll(new RegExp(`(flat )?\\b${way} (float|vec\\d) (\\w+);`, 'g'))].map(([, flat, type, name]) => `${flat ?? ''}${type} ${name}`).filter((one) => !one.endsWith(' result')).sort();
      expect(passed(vertex, 'out')).toEqual(passed(fragment, 'in'));
    }
    // The spread divides by the sharpness of the material: never by zero.
    expect(mirrored(litFragment(QUALITIES.high))).toContain('1.0 / max(vSurface.y, 1.0)');
  });
  it('says the floor of each table in a seed that a number of the graphics card holds', () => {
    const seeds = Object.values(TABLES).map(({ id }) => steelSeed(id));
    for (const seed of seeds) {
      expect(seed).toBeGreaterThan(32767);
      expect(seed).toBeLessThan(65536);
      expect(Math.fround(seed)).toBe(seed);
    }
  });
  it('softens what is thin on the wire alone: no ball has the mark, and the mark lives in a model', () => {
    for (const { id } of Object.values(TABLES)) {
      expect(steelSeed(id) % 32, id).toBeGreaterThan(0);
      const wire = steelSeed(id) & WIRE;
      expect(wire).toBeGreaterThan(32767);
      expect(wire % 32).toBe(0);
    }
    const [lit, plain] = [mirrored(litFragment(QUALITIES.high)), mirrored(PLAIN_FRAGMENT)];
    expect(lit).toMatch(/if \(mod\(vOwn\.y, 32\.0\) < 0\.5\) \{\npixel -= .*\nfloat soft = .*length\(pixel\)/);
    expect(plain).toMatch(/if \(dot\(vBack, vBack\) > 2\.0\) \{\nfloat soft = /);
    expect(mirrored(PLAIN_VERTEX)).toContain('mod(own.y, 32.0) < 0.5 ? 2.0 : 1.0');
  });
});

describe('the renderer of the game', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('gives each light its place beside the balls, in the numbers that go to the graphics card', () => {
    const { renderer, calls } = setup(true, undefined, undefined, VIEW, SteelRenderer);
    const camera = createStageCamera(VIEW, { yaw: 0, pitch: 1, lens: 0.02, scale: 8, x: 50, y: 100 });
    let last: number | undefined;
    /** What the light says of its way to the eye, with a ball of steel at these places, or another thing. */
    const phase = (seed: number, ...balls: [x: number, z: number][]) => {
      calls.length = 0;
      renderer.frame(() => {}, (r3) => {
        r3.begin(camera, { whole: true });
        r3.halo(0, 0.36, 0, 1, [1, 1, 1, 1]);
        r3.material('steel', seed);
        r3.scale(0.36);
        for (const [x, z] of balls) r3.mesh(BALLS[2], x / 0.36, 1, z / 0.36, [1, 1, 1, 1]);
      });
      const { batches } = (renderer as unknown as { scene: { scene: Scene } }).scene.scene;
      const { data } = batches.find(({ shape }) => shape === 'shadow')!;
      // Sent again each time that it changes.
      expect(calls.some(({ name, args }) => name === 'bufferData' && args[1] === data)).toBe(data[21] !== last);
      return (last = data[21]);
    };
    const ball = steelSeed('odyssee');
    expect(phase(ball)).toBe(0);
    expect(phase(ball, [0, 0.1])).toBeCloseTo(0.5 - 0.1 * Math.cos(1), 2);
    expect(phase(ball, [3, 0.1])).toBe(0); // beside it
    expect(phase(ball, [0, 1.5])).toBe(0); // far before it: half a unit changes nothing
    expect(phase(ball, [3, 0.1], [0, 0.1])).toBeCloseTo(0.5 - 0.1 * Math.cos(1), 2);
    expect(phase(7, [0, 0.1])).toBe(0); // not a ball
  });
});
