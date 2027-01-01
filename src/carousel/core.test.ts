import { describe, expect, it, vi } from 'vitest';
import { createCarousel } from './core';
import type { CarouselOptions } from './core';
import { previewTravel, slotPose } from './pose';

function setup(options: CarouselOptions = {}, { rtl = false, reduced = false } = {}) {
  const positions = vi.fn<(position: number, wrapped?: number) => void>();
  const settles = vi.fn<(index: number) => void>();
  const frames = new Map<number, FrameRequestCallback>();
  let frame = 0;
  let step = 100;
  const children = Array.from({ length: 5 }, (_, item) => ({
    getBoundingClientRect() { return { left: children.indexOf(this) * step * (rtl ? -1 : 1) }; },
    setAttribute: vi.fn<(name: string, value: string) => void>(),
    item,
  }));
  const view = {
    clearTimeout, setTimeout,
    matchMedia: () => ({ matches: reduced }),
    getComputedStyle: () => ({ direction: rtl ? 'rtl' : 'ltr' }),
    requestAnimationFrame(callback: FrameRequestCallback) { frames.set(++frame, callback); return frame; },
    cancelAnimationFrame(id: number) { frames.delete(id); },
  };
  const track = Object.assign(new EventTarget(), {
    children,
    scrollLeft: 0,
    onscrollend: null,
    setAttribute: vi.fn(),
    removeAttribute: vi.fn(),
    setPointerCapture: vi.fn(),
    hasPointerCapture: () => false,
    ownerDocument: { defaultView: view },
    scrollTo: vi.fn(({ left, behavior }: ScrollToOptions) => {
      if (behavior === 'instant') track.scrollLeft = left!;
    }),
  });
  const carousel = createCarousel(track as unknown as HTMLElement, {
    ...options, onPosition: positions, onSettle: settles,
  });
  function paint() {
    const callbacks = [...frames.values()];
    frames.clear();
    callbacks.forEach((callback) => callback(0));
  }
  function scroll(left: number, end = false) {
    track.scrollLeft = left;
    track.dispatchEvent(new Event('scroll'));
    if (end) track.dispatchEvent(new Event('scrollend'));
  }
  return { carousel, children, frames, positions, settles, track, scroll, paint, resize: (width: number) => { step = width; } };
}

