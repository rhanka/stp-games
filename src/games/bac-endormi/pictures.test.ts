import { expect, it } from 'vitest';
import { createRecordingRenderer } from '../../core/testing';
import type { Scenario } from '../../narrative/format';
import { LEAST, SAFE, VIEW } from '../../narrative/picture';
import { gestureOf } from '../../narrative/moves';
import { pictures, icons } from './pictures';
import data from './scenario.json';

const scenario = data as unknown as Scenario;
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
