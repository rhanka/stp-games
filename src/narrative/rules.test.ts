import { describe, expect, it } from 'vitest';
import { check } from './check';
import { better, clockText, parseResult, rankOf } from './clock';
import type { Scenario } from './format';
import { act, begin, fromPosition, isRight, joins, known, offers, optionsOf, penalties, places, priceOf, type Play, type PlayAction, quests, ready, resultOf, sceneOf, timeLeft, told, toPosition, truths, wait } from './rules';
import { SAMPLE } from './testing';

const freeze = <T>(value: T): T => {
  if (typeof value === 'object' && value !== null) Object.values(Object.freeze(value)).forEach(freeze);
  return value;
};
/** Every action is given a frozen play: `act` never changes its argument. */
const run = (play: Play, ...actions: PlayAction[]) => actions.reduce((now, action) => act(freeze(now), action).play, play);
const touch = (step: string): PlayAction => ({ type: 'touch', step });
const go = (scene: string): PlayAction => ({ type: 'go', scene });
const code = (moons: string, strokes: string): PlayAction => ({ type: 'answer', step: 'code', answer: { 'nb-lunes': moons, 'nb-coups': strokes } });
const FULL: PlayAction[] = [
  touch('sortir'), touch('bois'), touch('mur'), touch('saluer'), go('coffre-vide'), touch('caisse'), { type: 'join', things: ['fer', 'manche'] },
  go('cour'), { type: 'bring', step: 'porte', things: ['levier'] }, go('cave'), touch('ecouter'), code('3', '2'), go('cour'), touch('monter'),
];
const outside = (timed = true) => run(begin(SAMPLE, timed), touch('sortir'));

it('the sample is a good scenario', () => {
  const { errors, warnings, facts } = check(SAMPLE);
  // It is too short for the length that it says: the test of the clock is about that.
  expect(errors.filter((text) => !text.startsWith('minutes:'))).toEqual([]);
  expect(warnings).toEqual([]);
  expect(facts.puzzles).toBe(3);
});

describe('act', () => {
  it('goes from the start to the ending', () => {
    const end = run(begin(SAMPLE), ...FULL);
    expect(sceneOf(end).ending).toBe('success');
    expect(act(end, touch('bois')).reply.kind).toBe('nothing');
  });

  it('answers a mistake with the first rule that is broken and whose clues are all known', () => {
    const cellar = run(outside(), touch('bois'), go('coffre-vide'), touch('caisse'), { type: 'join', things: ['fer', 'manche'] }, go('cour'), { type: 'bring', step: 'porte', things: ['levier'] }, go('cave'));
    const say = (play: Play) => act(play, code('1', '1')).reply;
    expect(say(cellar)).toMatchObject({ kind: 'wrong', paragraphs: [{ fr: 'Rien ne bouge.' }] });
    const listened = run(cellar, touch('ecouter'));
    expect(say(listened).paragraphs[0].fr).toBe('Compte les coups.');
    expect(ready(listened, SAMPLE.scenes[2].steps![1])).toBe(false);
    const both = run(listened, go('cour'), touch('mur'), go('cave'));
    expect(say(both).paragraphs[0].fr).toBe('Compte les lunes.');
    expect(ready(both, SAMPLE.scenes[2].steps![1])).toBe(true);
    expect(act(both, code('1', '1')).play.log).toBe(both.log);
  });

  it('keeps a thing in the bag until every step that uses it is done', () => {
    const play = run(outside(), touch('bois'), go('coffre-vide'), touch('caisse'));
    expect(known(play, 'thing')).toEqual(['manche', 'fer']);
    const joined = run(play, { type: 'join', things: ['manche', 'fer'] });
    expect(known(joined, 'thing')).toEqual(['levier']);
    expect(joins(joined)).toEqual([]);
    expect(known(run(joined, go('cour'), { type: 'bring', step: 'porte', things: ['levier'] }), 'thing')).toEqual([]);
  });

  it('closes the other answers of a choice, and only them', () => {
    const play = run(outside(), touch('saluer'));
    expect(offers(play).map(({ step }) => step.id)).not.toContain('se-taire');
    expect(act(play, touch('se-taire'))).toMatchObject({ play, reply: { kind: 'nothing' } });
  });

  it('offers what is said to a person wherever this person stands, in a place already seen', () => {
    expect(offers(run(outside(), go('coffre-vide'))).map(({ step }) => step.id)).toContain('saluer');
  });

  it('opens a place when its condition holds', () => {
    const play = outside();
    expect(places(play).map(({ id }) => id)).toEqual(['cour', 'coffre-vide']);
    expect(act(play, go('cave')).reply.kind).toBe('nothing');
  });

  it('tells what is locked, without a price', () => {
    const { play, reply } = act(outside(), touch('monter'));
    expect(reply).toMatchObject({ kind: 'nothing', paragraphs: [{ fr: 'La grille est fermée.' }], penalty: 0 });
    expect(play.faults).toEqual([]);
  });

  it('follows the quests and what people say', () => {
    expect(quests(begin(SAMPLE))).toEqual([]);
    expect(quests(outside())).toMatchObject([{ state: 'open' }]);
    const end = run(outside(), ...FULL.slice(1, 9));
    expect(quests(end)).toMatchObject([{ state: 'done' }]);
    expect([told(outside(), 'nour')!.fr, told(end, 'nour')!.fr]).toEqual(['La tour dort.', 'La porte est ouverte !']);
  });

  it('never offers an option that is a fact still unknown, and takes several right answers', () => {
    const ask = { ...SAMPLE.scenes[2].steps![1].ask!, options: ['1', 'poli'], also: [{ 'nb-lunes': '1', 'nb-coups': '1' }] };
    expect(optionsOf(outside(), ask, ask.slots[0])).toEqual(['1']);
    expect(optionsOf(run(outside(), touch('saluer')), ask, ask.slots[0])).toEqual(['1', 'poli']);
    expect(isRight(ask, { 'nb-lunes': '1', 'nb-coups': '1' })).toBe(true);
  });
});

