import { expect, it } from 'vitest';
import { createRecordingRenderer, testTheme } from '../core/testing';
import { Framed } from './framed';

const RED = testTheme.error;

it('draws in its own units at another place and at another size', () => {
  const box = createRecordingRenderer({ width: 800, height: 600 });
  const r = new Framed().on(box, { width: 100, height: 300, left: 300, top: 10, zoom: 2 });
  expect([r.width, r.height, r.theme]).toEqual([100, 300, testTheme]);
  r.rect(10, 20, 30, 40, RED);
  r.rect(10, 20, 30, 40, RED, { radius: 5, stroke: 1 });
  r.circle(50, 60, 7, RED);
  r.line(0, 0, 10, 10, 3, RED);
  r.poly([0, 0, 10, 0, 10, 10], RED);
  r.text('8', 50, 20, 12, RED);
  expect(box.calls.map(({ args }) => args)).toEqual([
    [320, 50, 60, 80, RED],
    [320, 50, 60, 80, RED, { radius: 10, stroke: 2, rotation: 0 }],
    [400, 130, 14, RED, { stroke: 0 }],
    [300, 10, 320, 30, 6, RED],
    [[300, 10, 320, 10, 320, 30], RED],
    ['8', 400, 50, 24, RED, undefined],
  ]);
  expect(r.measureText('88', 12)).toBeCloseTo(createRecordingRenderer().measureText('88', 12), 9);
});

it('lets the ground of a drawing go on to both sides of the box', () => {
  const box = createRecordingRenderer({ width: 800, height: 600 });
  const r = new Framed().on(box, { width: 100, height: 300, left: 300, top: 0, zoom: 2 });
  r.rect(0, 250, 100, 50, RED);
  expect(box.calls[0].args).toEqual([0, 500, 800, 100, RED]);
});
