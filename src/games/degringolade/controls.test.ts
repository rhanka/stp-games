import { describe, expect, it } from 'vitest';
import { createWheel, THUMB } from './controls';

const down = (x: number, y = 300, finger: 0 | 1 = 0) => ({ type: 'pointer', phase: 'down', x, y, finger }) as const;
const move = (x: number, y = 300, finger: 0 | 1 = 0) => ({ type: 'pointer', phase: 'move', x, y, finger }) as const;
const up = (x = 0, finger: 0 | 1 = 0) => ({ type: 'pointer', phase: 'up', x, y: 300, finger }) as const;
const key = (action: 'left' | 'right' | 'primary' | 'secondary', phase: 'down' | 'up' = 'down') => ({ type: 'action', action, phase }) as const;

describe('one thumb', () => {
  it('steers from where it was put down', () => {
    const wheel = createWheel();
    wheel.input(down(80));
    expect(wheel.step(0)).toMatchObject({ pull: 0, slide: false, held: true });
    wheel.input(move(80 + THUMB.px / 2));
    expect(wheel.step(0)).toMatchObject({ pull: 50, slide: false });
  });

  it('slides when it pulls far, sets the depth, and lets go near the middle', () => {
    const wheel = createWheel();
    wheel.input(down(80));
    wheel.input(move(80 + THUMB.px));
    for (let i = 0; i < 4; i++) wheel.step(0);
    expect(wheel.step(1)).toMatchObject({ pull: 100, slide: true });
    wheel.input(move(80 + THUMB.leave + 2));
    expect(wheel.step(1).slide).toBe(true);
    expect(wheel.step(1).pull).toBeLessThan(-80); // wide
    wheel.input(move(80 + THUMB.leave - 4));
    expect(wheel.step(1).slide).toBe(false);
  });

  it('lets go when it leaves', () => {
    const wheel = createWheel();
    wheel.input(down(80));
    wheel.input(move(200));
    for (let i = 0; i < 16; i++) wheel.step(0);
    wheel.input(up(200));
    expect(wheel.step(1)).toMatchObject({ pull: 0, slide: false, held: false });
  });
});

it('uses what one holds with a quick push up, once, and keeps the slide', () => {
  const wheel = createWheel();
  wheel.input(down(80));
  wheel.input(move(80 + THUMB.px));
  for (let i = 0; i < 6; i++) wheel.step(1);
  let uses = 0;
  for (let i = 1; i <= 25; i++) {
    wheel.input(move(80 + THUMB.px, 300 - Math.min(48, i * 8)));
    const { use, slide } = wheel.step(1);
    uses += Number(use);
    expect(slide).toBe(true);
  }
  expect(uses).toBe(1);
});

it('steers with a thumb put down where a button is hidden', () => {
  const wheel = createWheel();
  wheel.shown.use = wheel.shown.slide = false;
  for (const { x, y } of [wheel.buttons.use, wheel.buttons.slide]) {
    wheel.input({ type: 'pointer', phase: 'down', x, y });
    expect(wheel.ring).toMatchObject({ x, y });
    expect(wheel.step(0)).toMatchObject({ use: false, slide: false });
    wheel.input({ type: 'pointer', phase: 'up', x, y });
  }
});

it('uses nothing when the thumb only drifts', () => {
  const wheel = createWheel();
  wheel.input(down(80));
  for (let i = 1; i <= 100; i++) {
    wheel.input(move(80 + 20 * Math.sin(i / 9), 300 - i));
    expect(wheel.step(0).use).toBe(false);
  }
});

it('takes a quick flick for a short slide, that lets go by itself', () => {
  const wheel = createWheel();
  wheel.input(down(180));
  wheel.input(move(100));
  wheel.input(up(100));
  expect(wheel.step(0)).toMatchObject({ pull: -100, slide: true });
  for (let i = 0; i < 40; i++) wheel.step(-1);
  expect(wheel.step(-1)).toMatchObject({ pull: 0, slide: false });
});

describe('two thumbs', () => {
  it('slides and uses with the second one while the first one steers', () => {
    const wheel = createWheel();
    const { slide, use } = wheel.buttons;
    wheel.input(down(80));
    wheel.input(move(60));
    wheel.input(down(slide.x, slide.y, 1));
    expect(wheel.step(0)).toMatchObject({ slide: true, pull: -34 });
    wheel.input(up(slide.x, 1));
    wheel.input(down(use.x, use.y, 1));
    expect(wheel.step(0)).toMatchObject({ slide: false, use: true });
    expect(wheel.step(0).use).toBe(false);
  });
});

describe('keys', () => {
  it('steers with the arrows, slides with Space, uses with X', () => {
    const wheel = createWheel();
    wheel.input(key('left'));
    for (let i = 0; i < 12; i++) wheel.step(0);
    expect(wheel.step(0).pull).toBe(-100);
    wheel.input(key('right'));
    expect(wheel.step(0).pull).toBeGreaterThan(0); // the latest one, at once
    wheel.input(key('right', 'up'));
    expect(wheel.step(0).pull).toBeLessThan(0);
    wheel.input(key('primary'));
    wheel.input(key('secondary'));
    expect(wheel.step(0)).toMatchObject({ slide: true, use: true });
    expect(wheel.ring).toBeNull();
  });
});
