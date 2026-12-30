import { expect, it, vi } from 'vitest';
import { canvasAspect, PreviewSession } from './previewSession';

it('disposes listeners, queued frames and registered resources exactly once', () => {
  const request = vi.fn((_draw: FrameRequestCallback) => 4), cancel = vi.fn();
  vi.stubGlobal('requestAnimationFrame', request);
  vi.stubGlobal('cancelAnimationFrame', cancel);
  try {
    const preview = new PreviewSession();
    const release = vi.fn(), listener = vi.fn(), draw = vi.fn();
    const element = new EventTarget();
    element.addEventListener('change', listener, { signal: preview.signal });
    preview.signal.addEventListener('abort', release);
    preview.schedule(draw);
    preview.dispose();
    preview.dispose();
    preview.schedule(draw);
    request.mock.calls[0][0](100);
    element.dispatchEvent(new Event('change'));
    expect(request).toHaveBeenCalledOnce();
    expect(cancel).toHaveBeenCalledExactlyOnceWith(4);
    expect(release).toHaveBeenCalledOnce();
    expect(draw).not.toHaveBeenCalled();
    expect(listener).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

it('waits for a positive canvas size and gives the first frame zero elapsed time', () => {
  expect(canvasAspect(0, 100)).toBeUndefined();
  expect(canvasAspect(100, 0)).toBeUndefined();
  expect(canvasAspect(1280, 720)).toBe(1280 / 720);
  const preview = new PreviewSession();
  expect(preview.elapsed(35_000)).toBe(0);
  expect(preview.elapsed(35_016)).toBe(16);
  preview.resetClock();
  expect(preview.elapsed(42_000)).toBe(0);
});
