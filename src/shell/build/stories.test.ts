import { expect, it } from 'vitest';
import { storyInOneLanguage, withoutStory } from './stories';

const story = { id: 'x', title: { fr: 'Le bac', en: 'The ferry' }, when: { fr: 'seul' }, play: { moves: { tour: { kind: 'set', gesture: 'turn', parts: ['wheel'], sees: 'a', hears: 'b', right: { turns: 2 }, text: { fr: 'Tourne', en: 'Turn' } } } } };

it('keeps one language of a story, without the notes on its gestures', () => {
  expect(JSON.parse(storyInOneLanguage(JSON.stringify(story), 'en'))).toEqual({
    id: 'x', title: { en: 'The ferry' }, when: { fr: 'seul' }, play: { moves: { tour: { kind: 'set', right: { turns: 2 }, text: { en: 'Turn' } } } },
  });
});

const games = import.meta.glob<string>('../../games/*/index.ts', { query: '?raw', import: 'default', eager: true });
const stories = Object.keys(import.meta.glob('../../games/*/scenario.json')).map((path) => path.split('/').at(-2)!);

it('takes the story out of each game that has one', () => {
  expect(stories).toContain('bac-endormi');
  for (const id of stories) {
    const code = withoutStory(games[`../../games/${id}/index.ts`], id);
    expect(code).not.toContain('scenario.json');
    expect(code).toContain(`toldOf("${id}/scenario")`);
  }
});
