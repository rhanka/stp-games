// The educational mode and the time limits together, on real sessions.
import { signal } from '@preact/signals';
import { expect, it } from 'vitest';
import type { Energy } from '../core/energy';
import type { GameMeta, GameModule, Outcome } from '../core/contract';
import { createSession } from '../core/session';
import type { Settings } from './learning/minutes';
import { createLearningStore } from './learning/store';
import { createStorage } from './learning/testStorage';
import { texts as learningTexts } from './learning/texts';
import { closureOf } from './limits/closure';
import type { LimitSettings } from './limits/limits';
import { playedToday } from './limits/reports';
import { LONGER } from './limits/policy';
import { texts as limitTexts } from './limits/texts';
import { combineRules } from './roundPolicy';

const { closed: { title: titles }, stopped } = limitTexts.fr;
const at = (hours: number, minutes = 0, day = 22) => new Date(2026, 11, day, hours, minutes).getTime();
const NOON = at(12);
const press = { type: 'action', action: 'primary', phase: 'down' } as const;

/** Nothing is limited but what the test chooses. */
const FREE = { goVery: null, goLively: null, very: null, lively: null, together: null, bed: null } as const;

interface Init {
  storage?: Storage;
  id?: string;
  energy?: Energy;
  part?: Partial<GameMeta>;
  limits?: Partial<LimitSettings>;
  mode?: Partial<Settings>;
}

/** One tab with one game. */
function openTab({ storage = createStorage().storage, id = 'kart', energy = 'very-lively', part, limits, mode }: Init = {}) {
  const store = createLearningStore(() => storage);
  if (limits) store.limit((state) => ({ ...state, settings: { ...state.settings, on: true, ...FREE, ...limits } }));
  if (mode) store.set({ on: true, ...mode });
  const clock = { now: NOON };
  const round = { end: null as Outcome['result'] | null, atRest: false };
  const meta: GameMeta = {
    id, title: id, summary: '', learning: '', rules: [], players: 1, view: { width: 1, height: 1 }, energy, educational: false, ...part,
  };
  const module: GameModule = {
    meta,
    create() {
      const outcome = signal<Outcome | null>(null);
      round.end = null;
      return {
        status: signal(''), score: signal(7), outcome, input: () => {}, render: () => {}, dispose: () => {}, atRest: () => round.atRest,
        update: () => { if (round.end) outcome.value = { result: round.end, message: '' }; },
      };
    },
  };
  const options = signal<Record<string, string>>({});
  const { policy, minutes } = combineRules(store, meta, options);
  const session = createSession(module, { policy, now: () => clock.now, seed: () => 1 });
  /** Active seconds, with one input per second. */
  const play = (seconds: number) => {
    for (let i = 0; i < seconds * 4; i++) {
      if (i % 4 === 0) session.input(press);
      clock.now += 250;
      session.tick(1 / 4);
    }
  };
  const finish = () => {
    round.end = 'lost';
    play(0.25);
  };
  const start = () => {
    session.start({});
    const state = session.state.value;
    return state.phase === 'refused' ? state.message : state.phase;
  };
  const phase = () => session.state.value.phase;
  const time = (game = id) => Math.round((playedToday(store.state.value.limits, clock.now)[game] ?? 0) / 60);
  return { store, storage, session, minutes, options, meta, clock, round, play, finish, start, phase, time };
}

it('changes nothing and writes nothing while the mode and the limits are off', () => {
  const { entries, storage } = createStorage();
  const tab = openTab({ storage, part: { endless: true } });
  tab.clock.now = at(22);
  expect(tab.start()).toBe('playing');
  tab.play(3 * 3600);
  expect(tab.phase()).toBe('playing');
  tab.finish();
  expect(entries.size).toBe(0);
});

