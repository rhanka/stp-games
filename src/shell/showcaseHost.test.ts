import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const host = readFileSync('src/shell/Showcase.tsx', 'utf8');

it('gates the stage on intersection and page visibility', () => {
  expect(host).toContain('IntersectionObserver');
  expect(host).toContain('visibilitychange');
});
it('keeps the renderer through changes of light and respects failure without vue', () => {
  expect(host).toContain('!failed3D.value');
  expect(host).toContain('renderer.theme =');
  expect(host).toContain('onRestore: frames.onRestore');
});
it('uses the dressed light for the stage and its pictures', () => {
  expect(host).toContain('lightOf()');
  expect(host).toContain('dressed(readTheme(');
});
it('queues viewport and pixel density changes with the frame', () => {
  expect(host).toContain("window.addEventListener('resize', frames.resize)");
});
it('tracks the captured pointer and its vertical movement', () => {
  expect(host).toContain('rig.cancel(e.pointerId)');
  expect(host).toContain('rig.release(e.clientX, e.timeStamp, e.clientY, e.pointerId)');
});
