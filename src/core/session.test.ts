import { computed, signal } from '@preact/signals';
import { expect, it, vi } from 'vitest';
import type { GameModule, Language, Outcome } from './contract';
import { createSession, type RoundEvent, type SessionPolicy } from './session';

function setup({ refuse = null as string | null, fail = false } = {}) {
  const log = { updates: 0, disposed: 0, options: {} as Readonly<Record<string, string>>, firstRandom: [] as number[] };
  const module: GameModule = {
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
  return { module, session, log, events, setTime: (value: number) => { time = value; } };
}

const press = { type: 'action', action: 'primary', phase: 'down' } as const;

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

it('keeps the round when the language changes', () => {
  const { module } = setup();
  const language = signal<Language>('fr');
  const bilingual: GameModule = {
    ...module,
    create: (ctx) => ({ ...module.create(ctx), status: computed(() => (ctx.language.value === 'fr' ? 'À vous.' : 'Your turn.')) }),
  };
  const session = createSession(bilingual, { language });
  session.start({});
  const before = session.state.value;
  if (before.phase !== 'playing') throw new Error(before.phase);
  expect(before.game.status.value).toBe('À vous.');
  language.value = 'en';
  expect(session.state.value).toBe(before);
  expect(before.game.status.value).toBe('Your turn.');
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
