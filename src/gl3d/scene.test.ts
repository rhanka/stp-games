import { describe, expect, it } from 'vitest';
import { testTheme } from '../core/testing';
import type { Color } from '../gl/types';
import { bake, half } from './bake';
import { createIsometricCamera } from './camera';
import { VERTEX_FLOATS } from './geometry';
import { materialIndex } from './materials';
import { INSTANCE_FLOATS, MODEL_FLOATS, Scene, trianglesOf } from './scene';
import { lathe } from './shapes';
import { createRecordingRenderer3D, sceneStats } from './testing';
import type { Renderer3D } from './types';

const camera = createIsometricCamera({ width: 360, height: 480 }, { show: { width: 8, height: 1, depth: 8 } });
const RED: Color = [1, 0, 0, 1];
const GLASS: Color = [0, 0, 1, 0.5];

const record = (draw: (r3: Renderer3D) => void) => createRecordingRenderer3D().record({
  render3d(r3) {
    r3.begin(camera);
    draw(r3);
  },
});
const near = (actual: readonly number[], expected: readonly number[]) => expected.forEach((value, i) => expect(actual[i]).toBeCloseTo(value, 5));

describe('instances', () => {
  it('writes the placement, the size, the radius and the colour of a shape', () => {
    const r3 = record((r) => r.box(1, 2, 3, 4, 5, 6, [0.25, 0.5, 0.75, 1], 0.5));
    const batch = r3.batches.find(({ count }) => count > 0)!;
    expect(batch.shape).toBe('roundedBox');
    expect([...batch.data.subarray(0, INSTANCE_FLOATS)]).toEqual([1, 0, 0, 1, 0, 1, 0, 2, 0, 0, 1, 3, 4, 5, 6, 0.5, 0.25, 0.5, 0.75, 1, 0, 0, 0, 0]);
  });

  it('gives round shapes their diameter, and limits a corner radius to half of the shortest side', () => {
    const r3 = record((r) => {
      r.sphere(0, 0, 0, 2, RED);
      r.cylinder(0, 0, 0, 1, 3, RED);
      r.cone(0, 0, 0, 0.5, 4, RED);
      r.box(0, 0, 0, 4, 1, 2, RED, 9);
    });
    expect(r3.shapes('sphere')[0].size).toEqual([4, 4, 4]);
    expect(r3.shapes('cylinder')[0].size).toEqual([2, 3, 2]);
    expect(r3.shapes('cone')[0].size).toEqual([1, 4, 1]);
    expect(r3.shapes('roundedBox')[0].radius).toBe(0.5);
  });

  it('cuts the edges of a box by default, but not those of a thin detail or of the ground', () => {
    const cut = (width: number, height: number, depth: number, radius?: number) =>
      record((r) => r.box(0, 0, 0, width, height, depth, RED, radius)).shapes('box')[0]?.radius;
    expect(cut(1, 1, 1)).toBeCloseTo(0.03, 6);
    expect(cut(1, 0.2, 1)).toBeCloseTo(0.016, 6);
    expect(cut(1, 0.05, 1)).toBe(0);
    expect(cut(10, 0.5, 10)).toBe(0);
    expect(cut(1, 1, 1, 0)).toBe(0);
    expect(cut(1, 1, 1, 0.1)).toBeUndefined(); // rounded
  });

  it('keeps every edge sharp in a look that asks for it, until the next look', () => {
    const r3 = createRecordingRenderer3D();
    const drawn = (sharp?: boolean) => r3.record({
      render3d(r: Renderer3D) {
        r.begin(camera, { sharp });
        for (const radius of [undefined, 0, 0.1]) r.box(0, 0, 0, 1, 1, 1, RED, radius);
      },
    }).shapes().map(({ shape, radius }) => [shape, Number(radius.toFixed(3))]);
    expect(drawn(true)).toEqual([['box', 0], ['box', 0], ['box', 0]]);
    expect(drawn()).toEqual([['box', 0], ['box', 0.03], ['roundedBox', 0.1]]);
  });

  it('gives a material, a seed and a glow to the shapes of a group, and forgets them after it', () => {
    const r3 = createRecordingRenderer3D();
    const game = {
      render3d(r: Renderer3D) {
        r.begin(camera);
        r.push();
        r.material('wood', 7);
        r.sphere(0, 0, 0, 1, RED);
        r.push();
        r.glow(0.3);
        r.sphere(0, 0, 0, 1, RED);
        r.material('steel');
        r.sphere(0, 0, 0, 1, RED);
        r.pop();
        r.sphere(0, 0, 0, 1, RED);
        r.pop();
        r.sphere(0, 0, 0, 1, RED);
        r.glow(1); // left on: the next frame starts without it
      },
    };
    for (let frame = 0; frame < 2; frame++) {
      expect(r3.record(game).shapes().map(({ material, seed, glow }) => [material, seed, Math.round(glow * 10) / 10])).toEqual([
        ['wood', 7, 0], ['wood', 7, 0.3], ['steel', 0, 0.3], ['wood', 7, 0], ['satin', 0, 0],
      ]);
    }
  });

  it('skips an empty or invisible shape', () => {
    expect(record((r) => {
      r.box(0, 0, 0, 0, 1, 1, RED);
      r.sphere(0, 0, 0, 1, [1, 1, 1, 0]);
    }).stats()).toMatchObject({ drawCalls: 0, triangles: 0, instances: 0 });
  });

  it('keeps every instance when a buffer grows, and reuses it for the next frame', () => {
    const r3 = createRecordingRenderer3D();
    const game = {
      render3d(r: Renderer3D) {
        r.begin(camera);
        for (let i = 0; i < 300; i++) r.box(i, 0, 0, 1, 1, 1, RED);
      },
    };
    expect(r3.record(game).shapes('box').map(({ position }) => position[0])).toEqual(Array.from({ length: 300 }, (_, i) => i));
    const batch = r3.batches.find(({ count }) => count > 0)!;
    const { data } = batch;
    r3.record(game);
    expect(batch.data).toBe(data);
    expect(r3.stats()).toMatchObject({ drawCalls: 1, triangles: 300 * 44, instances: 300 });
  });
});