it('counts the active seconds of every game while the limits are on, and nothing of a pause', () => {
  const tab = openTab({ id: 'chess', energy: 'calm', limits: {} });
  tab.start();
  tab.play(120);
  tab.session.pause();
  tab.play(600);
  tab.session.resume();
  tab.play(60);
  tab.session.stop();
  expect(tab.time()).toBe(3);
});

it('looks at the limit between two rounds only: the round goes to its end, without a word, then the game waits', () => {
  const tab = openTab({ limits: { very: 10 } });
  tab.start();
  tab.play(25 * 60);
  expect(tab.phase()).toBe('playing');
  expect(tab.minutes.limited.value).toBe(false);
  expect(tab.minutes.notice.value).toBeNull();
  tab.finish();
  expect(tab.session.state.value).toMatchObject({ phase: 'ended', outcome: { result: 'lost' } });
  tab.session.restart();
  expect(tab.session.state.value).toEqual({ phase: 'refused', message: titles.game });
  expect(tab.time()).toBe(25);
  tab.clock.now = at(0, 0, 23);
  expect(tab.start()).toBe('playing');
});

it('stops an endless round at a moment of rest from four minutes after the limit', () => {
  const tab = openTab({ part: { endless: true }, limits: { very: 10 } });
  tab.start();
  tab.round.atRest = true;
  tab.play(10 * 60 + LONGER.rest - 5);
  expect(tab.phase()).toBe('playing');
  tab.round.atRest = false;
  tab.play(20);
  expect(tab.phase()).toBe('playing');
  tab.round.atRest = true;
  tab.play(1);
  expect(tab.session.state.value).toEqual({ phase: 'stopped', message: stopped, score: 7 });
  expect(tab.start()).toBe(titles.game);
});

it('stops an endless round five minutes after the limit even without a moment of rest', () => {
  const tab = openTab({ part: { endless: true }, limits: { very: 10 } });
  tab.start();
  tab.play(10 * 60 + LONGER.stop - 5);
  expect(tab.phase()).toBe('playing');
  tab.play(10);
  expect(tab.phase()).toBe('stopped');
});

it('goes on with an endless round when an adult gives minutes, or turns the limits off, in another tab', () => {
  for (const help of ['gift', 'off'] as const) {
    const tab = openTab({ part: { endless: true }, limits: { very: 10 } });
    const other = openTab({ storage: tab.storage });
    tab.start();
    tab.play(10 * 60 + 200);
    if (help === 'gift') other.store.give(10);
    else other.store.limit((state) => ({ ...state, settings: { ...state.settings, on: false } }));
    tab.play(9 * 60);
    expect(tab.phase()).toBe('playing');
  }
});

it('gives a break after the time in one go, during which calm games stay open', () => {
  const limits = { goVery: 20, goLively: 30 };
  const tab = openTab({ limits });
  const { storage } = tab;
  const others = [openTab({ storage, id: 'snake', energy: 'lively' }), openTab({ storage, id: 'chess', energy: 'calm' })];
  tab.start();
  tab.play(20 * 60);
  tab.finish();
  for (const other of others) other.clock.now = tab.clock.now;
  expect([tab.start(), ...others.map((other) => other.start())]).toEqual([titles.break, titles.break, 'playing']);
  others[1].play(5 * 60);
  tab.clock.now += 5 * 60_000;
  expect(tab.start()).toBe(titles.break);
  tab.clock.now += 5 * 60_000;
  expect(tab.start()).toBe('playing');
});

it('takes a long pause in a round for a break, and a short one not', () => {
  for (const [pause, message] of [[9, titles.break], [11, 'playing']] as const) {
    const tab = openTab({ limits: { goVery: 20 } });
    tab.start();
    tab.play(15 * 60);
    tab.session.pause();
    tab.clock.now += pause * 60_000;
    tab.session.resume();
    tab.play(5 * 60);
    tab.finish();
    expect(tab.start()).toBe(message);
  }
});

