import { expect, it } from 'vitest';
import { testTheme } from '../core/testing';
import { FlatCanvas } from './FlatCanvas';

it('draws the logical box of a flat round without asking for WebGL', () => {
  const calls: unknown[][] = [];
  const canvas = {
    getContext(kind: string) {
      expect(kind).toBe('2d');
      return { canvas: {}, setTransform: (...args: number[]) => calls.push(args), fillRect: (...args: number[]) => calls.push(args) };
    },
  };
  const renderer = new FlatCanvas(canvas as unknown as HTMLCanvasElement, {
    theme: testTheme,
    view: { width: 360, height: 540 },
    reducedMotion: true,
  });
  renderer.resize(270, 405, 2);
  renderer.frame((r) => r.clear());
  expect(calls).toEqual([
    [1.5, 0, 0, 1.5, 0, 0],
    [0, 0, 360, 540],
  ]);
});