describe('groups', () => {
  it('applies the moves from the outside in', () => {
    const [shape] = record((r) => {
      r.push();
      r.translate(10, 0, 0);
      r.rotateY(Math.PI / 2);
      r.box(0, 0, -2, 1, 1, 1, RED); // forward becomes the left
      r.pop();
    }).shapes();
    near(shape.position, [8, 0, 0]);
  });

  it('turns counterclockwise around each axis', () => {
    const turned = (turn: (r: Renderer3D) => void, x: number, y: number, z: number) => record((r) => {
      r.push();
      turn(r);
      r.sphere(x, y, z, 1, RED);
      r.pop();
    }).shapes()[0].position;
    near(turned((r) => r.rotateX(Math.PI / 2), 0, 1, 0), [0, 0, 1]);
    near(turned((r) => r.rotateY(Math.PI / 2), 0, 0, 1), [1, 0, 0]);
    near(turned((r) => r.rotateZ(Math.PI / 2), 1, 0, 0), [0, 1, 0]);
  });

  it('nests, scales, and comes back to the parent', () => {
    const shapes = record((r) => {
      r.push();
      r.translate(0, 1, 0);
      r.scale(2);
      r.push();
      r.translate(1, 0, 0);
      r.scale(1, 3, 1);
      r.sphere(0, 1, 0, 1, RED);
      r.pop();
      r.sphere(0, 1, 0, 1, RED);
      r.pop();
      r.sphere(0, 0, 0, 1, RED);
    }).shapes();
    near(shapes[0].position, [2, 7, 0]);
    near(shapes[0].up, [0, 6, 0]);
    near(shapes[1].position, [0, 3, 0]);
    near(shapes[2].position, [0, 0, 0]);
  });

  it('refuses unbalanced or too deep groups', () => {
    expect(() => record((r) => r.push())).toThrow('left a group open');
    expect(() => record((r) => r.pop())).toThrow('no open group');
    expect(() => record((r) => {
      for (let i = 0; i < 17; i++) r.push();
    })).toThrow('too many groups');
  });
});

it('draws opaque shapes, then shadows, then translucent shapes', () => {
  const r3 = record((r) => {
    r.sphere(0, 0, 0, 1, GLASS);
    r.shadow(0, 0, 0, 2, 1);
    r.sphere(0, 0, 0, 1, RED);
    r.box(0, 0, 0, 1, 1, 1, RED);
  });
  const used = r3.batches.filter(({ count }) => count > 0).map(({ shape, translucent }) => [shape, translucent]);
  expect(used).toEqual([['bevelBox', false], ['sphere', false], ['shadow', true], ['sphere', true]]);
  expect(r3.stats().drawCalls).toBe(4);
});

it('takes the colour of the shadows from the look, or from the theme', () => {
  const shadowOf = (theme = testTheme, shadow?: Color) => createRecordingRenderer3D({ theme }).record({
    render3d(r) {
      r.begin(camera, { shadow });
      r.shadow(0, 0, 0, 1, 1);
    },
  }).shapes('shadow')[0].color;
  near(shadowOf(), testTheme.inverse.slice(0, 3));
  expect(shadowOf()[3]).toBeLessThan(0.5);
  near(shadowOf({ ...testTheme, dark: true, background: RED }), [1, 0, 0]);
  near(shadowOf(testTheme, GLASS), GLASS);
});

