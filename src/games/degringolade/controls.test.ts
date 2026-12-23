import { describe, expect, it } from 'vitest';
import type { Action, InputEvent } from '../../core/contract';
import { createWheel, VIEW } from './controls';
import { createRace, type Race, step, THUMB } from './rules';

const pointer = (phase: 'down' | 'move' | 'up' | 'cancel', x: number, finger?: 0 | 1): InputEvent =>
  ({ type: 'pointer', phase, x, y: 300, ...(finger === undefined ? {} : { finger }) });
const key = (action: Action, phase: 'down' | 'up' = 'down'): InputEvent => ({ type: 'action', action, phase });

/** A car at full speed on the first straight, and a wheel. */
function onTheStreet() {
  const wheel = createWheel();
  const race: Race = createRace({ level: 'normal', mode: 'descent', seed: 1, cars: [{ car: 'baignoire', driver: 'flaque' }] });
  const run = (seconds: number) => {
    for (let i = Math.round(seconds * 60); i > 0; i--) step(race, [wheel.step()]);
  };
  run(0.5);
  return { wheel, race, car: race.cars[0], run };
}

describe('the thumb', () => {
  it('steers fully at 42 px, wherever it is put down', () => {
    for (const from of [40, 300]) {
      const { wheel, car, run } = onTheStreet();
      const other = onTheStreet();
      wheel.input(pointer('down', from));
      expect(wheel.step().pull).toBe(0);
      wheel.input(pointer('move', from + 42));
      other.wheel.input(pointer('down', from));
      other.wheel.input(pointer('move', from + 54)); // the gap before the notch adds nothing
      run(0.3);
      other.run(0.3);
      expect(car.nose).toBeGreaterThan(0.2);
      expect(other.car.nose).toBeCloseTo(car.nose, 2);
    }
  });

  it('does not slide at 55 px, however long', () => {
    const { wheel, car, run } = onTheStreet();
    wheel.input(pointer('down', 200));
    wheel.input(pointer('move', 145));
    for (let i = 0; i < 60; i++) {
      run(1 / 60);
      expect(car.slide).toBe(0);
    }
  });

  it('slides at 57 px, held for 0.05 s, and lets go under 20 px', () => {
    const { wheel, car, run } = onTheStreet();
    wheel.input(pointer('down', 200));
    wheel.input(pointer('move', 143));
    run(0.05);
    expect(car.slide).toBe(0);
    run(1 / 60);
    expect(car.slide).toBe(-1);
    wheel.input(pointer('move', 179));
    run(0.2);
    expect(car.slide).toBe(-1);
    wheel.input(pointer('move', 181));
    run(1 / 60);
    expect(car.slide).toBe(0);
  });

  it('lets go when it is lifted, or taken away', () => {
    for (const phase of ['up', 'cancel'] as const) {
      const { wheel, car, run } = onTheStreet();
      wheel.input(pointer('down', 200));
      wheel.input(pointer('move', 270));
      run(0.2);
      expect(car.slide).toBe(1);
      wheel.input(pointer(phase, 270));
      expect(wheel.ring).toBeNull();
      run(1 / 60);
      expect(car.slide).toBe(0);
    }
  });

  it('takes its anchor along beyond 64 px, so that coming back answers at once', () => {
    const wheel = createWheel();
    wheel.input(pointer('down', 100));
    wheel.input(pointer('move', 300));
    expect(wheel.ring).toMatchObject({ x: 300 - THUMB.px, pull: THUMB.px });
    expect(wheel.step().pull).toBe(100);
    wheel.input(pointer('move', 300 - THUMB.px));
    expect(wheel.step().pull).toBe(0);
    wheel.input(pointer('move', 300 - 2 * THUMB.px));
    expect(wheel.step().pull).toBe(-100);
  });

  it('is not disturbed by a second finger, which does not take its place either', () => {
    const wheel = createWheel();
    wheel.input(pointer('down', 100, 0));
    wheel.input(pointer('move', 132, 0));
    for (const phase of ['down', 'move', 'up'] as const) {
      wheel.input(pointer(phase, 260, 1));
      expect(wheel.step().pull).toBe(50);
    }
    wheel.input(pointer('down', 260, 1));
    wheel.input(pointer('up', 132, 0));
    wheel.input(pointer('move', 200, 1));
    expect(wheel.step().pull).toBe(0);
    // The finger that stays can be put down again, whatever its number.
    wheel.input(pointer('up', 200, 1));
    wheel.input(pointer('down', 200, 1));
    wheel.input(pointer('move', 264, 1));
    expect(wheel.step().pull).toBe(100);
  });

  it('is not the mouse that only goes by', () => {
    const wheel = createWheel();
    wheel.input(pointer('move', 300));
    expect(wheel.step().pull).toBe(0);
  });
});

describe('the keys', () => {
  it('steer fully in a tenth of a second, never slide, and come back at once', () => {
    const { wheel, car, run } = onTheStreet();
    wheel.input(key('right'));
    run(0.1);
    expect(wheel.step().pull).toBe(Math.round(THUMB.full * 100));
    run(1);
    expect(car.slide).toBe(0);
    expect(wheel.ring!.y).toBeLessThan(VIEW.height - THUMB.px);
    wheel.input(key('left')); // the latest one wins
    run(0.1);
    expect(wheel.step().pull).toBe(-Math.round(THUMB.full * 100));
    wheel.input(key('left', 'up'));
    run(0.2);
    expect(wheel.step().pull).toBeGreaterThan(0);
    wheel.input(key('right', 'up'));
    expect(wheel.step().pull).toBe(0);
    expect(wheel.ring).toBeNull();
  });

  it('slide to the side of the arrow while Space is held, and the other arrow only holds it back', () => {
    const { wheel, car, run } = onTheStreet();
    wheel.input(key('left'));
    wheel.input(key('primary'));
    run(0.1);
    expect(car.slide).toBe(-1);
    wheel.input(key('left', 'up'));
    wheel.input(key('right'));
    run(0.3);
    expect(car.slide).toBe(-1);
    wheel.input(key('primary', 'up'));
    run(1 / 60);
    expect(car.slide).toBe(0);
  });

  it('do not slide with Space alone', () => {
    const { wheel, car, run } = onTheStreet();
    wheel.input(key('primary'));
    run(0.5);
    expect(car.slide).toBe(0);
    expect(car.nose).toBeCloseTo(0, 1);
  });
});
