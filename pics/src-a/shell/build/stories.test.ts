import { expect, it } from 'vitest';
import { cutStory, storyInOneLanguage, withoutStory } from './stories';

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

it('leaves to a second file the texts that come after the first page', () => {
  const text = (fr: string) => ({ fr });
  const paged = {
    start: 'a', facts: { early: { name: text('tôt') }, late: { name: text('tard') } },
    scenes: [
      { id: 'a', chapter: 'one', name: text('A'), text: [text('Ici.'), { ...text('De retour.'), when: ['late'] }], steps: [{ id: 'look', label: text('Voir'), gives: ['early'] }, { id: 'turn', label: text('Tourner'), needs: ['early'], reply: [text('Ça tourne.')], to: 'b' }] },
      { id: 'b', chapter: 'one', text: [text('Là-bas.')], gives: ['late'] },
    ],
    play: { page: ['b'], moves: {} },
  };
  const { story, texts } = cutStory(JSON.stringify(paged), 'fr');
  expect(texts).toEqual(['tard', 'De retour.', 'Ça tourne.', 'Là-bas.'].sort((a, b) => texts!.indexOf(a) - texts!.indexOf(b)));
  const cut = JSON.parse(story);
  expect(cut.play.cut).toEqual(['turn']);
  expect([cut.scenes[0].text[0].fr, cut.scenes[0].steps[1].label.fr, cut.facts.early.name.fr]).toEqual(['Ici.', 'Tourner', 'tôt']);
  expect(texts![cut.scenes[1].text[0].fr]).toBe('Là-bas.');
  expect(cutStory(JSON.stringify({ ...paged, play: {} }), 'fr').texts).toBeNull();
  // A step that is shown locked has its hints in the help from the start; what it asks waits.
  const door = { id: 'door', label: text('Porte'), needs: ['turn'], locked: text('Fermée.'), wrong: text('Non.'), hints: [text('Tourne.')], easy: { wrong: text('Presque.'), hints: [text('Tourne encore.')] } };
  const locked = cutStory(JSON.stringify({ ...paged, scenes: [{ ...paged.scenes[0], steps: [...paged.scenes[0].steps!, door] }, paged.scenes[1]] }), 'fr');
  expect(JSON.parse(locked.story).scenes[0].steps[2]).toMatchObject({ locked: text('Fermée.'), hints: [text('Tourne.')], easy: { hints: [text('Tourne encore.')] } });
  expect(locked.texts!.filter((one) => !texts!.includes(one)).sort()).toEqual(['Non.', 'Presque.']);
  // The same, for a step that is named and leads nowhere else.
  const named = cutStory(JSON.stringify({ ...paged, scenes: [paged.scenes[0], { ...paged.scenes[1], needs: ['turn'] }], play: { after: ['turn'], moves: {} } }), 'fr');
  expect([JSON.parse(named.story).play.cut, named.texts]).toEqual([['turn'], texts]);
});
