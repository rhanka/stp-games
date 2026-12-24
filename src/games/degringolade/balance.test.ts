import { expect, it } from 'vitest';
import './testCircuit';
import { type Hand, raceOfHand, type Told } from './testHands';

const mean = (all: readonly Told[], of: (told: Told) => number) => all.reduce((sum, told) => sum + of(told), 0) / all.length;
const races = (who: Hand) => (['paris', 'paris1900', 'plage', 'jungle', 'col'] as const).flatMap((circuit) => [1, 2, 3, 4].map((seed) => raceOfHand(who, circuit, 'normal', seed)));

it('can be won at the speed that is offered first, pays a slide, and leaves nobody at the end each time', () => {
  const [weak, good] = [races('weak'), races('good')];
  expect(mean(weak, ({ place }) => place)).toBeLessThan(5);
  expect(mean(weak, ({ place }) => (place > 5 ? 1 : 0))).toBeLessThan(0.45);
  expect(mean(good, ({ place }) => place)).toBeLessThan(mean(weak, ({ place }) => place) - 0.5);
  expect(mean(good, ({ place }) => (place === 1 ? 1 : 0))).toBeGreaterThan(0.15);
  // A slide held to its sparks is worth some seconds over three laps.
  expect(mean(good, ({ stages }) => stages)).toBeGreaterThan(7);
  expect(mean(weak, ({ time }) => time) - mean(good, ({ time }) => time)).toBeGreaterThan(2);
  // And the road is not empty.
  for (const all of [weak, good]) expect(mean(all, ({ alone }) => alone)).toBeLessThan(0.3);
}, 120_000);
