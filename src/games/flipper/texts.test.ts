import { describe, expect, it } from 'vitest';
import { rulesFor } from '../../core/words';
import game from './index';
import { TABLE_NAMES, TABLES } from './tables';
import { STORIES } from './stories';
import { COMMON } from './texts';

const [reference] = Object.values(import.meta.glob<Record<string, any>>('../../../docs/design/pinball/texts.mjs', { eager: true }));
const LANGS = ['fr', 'en'] as const;

// The French of the reference still says "vous": only its English is compared.
it('tells the ten stories of the reference', () => {
  const english = (stories: Record<string, any>) => Object.fromEntries(Object.entries(stories).map(([name, { en }]) => [name, en]));
  expect(english(STORIES)).toEqual(english(reference.STORIES));
});

it('says what the reference says, with any number', () => {
  const { status, ended, ...rest } = COMMON.en;
  const { status: examples, ended: last, ...others } = reference.COMMON.en;
  expect(rest).toEqual(others);
  const { chest, fort } = STORIES['treasure-island'].en.steps;
  expect({ ready: status.ready(2, 3), step: status.step(chest.name, 1, 3), saved: status.saved, lost: status.lost(2), last: status.lost(1) }).toEqual(examples);
  expect(ended(fort.name)).toBe(last);
});

it.each(LANGS)('has every text in %s, short enough', (lang) => {
  const wrong: string[] = [];
  const most = (text: string | undefined, limit: number, where: string) => {
    if (!text) wrong.push(`${where}: missing`);
    else if (text.length > limit) wrong.push(`${where}: ${text.length} characters, ${limit} at most: ${text}`);
  };
  const { tutorial, status } = COMMON[lang];
  expect(tutorial).toHaveLength(5);
  for (const { text, keys } of tutorial) for (const t of keys === undefined ? [text] : [text, keys]) most(t, 60, 'tutorial');
  for (const t of [status.ready(5, 5), status.saved, status.lost(4), status.lost(1)]) most(t, 38, 'status');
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

/** Every string of a value, however deep; a sentence with a number or a name is said with an example. */
const textsOf = (value: unknown): string[] =>
  typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(textsOf) : [];

describe('the French of the game', () => {
  const { status, ended } = COMMON.fr;
  const { title, summary, learning, rules, options, tutorial } = game.meta;
  const steps = tutorial!.map(({ text, keys }) => ({ text, keys }));
  const texts = textsOf([
    COMMON.fr, TABLE_NAMES.map((name) => STORIES[name].fr), status.ready(2, 3), status.step('Le fortin', 1, 4), status.lost(2), status.lost(1), ended('Le fortin'),
    title, summary, learning, rules, options!.map(({ label, choices }) => [label, choices.map((choice) => choice.label)]), steps,
  ]);

  it('says "tu": no "vous", no verb in -ez', () => {
    const formal = /(?<!\p{L})(?:vous|votre|vos|êtes|(?:re)?dites|(?:re)?faites|(?!(?:chez|assez|nez)(?!\p{L}))\p{L}+ez)(?!\p{L})/iu;
    for (const text of ['Tirez !', 'Il est à vous', 'Présentez-vous', 'Ne lui dites pas']) expect(text).toMatch(formal);
    expect('Chez la grand-mère').not.toMatch(formal);
    expect(texts.length).toBeGreaterThan(100);
    expect(texts.filter((text) => formal.test(text))).toEqual([]);
  });

  it('keeps ":", "!", "?" and ";" on the line of the word before', () => {
    expect(texts.filter((text) => /(?<!\u00a0)[:!?;»]|«(?!\u00a0)/.test(text))).toEqual([]);
  });

  it('names a key only where it speaks of the keyboard', () => {
    const key = /touche [A-Z]|Espace|[Ff]lèche (?:gauche|droite|du )/;
    expect([...rulesFor(rules, 'mouse'), ...steps.map(({ text }) => text)].filter((text) => key.test(text) && !text.startsWith('Au clavier'))).toEqual([]);
  });
});
