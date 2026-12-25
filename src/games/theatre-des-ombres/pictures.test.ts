import { expect, it } from 'vitest';
import { LANGUAGES, speak } from '../../core/i18n';
import { createRecordingRenderer } from '../../core/testing';
import type { Scenario } from '../../narrative/format';
import { faded } from '../../narrative/paint';
import { VIEW } from '../../narrative/picture';
import { readLetters } from '../../narrative/testingLetters';
import { checkPictures } from '../../narrative/testingPictures';
import { gestures } from './gestures';
import later, { FALLEN } from './later';
import more from './laterGestures';
import { icons, PAPER, pictures as first, SHADE } from './pictures';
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

it('writes on the screen and on the slate what the story says is there, in both languages', () => {
  const { ask, reply, hints } = steps.find(({ id }) => id === 'mot')!;
  for (const language of LANGUAGES) {
    speak(language);
    const read = (key: string, known: string[], ...[color, x, y, width, height]: [typeof SHADE, number, number, number, number]) => {
      const r = createRecordingRenderer(VIEW);
      ({ ...first, ...later })[key].draw(r, { has: (id) => known.includes(id), easy: false, time: 60 });
      return readLetters(r.calls, color, { x, y, width, height });
    };
    const shadows = ['ombre-elephant', 'ombre-bateau', 'ombre-cygne'];
    const stage = read('scene', shadows, SHADE, 134, 78, 84, 36);
    const behind = read('derriere', shadows, faded(SHADE, 0.8), 255, 70, 82, 36);
    const small = read('derriere', [...shadows, 'poulies'], faded(SHADE, 0.8), 300, 78, 44, 20);
    const slate = read('scene', [...shadows, 'mot'], PAPER, 285, 63, 52, 44);
    const answer = ask!.slots.map(({ id }) => ask!.words![ask!.answer[id] as string][language]).join('');
    expect([behind, small, slate], language).toEqual([answer, answer, answer]);
    expect([...stage].reverse().join('')).toBe(answer);
    // In each text, every word in capitals is one of the two, and the clue of the stage has what the stage shows.
    const texts = [scenario.facts['mot-scene'].text!, scenario.facts['mot-derriere'].text!, ...steps.find(({ id }) => id === 'ombre-cygne')!.reply!, ...reply!, ...hints!].map((text) => (text as Record<typeof language, string>)[language]);
    expect([...new Set(texts.flatMap((text) => text.match(/\b[A-Z]{3}\b/g) ?? []))].sort()).toEqual([stage, answer].sort());
    expect(texts[0]).toContain(stage);
    expect(texts[2]).toContain(stage);
  }
  speak('fr');
});
