import { afterEach, expect, it, vi } from 'vitest';
import { followPartChoice } from './partChoiceScroll';

afterEach(() => vi.unstubAllGlobals());

it('lets a resize overtake a slide and centers the latest choice after layout', () => {
  let paint: FrameRequestCallback | undefined;
  let observeSize!: () => void;
  const cancel = vi.fn();
  const disconnect = vi.fn();
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { paint = callback; return 1; });
  vi.stubGlobal('cancelAnimationFrame', cancel);
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) { observeSize = callback; }
    observe() {}
    disconnect = disconnect;
  });
  const flush = () => {
    const callback = paint!;
    paint = undefined;
    callback(0);
  };

  let selected = 0;
  let width = 360;
  let stride = 158;
  const scrollTo = vi.fn();
  const row = {
    scrollLeft: 0,
    scrollTo,
    getBoundingClientRect: () => ({ left: 0, width }),
    querySelectorAll: () => [0, 1, 2].map(index => ({
      getBoundingClientRect: () => ({ left: 16 + index * stride - row.scrollLeft, width: stride - 10 }),
    })),
  };
  const follow = followPartChoice(row as unknown as HTMLFieldSetElement, () => selected);
  flush();
  expect(scrollTo).toHaveBeenLastCalledWith({ behavior: 'instant', left: -90 });

  selected = 1;
  follow.choose();
  flush();
  expect(scrollTo).toHaveBeenLastCalledWith({ behavior: 'auto', left: 68 });

  window.dispatchEvent(new Event('resize'));
  observeSize();
  selected = 2;
  follow.choose();
  // The slide has advanced and the columns have reflowed by the next frame.
  row.scrollLeft = 50;
  width = 320;
  stride = 150;
  flush();
  expect(scrollTo).toHaveBeenCalledTimes(3);
  expect(scrollTo).toHaveBeenLastCalledWith({ behavior: 'instant', left: 226 });
  Reflect.deleteProperty(row, 'scrollTo');
  follow.choose();
  flush();
  expect(row.scrollLeft).toBe(226);
  follow.choose();
  follow.dispose();
  expect(cancel).toHaveBeenCalledWith(1);
  expect(disconnect).toHaveBeenCalledOnce();
});
