import { describe, expect, it } from 'vitest';
import { spokenFaults } from '../../voice/check';
import { HELP_LIMIT } from '../../core/testing';
import type { Spoken } from '../../voice/texts';
import { STEPS } from './method';
import { LESSONS } from './lessons';
import { CUBIES, placesOf, SOLVED } from './rules';
import { en, fr, type Texts } from './texts';
import { spokenOf, voice } from './voice';

const pieces = CUBIES.map((at) => placesOf(at).map((place) => SOLVED[place]));
const named = (t: Texts, colors: readonly number[]) => colors.map((color) => t.colors[color]);
/** Every message that a round can show, alone or with the other sentence of its kind. */
const all: Spoken[] = [
  voice.start,
  ...(['goal', 'back', 'looking', 'looked', 'solved', 'done', 'puzzleDone', 'puzzleOver', 'puzzleFar', 'daily'] as const).map((key) => spokenOf((t) => t[key])),
  ...(['taken', 'nothing', 'wrongWay', 'wrongLayer', 'around', 'takeBack', 'shown', 'near'] as const).map((key) => spokenOf((t) => [t[key]])),
  ...STEPS.flatMap((step) => [0, 1, 2, 3, 4].map((right) => spokenOf((t) => t.where(step, right)))),
  ...LESSONS.flatMap((id) => (['watch', 'alone'] as const).map((part) => spokenOf((t) => t.lesson[id][part]))),
  ...(Object.keys(fr.see) as (keyof Texts['see'])[]).map((kind) => spokenOf((t) => [t.see[kind], t.todo[kind]])),
  ...Object.keys(fr.turn).flatMap((letter) => [0, 1, 2].map((way) => spokenOf((t) => [t.turn[letter][way]]))),
  ...pieces.flatMap((colors) => [spokenOf((t) => [t.look(named(t, colors))]), spokenOf((t) => t.first.find(named(t, colors))), spokenOf((t) => t.first.is(named(t, colors)))]),
  ...(['centres', 'edges', 'corners'] as const).map((key) => spokenOf((t) => t.first[key])),
  ...[0, 1, 2].map((kind) => spokenOf((t) => [t.first.touch[kind]])),
  spokenOf((t) => [t.first.yes]),
  ...[1, 2, 3, 4].map((count) => spokenOf((t) => t.puzzle(count))),
];

describe('the sentences', () => {
  it('can all be said by the voice of a device, in both languages', () => {
    expect(all.length).toBeGreaterThan(180);
    expect(all.flatMap((spoken) => spokenFaults(spoken))).toEqual([]);
  });

  it('fit in the message of the page: the second one is the help of the moment', () => {
    for (const spoken of all) for (const [, second = ''] of [spoken.fr, spoken.en]) expect(second.length, second).toBeLessThanOrEqual(HELP_LIMIT);
  });

  it('never write a name that belongs to somebody', () => {
    const banned = new RegExp(['ru', 'bik'].join(''), 'i');
    expect(JSON.stringify([fr, en, all])).not.toMatch(banned);
    const sources = import.meta.glob<string>('./*.ts', { query: '?raw', import: 'default', eager: true });
    expect(Object.keys(sources).length).toBeGreaterThan(10);
    for (const [file, text] of Object.entries(sources)) expect(text, file).not.toMatch(banned);
  });
});
