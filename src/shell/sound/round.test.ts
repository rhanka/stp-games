import { signal } from '@preact/signals';
import { afterEach, expect, it, vi } from 'vitest';
import type { GameModule, GamePulse, Outcome } from '../../core/contract';
import { createSession } from '../../core/session';
import { followPage, followRound } from './round';
import type { Sound } from './sound';

afterEach(() => { vi.unstubAllGlobals(); });

function setup() {
  const log: string[] = [];
  const note = (name: string) => (...values: unknown[]) => { log.push([name, ...values].join(' ')); };
  let cut = () => {};
  const sound: Sound = {
    open: (world, onCut) => {
      cut = onCut;
      note('open')(world);
    },
    setTension: note('tension'), go: note('go'), rest: note('rest'), finish: note('finish'), close: note('close'), effect: note('effect'), hold: note('hold'), lower: note('lower'),
    releaseInstrument: note('release instrument'),
    setPulse: (pulse) => note('pulse')(pulse?.tempo ?? 'none'), beat: () => null, touch: () => note('touch')(), hide: () => note('hide')(),
  };
  const outcome = signal<Outcome | null>(null);
  const tension = signal(0);
  /** Where the next round takes place. */
  const at: { place?: string; pulse?: GamePulse } = {};
  const module: GameModule = {
    meta: { id: 'demo', title: 'Démo', summary: '', learning: '', rules: [], players: 1, energy: 'calm', view: { width: 1, height: 1 } },
    create: () => ({ ...at, status: signal(''), score: signal(null), outcome, tension, input: () => {}, update: () => {}, render: () => {}, dispose: () => {} }),
  };
  const session = createSession(module);
  const leave = followRound(session, ({ place }) => (place ? 'fanfare' : 'jardin'), sound);
  const told = (run: () => void) => {
    log.length = 0;
    run();
    return log.filter((line) => !/^(tension|pulse)/.test(line));
  };
  return { session, sound, outcome, tension, leave, told, log, at, cut: () => cut() };
}

it('follows a round from its start to its end', () => {
  const { session, outcome, told, tension, log } = setup();
  expect(told(() => {})).toEqual([]);
  expect(told(() => session.start({}))).toEqual(['open jardin', 'go']);
  expect(told(session.pause)).toEqual(['rest']);
  expect(told(session.resume)).toEqual(['go']);
  told(() => { tension.value = 0.4; });
  expect(log).toEqual(['tension 0.4']);
  expect(told(() => {
    outcome.value = { result: 'won', message: '' };
    session.tick(1);
  })).toEqual(['finish won']);
  outcome.value = null;
  expect(told(session.restart)).toEqual(['open jardin', 'go']);
  expect(told(session.stop)).toEqual(['close']);
});

it('gives the music the beat of each round once it is open, before it goes, and none to the next one', () => {
  const { session, at, log } = setup();
  at.pulse = { tempo: 150, now: () => 0 };
  session.start({});
  expect(log.filter((line) => !line.startsWith('tension'))).toEqual(['open jardin', 'pulse 150', 'go']);
  session.stop();
  delete at.pulse;
  log.length = 0;
  session.start({});
  expect(log.filter((line) => !line.startsWith('tension'))).toEqual(['open jardin', 'pulse none', 'go']);
});

it('plays the music of the place of each round', () => {
  const { session, at, told } = setup();
  at.place = 'market';
  expect(told(() => session.start({}))).toEqual(['open fanfare', 'go']);
  at.place = undefined;
  expect(told(() => { session.pause(); session.restart(); })).toEqual(['rest', 'open jardin', 'go']);
});

it('starts the music again with the round, but not when the view of the same round is made again', () => {
  const { session, told } = setup();
  session.start({});
  expect(told(() => void session.change({ vue: '2d' }))).toEqual(['go']);
  expect(told(() => {
    session.pause();
    session.restart();
  })).toEqual(['rest', 'open jardin', 'go']);
});

it('stays silent for a round that starts blocked, and pauses the round when the system takes the sound away', () => {
  const { session, told, cut } = setup();
  session.block('Trop petit');
  expect(told(() => session.start({}))).toEqual(['open jardin', 'rest']);
  session.block(null);
  expect(told(session.resume)).toEqual(['go']);
  expect(told(cut)).toEqual(['rest']);
  expect(session.state.value.phase).toBe('paused');
});

it('leaves the round with the page', () => {
  const { session, told, leave } = setup();
  session.start({});
  expect(told(leave)).toEqual(['close', 'release instrument']);
  expect(told(session.pause)).toEqual([]);
});

it('releases the instrument on page exit after the final round has ended', () => {
  const { session, outcome, told, leave } = setup();
  session.start({});
  expect(told(() => {
    outcome.value = { result: 'won', message: '' };
    session.tick(1);
  })).toEqual(['finish won']);
  expect(told(leave)).toEqual(['release instrument']);
});

it('is silent as soon as the page is hidden, frozen or left', () => {
  const { sound, told } = setup();
  const document = Object.assign(new EventTarget(), { hidden: false });
  const window = new EventTarget();
  vi.stubGlobal('document', document);
  vi.stubGlobal('window', window);
  const stop = followPage(sound);
  const visible = () => document.dispatchEvent(new Event('visibilitychange'));
  expect(told(visible)).toEqual([]);
  document.hidden = true;
  expect(told(visible)).toEqual(['hide']);
  expect(told(() => document.dispatchEvent(new Event('freeze')))).toEqual(['hide']);
  expect(told(() => window.dispatchEvent(new Event('pagehide')))).toEqual(['hide']);
  expect(told(() => window.dispatchEvent(new Event('pointerup')))).toEqual(['touch']);
  stop();
  expect(told(visible)).toEqual([]);
});
