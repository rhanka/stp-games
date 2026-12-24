// The whole story on the table of the engine, each gesture included. The buttons of the page: src/narrative/game.test.ts and play.e2e.ts.
import { expect, it } from 'vitest';
import { tell } from '../../core/i18n';
import type { Scenario } from '../../narrative/format';
import { createRound, type Title } from '../../narrative/game';
import type { Throwing } from '../../narrative/gestures/throw';
import { offers, places, sceneOf, truths } from '../../narrative/rules';
import { gestures } from './gestures';
import later from './later';
import more from './laterGestures';
import { icons, pictures } from './pictures';
import data from './scenario.json';

const scenario = data as unknown as Scenario;

it('goes from the waiting room to the last door, with what the hand does', async () => {
  tell('gare-en-retard/gestures', more);
  const title: Title = { meta: { id: 'gare-en-retard', learning: '' }, scenario, pictures, gestures, hasMoreGestures: true, icons };
  const round = createRound(title, { random: Math.random, options: { chrono: 'oui' }, later: async () => later } as never);
  await Promise.resolve();
  const { table } = round;
  const isDone = (id: string) => truths(table.play.value).has(id);
  /** The gesture of the sheet, as fingers or keys do it. */
  const gesture = () => {
    const open = table.sheet.value;
    if (open?.kind !== 'gesture') return;
    if (open.gesture.kind === 'search') {
      const [{ x, y }] = open.gesture.finds;
      if (open.gesture.how === 'reach') table.playing()!.moveTo(x * 3.6, y * 2.4);
      else {
        const throwing = table.playing() as Throwing;
        // A bad throw first: it costs nothing.
        throwing.moveTo(10, -10);
        throwing.throwIt();
        for (let i = 0; i < 400 && throwing.flying.value; i++) round.update(1 / 60);
        expect([throwing.misses.value, table.found.value.length]).toEqual([1, 0]);
        const good = [...Array(60).keys()].flatMap((a) => [...Array(60).keys()].map((b) => [-a, b])).find(([a, b]) => {
          throwing.moveTo(a, b);
          throwing.throwIt();
          for (let i = 0; i < 400 && throwing.flying.value; i++) round.update(1 / 60);
          return table.found.value.length > 0;
        });
        expect(good, 'a throw that arrives').toBeDefined();
      }
      expect(table.found.value).toHaveLength(1);
    }
    table.complete();
  };
  for (let turns = 0; turns < 60 && !table.ended.value; turns++) {
    for (const step of scenario.bag!) if (!isDone(step.id) && step.uses!.every(isDone)) step.uses!.forEach((thing) => table.hold(thing));
    for (const scene of places(table.play.value).map(({ id }) => id).concat(table.play.value.at)) {
      if (table.ended.value) break;
      if (table.play.value.at !== scene) table.go(scene);
      for (const { step, state: is } of offers(table.play.value)) {
        if (is !== 'open' || table.play.value.at !== scene || (step.uses && !step.uses.every(isDone))) continue;
        step.uses?.forEach((thing) => table.hold(thing));
        table.touch({ step, state: is });
        gesture();
        if (step.ask) table.answer(step, step.ask.answer);
        expect(isDone(step.id), step.id).toBe(true);
      }
    }
  }
  expect(sceneOf(table.play.value).id).toBe('arrivee');
  table.finish();
  expect(round.outcome!.value?.result).toBe('won');
  expect(table.play.value.faults).toEqual([]);
});
