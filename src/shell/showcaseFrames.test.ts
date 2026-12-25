import { expect, it } from 'vitest';
import { showcaseFrames } from './showcaseFrames';

function stage() {
  let next: FrameRequestCallback | undefined;
  const calls: string[] = [];
  let moving = true;
  const frames = showcaseFrames(
    fn => { next = fn; return 1; },
    () => { next = undefined; },
    () => { calls.push('resize'); return true; },
    () => { calls.push('draw'); return moving; },
    () => calls.push('fallback'),
  );
  return { frames, calls, pending: () => !!next, stop: () => { moving = false; },
    tick() { const frame = next; next = undefined; frame?.(20); } };
}

it('sleeps outside the viewport, on hidden pages and at rest', () => {
  const s = stage();
  s.frames.ask();
  expect(s.pending()).toBe(false);
  s.frames.visible(true);
  s.tick();
  expect(s.pending()).toBe(true);
  s.frames.visible(false);
  expect(s.pending()).toBe(false);
  s.frames.visible(true);
  s.stop();
  s.tick();
  expect(s.pending()).toBe(false);
});

it('redraws on restoration and falls back only for failed restoration', () => {
  const s = stage();
  s.frames.visible(true);
  s.frames.onLost();
  s.frames.ask();
  s.tick();
  expect(s.calls).toEqual([]);
  s.frames.onRestore();
  s.tick();
  expect(s.calls).toEqual(['resize', 'draw']);
  s.frames.onLost();
  s.frames.onRestore(new Error());
  expect(s.calls.at(-1)).toBe('fallback');
});

it('applies a pending resize only in the frame that paints it', () => {
  const s = stage();
  s.frames.visible(true);
  s.tick();
  s.frames.resize();
  s.frames.resize();
  expect(s.calls).toEqual(['resize', 'draw']);
  s.tick();
  expect(s.calls).toEqual(['resize', 'draw', 'resize', 'draw']);
});
