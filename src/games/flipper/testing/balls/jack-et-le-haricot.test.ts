import { expect } from 'vitest';
import { compile } from '../../physics';
import table from '../../tables/jack-et-le-haricot';
import { testMultiballSeries, testRampLight } from './series';

const worlds = { calm: compile(table, 'calm'), classic: compile(table), quick: compile(table, 'quick') };
testRampLight('jack-et-le-haricot', worlds.classic);

for (const [level, who] of [['calm', 'child'], ['classic', 'adult'], ['quick', 'fan']] as const) {
  // Play the story until the ramp is ready, then aim for the waiting ball.
  testMultiballSeries(`reaches late multiball on Jack at ${level}`, worlds[level], who, (totals) => {
    // A round lost before the gate never had a shot at multiball. Guard both rates.
    expect(totals.reachedGate, JSON.stringify(totals)).toBeGreaterThanOrEqual(80);
    expect(totals.multiball, JSON.stringify(totals)).toBeGreaterThanOrEqual(Math.ceil(totals.reachedGate * 5 / 6));
  }, true);
}
