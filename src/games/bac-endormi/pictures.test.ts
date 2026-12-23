import { expect, it } from 'vitest';
import { createRecordingRenderer } from '../../core/testing';
import type { Scenario } from '../../narrative/format';
import { ink } from '../../narrative/paint';
import { LEAST, SAFE, VIEW } from '../../narrative/picture';
import { gestureOf } from '../../narrative/moves';
import closer from './later';
import { CLOTHS, icons, pictures as scenes } from './pictures';
import data from './scenario.json';

const scenario = data as unknown as Scenario;
const pictures = { ...scenes, ...closer };
const spotsOf = (key: string) => Object.entries(pictures[key].spots ?? {});

it('has a picture for each scene and for each thing looked at closer, and no other', () => {
  const closer = scenario.scenes.flatMap(({ steps = [] }) => steps.flatMap((step) => {
    const gesture = gestureOf(scenario, step);
    return gesture && 'picture' in gesture ? [gesture.picture] : [];
  }));
  expect(Object.keys(pictures).sort()).toEqual([...new Set([...scenario.scenes.map(({ picture }) => picture!), ...closer])].sort());
  for (const things of [scenario.bag!.flatMap(({ uses = [], gives = [] }) => [...uses, ...gives])]) for (const id of things) expect(icons, id).toHaveProperty(id);
});

it('has a place for each step, wide enough for a finger, inside what every screen shows', () => {
  for (const { picture, steps = [] } of scenario.scenes) {
    expect(spotsOf(picture!).map(([id]) => id).sort(), picture).toEqual(steps.map(({ id }) => id).sort());
    for (const [id, { x, y, width, height }] of spotsOf(picture!)) {
      expect(Math.min(width, height), id).toBeGreaterThanOrEqual(LEAST);
      expect([x >= SAFE.x, y >= SAFE.y, x + width <= SAFE.x + SAFE.width, y + height <= SAFE.y + SAFE.height], id).toEqual([true, true, true, true]);
    }
  }
});

it('leaves no place over another one', () => {
  for (const key of Object.keys(pictures)) {
    const spots = spotsOf(key);
    for (const [index, [id, a]] of spots.entries()) for (const [other, b] of spots.slice(index + 1)) {
      const apart = a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
      expect(apart, `${id} and ${other}`).toBe(true);
    }
  }
});

it('draws every picture at every moment, without a text', () => {
  const facts = [new Set<string>(), new Set(scenario.scenes.flatMap(({ steps = [] }) => steps.flatMap(({ id, gives = [] }) => [id, ...gives])))];
  for (const [key, picture] of Object.entries(pictures)) for (const known of facts) for (const time of [0, 0.5, 9, 60]) {
    const r = createRecordingRenderer(VIEW);
    picture.draw(r, { has: (id) => known.has(id), time });
    expect(r.texts(), key).toEqual([]);
    expect(r.calls.length, key).toBeGreaterThan(20);
    for (const call of r.calls) expect(JSON.stringify(call), key).not.toMatch(/null/); // NaN and Infinity
  }
});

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
