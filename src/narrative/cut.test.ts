// The stories whose later texts are in a second file (src/shell/build/stories.ts): nobody ever sees the place of a text that has not come. Every story is played
// here, in both languages and at both levels, so that one written tomorrow is held to it too.
import { h, render } from 'preact';
import { act as flush } from 'preact/test-utils';
import { expect, it } from 'vitest';
import { tell } from '../core/i18n';
import { createSession } from '../core/session';
import { cutStory, storyInOneLanguage } from '../shell/build/stories';
import type { Scenario, Step } from './format';
import { all as every, click, installPage, page } from '../shell/testPage';
import type { Title } from './game';
import { act, airsOf, begin, easier, fromPosition, helped, isPuzzle, joins, known, offers, type PlayAction, places, type Play, quests, sceneOf, shownOf, toPosition, truths } from './rules';
import { shorter } from './shorter';

installPage();
const { createRound, narrativeGame } = await import('./game');

const sources = import.meta.glob<string>('../games/*/scenario.json', { query: '?raw', import: 'default', eager: true });
const ids = Object.keys(sources).map((path) => path.split('/').at(-2)!);
const LANGUAGES = ['fr', 'en'] as const;

/** A story as the page gets it. The tests speak French: the texts of the other language take its place. */
function read(id: string, language: string): string {
  const text = storyInOneLanguage(sources[`../games/${id}/scenario.json`], language);
  return JSON.stringify(JSON.parse(text, (_, value) => (value && typeof value === 'object' && Object.keys(value).includes(language) && language !== 'fr' ? (({ [language]: fr, ...others }) => ({ ...others, fr }))(value) : value)));
}
const hasHard = (scenario: Scenario) => scenario.scenes.some(({ steps }) => steps?.some(({ hard }) => hard));
const atLevel = (scenario: Scenario, level: string) => (level === 'facile' && easier(hasHard(scenario) ? shorter(scenario) : scenario)) || scenario;

/** All that the page can show of this moment: the place, its steps, what opens with them, the bag, the notebook and the help. */
function seen(play: Play): unknown {
  const all = truths(play);
  const { scenario } = play;
  const { name, text, id } = sceneOf(play);
  const inside = ({ id: step, label, ask, hints, wrong }: Step) => [label, ask, hints, wrong, scenario.play?.moves?.[step]];
  const own = offers(play);
  return [
    name, shownOf(text, all, play.air), own.map(({ step, state }) => [step.label, state === 'locked' && step.locked]),
    own.filter(({ state }) => state === 'open').map(({ step }) => inside(step)),
    // The help has the locked ones too, of each place where the player has been.
    places(play).filter((scene) => all.has(scene.id)).flatMap((scene) => offers({ ...play, at: scene.id })).map(({ step }) => [step.label, step.hints]),
    joins(play).filter(({ uses }) => uses!.every((one) => all.has(one))).map(inside), [...known(play, 'thing'), ...known(play, 'clue')].map((one) => scenario.facts[one]),
    airsOf(play).map((one) => scenario.facts[one]), scenario.title, scenario.goal, scenario.chapters, quests(play).map(({ quest }) => quest), places(play).map((scene) => scene.name),
    scenario.play?.rest?.scene === id && scenario.play.rest.text,
  ];
}
const holes = (value: unknown) => /"fr":\d+/.exec(JSON.stringify(value) ?? '')?.[0];

