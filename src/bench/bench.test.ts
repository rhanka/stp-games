import { expect, it } from 'vitest';
import { eyeAt, faceAt, TOP, turned } from './bench';
import { INSTANCE_FLOATS } from '../gl3d/scene';
import { groove } from './engraving';
import { STRIDE } from './flat';

it('goes around a thing by its four sides, and back to the front from above', () => {
  expect([0, 1, 2, 3].map((face) => turned(face, 1))).toEqual([1, 2, 3, 0]);
  expect([0, 1, 2, 3].map((face) => turned(face, -1))).toEqual([3, 0, 1, 2]);
  expect(turned(TOP, 1)).toBe(0);
});

it('knows the face that the eye sees, whatever the number of turns made by the finger', () => {
  for (const tilt of [undefined, 0.6]) for (const face of [0, 1, 2, 3, TOP]) for (const turns of [-2, 0, 1]) {
    const { yaw, pitch } = eyeAt({ size: [1, 1, 1], at: {}, tilt }, face);
    expect(faceAt(yaw + turns * Math.PI * 2, pitch)).toBe(face);
  }
});

it('cuts a level stroke with a side that looks up and one that looks down', () => {
  const { vertices } = groove([[[0, 0], [1, 0]]], 0.1);
  expect(new Set(Array.from({ length: vertices.length / 6 }, (_, i) => Math.sign(vertices[i * 6 + 4])))).toEqual(new Set([1, -1]));
});

it('reads the shapes of a scene as they are written', () => {
  expect(STRIDE).toBe(INSTANCE_FLOATS);
});