it('counts one draw per eye', () => {
  const eyes = { views: [camera.views[0], camera.views[0]] };
  const r3 = createRecordingRenderer3D().record({
    render3d(r) {
      r.begin(eyes);
      r.box(0, 0, 0, 1, 1, 1, RED);
    },
  });
  expect(r3.stats()).toMatchObject({ drawCalls: 2, triangles: 88, instances: 1 });
});

it('finds the mistakes of a game', () => {
  const bare = createRecordingRenderer3D();
  expect(() => bare.record({})).toThrow('no render3d');
  expect(() => bare.record({ render3d: () => {} })).toThrow('did not call begin');
  expect(() => bare.record({ render3d: (r) => r.sphere(0, 0, 0, 1, RED) })).toThrow('Call begin');
  expect(() => record((r) => r.sphere(NaN, 0, 0, 1, RED))).toThrow('non-finite number');
  expect(() => record((r) => r.box(0, 0, 0, 1, -1, 1, RED))).toThrow('negative size');
  expect(() => record((r) => {
    r.push();
    r.translate(Infinity, 0, 0);
    r.sphere(0, 0, 0, 1, RED);
    r.pop();
  })).toThrow('non-finite group');
});

it('draws every copy of a mesh at once, before the shadows, and counts its triangles', () => {
  const cone = lathe([[0, 0], [1, 0], [0, 2]], 12);
  const other = lathe([[0, 0], [1, 0], [1, 2], [0, 2]], 12);
  const r3 = record((r) => {
    r.shadow(0, 0, 0, 1, 1);
    for (let i = 0; i < 3; i++) r.mesh(cone, i, 0, 0, RED);
    r.mesh(other, 0, 0, 3, RED);
    r.mesh(cone, 0, 0, 5, GLASS);
  });
  const used = r3.batches.filter(({ count }) => count > 0);
  expect(used.map(({ shape, mesh, count, translucent }) => [shape, mesh === cone, count, translucent])).toEqual([
    ['mesh', true, 3, false], ['mesh', false, 1, false], ['shadow', false, 1, true], ['mesh', true, 1, true],
  ]);
  const triangles = (mesh: typeof cone) => mesh.indices.length / 3;
  expect(trianglesOf(used[0]).count).toBe(cone.indices.length);
  expect(r3.stats()).toMatchObject({ drawCalls: 4, instances: 6 });
  expect(r3.stats().triangles).toBeGreaterThanOrEqual(4 * triangles(cone) + triangles(other));
});