/** Plays all that can be done without the steps of `closed`, a wrong answer before each right one, and gives the last moment. */
function explore(start: Play, closed: readonly string[], back: boolean, look: (play: Play, reply: unknown) => void): Play {
  let play = start;
  const run = (action: PlayAction) => {
    const { play: next, reply } = act(play, action);
    play = next;
    look(play, reply.paragraphs);
  };
  look(play, []);
  const inOrder = <T>(list: readonly T[]) => (back ? list.toReversed() : list);
  const has = (id: string) => truths(play).has(id);
  for (let before = -1; before !== play.log.length;) {
    before = play.log.length;
    for (const { id, uses } of joins(play)) if (!closed.includes(id) && uses!.every(has)) run({ type: 'join', things: uses! });
    for (const place of [...new Set([play.at, ...inOrder(places(play)).map(({ id }) => id)])]) {
      if (play.at !== place) {
        if (!places(play).some(({ id }) => id === place)) continue;
        run({ type: 'go', scene: place });
      }
      for (const air of [null, ...inOrder(airsOf(play))]) {
        if (air !== play.air) run({ type: 'air', air });
        for (const { step } of inOrder(offers(play))) {
          if (play.at !== place || closed.includes(step.id) || !offers(play).some((one) => one.step === step && one.state === 'open') || step.uses?.some((id) => !has(id))) continue;
          if (step.ask) run({ type: 'answer', step: step.id, answer: { ...step.ask.answer, [step.ask.slots[0].id]: 'x' } });
          run(step.ask ? { type: 'answer', step: step.id, answer: step.ask.answer } : step.uses ? { type: 'bring', step: step.id, things: step.uses } : { type: 'touch', step: step.id });
        }
      }
    }
  }
  return play;
}

const cases = ids.flatMap((id) => LANGUAGES.map((language) => [id, language] as const));

it.each(cases)('%s in %s: no text of the second file can be met before the steps that wait for it', (id, language) => {
  const { story, texts } = cutStory(read(id, language), 'fr');
  if (!texts) return;
  for (const level of ['moyen', 'facile']) for (const back of [false, true]) {
    const scenario = atLevel(JSON.parse(story) as Scenario, level);
    const cut = scenario.play!.cut!;
    const met = new Set<string>();
    explore(begin(scenario, true), cut, back, (play, reply) => {
      for (const { step, state } of offers(play)) if (state === 'open') met.add(step.id);
      const hole = holes([seen(play), reply]);
      if (hole) throw new Error(`${id}, ${level}: a text of the second file, ${hole}, can be met in ${play.at}, after ${play.log.join(' ')}`);
    });
    // One of them at least can be reached: the test has gone as far as the first file goes.
    expect(cut.filter((step) => met.has(step)), `${id}, ${level}`).not.toEqual([]);
  }
});

/** All that the buttons of the page show of this moment, while the second file is held back: the place, the notebook, each puzzle of the help to its last hint, and what each step opens. */
function pageOf(scenario: Scenario, id: string, niveau: string, position: string, cut: readonly string[]): string[] {
  const root = page.root as unknown as Element;
  const session = createSession({ ...narrativeGame({ meta: { id, learning: '' }, scenario, pictures: {}, gestures: {}, ...(hasHard(scenario) && { shorter }) }), later: () => new Promise(() => {}) });
  session.start({ niveau, chrono: 'oui' }, position);
  const state = session.state.value;
  if (state.phase !== 'playing') throw new Error(state.phase);
  flush(() => render(h(state.game.panel!, { act: session.act }), root));
  const seen: string[] = [];
  const buttons = (kind: string) => every('button').filter((one) => (one.getAttribute('class') ?? '').split(' ').includes(kind));
  const press = (button: ReturnType<typeof every>[number]) => {
    flush(() => { click(button); });
    seen.push(page.root.textContent);
  };
  const close = () => { for (const button of buttons('n-close')) press(button); };
  const listed = () => every('ul').filter((one) => one.getAttribute('class') === 'n-list').flatMap((one) => [...one.querySelectorAll('button')]);
  const [notebook, help] = buttons('n-tool');
  press(notebook);
  close();
  press(help);
  const { length } = listed();
  for (let i = 0; i < length; i++) {
    if (i > 0) press(buttons('n-tool')[1]);
    press(listed()[i]);
    // Two touches for the last one.
    for (let hint = 0; hint < 4 && buttons('n-main').length; hint++) press(buttons('n-main')[0]);
    if (buttons('n-main').length) throw new Error(`The help gives no more hints: ${page.root.textContent}`);
    close();
  }
  close();
  const steps = buttons('n-step').map((one) => one.getAttribute('data-id')!);
  for (const step of steps) {
    const button = buttons('n-step').find((one) => one.getAttribute('data-id') === step);
    if (!button || cut.includes(step)) continue;
    press(button);
    close();
  }
  flush(() => render(null, root));
  return seen;
}