describe('the clock', () => {
  const bag = () => run(outside(), touch('bois'), go('coffre-vide'), touch('caisse'));

  it('counts one mistake once, says its price at once, and another one again', () => {
    const cellar = run(bag(), { type: 'join', things: ['fer', 'manche'] }, go('cour'), { type: 'bring', step: 'porte', things: ['levier'] }, go('cave'));
    expect(act(cellar, code('1', '1')).reply, 'a clue is missing').toMatchObject({ kind: 'wrong', penalty: 0 });
    const first = act(run(cellar, touch('ecouter'), go('cour'), touch('mur'), go('cave')), code('1', '1'));
    expect(first.reply.penalty).toBe(2);
    const again = act(first.play, code('1', '1'));
    expect(again.reply).toMatchObject({ kind: 'wrong', penalty: 0 });
    expect(penalties(act(again.play, code('1', '2')).play)).toBe(4);
  });

  it('charges a thing that does not fit, and nothing for an empty hand', () => {
    const play = run(bag(), go('cour'));
    expect(act(play, touch('porte')).reply).toMatchObject({ kind: 'nothing', penalty: 0 });
    expect(act(play, { type: 'bring', step: 'porte', things: ['fer'] }).reply).toMatchObject({ kind: 'wrong', penalty: 1 });
  });

  it('gives the hints of a puzzle of another place', () => {
    const away = run(outside(), { type: 'go', scene: 'coffre-vide' });
    expect(away.at).toBe('coffre-vide');
    const { play, reply } = act(away, { type: 'rung', step: 'porte' });
    expect(reply.paragraphs).toHaveLength(1);
    expect(play.rungs).toEqual({ porte: 1 });
    expect(play.at).toBe('coffre-vide');
  });

  it('charges the hints, rung by rung', () => {
    const rung: PlayAction = { type: 'rung', step: 'porte' };
    const costs = [1, 2, 3].map((count) => penalties(run(outside(), ...Array<PlayAction>(count).fill(rung))));
    expect(costs).toEqual([0, 1, 4]);
    expect(act(run(outside(), rung, rung, rung), rung).reply.kind).toBe('nothing');
  });

  it('says what a mistake would really cost: nothing once the step has reached its limit', () => {
    const { most } = SAMPLE.play!.clock!;
    let play = run(bag(), { type: 'join', things: ['fer', 'manche'] }, go('cour'), touch('mur'), { type: 'bring', step: 'porte', things: ['levier'] }, go('cave'), touch('ecouter'));
    const prices = [];
    for (const [one, two] of [['1', '1'], ['1', '2'], ['1', '3'], ['1', '4']]) {
      const price = priceOf(play, 'code', 2);
      const { play: next, reply } = act(play, code(one, two));
      expect(reply.penalty).toBe(price);
      prices.push(price);
      play = next;
    }
    expect([most, prices, priceOf(play, 'porte', 1), priceOf({ ...play, timed: false }, 'porte', 1)]).toEqual([5, [2, 2, 1, 0], 1, 0]);
  });

  it('charges nothing without the clock', () => {
    const play = run(outside(false), { type: 'rung', step: 'porte' }, { type: 'rung', step: 'porte' });
    expect([penalties(play), resultOf(play)]).toEqual([0, { seconds: 0, penalties: 0, hints: 2, rank: null }]);
  });

  it('goes under zero without an end, and stops at the ending', () => {
    const late = wait(outside(), 16 * 60);
    expect(clockText(timeLeft(late))).toBe('+1:00');
    const end = run(late, ...FULL.slice(1));
    expect(sceneOf(end).ending).toBe('success');
    expect(wait(end, 10)).toBe(end);
    expect(resultOf(end).rank).toBe('lantern');
  });

  it('has a rank for everybody, the first one without a paid hint', () => {
    expect([[300, 0], [300, 1], [800, 0], [1200, 0], [9000, 3]].map(([seconds, hints]) => rankOf(seconds, 15, hints))).toEqual(['comet', 'compass', 'compass', 'lantern', 'anchor']);
    expect([clockText(65.2), clockText(0), clockText(-0.4)]).toEqual(['1:06', '0:00', '0:00']);
  });

  it('keeps the better result, and refuses a damaged one', () => {
    const calm = { seconds: 10, penalties: 0, hints: 0, rank: null };
    const timed = { seconds: 600, penalties: 2, hints: 1, rank: 'compass' as const };
    expect([better(null, calm), better(calm, timed), better(timed, calm), better(timed, { ...timed, seconds: 660, penalties: 0 })]).toEqual([calm, timed, timed, { ...timed, seconds: 660, penalties: 0 }]);
    expect(parseResult(JSON.stringify(timed))).toEqual(timed);
    for (const text of [undefined, '', 'null', '{}', '{"seconds":-1,"penalties":0,"hints":0,"rank":null}', '{"seconds":1,"penalties":0,"hints":0,"rank":"x"}']) expect(parseResult(text)).toBeNull();
  });
});

