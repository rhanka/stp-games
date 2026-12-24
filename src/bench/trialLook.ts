/** What the trial shows: the parts of its state, in the order of `places`. */
import type { BenchLook } from './Bench';
import { drawBench, drawSignal, drawTester, LAMPLIGHT } from './tester';
import type { Trial } from './trial';

export const trialLook: BenchLook<Trial> = {
  mood: LAMPLIGHT,
  places: ({ screws, cover, fuse }) => [Number(screws[0]), Number(screws[1]), Number(cover), Number(fuse !== 'tester'), Number(fuse === 'lamp')],
  draw(r3, thing, [left, right, cover, out, inLamp]) {
    drawBench(r3);
    if (thing === 'tester') drawTester(r3, { screws: [left, right], cover, fuse: out });
    else drawSignal(r3, { fuse: inLamp, lit: Math.max(0, inLamp * 4 - 3) });
  },
  lamps: (thing, places) => (thing === 'signal' && places[4] > 0.75 ? [{ at: [0, 1.15, -0.3], color: [2.2, 1, 0.28], reach: 1.1 }] : []),
};
