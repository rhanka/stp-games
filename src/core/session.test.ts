import { signal, type Signal } from '@preact/signals';
import { describe, expect, it, vi } from 'vitest';
import type { Action, GameModule, InputEvent, LateView, Outcome } from './contract';
import { allowAll, combinePolicies, createSession, type RoundEvent, type SessionPolicy, type Stop } from './session';

function setup({ refuse = null as string | null, fail = false, canStart }: {
  refuse?: string | null; fail?: boolean; canStart?: GameModule['canStart'];
} = {}) {
  const log = { updates: 0, disposed: 0, options: {} as Readonly<Record<string, string>>, firstRandom: [] as number[] };
  const module: GameModule = {
    canStart,
    meta: {
      id: 'demo', title: 'Démo', summary: '', learning: '', rules: [], players: 1, view: { width: 10, height: 10 },
      options: [{ id: 'level', label: 'Niveau', choices: [{ value: 'easy', label: 'Facile' }], default: 'easy' }],
    },
    create(ctx) {
      log.options = ctx.options;
      log.firstRandom.push(ctx.random());
      const outcome = signal<Outcome | null>(null);
      return {
        status: signal(''), score: signal(null), outcome,
        input: () => { outcome.value = { result: 'won', message: 'Gagné' }; },
        update: () => { if (fail) throw new Error('broken game'); log.updates++; },
        render: () => {},
        dispose: () => { log.disposed++; },
      };
    },
  };
  const events: RoundEvent[] = [];
  const policy: SessionPolicy = { refusal: () => refuse, record: (event) => events.push(event) };
  let time = 1000;
  let seed = 0;
  const session = createSession(module, { policy, now: () => time, seed: () => ++seed });
  return { session, log, events, setTime: (value: number) => { time = value; } };
}

const press = { type: 'action', action: 'primary', phase: 'down' } as const;

it('checks availability before creating or replacing a round', () => {
  let available = false;
  const { session, log } = setup({ canStart: ({ level }) => available && level === 'easy' });
  session.start({}, 'previous-round');
  expect(session.round()).toBe(0);
  expect(log.firstRandom).toHaveLength(0);
  available = true;
  session.start({});
  available = false;
  session.change({});
  session.restart();
  expect(session.round()).toBe(1);
  expect(log.firstRandom).toHaveLength(1);
  expect(log.disposed).toBe(0);
});

it('reports the start and the end of a round with the active time only', () => {
  const { session, events, setTime, log } = setup();
  session.start({ level: 'unknown' });
  expect(log.options).toEqual({ level: 'easy' });
  for (let i = 0; i < 60; i++) session.tick(1 / 60);
  session.pause();
  session.tick(5);
  session.input(press);
  expect(session.state.value.phase).toBe('paused');
  expect(log.updates).toBe(60);
  session.resume();
  setTime(9000);
  session.input(press);
  expect(session.state.value).toMatchObject({ phase: 'ended', outcome: { result: 'won' } });
  session.tick(1);
  expect(log.updates).toBe(60);
  expect(events).toHaveLength(2);
  expect(events[0]).toEqual({ type: 'round-start', gameId: 'demo', startedAt: 1000 });
  expect(events[1]).toMatchObject({ type: 'round-end', startedAt: 1000, endedAt: 9000, outcome: { result: 'won' } });
  expect((events[1] as { activeSeconds: number }).activeSeconds).toBeCloseTo(1);
});

