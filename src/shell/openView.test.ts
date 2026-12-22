import { signal } from '@preact/signals';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GameModule } from '../core/contract';
import { createSession, type RoundEvent } from '../core/session';
import { createTutorial } from '../core/tutorial';
import { openView } from './openView';

const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
const error = vi.spyOn(console, 'error').mockImplementation(() => {});
beforeEach(() => vi.clearAllMocks());
afterEach(() => expect(error).not.toHaveBeenCalled());

/** A round of a game that opens in 3D, with or without a 2D view beside it. */
function setup(views: string[], options: Record<string, string> = {}) {
  const randoms: number[] = [];
  const module: GameModule = {
    meta: {
      id: 'demo', title: 'Démo', summary: '', learning: '', rules: [], players: 1, view: { width: 10, height: 10 },
      options: [{ id: 'vue', label: 'Vue', choices: views.map((value) => ({ value, label: value })), default: '3d' }],
    },
    create(ctx) {
      randoms.push(ctx.random());
      return {
        status: signal(''), score: signal(null), outcome: signal(null),
        input() {}, update() {}, render() {}, dispose() {},
        render3d: ctx.options.vue === '3d' ? () => {} : undefined,
      };
    },
  };
  const events: RoundEvent[] = [];
  let seed = 0;
  const session = createSession(module, { policy: { refusal: () => null, record: (event) => events.push(event) }, seed: () => ++seed });
  session.start(options);
  const in3D = () => {
    const state = session.state.value;
    return 'game' in state && state.game.render3d !== undefined;
  };
  return { module, session, events, randoms, in3D };
}

/** A device where 3D cannot start. */
const only2D = (scene: boolean) => {
  if (scene) throw new Error('no 3D here');
  return 'flat';
};

it('opens the view that the options ask for', () => {
  const create = vi.fn((scene: boolean) => scene);
  expect(openView(setup(['2d', '3d']).session, create)).toEqual({ renderer: true, scene: true });
  expect(openView(setup(['2d', '3d'], { vue: '2d' }).session, create)).toEqual({ renderer: false, scene: false });
  expect(create).toHaveBeenCalledTimes(2);
  expect(warn).not.toHaveBeenCalled();
});

it('goes on in 2D, in the same round, when 3D cannot start', () => {
  const { session, events, randoms, in3D } = setup(['2d', '3d']);
  expect(in3D()).toBe(true);
  expect(openView(session, only2D)).toEqual({ renderer: 'flat', scene: false });
  expect(in3D()).toBe(false);
  expect(session.state.value.phase).toBe('playing');
  expect(session.blocked.value).toBeNull();
  expect(events.map(({ type }) => type)).toEqual(['round-start']);
  expect(randoms[1]).toBe(randoms[0]);
  session.restart();
  expect(in3D()).toBe(false);
});

it.each([
  ['3D', (scene: boolean) => String(scene), true],
  ['2D when 3D cannot start', only2D, false],
])('keeps one view for all the steps of a tutorial: %s', (_, create, expected) => {
  const { module } = setup(['2d', '3d']);
  const steps = [{ text: 'Un.' }, { text: 'Deux.', start: { seed: 2 } }, { text: 'Trois.', start: { options: { vue: expected ? '2d' : '3d' } } }];
  const tutorial = createTutorial({ ...module, meta: { ...module.meta, tutorial: steps } })!;
  const { session } = tutorial;
  const in3D = () => {
    const state = session.state.value;
    return 'game' in state && state.game.render3d !== undefined;
  };
  expect(openView(session, create).scene).toBe(expected);
  for (const _step of steps) {
    expect(in3D()).toBe(expected);
    tutorial.retry();
    expect(in3D()).toBe(expected);
    expect(session.state.value.phase).toBe('playing');
    tutorial.next();
  }
  tutorial.stop();
});

it('throws when no view can start', () => {
  expect(() => openView(setup(['3d']).session, only2D)).toThrow('no 3D here');
  const nothing = () => { throw new Error('no WebGL2'); };
  expect(() => openView(setup(['2d', '3d']).session, nothing)).toThrow('no WebGL2');
});