it('closes the lively games in the evening, but not a round that has started', () => {
  const tab = openTab({ energy: 'lively', limits: { bed: 20 * 60 + 30 } });
  tab.clock.now = at(19, 25);
  tab.start();
  tab.play(20 * 60);
  expect(tab.phase()).toBe('playing');
  tab.finish();
  expect(tab.start()).toBe(titles.evening);
  tab.store.limit((state) => ({ ...state, settings: { ...state.settings, calmToo: true } }));
  expect(tab.start()).toBe(limitTexts.fr.closed.night);
  const calm = openTab({ storage: tab.storage, id: 'chess', energy: 'calm' });
  calm.clock.now = at(20);
  expect(calm.start()).toBe(limitTexts.fr.closed.night);
  tab.clock.now = at(7, 0, 23);
  expect(tab.start()).toBe('playing');
});

it('plays a game at the level of the options of the round', () => {
  const pace = { id: 'pace', label: '', default: 'fast', choices: [{ value: 'fast', label: '' }, { value: 'slow', label: '', energy: 'lively' as const }] };
  const tab = openTab({ part: { options: [pace] }, limits: { very: 10, lively: 20 } });
  tab.options.value = { pace: 'fast' };
  tab.start();
  tab.play(10 * 60);
  tab.finish();
  expect(tab.start()).toBe(titles.game);
  tab.options.value = { pace: 'slow' };
  expect(tab.start()).toBe('playing');
});

it('uses the gift of an adult first and once, outside every limit, with one rule or with both', () => {
  for (const mode of [undefined, { perDay: 15 }]) {
    const tab = openTab({ limits: { very: 10, goVery: 10, bed: 19 * 60 }, mode });
    tab.clock.now = at(18, 30); // the evening has started
    expect(tab.start()).toBe(titles.evening);
    tab.store.give(20);
    expect(tab.start()).toBe('playing');
    tab.play(5 * 60);
    expect(tab.store.state.value.gift / 60).toBeCloseTo(15, 1);
    expect(tab.time()).toBe(5); // the parent sees it
    expect(tab.store.state.value.limits.today.used.kart ?? 0).toBe(0); // no limit does
    tab.session.stop();
  }
});

it('leaves the gift alone in a game that nothing limits', () => {
  const tab = openTab({ id: 'chess', energy: 'calm', limits: { very: 10, bed: 1230, calmToo: true } });
  tab.store.give(10);
  tab.start();
  tab.play(120);
  expect(tab.store.state.value.gift).toBe(600);
});

it('applies the strictest rule, and gives the reason that lasts longest', () => {
  const why = (tab: ReturnType<typeof openTab>) => closureOf(tab.store.state.value, tab.meta, tab.clock.now);
  // The limits are open, and the educational mode has no minutes.
  const tab = openTab({ limits: { very: 10, goVery: 10 }, mode: { perDay: 45 } });
  expect(tab.start()).toBe(learningTexts.fr.refusal.stock);
  // Minutes were earned, then the limits close first.
  tab.store.earn({ type: 'round-end', gameId: 'x', startedAt: 0, endedAt: 0, activeSeconds: 60, actedSeconds: 60, outcome: { result: 'won', message: '' } });
  for (let i = 0; i < 5; i++) tab.store.earn({ type: 'round-end', gameId: 'x', startedAt: 0, endedAt: 0, activeSeconds: 60, actedSeconds: 60, outcome: { result: 'won', message: '' } });
  expect(tab.start()).toBe('playing');
  tab.play(11 * 60);
  tab.finish();
  expect(tab.store.state.value.balance / 60).toBeCloseTo(19, 0);
  // Today is over and a break is due: today lasts longer.
  expect(why(tab)).toEqual({ reason: 'game', at: at(0, 0, 23), needsMinutes: false });
  // The evening ends later still.
  tab.store.limit((state) => ({ ...state, settings: { ...state.settings, bed: 18 * 60 } }));
  tab.clock.now = at(18);
  expect(why(tab)).toEqual({ reason: 'evening', at: at(7, 0, 23), needsMinutes: false });
});

