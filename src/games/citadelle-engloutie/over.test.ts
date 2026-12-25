import { expect, it } from 'vitest';
import { createRecordingRenderer } from '../../core/testing';
import { ROOMS } from './deeper';
import { createDive } from './dive';
import { createFramer } from './framing';
import { drawGauge, gaugeOf } from './over';
import type { RoomId } from './rooms';
import { INK } from './theme';

/** Where the mark of the diver is on the gauge when she is at this height, and the ends of the gauge. */
const markAt = (id: RoomId, y: number) => {
  const dive = createDive(ROOMS.find((room) => room.id === id)!, 'vif');
  const { width, height } = dive.level;
  const framer = createFramer(width, height);
  const size = { width: 360, height: 540 };
  const gauge = gaugeOf(framer.now, size, false, 1, dive.level);
  dive.state.hero.y = y;
  const r = createRecordingRenderer(size);
  drawGauge(r, dive, dive.state, gauge);
  const marks = r.calls.filter(({ method, args }) => method === 'poly' && args[1] === INK.lantern).map(({ args }) => (args[0] as number[])[1]);
  return { marks, gauge };
};
it('shows on the gauge how high she is in a room that is higher than the view, and only there', () => {
  const [low, middle, high] = [1, 9, 17].map((y) => markAt('puits', y));
  expect([low, middle, high].map(({ marks }) => marks.length)).toEqual([1, 1, 1]);
  expect(low.marks[0]).toBeCloseTo(low.gauge.bottom, 5);
  expect(middle.marks[0]).toBeLessThan(low.marks[0] - 20);
  expect(high.marks[0]).toBeLessThan(middle.marks[0] - 20);
  expect(high.marks[0]).toBeGreaterThanOrEqual(high.gauge.top);
  expect(markAt('bassins', 5).marks).toEqual([]);
});
