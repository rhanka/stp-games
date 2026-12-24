import { expect, it } from 'vitest';
import { createRecordingRenderer } from '../../core/testing';
import type { Scenario } from '../../narrative/format';
import { ink } from '../../narrative/paint';
import { VIEW } from '../../narrative/picture';
import { checkPictures } from '../../narrative/testingPictures';
import { gestures } from './gestures';
import later, { STICKERS, TANKS, TAPS, VIEWS } from './later';
import more from './laterGestures';
import { CUPS, GLAZE, icons, pictures as first } from './pictures';
import data from './scenario.json';

const scenario = data as unknown as Scenario;
const pictures = { ...first, ...later };
checkPictures(scenario, pictures, icons, { ...gestures, ...more });

const steps = scenario.scenes.flatMap(({ steps: own = [] }) => own);
const answerOf = (id: string) => {
  const { slots, answer } = steps.find((step) => step.id === id)!.ask!;
  return slots.map((slot) => answer[slot.id]);
};
const isNoAnswer = (drawn: readonly string[], id: string) => {
  expect([...drawn].sort(), id).toEqual([...new Set(answerOf(id))].sort());
  expect(drawn, id).not.toEqual(answerOf(id));
  expect([...drawn].reverse(), id).not.toEqual(answerOf(id));
};

it('draws nothing in the order of an answer before the player has found it', () => {
  isNoAnswer(CUPS, 'tasses');
  const r = createRecordingRenderer(VIEW);
  first.buffet.draw(r, { has: () => false, time: 60 });
  const at = (which: string) => Number(r.calls.find((call) => JSON.stringify(call).includes(JSON.stringify(ink(GLAZE[which]))))!.args[0]);
  expect([...CUPS].sort((a, b) => at(a) - at(b))).toEqual([...CUPS]);
  // The edges of the stickers tell the order, and neither side of the suitcase does.
  for (const axis of [1, 2] as const) isNoAnswer([...STICKERS].sort((a, b) => a[axis] - b[axis]).map(([which]) => which), 'valise');
  expect(VIEWS).toHaveLength(answerOf('noms').length);
});

it('draws the tanks as the story tells them', () => {
  const { full, of } = scenario.play!.moves!.vannes.weighs!;
  expect(Object.fromEntries(TANKS)).toEqual(of);
  expect(Object.values(of).reduce((sum, one) => sum + one, 0)).toBe(full);
  expect(TAPS.map(([which]) => which)).toEqual(steps.find(({ id }) => id === 'vannes')!.ask!.slots.map(({ id }) => id));
  expect(TANKS.map(([which]) => which)).not.toEqual(TAPS.map(([which]) => which));
});
