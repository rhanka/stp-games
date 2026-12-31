import { signal } from '@preact/signals';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GameContext, GameModule, InputEvent, Outcome, TutorialStep } from './contract';
import { createSession, type RoundEvent } from './session';
import { checkTutorial } from './testing';
import { createTutorial, STEP_PAUSE } from './tutorial';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const STEPS: TutorialStep[] = [
  { text: 'Touchez le plateau.', start: { seed: 7, options: { level: 'b' }, prepared: 'one' }, action: 'tap' },
  { text: 'Regardez le résultat.' },
  { text: 'Touchez encore.', action: 'tap' },
  { text: 'Terminez la partie.', start: { prepared: 'two' }, action: 'end' },
];

/** A tap reports "tap"; in the scene "two" it also ends the game. */
function setup(steps: TutorialStep[] | undefined = STEPS) {
  const games: { ctx: GameContext; first: number; disposed: boolean }[] = [];
  const module: GameModule = {
    meta: {
      id: 'demo', title: 'Démo', summary: '', learning: '', rules: ['Une règle.'], players: 1, view: { width: 100, height: 100 },
      options: [{ id: 'level', label: 'Niveau', choices: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }], default: 'a' }],
      tutorial: steps,
    },
    create(ctx) {
      const game = { ctx, first: ctx.random(), disposed: false };
      games.push(game);
      const outcome = signal<Outcome | null>(null);
      return {
        status: signal('Prêt'), score: signal(null), outcome,
        input(event) {
          if (event.type !== 'pointer' || event.phase !== 'up') return;
          ctx.did?.('tap');
          if (ctx.prepared !== 'two') return;
          ctx.did?.('end');
          outcome.value = { result: 'won', message: 'Gagné' };
        },
        update: () => {}, render: () => {}, dispose: () => { game.disposed = true; },
      };
    },
  };
  return { module, games };
}

const up: InputEvent = { type: 'pointer', phase: 'up', x: 1, y: 1 };

it('goes through the steps in order, each completed by the real action or by the button', () => {
  const { module, games } = setup();
  const tutorial = createTutorial(module)!;
  expect(games[0].ctx).toMatchObject({ options: { level: 'b' }, prepared: 'one' });

  tutorial.session.input({ type: 'pointer', phase: 'down', x: 1, y: 1 });
  expect(tutorial.completed.value).toBe(false);
  tutorial.session.input(up);
  expect([tutorial.index.value, tutorial.completed.value]).toEqual([0, true]);
  vi.advanceTimersByTime(STEP_PAUSE);
  expect([tutorial.index.value, tutorial.completed.value]).toEqual([1, false]);

  // A step to read ignores the actions.
  tutorial.session.input(up);
  vi.advanceTimersByTime(STEP_PAUSE * 2);
  expect(tutorial.index.value).toBe(1);
  tutorial.next();
  expect(games).toHaveLength(1); // the same game goes on

  tutorial.session.input(up);
  tutorial.next(); // without waiting for the pause
  vi.advanceTimersByTime(STEP_PAUSE * 2);
  expect(tutorial.index.value).toBe(3); // the timer of the previous step is gone
  expect(games).toHaveLength(2);
  expect(games[0].disposed).toBe(true);
  expect(games[1].ctx).toMatchObject({ options: { level: 'a' }, prepared: 'two' });

  tutorial.session.input(up);
  expect(tutorial.session.state.value.phase).toBe('ended');
  vi.advanceTimersByTime(STEP_PAUSE);
  expect(tutorial.index.value).toBe(STEPS.length);
  tutorial.next();
  tutorial.retry();
  expect(tutorial.index.value).toBe(STEPS.length);
  expect(games).toHaveLength(2);
});

it('keeps the 3D renderer and deferred loader of the game', () => {
  const { module, games } = setup();
  const scene = class {} as unknown as NonNullable<GameModule['scene']>;
  const later = async () => ({ ready: true });
  const tutorial = createTutorial({ ...module, scene, later })!;
  expect(tutorial.session.scene).toBe(scene);
  expect(games[0].ctx.later).toBe(later);
  tutorial.stop();
});

it('freezes the game at the end', () => {
  const { module } = setup();
  const tutorial = createTutorial(module)!;
  for (const _ of STEPS) tutorial.next();
  expect(tutorial.session.state.value.phase).toBe('paused');
  tutorial.session.block(null);
  expect(tutorial.session.state.value.phase).toBe('paused');
});

