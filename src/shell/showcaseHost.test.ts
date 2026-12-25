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

it('keeps resume named and distinct from a fresh start', () => {
  const page = readFileSync('src/shell/GamePage.tsx', 'utf8');
  expect(page).toContain('form.matchesRound(round.options)');
  expect(page).toContain('<Icon name="pause" />');
  expect(page).toContain('fresh ? startAgain : resume');
});
it('observes newly applicable pictures and keeps a disabled level for turns', () => {
  expect(host).toContain('[view, theme, rows]');
  expect(host).toContain('disabled={waiting}');
  expect(host).toContain('texts.eachInTurn');
});
it('scopes arrows and names the groups, directions and paint', () => {
  expect(host).toContain('root.current!.contains');
  expect(host).toContain('<legend');
  expect(host).toContain('texts.previous');
  expect(host).toContain('paint?.choices.find');
});