describe('createCarousel', () => {
  it('reports the latest position once per frame and settles once', () => {
    const { carousel, scroll, paint, frames, positions, settles } = setup();
    paint();
    settles.mockClear();
    scroll(125);
    scroll(235);
    expect(carousel.position).toBe(2.35);
    expect(carousel.index).toBe(0);
    expect(frames.size).toBe(1);
    paint();
    expect(positions.mock.calls).toEqual([[0], [2.35]]);
    scroll(200, true);
    scroll(200, true);
    paint();
    expect(carousel.index).toBe(2);
    expect(settles.mock.calls).toEqual([[2]]);
    expect(positions).toHaveBeenLastCalledWith(2);
    expect(frames.size).toBe(0);
  });

  it('respects the ends and lets a disabled item be shown', () => {
    const { carousel, children, track, scroll } = setup({ disabled: (index) => index === 1 });
    expect(children[1].setAttribute).toHaveBeenCalledWith('aria-disabled', 'true');
    track.scrollTo.mockClear();
    carousel.previous();
    carousel.go(10);
    expect(track.scrollTo).not.toHaveBeenCalled();
    carousel.next();
    expect(track.scrollTo).toHaveBeenLastCalledWith({ left: 100, behavior: 'smooth' });
    carousel.next();
    expect(track.scrollTo).toHaveBeenLastCalledWith({ left: 200, behavior: 'smooth' });
    scroll(400, true);
    track.scrollTo.mockClear();
    carousel.next();
    expect(track.scrollTo).not.toHaveBeenCalled();
    scroll(100, true);
    expect(carousel.index).toBe(1);
  });

  it('wraps in both directions with loop and keeps physical order', () => {
    const { carousel, track } = setup({ loop: true });
    carousel.previous();
    expect(carousel.index).toBe(4);
    expect(track.scrollLeft).toBe(400);
    carousel.next();
    expect(carousel.index).toBe(0);
    expect(track.scrollLeft).toBe(0);
  });

  it('uses the same logical positions in right-to-left and makes reduced motion instant', () => {
    const { carousel, scroll, track } = setup({ index: 1 }, { rtl: true, reduced: true });
    expect(track.scrollLeft).toBe(-100);
    carousel.go(3, 'smooth');
    expect(track.scrollLeft).toBe(-300);
    expect(carousel.index).toBe(3);
    scroll(-270);
    expect(carousel.position).toBe(2.7);
  });

  it('retains the item across resize and insertion, then recovers from removal', () => {
    const { carousel, children, track, resize, settles } = setup({ index: 2 });
    resize(160);
    carousel.refresh();
    expect(track.scrollLeft).toBe(320);
    expect(settles.mock.calls).toEqual([[2]]);
    children.unshift({ ...children[0], item: 5 });
    carousel.refresh();
    expect(carousel.index).toBe(3);
    expect(track.scrollLeft).toBe(480);
    children.splice(3);
    carousel.refresh();
    expect(carousel.index).toBe(2);
    children.splice(0);
    carousel.refresh();
    expect(carousel.index).toBe(-1);
    expect(carousel.position).toBe(0);
  });

  it('keeps the item when the browser snaps at a new size before the refresh', () => {
    const { carousel, track, resize, scroll, settles } = setup({ index: 1 });
    settles.mockClear();
    resize(350);
    scroll(350, true);
    expect(carousel.index).toBe(1);
    expect(track.scrollLeft).toBe(350);
    expect(settles).not.toHaveBeenCalled();
  });

  it('moves once per horizontal wheel gesture and leaves vertical scrolling alone', () => {
    vi.useFakeTimers();
    try {
      const { carousel, track } = setup({ index: 1 }, { reduced: true });
      const wheel = (deltaX: number, deltaY: number) => track.dispatchEvent(Object.assign(
        new Event('wheel', { cancelable: true }), { deltaX, deltaY },
      ));
      expect(wheel(0, 100)).toBe(true);
      expect(carousel.index).toBe(1);
      expect(wheel(70, 0)).toBe(false);
      wheel(25, 0);
      expect(carousel.index).toBe(2);
      vi.advanceTimersByTime(150);
      wheel(-45, 0);
      expect(carousel.index).toBe(1);
      carousel.destroy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('does nothing after destroy and cancels pending reports', () => {
    const { carousel, scroll, frames, track, settles, positions } = setup();
    carousel.destroy();
    carousel.go(2, 'instant');
    carousel.next();
    carousel.refresh();
    scroll(300, true);
    expect(carousel.index).toBe(0);
    expect(track.scrollTo).toHaveBeenCalledTimes(1);
    expect(settles.mock.calls).toEqual([[0]]);
    expect(positions).not.toHaveBeenCalled();
    expect(frames.size).toBe(0);
  });
});

it.each([60, 30])('keeps the kart path continuous at %i fps across wraps and reversals', (fps) => {
  const { carousel, positions, paint } = setup({ loop: true, index: 4 });
  const travel = previewTravel();
  let turns = 0;
  let target = 4;
  let previous = 4;
  let frame = 0;
  positions.mockImplementation((at, wrapped = 0) => { turns += wrapped; target = at + 5 * turns; });
  for (; frame <= fps; frame++) {
    if (frame === 1) carousel.next();
    if (frame === 4) carousel.previous();
    if (frame === 6) carousel.next();
    paint();
    const { place } = travel(target, frame * 1000 / fps, false);
    for (const slot of [4, 5]) {
      const before = slotPose(slot - previous, 2.37, 2.72, 0.54, 0.22);
      const after = slotPose(slot - place, 2.37, 2.72, 0.54, 0.22);
      expect(Math.abs(after.angle - before.angle)).toBeLessThan(0.146);
      expect(Math.abs(after.place - before.place)).toBeLessThan(0.64);
      expect(Math.abs(after.size - before.size)).toBeLessThan(0.06);
    }
    expect(place).toBeGreaterThan(3.9);
    expect(place).toBeLessThan(5.12);
    previous = place;
  }
  expect(target).toBe(5);
  expect(previous).toBe(5);
});

it('chooses immediately for a flat stage or reduced motion, including wrap', () => {
  for (const [flat, reduced] of [[true, false], [false, true]]) {
    const { carousel, positions, paint } = setup({ loop: true, index: 4, instant: flat }, { reduced });
    paint();
    carousel.next();
    paint();
    expect(carousel.index).toBe(0);
    expect(positions).toHaveBeenLastCalledWith(0);
    carousel.next();
    paint();
    expect(carousel.index).toBe(1);
    expect(positions).toHaveBeenLastCalledWith(1);
  }
});

it.each([60, 30])('grabs the visible pose and accepts a new choice during a drag at %i fps', fps => {
  const { carousel, positions, track, scroll, paint, settles } = setup();
  carousel.next();
  scroll(42);
  paint();
  const pointer = (type: string, x: number) => track.dispatchEvent(Object.assign(new Event(type), {
    pointerType: 'touch', isPrimary: true, pointerId: 7, clientX: x, clientY: 0,
  }));
  pointer('pointerdown', 80);
  pointer('pointermove', 68);
  paint();
  expect(carousel.position).toBe(0.42);

  const travel = previewTravel();
  let previous = 0.42;
  let target = previous;
  positions.mockImplementation(at => { target = at; });
  for (let frame = 0; frame <= fps / 2; frame++) {
    if (frame === 1) pointer('pointermove', 53);
    if (frame === 2) {
      carousel.go(0, 'instant');
      pointer('pointermove', 35);
    }
    paint();
    const { place } = travel(target, frame * 1000 / fps, false);
    expect(Math.abs(place - previous)).toBeLessThan(0.23);
    previous = place;
  }
  expect(previous).toBe(0);
  expect(settles.mock.calls).toEqual([[0]]);
});
