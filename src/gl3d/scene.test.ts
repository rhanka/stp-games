import { describe, expect, it } from 'vitest';
import { testTheme } from '../core/testing';
import type { Color } from '../gl/types';
import { createIsometricCamera } from './camera';
import { INSTANCE_FLOATS } from './scene';
import { createRecordingRenderer3D } from './testing';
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
    expect([...batch.data.subarray(0, INSTANCE_FLOATS)]).toEqual([1, 0, 0, 1, 0, 1, 0, 2, 0, 0, 1, 3, 4, 5, 6, 0.5, 0.25, 0.5, 0.75, 1]);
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

  it('skips an empty or invisible shape', () => {
    expect(record((r) => {
      r.box(0, 0, 0, 0, 1, 1, RED);
      r.sphere(0, 0, 0, 1, [1, 1, 1, 0]);
    }).stats()).toEqual({ drawCalls: 0, triangles: 0, instances: 0 });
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
    const { data } = r3.batches[0];
    r3.record(game);
    expect(r3.batches[0].data).toBe(data);
    expect(r3.stats()).toEqual({ drawCalls: 1, triangles: 3600, instances: 300 });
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
  expect(used).toEqual([['box', false], ['sphere', false], ['shadow', true], ['sphere', true]]);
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
  expect(r3.stats()).toEqual({ drawCalls: 2, triangles: 24, instances: 1 });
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
