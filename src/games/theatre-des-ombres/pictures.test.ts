import { expect, it } from 'vitest';
import { createRecordingRenderer } from '../../core/testing';
import type { Scenario } from '../../narrative/format';
import { VIEW } from '../../narrative/picture';
import { checkPictures } from '../../narrative/testingPictures';
import { gestures } from './gestures';
import later, { FALLEN } from './later';
import more from './laterGestures';
import { icons, pictures as first } from './pictures';
import data from './scenario.json';
import { elephant } from './stages';
import { walls } from './walls';

const scenario = data as unknown as Scenario;
checkPictures(scenario, { ...first, ...later }, icons, { ...gestures, ...more });

const steps = scenario.scenes.flatMap(({ steps: own = [] }) => own);

it('leaves the posters on the floor in no order that helps', () => {
  const { slots, answer } = steps.find(({ id }) => id === 'affiches')!.ask!;
  const order = slots.map(({ id }) => answer[id]).filter((town) => (FALLEN as readonly string[]).includes(town));
  expect(FALLEN).not.toEqual(order);
  expect([...FALLEN].reverse()).not.toEqual(order);
});

it('leaves out of the easy level what only the other one needs', () => {
  const known = new Set(['ombre-elephant', 'ombre-bateau', 'ombre-cygne']);
  const count = (key: string, easy: boolean) => {
    const r = createRecordingRenderer(VIEW);
    ({ ...first, ...later })[key].draw(r, { has: (id) => known.has(id), easy, time: 60 });
    return r.calls.length;
  };
  // The notebook that falls, the paper under the wardrobe, the poster and the box.
  for (const key of ['scene', 'reserve', 'cabine']) expect(count(key, true), key).toBeLessThan(count(key, false));
});

it('has a wall for each step of shadows, and no other', () => {
  const asked = Object.values(scenario.play!.moves!).flatMap((move) => (move.kind === 'shadow' ? [move.stage, move.easy?.stage] : [])).filter(Boolean);
  expect(Object.keys({ elephant, ...walls }).sort()).toEqual([...new Set(asked)].sort());
});

it('draws each thing of the bag and each option', () => {
  const handles = steps.find(({ id }) => id === 'poulies')!.ask!.slots.map(({ id }) => id);
  const options = ['affiches', 'loge', 'coups'].flatMap((id) => steps.find((step) => step.id === id)!.ask!.options ?? []);
  const things = Object.entries(scenario.facts).filter(([, { type }]) => type === 'thing').map(([id]) => id);
  for (const id of [...things, ...options, ...handles]) expect(icons, id).toHaveProperty(id);
});