describe('models', () => {
  const init = { view: { width: 360, height: 480 }, theme: testTheme, reducedMotion: false };
  const wedge = lathe([[0, 0], [1, 0], [0.2, 3]], 7);
  /** The value of a half float. */
  const read = (bits: number) => {
    const size = bits & 0x7fff;
    return (bits & 0x8000 ? -1 : 1) * (size < 1024 ? 0 : 2 ** ((size >> 10) - 15) * (1 + (size & 1023) / 1024));
  };

  it('writes numbers in 16 bits', () => {
    for (const value of [0, 1, -1, 0.5, -3.25, 21, 100, 0.001]) expect(read(half(value))).toBeCloseTo(value, 2);
    expect(half(1e-6)).toBe(0);
  });

  it('bakes a box, a rounded box and a mesh in two groups as the shader would place them', () => {
    const scene = new Scene(init);
    scene.begin(camera);
    scene.translate(1, 2, 3);
    scene.rotateY(0.7);
    scene.scale(1, 0.5, 2);
    scene.push();
    scene.rotateX(-0.4);
    scene.material('brass', 7.5);
    scene.glow(0.25);
    scene.box(0.5, 0, 0, 1, 2, 3, [0.2, 0.4, 0.6, 1], 0);
    scene.box(0, 0.5, 0, 1, 2, 3, RED, 0.2);
    scene.mesh(wedge, 1, 0, 0, RED);
    const { vertices, indices } = bake(scene.batches);
    const bytes = new Int8Array(vertices.buffer);
    const halves = new Uint16Array(vertices.buffer);
    let at = 0;
    let index = 0;
    for (const batch of scene.batches.filter(({ count }) => count > 0)) {
      const mould = trianglesOf(batch);
      const used = mould.indices.subarray(mould.first, mould.first + mould.count);
      const low = Math.min(...used);
      const { data } = batch;
      const rows = [0, 1, 2].map((row) => [...data.subarray(row * 4, row * 4 + 4)]);
      const [width, height, depth, radius] = data.subarray(12, 16);
      const size = [width, height, depth];
      for (const from of used) expect(indices[index++]).toBe(at + from - low);
      for (let i = low; i <= Math.max(...used); i++, at++) {
        const [position, normal] = [0, 3].map((shift) => [...mould.vertices.subarray(i * VERTEX_FLOATS + shift, i * VERTEX_FLOATS + shift + 3)]);
        // `sP`, `sN`, `pla` and `trn` of INSTANCE.
        const local = position.map((value, axis) => value * (size[axis] - 2 * radius) + normal[axis] * radius);
        const flat = radius > 0 ? normal : normal.map((value, axis) => value / size[axis]);
        near([...vertices.subarray(at * MODEL_FLOATS, at * MODEL_FLOATS + 3)], rows.map((row) => row[0] * local[0] + row[1] * local[1] + row[2] * local[2] + row[3]));
        const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        const world = [[1, 2], [2, 0], [0, 1]].map(([a, b]) => cross(rows[a], rows[b]).reduce((sum, value, axis) => sum + value * flat[axis], 0));
        const unit = (v: number[]) => v.map((value) => value / Math.hypot(...v));
        const written = (byte: number) => [0, 1, 2].map((axis) => bytes[at * MODEL_FLOATS * 4 + byte + axis] / 127);
        unit(world).forEach((value, axis) => expect(written(12)[axis]).toBeCloseTo(value, 1.9));
        unit(flat).forEach((value, axis) => expect(written(16)[axis]).toBeCloseTo(value, 1.9));
        expect([...new Uint8Array(vertices.buffer).subarray(at * MODEL_FLOATS * 4 + 20, at * MODEL_FLOATS * 4 + 24)]).toEqual([...data.subarray(16, 20)].map((value) => Math.round(value * 255)));
        const [material, seed, glow, , ...place] = [...halves.subarray(at * MODEL_FLOATS * 2 + 12, at * MODEL_FLOATS * 2 + 20)].map(read);
        expect([material, seed, glow]).toEqual([materialIndex('brass'), 7.5, 0.25]);
        local.forEach((value, axis) => expect(place[axis]).toBeCloseTo(value, 2));
        expect(place[3]).toBe(0);
      }
    }
    expect(at * MODEL_FLOATS).toBe(vertices.length);
    expect(index).toBe(indices.length);
  });

  it('refuses a translucent shape', () => {
    const scene = new Scene(init);
    scene.begin(camera);
    expect(() => scene.still('ghost', bake, (r) => r.sphere(0, 0, 0, 1, GLASS))).toThrow('translucent');
  });

  it('shows a model where its group is, as many times as it is called, and draws it once', () => {
    const scene = new Scene(init);
    let drawn = 0;
    for (let frame = 0; frame < 2; frame++) {
      scene.begin(camera);
      for (const x of [1, 2]) {
        scene.push();
        scene.translate(x, 0, 0);
        scene.glow(x);
        scene.still('cart', bake, (r) => {
          drawn++;
          r.box(0, 0, 0, 1, 1, 1, RED);
        });
        scene.pop();
      }
      const batch = scene.batches.find(({ model }) => model)!;
      expect(batch.count).toBe(2);
      expect([0, 1].map((i) => [batch.data[i * INSTANCE_FLOATS + 3], batch.data[i * INSTANCE_FLOATS + 22]])).toEqual([[1, 1], [2, 2]]);
      expect(sceneStats(scene)).toEqual({ drawCalls: 1, triangles: 88, instances: 2 });
    }
    expect(drawn).toBe(1);
  });

  it('lets a test see the shapes of a model, and halos apart from shadows', () => {
    const r3 = record((r) => {
      r.translate(1, 0, 0);
      r.material('wood');
      r.still('cart', bake, (inner) => {
        inner.box(0, 0, 0, 1, 1, 1, RED);
        inner.material('brass');
        inner.sphere(0, 1, 0, 1, RED);
      });
      r.shadow(0, 0, 0, 1, 1);
      r.halo(0, 2, 0, 1, GLASS);
    });
    expect(r3.shapes('box')[0]).toMatchObject({ position: [1, 0, 0], material: 'satin' });
    expect(r3.shapes('sphere')[0]).toMatchObject({ position: [1, 1, 0], material: 'brass' });
    expect(r3.shapes('shadow')).toHaveLength(1);
    expect(r3.shapes('halo')).toMatchObject([{ position: [1, 2, 0], color: GLASS }]);
  });
});

it('leaves an empty baked model out of the draw list until it has triangles', () => {
  const scene = new Scene({ view: { width: 360, height: 480 }, theme: testTheme, reducedMotion: false });
  scene.begin(camera);
  scene.still('scenery', bake, () => {}, 0);
  expect(sceneStats(scene).drawCalls).toBe(0);
  scene.reset();
  scene.begin(camera);
  scene.still('scenery', bake, r => r.box(0, 0, 0, 1, 1, 1, RED), 1);
  expect(sceneStats(scene).drawCalls).toBe(1);
  expect(sceneStats(scene).triangles).toBeGreaterThan(0);
});