describe('a saved position', () => {
  it('gives the same state after each step', () => {
    let play = run(begin(SAMPLE, true), { type: 'rung', step: 'sortir' });
    for (const action of FULL) {
      play = wait(act(play, action).play, 7);
      const again = fromPosition(SAMPLE, toPosition(play));
      expect(again).toEqual(play);
      expect(truths(again)).toEqual(truths(play));
    }
  });

  it('is playable whatever the text', () => {
    for (const text of ['', 'null', '[]', '{}', 'qsd', '{"log":["rien","porte","sommet"],"at":"sommet","rungs":{"x":2},"faults":[1],"seconds":"a"}', '{"log":3,"rungs":null}']) {
      expect(fromPosition(SAMPLE, text)).toEqual(begin(SAMPLE));
      // The clock that the player has chosen is not lost with the rest.
      expect(fromPosition(SAMPLE, text, true)).toEqual(begin(SAMPLE, true));
    }
    expect(fromPosition(SAMPLE, toPosition({ ...begin(SAMPLE, true), seconds: 1e12 })).seconds).toBe(24 * 3600);
    expect(fromPosition(SAMPLE, toPosition({ ...begin(SAMPLE, true), pause: 1e12 })).pause).toBe(20);
    // One of version 0.2.8 has no wait.
    const { tried, pause, ...old } = JSON.parse(toPosition(run(begin(SAMPLE, true), FULL[0])));
    expect([tried, pause, fromPosition(SAMPLE, JSON.stringify(old)).pause]).toEqual([[], 0, 0]);
  });

  it('starts again when the story has changed, with the same clock', () => {
    const old = toPosition(run(begin(SAMPLE, true), FULL[0]));
    expect(fromPosition({ ...SAMPLE, version: SAMPLE.version + 1 }, old, true)).toMatchObject({ log: [SAMPLE.start], timed: true, seconds: 0 });
  });
});

it('goes back in a story, step by step', () => {
  const text = [{ fr: 'Un.', en: 'One.' }];
  const page = (id: string, to: string) => ({ id, chapter: 'nuit', text, steps: [{ id: `vers-${to}`, label: text[0], to }] });
  const story: Scenario = { ...SAMPLE, kind: 'story', start: 'un', bag: [], scenes: [page('un', 'deux'), page('deux', 'trois'), { id: 'trois', chapter: 'fin', text, ending: 'success' }] };
  const states = [begin(story)];
  for (const to of ['deux', 'trois']) states.push(act(states.at(-1)!, touch(`vers-${to}`)).play);
  for (let at = 2; at > 0; at--) expect(act(states[at], { type: 'back' }).play).toEqual(states[at - 1]);
  expect(act(states[0], { type: 'back' }).reply.kind).toBe('nothing');
  expect(act(outside(), { type: 'back' }).reply.kind).toBe('nothing');
});
