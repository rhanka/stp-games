// The weathers of a house: one is open at a time, and none can block the way. By the rules that play, beside the proof of check.ts.
import { describe, expect, it } from 'vitest';
import { createRandom } from '../core/random';
import { check } from './check';
import draft from '../games/avis-de-beau-temps/scenario.json';
import type { Scenario } from './format';
import { act, airsOf, begin, fromPosition, joins, offers, places, type Play, type PlayAction, sceneOf, shownOf, toPosition, truths } from './rules';

const story = draft as unknown as Scenario;
const run = (play: Play, ...actions: PlayAction[]) => actions.reduce((now, action) => act(now, action).play, play);
const has = (play: Play, ids: readonly string[] = []) => ids.every((id) => truths(play).has(id));

/** All that a player can do now with success, who answers a question only with its clues: steps, then places, then weathers. */
function moves(play: Play): PlayAction[][] {
  const done = offers(play).filter(({ step, state }) => state === 'open' && has(play, step.uses) && has(play, step.ask?.from)).map(({ step }): PlayAction => (step.ask
    ? { type: 'answer', step: step.id, answer: step.ask.answer } : step.uses ? { type: 'bring', step: step.id, things: step.uses } : { type: 'touch', step: step.id }));
  const all: PlayAction[][] = [
    [...done, ...joins(play).filter(({ uses }) => has(play, uses)).map(({ uses }): PlayAction => ({ type: 'join', things: uses! }))],
    places(play).filter(({ id }) => id !== play.at).map(({ id }) => ({ type: 'go', scene: id })),
    [null, ...airsOf(play)].filter((air) => air !== play.air).map((air) => ({ type: 'air', air })),
  ];
  return all.filter((some) => some.length > 0);
}

describe('the weathers', () => {
  const inside = run(begin(story), { type: 'touch', step: 'courir-voir' });
  const owner = { ...inside, log: [...inside.log, 'bocaux-salle', 'voir-bocaux', 'bocaux', 'verriere'], at: 'verriere' };

  it('opens only one that the player has, and closes it again', () => {
    expect(run(inside, { type: 'air', air: 'vent' }).air).toBeNull();
    expect(run(owner, { type: 'air', air: 'gel' }).air).toBeNull();
    expect(run(owner, { type: 'air', air: 'vent' }, { type: 'air', air: 'brume' }).air).toBe('brume');
    expect(run(owner, { type: 'air', air: 'vent' }, { type: 'air', air: null }).air).toBeNull();
  });

  it('says something else of a step under another weather, and costs nothing', () => {
    const step = sceneOf(owner).steps!.find(({ id }) => id === 'voir-vitre')!;
    const { play, reply } = act(owner, { type: 'touch', step: step.id });
    expect([play, reply]).toEqual([owner, { kind: 'nothing', paragraphs: [step.still], penalty: 0 }]);
    expect(act(run(owner, { type: 'air', air: 'brume' }), { type: 'touch', step: step.id }).reply.kind).toBe('done');
  });

  it('tells the weather of a place while it lasts', () => {
    const told = (air: string | null) => shownOf(sceneOf(owner).text, truths(owner), air).length;
    expect([told(null), told('brume')]).toEqual([1, 2]);
  });

  it('comes back with the round, and never one that the player has not', () => {
    const windy = run(owner, { type: 'air', air: 'vent' });
    expect(fromPosition(story, toPosition(windy)).air).toBe('vent');
    expect(JSON.parse(toPosition(owner))).not.toHaveProperty('air'); // as a round saved before
    expect(fromPosition(story, JSON.stringify({ ...JSON.parse(toPosition(windy)), air: 'soleil' })).air).toBeNull();
  });

  it('is refused by the check when it is no weather, or when the step stays silent under the others', () => {
    const wrong = structuredClone(story);
    const pane = wrong.scenes.find(({ id }) => id === 'verriere')!.steps!.find(({ id }) => id === 'voir-vitre')!;
    pane.air = 'grele';
    delete pane.still;
    expect(check(wrong).errors).toEqual(expect.arrayContaining([expect.stringContaining('"grele" is not a weather'), expect.stringContaining('says something under the others')]));
  });
});

const known = (play: Play) => [...truths(play)].sort().join();

/** Whether the player can learn, do or take something new, after places and weathers alone. */
function canGoOn(play: Play): boolean {
  const seen = new Set<string>();
  const all = [play];
  for (const now of all) {
    const key = `${now.at} ${now.air}`;
    if (seen.has(key)) continue;
    seen.add(key);
    for (const action of moves(now).flat()) {
      const { play: next } = act(now, action);
      if (known(next) !== known(play)) return true;
      all.push(next);
    }
  }
  return false;
}

// Nothing known is ever lost and there is an end to what can be known: something new within reach, everywhere, is the proof that nobody turns for ever.
it('always leaves something new within reach, wherever a player who goes at random is, whatever weather is open, up to the end', () => {
  const proven = new Set<string>();
  for (let seed = 1; seed <= 15; seed++) {
    const random = createRandom(seed);
    let play = begin(story, true);
    for (let count = 0; count < 5000 && !sceneOf(play).ending; count++) {
      const key = `${known(play)} ${play.at} ${play.air}`;
      if (!proven.has(key)) expect(canGoOn(play), `seed ${seed}: ${play.at}, ${play.air}`).toBe(true);
      proven.add(key);
      if (count % 25 === 0) expect(fromPosition(story, toPosition(play))).toEqual(play);
      // A step, a place or a weather first, then one of them: a round of steps only would leave little to chance.
      const kinds = moves(play);
      const all = kinds[Math.floor(random() * kinds.length)];
      play = act(play, all[Math.floor(random() * all.length)]).play;
    }
    expect(sceneOf(play).ending, `seed ${seed}`).toBe('success');
    expect(play.faults).toEqual([]);
  }
});
