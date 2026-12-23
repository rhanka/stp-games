import { expect, it } from 'vitest';
import { TABLE_NAMES, TABLES } from './tables';
import { STORIES } from './stories';
import { COMMON } from './texts';

const [reference] = Object.values(import.meta.glob<Record<string, any>>('../../../docs/design/pinball/texts.mjs', { eager: true }));
const LANGS = ['fr', 'en'] as const;

it('tells the ten stories of the reference', () => {
  expect(STORIES).toEqual(reference.STORIES);
});

it.each(LANGS)('says in %s what the reference says, with any number', (lang) => {
  const { status, ended, ...rest } = COMMON[lang];
  const { status: examples, ended: last, ...others } = reference.COMMON[lang];
  expect(rest).toEqual(others);
  const { chest, fort } = STORIES['treasure-island'][lang].steps;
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