describe('a round held until its flat view is there', () => {
  function heldRound(late: LateView | null = { phase: 'coming', held: true }) {
    const view = { shown: signal<'2d'>('2d'), moved: signal(false), turn: vi.fn(), show() {}, late: signal(late) };
    const game = {
      status: signal(''), score: signal(null), outcome: signal<Outcome | null>(null), view,
      input: vi.fn(), update: vi.fn(), render() {}, render3d() {}, dispose() {},
    };
    const module: GameModule = { meta: { id: 'demo', title: 'Démo', summary: '', learning: '', rules: [], players: 1, view: { width: 10, height: 10 } }, create: () => game };
    const events: RoundEvent[] = [];
    let time = 1000;
    const session = createSession(module, { policy: { refusal: () => null, record: (event) => events.push(event) }, now: () => time });
    session.start({});
    return { session, game, events, late: view.late, at: (value: number) => { time = value; } };
  }

  it('starts for the policy only once it is free', () => {
    const { session, game, events, late, at } = heldRound();
    const run = vi.fn();
    session.tick(1);
    session.act(run);
    session.input(press);
    expect([events, game.update.mock.calls, run.mock.calls, game.input.mock.calls]).toEqual([[], [], [], []]);
    at(5000);
    late.value = null;
    session.tick(1);
    session.tick(1);
    session.act(run);
    expect(run).toHaveBeenCalledTimes(1);
    expect(events).toEqual([{ type: 'round-start', gameId: 'demo', startedAt: 5000 }]);
    session.stop();
    expect(events[1]).toMatchObject({ type: 'round-end', startedAt: 5000, activeSeconds: 2 });
  });

  it('is no round when the player leaves it before', () => {
    const { session, events } = heldRound();
    session.tick(1);
    session.restart();
    session.stop();
    expect(events).toEqual([]);
  });

  it('counts at once when nothing holds it', () => {
    for (const late of [null, { phase: 'coming', held: false }] as const) {
      const { session, events } = heldRound(late);
      expect(events).toEqual([{ type: 'round-start', gameId: 'demo', startedAt: 1000 }]);
      session.stop();
      expect(events).toHaveLength(2);
    }
  });
});

it('closes an abandoned round once, and restarts with a new seed', () => {
  const { session, events, log } = setup();
  session.start({});
  session.restart();
  session.stop();
  session.stop();
  expect(events.map((event) => event.type)).toEqual(['round-start', 'round-end', 'round-start', 'round-end']);
  expect(events[1]).toMatchObject({ outcome: null });
  expect(log.disposed).toBe(2);
  expect(log.firstRandom[0]).not.toBe(log.firstRandom[1]);
});

it('lets the policy refuse a round', () => {
  const { session, events, log } = setup({ refuse: 'À demain' });
  session.start({});
  expect(session.state.value).toEqual({ phase: 'refused', message: 'À demain' });
  expect(events).toHaveLength(0);
  expect(log.firstRandom).toHaveLength(0);
});

it('contains a faulty game', () => {
  const silence = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { session, events, log } = setup({ fail: true });
  session.start({});
  session.tick(1 / 30);
  expect(session.state.value.phase).toBe('failed');
  expect(events).toHaveLength(2);
  expect(log.disposed).toBe(1);
  silence.mockRestore();
});

it('plays no round while the display is blocked', () => {
  const { session, log } = setup();
  const phase = () => session.state.value.phase;
  session.start({});
  session.block('Affichage interrompu');
  expect(session.blocked.value).toBe('Affichage interrompu');
  expect(phase()).toBe('paused');
  session.resume();
  expect(phase()).toBe('paused');
  session.restart();
  expect(phase()).toBe('paused');
  session.tick(1);
  expect(log.updates).toBe(0);
  session.block(null);
  expect(phase()).toBe('paused');
  session.resume();
  expect(phase()).toBe('playing');
});

