/** What the pictures of every scenario have to do. Called at the top of the `pictures.test.ts` of each. */
import { expect, it } from 'vitest';
import { createRecordingRenderer } from '../core/testing';
import type { Scenario } from './format';
import { controlOf, gestureOf, nameOf } from './moves';
import type { Gestures } from './parts';
import { LEAST, type Picture, SAFE, type Seen, VIEW } from './picture';

export function checkPictures(scenario: Scenario, pictures: Readonly<Record<string, Picture>>, icons: Readonly<Record<string, string>>, gestures: Gestures) {
  /** A bench is seen in 3D: src/narrative/gestures/Bench.tsx. */
  const isPicture = ({ id }: { id: string }) => !scenario.play?.benches?.[id];
  const spotsOf = (key: string) => Object.entries(pictures[key].spots ?? {});
  /** A thing that hangs, flies or has arrived: src/narrative/game.ts. */
  const moves: Seen['move'][] = [undefined, { x: 60, y: 90, trail: Array.from({ length: 25 }, (_, i) => [60 + i, 90 - i] as [number, number]), there: false }, { x: 250, y: 100, trail: [[60, 90], [250, 100]], there: true }];

  it('brings the gestures of its story, and no other', () => {
    const needed: string[] = scenario.scenes.flatMap(({ steps = [] }) => steps.flatMap((step) => {
      const gesture = gestureOf(scenario, step);
      if (gesture) return gesture.kind === 'look' ? [] : [nameOf(gesture)];
      return (step.ask && controlOf(step.ask, scenario.play?.moves?.[step.id])) ?? [];
    }));
    if (scenario.play?.airs) needed.push('airs');
    if (scenario.play?.benches) needed.push('bench');
    expect(Object.keys(gestures).sort()).toEqual([...new Set(needed)].sort());
  });

  it('has a picture for each scene and for each thing looked at closer, and no other', () => {
    const closer = scenario.scenes.flatMap(({ steps = [] }) => steps.flatMap((step) => {
      const gesture = gestureOf(scenario, step);
      return gesture && 'picture' in gesture ? [gesture.picture] : [];
    }));
    expect(Object.keys(pictures).sort()).toEqual([...new Set([...scenario.scenes.filter(isPicture).map(({ picture }) => picture!), ...closer])].sort());
    for (const things of [scenario.bag!.flatMap(({ uses = [], gives = [] }) => [...uses, ...gives])]) for (const id of things) expect(icons, id).toHaveProperty(id);
  });

  it('has a place for each step, wide enough for a finger, inside what every screen shows', () => {
    for (const { picture, steps = [] } of scenario.scenes.filter(isPicture)) {
      expect(spotsOf(picture!).map(([id]) => id).sort(), picture).toEqual(steps.map(({ id }) => id).sort());
      for (const [id, { x, y, width, height }] of spotsOf(picture!)) {
        expect(Math.min(width, height), id).toBeGreaterThanOrEqual(LEAST);
        expect([x >= SAFE.x, y >= SAFE.y, x + width <= SAFE.x + SAFE.width, y + height <= SAFE.y + SAFE.height], id).toEqual([true, true, true, true]);
      }
    }
  });

  it('leaves no place over another one, but for a step that takes the very place of an earlier one', () => {
    for (const key of Object.keys(pictures)) {
      const spots = spotsOf(key);
      for (const [index, [id, a]] of spots.entries()) for (const [other, b] of spots.slice(index + 1)) {
        if (a === b) continue; // the engine shows one of the two: `latest` in game.ts
      const apart = a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
        expect(apart, `${id} and ${other}`).toBe(true);
      }
    }
  });

  it('draws every picture at every moment, without a text', () => {
    const facts = [new Set<string>(), new Set(scenario.scenes.flatMap(({ steps = [] }) => steps.flatMap(({ id, gives = [] }) => [id, ...gives])))];
    for (const [key, picture] of Object.entries(pictures)) for (const known of facts) for (const move of moves) for (const time of [0, 0.5, 9, 60]) {
      const r = createRecordingRenderer(VIEW);
      picture.draw(r, { has: (id) => known.has(id), time, move });
      expect(r.texts(), key).toEqual([]);
      expect(r.calls.length, key).toBeGreaterThan(20);
      for (const call of r.calls) expect(JSON.stringify(call), key).not.toMatch(/null/); // NaN and Infinity
    }
  });
}
