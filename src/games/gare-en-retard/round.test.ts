// The whole story on the table of the engine, each gesture included. The buttons of the page: src/narrative/game.test.ts and play.e2e.ts.
import { expect, it } from 'vitest';
import { tell } from '../../core/i18n';
import type { Scenario } from '../../narrative/format';
import { createRound, fill, type Title } from '../../narrative/game';
import type { Throwing } from '../../narrative/gestures/throw';
import { act, begin, offers, places, type Play, sceneOf, truths } from '../../narrative/rules';
import { cutStory, storyInOneLanguage } from '../../shell/build/stories';
import { gestures } from './gestures';
import later from './later';
import more from './laterGestures';
import { icons, pictures } from './pictures';
import data from './scenario.json';

const scenario = data as unknown as Scenario;
const code = JSON.stringify(data);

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

it('starts with the texts of the first part alone, and never shows a hole', () => {
  for (const language of ['fr', 'en']) {
    const { story, texts } = cutStory(storyInOneLanguage(code, language), language);
    const first = JSON.parse(story) as Scenario;
    expect(first.play!.cut).toEqual(['volets']);
    expect(texts!.length).toBeGreaterThan(150);
    const isWhole = (value: unknown, where: string) => expect(JSON.stringify(value) ?? '', where).not.toMatch(new RegExp(`"${language}":\\d`));
    const look = (play: Play) => {
      const seen = truths(play);
      const scene = sceneOf(play);
      isWhole([scene.name, scene.text.filter(({ when }) => !when || when.every((id) => seen.has(id as string)))], scene.id);
      for (const { step } of offers(play)) isWhole([step.label, step.locked], step.id);
      for (const id of seen) isWhole(first.facts[id], id);
      isWhole([first.quests, first.goal, first.chapters, places(play).map(({ name }) => name)], 'around');
    };
    let play = begin(first, true);
    const run = (action: Parameters<typeof act>[1]) => {
      const { play: next, reply } = act(play, action);
      play = next;
      isWhole(reply.paragraphs, JSON.stringify(action));
      look(play);
    };
    look(play);
    run({ type: 'touch', step: 'courir' });
    for (let turns = 0; turns < 20; turns++) {
      for (const { id, uses } of first.bag!) if (!truths(play).has(id) && uses!.every((one) => truths(play).has(one))) run({ type: 'join', things: uses! });
      for (const { id } of places(play)) {
        if (play.at !== id) run({ type: 'go', scene: id });
        for (const { step, state } of offers(play)) {
          if (state !== 'open' || step.id === 'volets' || (step.uses && !step.uses.every((one) => truths(play).has(one)))) continue;
          isWhole([first.play!.moves![step.id], step.hints, step.ask, step.wrong], step.id);
          if (step.ask) run({ type: 'answer', step: step.id, answer: { ...step.ask.answer, [step.ask.slots[0].id]: 'x' } });
          run(step.ask ? { type: 'answer', step: step.id, answer: step.ask.answer } : step.uses ? { type: 'bring', step: step.id, things: step.uses } : { type: 'touch', step: step.id });
        }
      }
    }
    expect(truths(play).has('noms')).toBe(true);
    // The rest puts back every text.
    fill(first, language === 'fr' ? texts! : []);
    if (language === 'fr') expect({ ...first, play: { ...first.play, cut: undefined } }).toEqual({ ...JSON.parse(storyInOneLanguage(code, 'fr')), play: { ...JSON.parse(storyInOneLanguage(code, 'fr')).play, cut: undefined } });
  }
});