/** A round of a policy with a budget in seconds. The game is won `delay` seconds after an input. */
function limited(budget: number, { delay = Infinity, result = 'won' as Outcome['result'] } = {}) {
  const spent: number[] = [];
  const events: RoundEvent[] = [];
  const log = { disposed: 0 };
  let left = budget;
  const policy: SessionPolicy = {
    refusal: () => null,
    record: (event) => events.push(event),
    spend(gameId, seconds, now) {
      expect([gameId, now]).toEqual(['demo', 7]);
      spent.push(seconds);
      left -= seconds;
      return left > 0 ? null : 'Fini pour le moment';
    },
  };
  const session = createSession({
    meta: { id: 'demo', title: '', summary: '', learning: '', rules: [], players: 1, view: { width: 10, height: 10 } },
    create() {
      const outcome = signal<Outcome | null>(null);
      let ending = Infinity;
      return {
        status: signal(''), score: signal(12), outcome,
        input: () => { ending = delay; },
        update: (dt) => {
          ending -= dt;
          if (ending <= 0) outcome.value = { result, message: 'Fin' };
        },
        render: () => {},
        dispose: () => { log.disposed++; },
      };
    },
  }, { policy, now: () => 7, seed: () => 1 });
  const play = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 50); i++) session.tick(1 / 50);
  };
  const total = () => spent.reduce((sum, seconds) => sum + seconds, 0);
  return { session, spent, events, log, play, total };
}

it('tells the policy about the active time once, second by second, then what is left at the end', () => {
  const { session, spent, play, total } = limited(1000);
  session.start({});
  play(2.5);
  expect(spent).toHaveLength(2);
  session.pause();
  play(60);
  expect(total()).toBeCloseTo(2, 1);
  session.resume();
  play(0.2);
  session.stop();
  expect(total()).toBeCloseTo(2.7, 5);
  session.stop();
  expect(spent).toHaveLength(3);
});

it('stops the round when the policy says so, and keeps the score to show it', () => {
  const { session, events, log, play } = limited(3);
  session.start({});
  play(5);
  expect(session.state.value).toEqual({ phase: 'stopped', message: 'Fini pour le moment', score: 12 });
  expect(events[1]).toMatchObject({ type: 'round-end', outcome: null });
  expect(log.disposed).toBe(1);
  session.input(press);
  play(1);
  expect(events).toHaveLength(2);
});

it.each(['won', 'lost', 'draw', 'finished'] as const)('keeps the outcome "%s" that comes in the last seconds of a stopped round', (result) => {
  const { session, events, play } = limited(3, { delay: 1.5, result });
  session.start({});
  play(2.5);
  session.input(press);
  play(2);
  expect(session.state.value).toMatchObject({ phase: 'ended', outcome: { result } });
  expect(events[1]).toMatchObject({ outcome: { result } });
});

it('does not show as lost a round that is far from its end when the policy stops it', () => {
  const { session, events, play } = limited(3, { delay: 9, result: 'lost' });
  session.start({});
  play(2.5);
  session.input(press);
  play(2);
  expect(session.state.value.phase).toBe('stopped');
  expect(events[1]).toMatchObject({ outcome: null });
});

it('counts the active seconds in which the player acts', () => {
  const { session, events, play } = limited(1000);
  const up = { ...press, phase: 'up' } as const;
  session.start({});
  for (let i = 0; i < 20; i++) session.input(press); // the same second
  play(1.1);
  session.input(up);
  session.input({ type: 'pointer', phase: 'move', x: 1, y: 1 });
  play(1);
  session.input({ type: 'swipe', direction: 'up' });
  play(1);
  session.input({ type: 'pointer', phase: 'down', x: 1, y: 1 });
  session.stop();
  expect(events[1]).toMatchObject({ actedSeconds: 3 });
});

it('combines policies: each one is told everything, the first refusal wins', () => {
  const told: string[] = [];
  const named = (name: string, answer: string | null): SessionPolicy => ({
    refusal: () => answer,
    record: (event) => told.push(`${name} ${event.type}`),
    spend: () => (told.push(`${name} spend`), answer),
  });
  const event: RoundEvent = { type: 'round-start', gameId: 'demo', startedAt: 0 };
  const both = combinePolicies(allowAll, named('a', null), named('b', 'Non'), named('c', 'Jamais'));
  expect(both.refusal('demo', 0)).toBe('Non');
  expect(both.spend!('demo', 1, 0)).toBe('Non');
  both.record(event);
  expect(told).toEqual(['a spend', 'b spend', 'c spend', 'a round-start', 'b round-start', 'c round-start']);
  expect(combinePolicies(allowAll, named('a', null)).refusal('demo', 0)).toBeNull();
  expect(combinePolicies(allowAll).spend!('demo', 1, 0)).toBeNull();
});

