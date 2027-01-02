import { expect, it } from 'vitest';
import { FIRST, LEVELS } from './levels';
import { raceOfHand, type Skill, type Style, type Told } from './testHands';
import type { RaceOptions } from './race';

const mean = (list: readonly number[]) => list.reduce((a, b) => a + b, 0) / list.length;
const races = (count: number, who: Skill, style: Style, options: RaceOptions): Told[] => Array.from({ length: count }, (_, i) => raceOfHand(who, style, i + 1, options));
const upTo = (place: number, told: readonly Told[]) => told.filter((one) => one.place <= place).length;
const time = (told: readonly Told[]) => mean(told.map((one) => one.time));

it('lets who only steers win now and then at the easy level, and reach the podium at the middle one', () => {
  expect(upTo(1, races(24, 'middle', 'steers', LEVELS.tranquille))).toBeGreaterThanOrEqual(3);
  expect(upTo(3, races(24, 'middle', 'steers', LEVELS.vif))).toBeGreaterThanOrEqual(3);
}, 60_000);

it('pays figures and blasts: at least four seconds and one place', () => {
  for (const who of ['middle', 'good'] as const) {
    const [plain, all] = (['steers', 'all'] as const).map((style) => races(16, who, style, LEVELS.vif));
    expect(time(plain) - time(all), who).toBeGreaterThan(4);
    expect(mean(plain.map((one) => one.place)) - mean(all.map((one) => one.place)), who).toBeGreaterThan(1);
    expect(mean(all.map((one) => one.falls)), who).toBeLessThan(1.2);
  }
}, 60_000);

it('brings down who does nothing, and who only holds', () => {
  expect(Math.max(...races(6, 'middle', 'nothing', LEVELS.vif).map((one) => one.time))).toBeLessThan(95);
  expect(Math.max(...races(6, 'middle', 'holds', LEVELS.vif).map((one) => one.time))).toBeLessThan(80);
}, 60_000);

it('is kind in the first race, and hard at the last level', () => {
  const first = races(10, 'weak', 'all', FIRST);
  expect(upTo(3, first)).toBe(10);
  expect(first.some((one) => one.tunnel)).toBe(false);
  expect(upTo(1, races(10, 'middle', 'all', LEVELS.feroce))).toBeLessThan(5);
}, 60_000);