it('says that minutes will be needed after a break, and prefers the day of the educational mode to a break', () => {
  const tab = openTab({ limits: { goVery: 10 }, mode: { perDay: 15 } });
  tab.store.give(1);
  tab.store.limit((state) => ({ ...state, go: { seconds: 600, at: NOON, level: 'very-lively' } }));
  tab.store.useGift(60);
  expect(closureOf(tab.store.state.value, tab.meta, NOON)).toEqual({ reason: 'break', at: at(12, 10), needsMinutes: true });
  const day = { ...tab.store.state.value, day: '2026-12-22', used: 15 * 60 };
  expect(closureOf(day, tab.meta, NOON)).toEqual({ reason: 'day', at: at(0, 0, 23), needsMinutes: false });
});

it('keeps the warning and the last moments of the educational mode, whatever the limits', () => {
  const tab = openTab({ limits: { very: 30 }, mode: {} });
  tab.store.give(3);
  tab.start();
  tab.play(70);
  expect(tab.minutes.notice.value).toBe('soon');
  tab.play(120);
  expect(tab.minutes.notice.value).toBe('over');
  tab.play(120);
  expect(tab.session.state.value).toMatchObject({ phase: 'stopped', message: learningTexts.fr.stopped });
});

it('limits an educational game that a parent finds lively, and still lets it earn minutes', () => {
  const tab = openTab({ energy: 'lively', part: { educational: true }, limits: { lively: 10 }, mode: { perRound: 5 } });
  tab.start();
  tab.play(10 * 60);
  tab.finish();
  expect(tab.minutes.reward.value).toEqual({ kind: 'earned', minutes: 5 });
  expect(tab.start()).toBe(titles.game);
});

it('adds up what two tabs play', () => {
  const tab = openTab({ limits: { together: 10 } });
  const other = openTab({ storage: tab.storage, id: 'jump' });
  tab.start();
  other.start();
  for (let i = 0; i < 5; i++) {
    tab.play(60);
    other.play(60);
  }
  tab.session.stop();
  other.session.stop();
  expect([tab.start(), other.start()]).toEqual([titles.together, titles.together]);
  expect([other.time('kart'), other.time('jump')]).toEqual([5, 5]);
});

it('starts a new count at midnight, even during a round, and keeps it when the clock goes back', () => {
  const tab = openTab({ limits: { very: 10 } });
  tab.clock.now = at(23, 55);
  tab.start();
  tab.play(8 * 60);
  expect(tab.time()).toBe(3);
  tab.session.stop();
  expect(tab.start()).toBe('playing');
  tab.play(8 * 60);
  tab.session.stop();
  expect(tab.start()).toBe(titles.game);
  tab.clock.now = NOON;
  expect(tab.start()).toBe(titles.game);
});

it('ends a break even when the clock went back during it', () => {
  const tab = openTab({ limits: { goVery: 10 } });
  tab.start();
  tab.play(10 * 60);
  tab.finish();
  tab.clock.now = at(9);
  expect(tab.start()).toBe(titles.break);
  tab.clock.now = at(9, 9);
  expect(tab.start()).toBe(titles.break);
  tab.clock.now = at(9, 10);
  expect(tab.start()).toBe('playing');
});

it('keeps the limits for the visit when the storage is refused, and forgets them with the rest', () => {
  const denied = new Proxy({} as Storage, { get: () => { throw new Error('denied'); } });
  const tab = openTab({ storage: denied, limits: { very: 10 } });
  expect(tab.store.kept.value).toBe(false);
  tab.start();
  tab.play(10 * 60);
  tab.finish();
  expect(tab.start()).toBe(titles.game);
  tab.store.erase();
  expect(tab.start()).toBe('playing');
  expect(tab.store.state.value.limits.settings.on).toBe(false);
});