it('turns the view of a game that has one, only while it is played, and counts it as playing', () => {
  const turn = vi.fn();
  const create = vi.fn<GameModule['create']>(() => ({
    status: signal(''), score: signal(null), outcome: signal(null), input() {}, update() {}, render() {}, dispose() {},
    view: { shown: signal('3d'), moved: signal(false), turn, show() {} },
  }));
  const meta: GameModule['meta'] = {
    id: 'demo', title: '', summary: '', learning: '', rules: [], players: 1, view: { width: 1, height: 1 },
    options: [{ id: 'vue', label: 'Vue', choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' }],
  };
  const events: RoundEvent[] = [];
  const session = createSession({ meta, create }, { policy: { refusal: () => null, record: (event) => events.push(event) } });
  session.turn({ key: 'left', phase: 'down' });
  session.start({});
  session.turn({ key: 'left', phase: 'down' });
  session.turn({ key: 'left', phase: 'up' });
  session.pause();
  session.turn({ key: 'left', phase: 'down' });
  expect(turn.mock.calls).toEqual([[{ key: 'left', phase: 'down' }], [{ key: 'left', phase: 'up' }]]);
  // The choice of the next rounds leaves the game of this one alone.
  expect(session.keep({ vue: '2d' })).toEqual({ vue: '2d' });
  expect(create).toHaveBeenCalledOnce();
  session.restart();
  expect(create.mock.lastCall![0].options).toEqual({ vue: '2d' });
  expect(events[1]).toMatchObject({ type: 'round-end', actedSeconds: 1 });
});

it('waits for a moment of rest when the policy lets it, then stops without looking for a late end', () => {
  let atRest = false;
  let updates = 0;
  const module: GameModule = {
    meta: { id: 'demo', title: 'Démo', summary: '', learning: '', rules: [], players: 1, view: { width: 10, height: 10 }, endless: true },
    create: () => ({
      status: signal(''), score: signal(3), outcome: signal<Outcome | null>(null), atRest: () => atRest,
      input: () => {}, update: () => { updates++; }, render: () => {}, dispose: () => {},
    }),
  };
  let stop: Stop | null = null;
  const ends: RoundEvent[] = [];
  const session = createSession(module, { policy: { refusal: () => null, record: (event) => ends.push(event), spend: () => stop } });
  const play = (seconds: number) => { for (let i = 0; i < seconds * 4; i++) session.tick(1 / 4); };
  session.start({});
  atRest = true;
  play(3);
  expect(session.state.value.phase).toBe('playing');

  stop = { message: 'Repos', atRest: true };
  atRest = false;
  play(10);
  expect(session.state.value.phase).toBe('playing');
  stop = null; // the policy changed its mind
  play(2);
  atRest = true;
  play(2);
  expect(session.state.value.phase).toBe('playing');

  stop = { message: 'Repos', atRest: true };
  const before = updates;
  play(2);
  expect(session.state.value).toEqual({ phase: 'stopped', message: 'Repos', score: 3 });
  expect(updates - before).toBeLessThanOrEqual(75);
  expect(ends.at(-1)).toMatchObject({ type: 'round-end', outcome: null });
  // The next round starts afresh.
  stop = null;
  session.restart();
  play(3);
  expect(session.state.value.phase).toBe('playing');
});

it('prefers a stop at once to one that waits, whatever the order of the policies', () => {
  const says = (stop: Stop | null): SessionPolicy => ({ ...allowAll, spend: () => stop });
  const wait = { message: 'Plus tard', atRest: true } as const;
  expect(combinePolicies(says(null), says(wait), says('Fin')).spend!('demo', 1, 0)).toBe('Fin');
  expect(combinePolicies(says(wait), says(null)).spend!('demo', 1, 0)).toBe(wait);
  expect(combinePolicies(says(null), allowAll).spend!('demo', 1, 0)).toBeNull();
});

it('plays the sounds of the game, except those of the last seconds of a stopped round, which nobody sees', () => {
  const heard: unknown[] = [];
  let updates = 0;
  const module: GameModule = {
    meta: { id: 'demo', title: 'Démo', summary: '', learning: '', rules: [], players: 1, energy: 'calm', view: { width: 1, height: 1 } },
    create: (ctx) => ({
      status: signal(''), score: signal(null), outcome: signal(null), render: () => {}, dispose: () => {},
      input: () => ctx.sound?.('move', 0.2),
      update: () => { updates++; ctx.sound?.('hop'); },
    }),
  };
  const session = createSession(module, { policy: { ...allowAll, spend: () => 'Fini' }, sound: (...sound) => heard.push(sound) });
  session.start({});
  session.input(press);
  expect(heard).toEqual([['move', 0.2]]);
  for (let i = 0; i < 61; i++) session.tick(1 / 60);
  expect(session.state.value.phase).toBe('stopped');
  expect(updates).toBeGreaterThan(100);
  expect(heard.length).toBeLessThanOrEqual(62);
});

it('numbers the rounds: one more at each start, and not when the game is created again in the same round', () => {
  const { session } = setup();
  expect(session.round()).toBe(0);
  session.start({});
  session.change({});
  session.pause();
  session.resume();
  expect(session.round()).toBe(1);
  session.restart();
  expect(session.round()).toBe(2);
});

it('keeps a paused round paused on change with resume, while a playing round goes on', () => {
  const { session, log } = setup();
  session.start({});
  session.pause();
  session.change({}, true);
  expect(session.state.value.phase).toBe('paused');
  session.tick(1);
  expect(log.updates).toBe(0);
  session.resume();
  session.change({}, true);
  expect(session.state.value.phase).toBe('playing');
  session.tick(1 / 60);
  expect(log.updates).toBe(1);
});

describe('a key while a finger is down', () => {
  const at = (phase: 'down' | 'move' | 'up' | 'cancel', x: number, y = 5): InputEvent => ({ type: 'pointer', phase, x, y });
  const key = (action: Action, phase: 'down' | 'up' = 'down'): InputEvent => ({ type: 'action', action, phase });
  const swipe: InputEvent = { type: 'swipe', direction: 'left' };

  /** `ends`: what closes the round. */
  function listening(hands?: 'one', ends: (event: InputEvent) => boolean = () => false) {
    const heard: InputEvent[] = [];
    const session = createSession({
      meta: { id: 'demo', title: '', summary: '', learning: '', rules: [], players: 1, view: { width: 10, height: 10 }, hands },
      create() {
        const outcome = signal<Outcome | null>(null);
        return {
          status: signal(''), score: signal(null), outcome,
          input: (event) => {
            heard.push(event);
            if (ends(event)) outcome.value = { result: 'finished', message: 'Fin' };
          },
          update: () => {}, render: () => {}, dispose: () => {},
        };
      },
    }, { seed: () => 1 });
    session.start({});
    /** What the game hears of these events. */
    const send = (...events: InputEvent[]) => {
      heard.length = 0;
      events.forEach(session.input);
      return [...heard];
    };
    return { session, send };
  }

  it('changes nothing for a game that says nothing', () => {
    const events = [at('down', 1), at('move', 2), key('left'), at('move', 3), key('left', 'up'), at('up', 4), swipe, at('move', 5), key('primary')];
    expect(listening().send(...events)).toEqual(events);
  });

  it('ends the touch before it plays, in a game of one hand: nothing more of this finger, nor its swipe', () => {
    const { send } = listening('one');
    expect(send(at('down', 1), at('move', 2, 7), key('primary'))).toEqual([at('down', 1), at('move', 2, 7), at('cancel', 2, 7), key('primary')]);
    expect(send(key('primary', 'up'), key('left'), at('move', 3), at('up', 4), swipe)).toEqual([key('primary', 'up'), key('left')]);
    // A mouse that hovers, then the next touch.
    const next = [at('move', 5), key('right'), at('down', 6), at('up', 7), swipe, key('left')];
    expect(send(...next)).toEqual(next);
  });

  it('leaves a finger alone when a key was there before it, or is only released', () => {
    const { send } = listening('one');
    const events = [key('left'), at('down', 1), key('left', 'up'), at('move', 2), at('up', 3), swipe];
    expect(send(...events)).toEqual(events);
  });

  it('forgets a finger that the page has taken away', () => {
    const { send } = listening('one');
    const events = [at('down', 1), at('cancel', 1), key('primary'), at('move', 2)];
    expect(send(...events)).toEqual(events);
  });

  it('starts each game without a finger', () => {
    for (const again of ['restart', 'change'] as const) {
      const { session, send } = listening('one');
      send(at('down', 1), key('left'));
      again === 'restart' ? session.restart() : session.change({});
      expect(send(key('primary'), at('move', 2), swipe)).toEqual([key('primary'), at('move', 2), swipe]);
    }
  });

  it('keeps the key of a round that the end of the touch has closed', () => {
    const { session, send } = listening('one', (event) => event.type === 'pointer' && event.phase === 'cancel');
    expect(send(at('down', 1), key('primary'))).toEqual([at('down', 1), at('cancel', 1)]);
    expect(session.state.peek().phase).toBe('ended');
  });
});

describe('generic onStep hook', () => {
  function hookSession(late?: Signal<LateView | null>) {
    const order: string[] = [];
    const events: RoundEvent[] = [];
    const outcome = signal<Outcome | null>(null);
    const acted = vi.fn();
    const session = createSession({
      meta: { id: 'demo', title: '', summary: '', learning: '', rules: [], players: '1-4', view: { width: 10, height: 10 } },
      create: () => ({
        status: signal(''), score: signal(null), outcome,
        ...(late && {
          view: { shown: signal('2d' as const), moved: signal(false), turn() {}, show() {}, late },
        }),
        input() {},
        update() { order.push('update'); },
        render() {},
        dispose() {},
      }),
    }, { policy: { refusal: () => null, record: (e) => events.push(e) }, seed: () => 1, acted });
    return { session, order, events, outcome, acted };
  }

  it('calls poll before tick, step before each fixed update, counts interaction only when step returns true, and settles on outcome', () => {
    const { session, order, events, outcome, acted } = hookSession();
    let shouldAct = false;
    let endOnNextStep = false;
    const stop = session.onStep((_game, phase) => {
      order.push(phase ?? 'step');
      if (phase === undefined) {
        if (endOnNextStep) outcome.value = { result: 'won', message: 'Fini' };
        return shouldAct;
      }
      return false;
    });

    session.start({});
    session.tick(0.05); // 1 poll + 3 fixed steps
    expect(order).toEqual(['poll', 'step', 'update', 'step', 'update', 'step', 'update']);
    expect(acted).not.toHaveBeenCalled();

    order.length = 0;
    shouldAct = true;
    session.tick(1 / 60);
    expect(order).toEqual(['poll', 'step', 'update']);
    expect(acted).toHaveBeenCalledTimes(1);

    order.length = 0;
    shouldAct = false;
    endOnNextStep = true;
    session.tick(1 / 60);
    expect(order).toEqual(['poll', 'step']); // settled before update
    expect(session.state.peek().phase).toBe('ended');
    expect(events[1]).toMatchObject({ actedSeconds: 1 });
    stop();
  });

  it('still polls while a flat view is held (LateView.held) without advancing steps', () => {
    const late = signal<LateView | null>({ phase: 'coming', held: true });
    const { session, order } = hookSession(late);
    const stop = session.onStep((_game, phase) => { order.push(phase ?? 'step'); });
    session.start({});
    session.tick(1 / 60);
    session.tick(1 / 60);
    expect(order).toEqual(['poll', 'poll']);

    late.value = null;
    session.tick(1 / 60);
    expect(order).toEqual(['poll', 'poll', 'poll', 'step', 'update']);
    stop();
  });

  it('delivers reset on pause, block (even when blocked is set), stop, start and change, and skips tick if poll pauses', () => {
    const { session, order } = hookSession();
    let pauseOnPoll = false;
    const stop = session.onStep((_game, phase) => {
      order.push(phase ?? 'step');
      if (phase === 'poll' && pauseOnPoll) session.pause();
    });

    session.start({});
    session.pause();
    expect(order).toEqual(['reset']);

    // M1: block() sets blocked before pause() — reset must still reach the hook while playing.
    order.length = 0;
    session.resume();
    session.block('Contexte perdu');
    expect(session.blocked.peek()).toBe('Contexte perdu');
    expect(session.state.peek().phase).toBe('paused');
    expect(order).toEqual(['reset']);

    order.length = 0;
    session.block(null);
    session.resume();
    pauseOnPoll = true;
    session.tick(1 / 60);
    expect(session.state.peek().phase).toBe('paused');
    expect(order).toEqual(['poll', 'reset']);

    order.length = 0;
    pauseOnPoll = false;
    session.resume();
    session.change({});
    expect(order).toEqual(['reset']);

    order.length = 0;
    session.stop();
    expect(order).toEqual(['reset']);
    stop();
  });

  it('counts interaction only on the 60 Hz step, never when poll or reset returns true', () => {
    const { session, events, acted } = hookSession();
    const stop = session.onStep((_game, phase) => {
      if (phase === 'poll' || phase === 'reset') return true;
      return false;
    });

    session.start({});
    session.tick(1 / 60);
    session.pause();
    session.resume();
    session.stop();

    expect(acted).not.toHaveBeenCalled();
    expect(events[1]).toMatchObject({ type: 'round-end', actedSeconds: 0 });
    stop();
  });

  it('has a single owner: a second registration replaces the first, and removing the first leaves the second active', () => {
    const { session } = hookSession();
    const calls: string[] = [];
    const stopFirst = session.onStep((_game, phase) => { calls.push(`first:${phase ?? 'step'}`); });

    session.start({});
    session.tick(1 / 60);
    expect(calls).toEqual(['first:poll', 'first:step']);

    calls.length = 0;
    const stopSecond = session.onStep((_game, phase) => { calls.push(`second:${phase ?? 'step'}`); });
    session.tick(1 / 60);
    expect(calls).toEqual(['second:poll', 'second:step']);

    // Removing the superseded first owner must not clear the current second owner.
    calls.length = 0;
    stopFirst();
    session.tick(1 / 60);
    expect(calls).toEqual(['second:poll', 'second:step']);

    // Removing the second owner leaves no hook registered.
    calls.length = 0;
    stopSecond();
    session.tick(1 / 60);
    expect(calls).toEqual([]);
  });

  it('leaves games without an onStep hook behaving exactly as before', () => {
    const { session, order, events, acted } = hookSession();
    const interrupted = vi.fn();
    session.onInterrupt(interrupted);
    session.start({});
    session.tick(1 / 60);
    session.pause();
    session.resume();
    session.block('Perdu');
    session.block(null);
    session.resume();
    session.stop();
    expect(order).toEqual(['update']);
    expect(interrupted).toHaveBeenCalledTimes(4);
    expect(acted).not.toHaveBeenCalled();
    expect(events.map((e) => e.type)).toEqual(['round-start', 'round-end']);
  });
});
