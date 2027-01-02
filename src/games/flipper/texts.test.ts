import { expect, it } from 'vitest';
import { resolve } from 'node:path';
import { frenchFaults, sentencesOf } from '../../core/testing';
import { worded } from '../../core/words';
import { wordsOf } from '../../shell/build/languages';
import { TABLE_NAMES, TABLES } from './tables';
import { READY } from './tables/ready';
import { STORIES } from './stories';
import { en as showEn, fr as showFr } from './stories/show';
import { en, fr } from './texts';

const [reference] = Object.values(import.meta.glob<Record<string, any>>('../../../docs/design/pinball/texts.mjs', { eager: true }));
const LANGS = ['fr', 'en'] as const;
const COMMON = { fr, en };

// The French of the reference still says "vous": only its English is compared.
it('tells every story of the reference', () => {
  const english = (stories: Record<string, any>) => Object.fromEntries(Object.entries(stories).map(([name, { en }]) => [name, en]));
  expect(english(STORIES)).toEqual(english(reference.STORIES));
});

it('says what the reference says, with any number', () => {
  const { status, ended } = COMMON.en;
  const { status: examples, ended: last } = reference.COMMON.en;
  const { chest, fort } = STORIES['treasure-island'].en.steps;
  expect({ ready: worded(status.ready(2, 3)), step: status.step(chest.name, 1, 3), saved: status.saved, lost: status.lost(2), last: status.lost(1) }).toEqual(examples);
  expect(ended(fort.name)).toBe(last);
});

it.each(LANGS)('has every text in %s, short enough', (lang) => {
  const wrong: string[] = [];
  const most = (text: string | undefined, limit: number, where: string) => {
    if (!text) wrong.push(`${where}: missing`);
    else if (text.length > limit) wrong.push(`${where}: ${text.length} characters, ${limit} at most: ${text}`);
  };
  const { tutorial, status } = COMMON[lang];
  expect(tutorial).toHaveLength(6);
  for (const { text, keys } of tutorial) for (const t of keys === undefined ? [text] : [text, keys]) most(t, 60, 'tutorial');
  for (const t of [...status.ready(5, 5), status.saved, status.lost(4), status.lost(1)]) most(t, 38, 'status');
  for (const name of TABLE_NAMES) {
    const story = STORIES[name][lang];
    const { story: steps } = TABLES[name];
    most(story.title, 40, `${name} title`);
    most(story.from, 60, `${name} from`);
    most(story.told, 60, `${name} told`);
    expect(Object.keys(story.steps), name).toEqual(steps.map((s) => s.id));
    steps.forEach((step, i) => {
      const t = story.steps[step.id];
      const where = `${name} ${step.id}`;
      most(t.name, 26, `${where} name`);
      most(status.step(t.name, 5, 5), 38, `${where} status`);
      if (i < steps.length - 1) most(t.done, 60, `${where} done`);
      const goals = typeof t.goal === 'string' ? [t.goal] : t.goal;
      if (goals.length > 1 && (!step.inOrder || goals.length !== step.goals.length)) wrong.push(`${where}: ${goals.length} sentences for ${step.goals.length} goals`);
      for (const g of goals) most(g, 60, `${where} goal`);
    });
  }
  expect(wrong).toEqual([]);
});

// The stories of the tables to come, and the sentences with a number or a name: src/shell/helpWords.test.ts sees the rest, as for every game.
it('speaks the French of the site in every story', () => {
  const { status, ended } = COMMON.fr;
  const texts = [TABLE_NAMES.map((name) => STORIES[name].fr), showFr, status.ready(2, 3), status.step('Le fortin', 1, 4), status.lost(2), status.lost(1), ended('Le fortin')];
  expect(sentencesOf(texts).length).toBeGreaterThan(100);
  expect(frenchFaults(texts)).toEqual([]);
  const ready = READY.map(({ value }) => value);
  for (const show of [showFr, showEn]) {
    expect(Object.keys(show.loose)).toEqual(ready);
    expect(Object.keys(show.final)).toEqual(ready);
  }
});

it('puts stories/show.ts in the late language chunk and isolates each part story', async () => {
  const words = await wordsOf(resolve(import.meta.dirname, '../..'));
  expect(words.get('flipper')).toEqual(['games/flipper/texts.ts']);
  expect(words.get('flipper/mille-et-une-nuits')).toEqual(['games/flipper/stories/arabian-nights.ts']);
  expect(words.get('flipper/livre-de-la-jungle')).toEqual(['games/flipper/stories/jungle-book.ts']);
  expect(words.get('flipper/hansel-et-gretel')).toEqual(['games/flipper/stories/hansel-and-gretel.ts']);
  expect(words.get('flipper/belle-au-bois-dormant')).toEqual(['games/flipper/stories/sleeping-beauty.ts']);
  expect(words.get('flipper/thesee-et-le-minotaure')).toEqual(['games/flipper/stories/theseus.ts']);
  expect(words.get('flipper/magicien-d-oz')).toEqual(['games/flipper/stories/magicien-d-oz.ts']);
  expect(words.get('flipper/jack-et-le-haricot')).toEqual(['games/flipper/stories/jack-et-le-haricot.ts']);
  expect(words.get('flipper/momotaro')).toEqual(['games/flipper/stories/momotaro.ts']);
  expect(words.get('flipper/later.ts')).toEqual(['games/flipper/stories/show.ts']);
});
