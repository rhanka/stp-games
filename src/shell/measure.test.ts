import { expect, it } from 'vitest';
import { createMeasure, wantsMeasure } from './measure';

it('is asked for in the address only', () => {
  expect(['?mesure', '?a=1&mesure=1', '', '?mesures', undefined].map(wantsMeasure)).toEqual([true, true, false, false, false]);
});

it('counts from the first touch of a picture to the next picture of the browser, and the pictures of a second', () => {
  const measure = createMeasure();
  expect(measure.text()).toBe('– images/s · toucher : –');
  for (let i = 0; i <= 60; i++) {
    const at = i * 20;
    measure.shown(at);
    if (i % 2) {
      measure.touched(at - 9);
      measure.touched(at - 2);
    }
    measure.drawn();
  }
  expect(measure.text()).toBe('50 images/s · toucher : 29 ms, au pire 29 ms');
  // After a pause it starts again.
  measure.shown(9000);
  measure.shown(9010);
  expect(measure.text()).toMatch(/^100 images/);
});

it('gives the middle one and the worst one', () => {
  const measure = createMeasure();
  [10, 80, 20].forEach((delay, i) => {
    measure.touched(i * 1000);
    measure.drawn();
    measure.shown(i * 1000 + delay);
  });
  expect(measure.text()).toMatch(/toucher : 20 ms, au pire 80 ms$/);
});
