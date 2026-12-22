import { computed, signal } from '@preact/signals';
import { expect, it } from 'vitest';
import type { GameModule, Outcome } from './contract';
import { checkLanguages, isTranslated, looksFrench } from './languageCheck';

/** A game of one tap. `english` is what its author wrote for the English version. */
function game(english: { status: string; canvas: string; message: string }): GameModule {
  const texts = { fr: { status: 'À vous de jouer.', canvas: 'Un point', message: 'C’est fini.' }, en: english };
  return {
    meta: {
      id: 'demo', title: { fr: 'Démo', en: 'Demo' }, summary: { fr: 'Un essai.', en: 'A trial.' }, learning: { fr: 'Rien.', en: 'Nothing.' },
      rules: [{ fr: 'Touchez.', en: 'Tap.' }], players: 1, view: { width: 100, height: 100 },
    },
    create({ language }) {
      const outcome = signal<Outcome | null>(null);
      return {
        status: computed(() => texts[language.value].status), score: signal(null), outcome,
        input: () => { outcome.value = { result: 'finished', message: texts[language.value].message }; },
        update: () => {},
        render: (r) => r.text(texts[language.value].canvas, 50, 50, 12, r.theme.text),
        dispose: () => {},
      };
    },
  };
}
const good = { status: 'Your turn.', canvas: 'One point', message: 'All done.' };

it.each(['Niveau 2', 'Bravo ! Encore', 'Score : 5', 'Touchez ici', 'Égalité', 'L’eau', 'au tour d’Anna'])('sees French in "%s"', (text) => {
  expect(looksFrench(text)).toBe(true);
});

it.each(['It’s your turn!', 'Level 2: go!', 'Don’t stop', 'Chain ×2: +100 points.', '5,760', 'I’m ready'])('accepts "%s"', (text) => {
  expect(looksFrench(text)).toBe(false);
});

it('accepts a translated game, and finds each kind of mistake', () => {
  expect(isTranslated(game(good))).toBe(true);
  expect(checkLanguages(game(good))).toEqual([]);
  expect(checkLanguages(game({ ...good, status: 'À vous de jouer.' }))).toEqual([
    'status: does not follow the language: À vous de jouer.',
    'status: French in the English version: À vous de jouer.',
  ]);
  expect(checkLanguages(game({ ...good, status: 'x'.repeat(39) }))).toEqual([`status longer than 38 characters: ${'x'.repeat(39)}`]);
  expect(checkLanguages(game({ ...good, canvas: 'Un point' }))).toEqual(['canvas: French in the English version: Un point']);
  expect(checkLanguages(game({ ...good, canvas: 'A very long line' }))).toEqual(['en: drawn text wider than the view: A very long line']);
  expect(checkLanguages(game({ ...good, message: 'C’est fini.' }))).toEqual(['outcome: French in the English version: C’est fini.']);
});

it('compares the texts of texts.ts, and reports metadata in French only', () => {
  const texts = { fr: { status: { start: 'Partez.' }, names: ['Un', 'Deux'] }, en: { status: { start: '' }, names: ['One'] } };
  expect(checkLanguages(game(good), texts)).toEqual([
    'texts.ts, status.start: empty text',
    'texts.ts, names.1: empty text',
    'texts.ts: not the same number of texts in both languages',
  ]);
  const { meta, create } = game(good);
  const partial: GameModule = { meta: { ...meta, title: 'Démo' }, create };
  expect(isTranslated(partial)).toBe(false);
  expect(checkLanguages(partial)).toEqual(['metadata: only in French: Démo']);
});
