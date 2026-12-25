import { expect, it } from 'vitest';
import { createRecordingRenderer } from '../../core/testing';
import type { Scenario } from '../../narrative/format';
import { ink } from '../../narrative/paint';
import { VIEW } from '../../narrative/picture';
import { checkPictures } from '../../narrative/testingPictures';
import { gestures } from './gestures';
import closer from './later';
import more from './laterGestures';
import { CLOTHS, icons, pictures as scenes } from './pictures';
import data from './scenario.json';

const scenario = data as unknown as Scenario;
const pictures = { ...scenes, ...closer };
checkPictures(scenario, pictures, icons, { ...gestures, ...more });

it('never draws the flags in the order of the answer, before the player has found it', () => {
  const { slots, answer } = scenario.scenes.flatMap(({ steps = [] }) => steps).find(({ id }) => id === 'mat')!.ask!;
  const right = slots.map(({ id }) => answer[id]);
  const seen = Object.entries(pictures).map(([key, picture]) => {
    const r = createRecordingRenderer(VIEW);
    picture.draw(r, { has: () => false, time: 60 });
    // Where each cloth is, from its own colour.
    const places = right.flatMap((which) => {
      const call = r.calls.find((one) => one.method === 'rect' && JSON.stringify(one).includes(JSON.stringify(ink(CLOTHS[which]))));
      return call ? [{ which, x: Number(call.args[0]), y: Number(call.args[1]) }] : [];
    });
    return { key, places };
  }).filter(({ places }) => places.length > 1);
  expect(seen.map(({ key, places }) => [key, places.length])).toEqual([['four', 4]]);
  for (const { places } of seen) for (const axis of ['x', 'y'] as const) {
    const order = [...places].sort((a, b) => a[axis] - b[axis]).map(({ which }) => which);
    expect(order).not.toEqual(right);
    expect(order).not.toEqual([...right].reverse());
  }
});