it.each(cases)('%s in %s: the page, its notebook, its help and its sheets are whole before the second file has come', (id, language) => {
  const whole = read(id, language);
  const { story, texts } = cutStory(whole, 'fr');
  if (!texts) return;
  for (const level of ['moyen', 'facile']) {
    const { cut } = (JSON.parse(story) as Scenario).play!;
    const moments = new Set<string>();
    explore(begin(atLevel(JSON.parse(whole) as Scenario, level), true), cut!, false, (play) => { moments.add(toPosition({ ...play, faults: [], tried: [], pause: 0, seconds: 0 })); });
    expect(moments.size, `${id}, ${level}`).toBeGreaterThan(5);
    let hints = 0;
    for (const position of moments) {
      const now = pageOf(JSON.parse(story) as Scenario, id, level, position, cut!);
      expect(now, `${id}, ${level}, ${position}`).toEqual(pageOf(JSON.parse(whole) as Scenario, id, level, position, cut!));
      hints += now.length;
    }
    expect(hints).toBeGreaterThan(moments.size * 3);
  }
}, 60_000);

it('sees a text that is met too early', () => {
  const { story, texts } = cutStory(read('bac-endormi', 'fr'), 'fr');
  expect(texts).not.toBeNull();
  // As if the step were not known to wait.
  expect(() => explore(begin(JSON.parse(story) as Scenario, true), [], false, (play, reply) => {
    if (holes([seen(play), reply])) throw new Error('early');
  })).toThrow('early');
});

it.each(cases)('%s in %s: a round taken up again past those steps waits, then shows its own page', async (id, language) => {
  const whole = read(id, language);
  const { story, texts } = cutStory(whole, 'fr');
  if (!texts) return;
  for (const level of ['moyen', 'facile']) {
    const model = atLevel(JSON.parse(whole) as Scenario, level);
    const { cut } = (JSON.parse(story) as Scenario).play!;
    const kept: string[] = [];
    let last = 0;
    explore(begin(model, true), [], false, (play) => {
      if (play.log.length === last || !cut!.some((step) => truths(play).has(step))) return;
      last = play.log.length;
      kept.push(toPosition(play));
    });
    expect(kept.length, `${id}, ${level}`).toBeGreaterThan(1);
    for (const position of kept) {
      const scenario = JSON.parse(story) as Scenario;
      let end = () => {};
      const coming = new Promise<void>((resolve) => { end = resolve; });
      const title: Title = { meta: { id, learning: '' }, scenario, pictures: {}, gestures: {}, ...(hasHard(scenario) && { shorter }) };
      const { table, chapter } = createRound(title, { random: Math.random, prepared: position, options: { chrono: 'oui', niveau: level }, later: async () => {
        await coming;
        tell(`${id}/rest`, texts);
        return {};
      } } as never);
      expect(table.waits.value, 'nothing of the page is shown').toBe('coming');
      expect(holes(chapter!.value.name)).toBeUndefined();
      expect(scenario.title.fr.startsWith(chapter!.value.name)).toBe(true);
      end();
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(table.waits.value).toBe(false);
      expect(seen(table.play.value)).toEqual(seen(fromPosition(model, position, true)));
    }
  }
});

it.each(ids)('%s: the help has every step with hints at one moment or another', (id) => {
  for (const level of ['moyen', 'facile']) {
    const scenario = atLevel(JSON.parse(read(id, 'fr')) as Scenario, level);
    const steps = [...(scenario.bag ?? []), ...scenario.scenes.flatMap((scene) => scene.steps ?? [])].filter(({ hints }) => hints);
    const listed = new Set<string>();
    explore(begin(scenario, true), [], false, (play) => { for (const step of helped(play)) listed.add(step.id); });
    expect([...listed].sort(), level).toEqual(steps.map((step) => step.id).sort());
    // The first three have hints for their puzzles only: the walls of the theatre are the first steps of another kind to have some.
    if (['gare-en-retard', 'avis-de-beau-temps', 'bac-endormi'].includes(id)) expect(steps.filter((step) => !isPuzzle(step))).toEqual([]);
  }
});