it.each(STEPS.map((_, i) => i))('can be left at step %i, during the pause after the action too', (at) => {
  const { module, games } = setup();
  const tutorial = createTutorial(module)!;
  for (let i = 0; i < at; i++) tutorial.next();
  tutorial.session.input(up);
  tutorial.stop();
  const { index } = tutorial;
  const left = index.value;
  vi.advanceTimersByTime(STEP_PAUSE * 2);
  expect(vi.getTimerCount()).toBe(0);
  expect(index.value).toBe(left);
  expect(tutorial.session.state.value.phase).toBe('idle');
  expect(games.every((game) => game.disposed)).toBe(true);
});

it('sets the latest scene again, with the same seed', () => {
  const { module, games } = setup();
  const tutorial = createTutorial(module)!;
  tutorial.next();
  tutorial.next();
  tutorial.session.input(up);
  tutorial.retry();
  vi.advanceTimersByTime(STEP_PAUSE * 2);
  expect([tutorial.index.value, tutorial.completed.value]).toEqual([2, false]);
  expect(games[1]).toMatchObject({ first: games[0].first, ctx: { prepared: 'one', options: { level: 'b' } } });
  games[0].ctx.did!('tap'); // a late report of the game that was replaced
  expect(tutorial.completed.value).toBe(false);
});

it('starts a new game when the previous step ended it', () => {
  const { module, games } = setup([{ ...STEPS[3] }, { text: 'Continuez.' }, { text: 'Fini.' }]);
  const tutorial = createTutorial(module)!;
  tutorial.session.input(up);
  tutorial.next();
  expect(tutorial.session.state.value.phase).toBe('playing');
  expect(games[1].ctx.prepared).toBe('two');
});

it('goes on by itself once the display is back', () => {
  const tutorial = createTutorial(setup().module)!;
  tutorial.session.block('Affichage interrompu');
  expect(tutorial.session.state.value.phase).toBe('paused');
  tutorial.session.block(null);
  expect(tutorial.session.state.value.phase).toBe('playing');
});

it('is not a round, and leaves a paused round as it was', () => {
  const { module, games } = setup();
  const events: RoundEvent[] = [];
  const round = createSession(module, { policy: { refusal: () => null, record: (event) => events.push(event) } });
  round.start({});
  round.pause();
  const tutorial = createTutorial(module)!;
  for (const _ of STEPS) {
    tutorial.session.input(up);
    tutorial.next();
  }
  tutorial.stop();
  expect(events.map((event) => event.type)).toEqual(['round-start']);
  expect(round.state.value.phase).toBe('paused');
  expect(games[0]).toMatchObject({ disposed: false, ctx: { options: { level: 'a' } } });
  // A round gets neither a position nor a report.
  expect(games[0].ctx.prepared).toBeUndefined();
  expect(games[0].ctx.did).toBeUndefined();
});

it('is absent without steps, so that the shell shows the rules', () => {
  const { module } = setup();
  for (const tutorial of [undefined, []]) {
    expect(createTutorial({ ...module, meta: { ...module.meta, tutorial } })).toBeNull();
  }
});

it('reports a broken scene as a failure, so that the shell shows the rules', () => {
  const silence = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { module } = setup();
  const tutorial = createTutorial({ ...module, create: () => { throw new Error('bad position'); } })!;
  expect(tutorial.session.state.value.phase).toBe('failed');
  silence.mockRestore();
});

it('checks a declared tutorial', () => {
  const problems = (change: Partial<TutorialStep>) => checkTutorial(setup([{ ...STEPS[0], ...change }, ...STEPS.slice(1)]).module);
  expect(problems({})).toEqual([]);
  expect(checkTutorial(setup(STEPS.slice(0, 2)).module)).toEqual(['needs three to six steps']);
  expect(problems({ text: `${'a'.repeat(60)}.` })).toEqual(['step 1: text longer than 60 characters']);
  expect(problems({ text: 'Une phrase. Une autre.' })).toEqual(['step 1: text is not one sentence']);
  expect(problems({ target: { x: 90, y: 0, width: 20, height: 10 } })).toEqual(['step 1: target outside the view']);
  expect(problems({ start: { options: { level: 'z' } } })).toEqual(['step 1: unknown option level=z']);
  expect(problems({ action: 'jump' })).toEqual([
    'step 1, previous steps skipped: no tap on the target and no swipe reports "jump"',
    'step 1, previous steps played: no tap on the target and no swipe reports "jump"',
  ]);
});

it('is one round for the view, whatever its steps create', () => {
  const tutorial = createTutorial(setup().module)!;
  const round = tutorial.session.round();
  for (let i = 0; i < 3; i++) tutorial.next();
  tutorial.retry();
  expect(tutorial.session.round()).toBe(round);
  tutorial.stop();
});
