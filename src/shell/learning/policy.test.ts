import { signal } from '@preact/signals';
import { expect, it, vi } from 'vitest';
import type { GameModule, Outcome } from '../../core/contract';
import { createSession, type RoundEvent } from '../../core/session';
import { failed3D, openView, type ViewEvents } from '../openView';
import { DEFAULTS, dayOf, serialize, type Settings } from './minutes';
import { createLearningPolicy, GRACE } from './policy';
import { createLearningStore } from './store';
import { createStorage } from './testStorage';
import { texts } from './texts';

const NOON = new Date(2026, 11, 22, 12).getTime();
const press = { type: 'action', action: 'primary', phase: 'down' } as const;

/** One tab with one game, on a real session. `end` ends the round at the next step. */
function openTab(storage: Storage, educational: boolean) {
  const store = createLearningStore(() => storage);
  const policy = createLearningPolicy(store, educational);
  const clock = { now: NOON };
  let ending: Outcome['result'] | null = null;
  const module: GameModule = {
    meta: { id: 'demo', title: 'Démo', summary: '', learning: '', rules: [], players: 1, view: { width: 1, height: 1 },
      options: [{ id: 'vue', label: 'Vue', choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' }],
    },
    create({ options }) {
      const outcome = signal<Outcome | null>(null);
      ending = null;
      return {
        status: signal(''), score: signal(7), outcome, input: () => {}, render: () => {}, dispose: () => {},
        render3d: options.vue === '3d' ? () => {} : undefined,
        update: () => { if (ending) outcome.value = { result: ending, message: '' }; },
      };
    },
  };
  const session = createSession(module, { policy, now: () => clock.now, seed: () => 1 });
  /** Active seconds, with one input per second. */
  const play = (seconds: number) => {
    for (let i = 0; i < seconds * 20; i++) {
      if (i % 20 === 0) session.input(press);
      clock.now += 50;
      session.tick(1 / 20);
    }
  };
  const end = (result: Outcome['result']) => {
    ending = result;
    play(0.1);
  };
  const phase = () => session.state.value.phase;
  return { store, policy, session, clock, play, end, phase };
}

function setup(minutes: number, educational = false, settings: Partial<Settings> = {}) {
  const start = { ...DEFAULTS, balance: minutes * 60, settings: { ...DEFAULTS.settings, on: true, ...settings } };
  const { storage } = createStorage(serialize(start));
  const tab = openTab(storage, educational);
  return { ...tab, storage, balance: () => tab.store.state.value.balance };
}

it('changes nothing while the mode is off, and writes nothing', () => {
  const { entries, storage } = createStorage();
  for (const educational of [true, false]) {
    const { session, policy, play, end, phase } = openTab(storage, educational);
    session.start({});
    play(200);
    expect(policy.notice.value).toBeNull();
    end('won');
    expect(phase()).toBe('ended');
    expect(policy.reward.value).toBeNull();
  }
  expect(entries.size).toBe(0);
});

it('leaves an educational game open without minutes, and earns some at its end', () => {
  const { session, policy, play, end, phase, balance } = setup(0, true);
  session.start({});
  play(400);
  expect(phase()).toBe('playing');
  expect(policy.notice.value).toBeNull();
  end('lost');
  expect(policy.reward.value).toEqual({ kind: 'earned', minutes: 5 });
  expect(balance()).toBe(300);
  session.restart();
  expect(policy.reward.value).toBeNull();
  play(3);
  end('lost');
  expect(policy.reward.value).toEqual({ kind: 'short' });
  session.restart();
  play(60);
  session.stop();
  expect(policy.reward.value).toBeNull();
  expect(balance()).toBe(300);
});

it('refuses another game without minutes, for the reason that applies', () => {
  const { session, store } = setup(0);
  session.start({});
  expect(session.state.value).toEqual({ phase: 'refused', message: texts.fr.refusal.stock });
  store.give(10);
  session.start({});
  expect(session.state.value.phase).toBe('playing');
});

it('uses the active time only', () => {
  const { session, play, balance } = setup(10);
  session.start({});
  play(60);
  session.pause();
  play(500);
  expect(balance()).toBeCloseTo(540, 0);
  session.resume();
  play(30);
  session.stop();
  expect(balance()).toBeCloseTo(510, 0);
});

it('warns a little before the end, then leaves time to finish, then stops without a defeat', () => {
  const { session, policy, play, phase, store } = setup(3);
  session.start({});
  play(50);
  expect(policy.notice.value).toBeNull();
  play(15);
  expect(policy.notice.value).toBe('soon');
  play(118);
  expect(policy.notice.value).toBe('over');
  expect(phase()).toBe('playing');
  play(GRACE - 10);
  expect(phase()).toBe('playing');
  play(15);
  expect(session.state.value).toEqual({ phase: 'stopped', message: texts.fr.stopped, score: 7 });
  expect(policy.notice.value).toBeNull();
  expect(store.state.value).toMatchObject({ balance: 0, day: dayOf(NOON) });
  session.restart();
  expect(phase()).toBe('refused');
});

it('keeps a round won after the minutes ran out', () => {
  const { session, play, end } = setup(1);
  session.start({});
  play(100);
  end('won');
  expect(session.state.value).toMatchObject({ phase: 'ended', outcome: { result: 'won' } });
});

it('goes on when minutes arrive during the last moments', () => {
  const { session, policy, play, phase, storage } = setup(1);
  session.start({});
  play(100);
  expect(policy.notice.value).toBe('over');
  openTab(storage, true).store.give(10); // in another tab
  play(200);
  expect(phase()).toBe('playing');
  expect(policy.notice.value).toBeNull();
});

it('stops at the limit of the day, and opens again after midnight, during a round too', () => {
  const { session, policy, play, phase, clock, store, balance } = setup(30, false, { perDay: 15 });
  session.start({});
  play(15 * 60 + 60);
  expect(policy.notice.value).toBe('over');
  expect(balance()).toBeCloseTo(15 * 60, 0);
  clock.now = new Date(2026, 11, 23).getTime();
  play(10);
  expect(phase()).toBe('playing');
  expect(policy.notice.value).toBeNull();
  expect(store.state.value.used).toBeLessThan(12);
});

it('takes the time from the active seconds, whatever happens to the clock during the round', () => {
  const { session, play, clock, balance } = setup(10);
  session.start({});
  play(30);
  clock.now += 5 * 3_600_000;
  play(30);
  clock.now -= 48 * 3_600_000;
  play(30);
  session.stop();
  expect(balance()).toBeCloseTo(510, 0);
});

it('shares the minutes between two tabs', () => {
  const { session, play, storage } = setup(5);
  const other = openTab(storage, false);
  session.start({});
  other.session.start({});
  play(120);
  other.play(120);
  session.stop();
  expect(other.store.state.value.balance).toBeCloseTo(60, 0);
  session.start({});
  expect(session.state.value.phase).toBe('playing');
  other.play(30);
  session.restart();
  expect(session.state.value.phase).toBe('refused');
});

it('lets the round go on when the mode is turned off in another tab', () => {
  const { session, policy, play, phase, storage } = setup(1);
  const other = openTab(storage, true);
  session.start({});
  play(100);
  other.store.set({ on: false });
  play(300);
  expect(phase()).toBe('playing');
  // This tab reads the change at the latest when it next counts time.
  expect(policy.notice.value).toBeNull();
});

/** Plays 20 seconds in 3D, loses the scene for good, and goes on in 2D. */
function relaunchIn2D({ session, policy, play }: ReturnType<typeof setup>) {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const events: RoundEvent[] = [];
  const { record } = policy;
  policy.record = (event) => {
    events.push(event);
    record(event);
  };
  const in3D = () => {
    const state = session.state.value;
    return 'game' in state && state.game.render3d !== undefined;
  };
  session.start({});
  let view!: ViewEvents;
  openView(session, (_, given) => { view = given; }, () => {});
  play(20.5); // half a second is not told to the policy yet
  expect(in3D()).toBe(true);
  view.onLost();
  play(60); // the display is blocked: nothing counts
  view.onRestore(new Error('no scene'));
  expect([in3D(), session.state.value.phase]).toEqual([false, 'paused']);
  session.resume();
  failed3D.value = false;
  warn.mockRestore();
  return events;
}

it('uses the minutes of a round started again in 2D once, with the time played before', () => {
  const tab = setup(10);
  const events = relaunchIn2D(tab);
  tab.play(20);
  tab.session.stop();
  expect(tab.balance()).toBeCloseTo(600 - 40.5, 1);
  expect(tab.store.state.value.used).toBeCloseTo(40.5, 1);
  expect(events.map(({ type }) => type)).toEqual(['round-start', 'round-end']);
  expect((events[1] as { activeSeconds: number }).activeSeconds).toBeCloseTo(40.5, 1);
});

it('earns the minutes of a round started again in 2D once, with the time played before', () => {
  const tab = setup(0, true);
  const events = relaunchIn2D(tab);
  expect(tab.balance()).toBe(0);
  tab.play(11); // too short without the 20 seconds in 3D
  tab.end('won');
  expect(tab.policy.reward.value).toEqual({ kind: 'earned', minutes: 5 });
  tab.session.stop();
  expect(tab.balance()).toBe(300);
  expect(events.map(({ type }) => type)).toEqual(['round-start', 'round-end']);
});

it('does not give the last moments again to a round started again in 2D', () => {
  const tab = setup(1);
  relaunchIn2D(tab);
  tab.play(40 + GRACE - 5);
  expect(tab.phase()).toBe('playing');
  tab.play(6);
  expect(tab.phase()).toBe('stopped');
});
