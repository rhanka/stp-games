import { signal } from '@preact/signals';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type GameModule, type Outcome, type ShownView, showsScene } from '../core/contract';
import { createSession, type RoundEvent } from '../core/session';
import { createTutorial } from '../core/tutorial';
import { expireNews, failed3D, NEWS_TIME, openView as open, viewNews, type ViewEvents } from './openView';
import { createSaved } from './saved';
import { createStartForm, followFailure } from './startForm';
import { views } from './viewStore';

const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
const error = vi.spyOn(console, 'error').mockImplementation(() => {});
const draw = vi.fn();
const openView = <R>(session: Parameters<typeof open>[0], create: (scene: boolean, events: ViewEvents) => R) => open(session, create, draw);
beforeEach(() => {
  vi.clearAllMocks();
  failed3D.value = false;
  viewNews.value = null;
});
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
      const outcome = signal<Outcome | null>(null);
      return {
        status: signal(''), score: signal(null), outcome,
        input() { outcome.value = { result: 'finished', message: 'Fini' }; }, update() {}, render() {}, dispose() {},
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

it('says once why the round is not in 3D', () => {
  vi.useFakeTimers();
  const { session } = setup(['2d', '3d']);
  openView(session, only2D);
  expect(viewNews.value).toMatch(/Pas de 3D.*appareil.*2D/);
  // Hidden by the pause panel, it waits; then it leaves after its time.
  expect(expireNews(true)).toBeUndefined();
  expireNews(false)!();
  vi.advanceTimersByTime(NEWS_TIME);
  expect(viewNews.value).not.toBeNull();
  expireNews(false);
  vi.advanceTimersByTime(NEWS_TIME);
  expect(viewNews.value).toBeNull();
  // The next rounds are in 2D from the start, without a word.
  session.restart();
  openView(session, only2D);
  expect(viewNews.value).toBeNull();
  vi.useRealTimers();
});

it('keeps the round in 3D without its lights, and says why', () => {
  const { session, in3D } = setup(['2d', '3d']);
  const view = openView(session, (scene, events) => {
    events.onSimple(new Error('no lights'));
    return scene;
  });
  expect(view.scene).toBe(true);
  expect(in3D()).toBe(true);
  expect(failed3D.value).toBe(false);
  expect(viewNews.value).toMatch(/simplifiées.*appareil/);
  expect(warn).toHaveBeenCalledOnce();
});

it('says nothing about 3D when it works, when the player chose 2D, or when no view can start', () => {
  openView(setup(['2d', '3d']).session, () => 'solid');
  openView(setup(['2d', '3d'], { vue: '2d' }).session, only2D);
  expect(() => openView(setup(['3d']).session, only2D)).toThrow();
  expect(viewNews.value).toBeNull();
});

it('throws when no view can start', () => {
  expect(() => openView(setup(['3d']).session, only2D)).toThrow('no 3D here');
  const nothing = () => { throw new Error('no WebGL2'); };
  expect(() => openView(setup(['2d', '3d']).session, nothing)).toThrow('no WebGL2');
});

it('opens the form with the look of the age, and keeps the choice of the player', () => {
  const { module } = setup(['2d', '3d']);
  const look = { id: 'decor', label: 'Décor', choices: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B', ages: ['15' as const] }], default: 'a' };
  const form = createStartForm({ ...module.meta, options: [...module.meta.options!, look] }, '15');
  expect(form.options.value.decor).toBe('b');
  form.choose('decor', 'a');
  expect(form.options.value.decor).toBe('a');
});

it('goes on with a kept round in its own view, or in the one chosen on this page', () => {
  const { module } = setup(['2d', '3d']);
  const form = createStartForm(module.meta);
  expect([form.ofKept({ vue: '2d', other: 'x' }), form.ofKept({ vue: '3d' }).vue]).toEqual([{ vue: '2d', other: 'x' }, '3d']);
  form.choose('vue', '3d');
  expect(form.ofKept({ vue: '2d' }).vue).toBe('3d');
  // The page of the game opened again: the round has its own view.
  expect(createStartForm(module.meta).ofKept({ vue: '2d' }).vue).toBe('2d');
});

it('shows 2D in the form after a failure, and tries 3D again only when the player chooses it', () => {
  const { module, session, in3D } = setup(['2d', '3d']);
  const form = createStartForm(module.meta);
  const create = vi.fn(only2D);
  const play = () => {
    create.mockClear();
    session.start(form.options.value);
    openView(session, create);
    return create.mock.calls.map(([scene]) => scene);
  };
  expect([form.options.value.vue, form.viewNote.value]).toEqual(['3d', null]);
  expect(play()).toEqual([true, false]);
  expect(form.options.value.vue).toBe('2d');
  expect(form.viewNote.value).toContain('choisis 3D pour réessayer');
  expect(play()).toEqual([false]);
  // The page of a game can be left and opened again during the visit.
  expect(createStartForm(module.meta).options.value.vue).toBe('2d');

  form.choose('vue', '3d');
  expect([form.options.value.vue, form.viewNote.value]).toEqual(['3d', null]);
  expect(play()).toEqual([true, false]);
  expect([form.options.value.vue, in3D()]).toEqual(['2d', false]);
});

describe('a 3D that has failed', () => {
  const round = { position: 'step 7', options: { vue: '3d', niveau: '2' }, at: 1 };
  /** The page of a game with a kept round, whose 3D fails; then another visit. */
  function failAndComeBack() {
    let text: string | null = null;
    const store = createSaved(() => ({ getItem: () => text, setItem: (_: string, value: string) => { text = value; } }) as unknown as Storage);
    const { session, module } = setup(['2d', '3d']);
    const meta = { ...module.meta, id: 'fails' };
    store.keepRound(meta.id, round);
    const stop = followFailure(meta, store)!;
    expect(store.of(meta.id).round).toEqual(round);
    openView(session, only2D);
    stop();
    failed3D.value = false;
    return { kept: createSaved(() => ({ getItem: () => text }) as unknown as Storage).of(meta.id).round!, form: createStartForm(meta) };
  }

  it('leaves the kept round in 2D at the next visit, with nothing else changed', () => {
    const { kept, form } = failAndComeBack();
    expect(kept).toEqual({ ...round, options: { ...round.options, vue: '2d' } });
    expect(form.ofKept(kept.options).vue).toBe('2d');
  });

  it('writes nothing for a game with one view', () => {
    const keepView = vi.fn();
    for (const views of [['3d'], []]) {
      expect(followFailure(setup(views).module.meta, { keepView })).toBeUndefined();
      failed3D.value = true;
      failed3D.value = false;
    }
    expect(keepView).not.toHaveBeenCalled();
  });

  it('is tried again by a new round at the next visit: the usual view of the player has not changed', () => {
    const { form } = failAndComeBack();
    expect(views.of('fails')).toEqual({});
    expect(form.options.value.vue).toBe('3d');
  });
});

/** Opens the view in 3D, and gives the events of its context. */
function openIn3D(session: Parameters<typeof open>[0]) {
  let events!: ViewEvents;
  const view = openView(session, (_, given) => { events = given; });
  expect(view.scene).toBe(true);
  return { view, events };
}

/** A round of a game that changes its view inside the round. */
function setupTurning(vue?: string) {
  const create = vi.fn<GameModule['create']>((ctx) => {
    const shown = signal<ShownView>(ctx.options.vue === '3d' ? '3d' : '2d');
    return {
      status: signal(''), score: signal(null), outcome: signal(null), input() {}, update() {}, render() {}, render3d() {}, dispose() {},
      view: { shown, moved: signal(false), turn() { shown.value = shown.peek() === '2d' ? '3d' : '2d'; }, show(view) { shown.value = view; } },
    };
  });
  const session = createSession({ ...setup(['2d', '3d']).module, create });
  session.start(vue === undefined ? {} : { vue });
  const game = () => {
    const state = session.state.peek();
    if (!('game' in state)) throw new Error('no game');
    return state.game;
  };
  return { session, create, game };
}

describe('a game that changes its view inside the round', () => {
  it('has a scene from the start, whatever it shows first', () => {
    for (const vue of ['2d', '3d']) {
      const { session, game } = setupTurning(vue);
      expect(openView(session, () => 'solid').scene).toBe(true);
      expect(showsScene(game())).toBe(vue === '3d');
    }
    expect(viewNews.value).toBeNull();
  });

  it('goes on in the same round, in 2D, when 3D cannot start', () => {
    const { session, create, game } = setupTurning();
    const first = game();
    expect(openView(session, only2D)).toEqual({ renderer: 'flat', scene: false });
    expect([game() === first, showsScene(first), create.mock.calls.length]).toEqual([true, false, 1]);
    expect(viewNews.value).toMatch(/Pas de 3D/);
    session.restart();
    expect(showsScene(game())).toBe(false);
  });

  it('says nothing when 3D was not asked for, and does not try it again', () => {
    const tried = vi.fn(only2D);
    const { session } = setupTurning('2d');
    openView(session, tried);
    expect([failed3D.value, viewNews.value]).toEqual([true, null]);
    tried.mockClear();
    openView(setupTurning('2d').session, tried);
    expect(tried.mock.calls.map(([scene]) => scene)).toEqual([false]);
  });

  it('keeps the round when the scene is lost', () => {
    const { session, create, game } = setupTurning();
    const first = game();
    const { view, events } = openIn3D(session);
    events.onLost();
    events.onRestore(new Error('no scene'));
    expect([game() === first, view.scene, showsScene(first), session.blocked.value, create.mock.calls.length]).toEqual([true, false, false, null, 1]);
    expect(viewNews.value).toContain('interrompue');
  });
});

it('goes on in 3D when the scene comes back', () => {
  const { session, in3D } = setup(['2d', '3d']);
  const { view, events } = openIn3D(session);
  events.onLost();
  expect(session.blocked.value).not.toBeNull();
  events.onRestore();
  expect([session.blocked.value, view.scene, in3D(), failed3D.value]).toEqual([null, true, true, false]);
  expect(draw).toHaveBeenCalledOnce();
});

it('starts the same round again in 2D when the scene does not come back', () => {
  const { session, events: rounds, randoms, in3D } = setup(['2d', '3d']);
  const { view, events } = openIn3D(session);
  session.tick(0.5);
  events.onLost();
  events.onRestore(new Error('no scene'));
  expect([session.blocked.value, view.scene, in3D(), failed3D.value]).toEqual([null, false, false, true]);
  expect(viewNews.value).toContain('interrompue');
  expect(randoms).toEqual([randoms[0], randoms[0]]);
  expect(draw).toHaveBeenCalledOnce();
  expect(session.state.value.phase).toBe('paused');
  session.resume();
  expect(session.state.value.phase).toBe('playing');
  session.stop();
  // One round for the policy, with the time played before the loss.
  expect(rounds).toMatchObject([{ type: 'round-start' }, { type: 'round-end', activeSeconds: 0.5 }]);
});

it('plays the next round in 2D when the scene is lost after the end', () => {
  const { session, in3D } = setup(['2d', '3d']);
  const { events } = openIn3D(session);
  session.input({ type: 'action', action: 'primary', phase: 'down' });
  expect(session.state.value.phase).toBe('ended');
  events.onLost();
  events.onRestore(new Error('no scene'));
  expect(session.state.value.phase).toBe('ended');
  session.restart();
  expect([session.state.value.phase, in3D()]).toEqual(['playing', false]);
});

it('says that a game without a 2D view cannot be shown when its scene does not come back', () => {
  const { session } = setup(['3d']);
  const { events } = openIn3D(session);
  events.onLost();
  events.onRestore(new Error('no scene'));
  expect(session.blocked.value).toContain('ne peut pas afficher le jeu');
  expect(error).toHaveBeenCalledOnce();
  error.mockClear();
});

it('opens the tutorial in the view of the player, and keeps 2D when the scene is lost after the end of a game', () => {
  const { module } = setup(['2d', '3d']);
  const withSteps = { ...module, meta: { ...module.meta, tutorial: [{ text: 'Un.' }, { text: 'Deux.' }] } };
  const in3D = ({ session }: { session: Parameters<typeof open>[0] }) => {
    const state = session.state.peek();
    return 'game' in state && state.game.render3d !== undefined;
  };
  const flat = createTutorial(withSteps, '2d')!;
  expect(in3D(flat)).toBe(false);
  flat.stop();

  const solid = createTutorial(withSteps, '3d')!;
  const { events } = openIn3D(solid.session);
  solid.session.input({ type: 'action', action: 'primary', phase: 'down' });
  events.onLost();
  events.onRestore(new Error('no scene'));
  solid.next();
  expect([solid.session.state.value.phase, in3D(solid)]).toEqual(['playing', false]);
  solid.stop();
});

it('goes on from saves with the same seed when 3D fails without an inner view', () => {
  const seen: [string | undefined, number][] = [];
  const saves = signal('turn 4');
  const { module } = setup(['2d', '3d']);
  let nextSeed = 0;
  const session = createSession({
    ...module,
    create: (ctx) => {
      seen.push([ctx.prepared, ctx.random()]);
      return { ...module.create(ctx), saves };
    },
  }, { seed: () => ++nextSeed });
  session.start({});
  expect(openView(session, only2D)).toEqual({ renderer: 'flat', scene: false });
  expect(seen).toEqual([[undefined, seen[0][1]], ['turn 4', seen[0][1]]]);
});

it('starts a tutorial step afresh from its own scene when 3D fails', () => {
  const seen: (string | undefined)[] = [];
  const saves = signal('turn 4');
  const { module } = setup(['2d', '3d']);
  const tutorial = createTutorial({
    ...module,
    meta: { ...module.meta, tutorial: [{ text: 'Un.', start: { prepared: 'step 1' } }, { text: 'Deux.' }] },
    create: (ctx) => {
      seen.push(ctx.prepared);
      return { ...module.create(ctx), saves };
    },
  })!;
  expect(openView(tutorial.session, only2D)).toEqual({ renderer: 'flat', scene: false });
  expect(seen).toEqual(['step 1', 'step 1']);
  tutorial.stop();
});
