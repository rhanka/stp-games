// Every game on its page, with the real session and the real sound: a page that is not seen, or a call, pauses the round and silences it.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Engine } from '../../audio/door';
import type { Session } from '../../core/session';
import { modules } from '../build/modules';
import { isHeardIn } from '../look';
import { all, click, installPage, one, page, submit } from '../testPage';

let shown: Session;
vi.mock('../GameCanvas', () => ({
  GameCanvas: ({ session }: { session: Session }) => {
    shown = session;
    return h('canvas', {});
  },
}));
// The canvas is replaced above. There is no rider artwork to fetch for the sound test.
vi.mock('../../games/par-les-cornes/descent/rigs', async (original) => ({
  ...await original<typeof import('../../games/par-les-cornes/descent/rigs')>(),
  retainRigs: () => () => {},
}));
/** The parts of the games are in the modules of this test. */
vi.mock('../loading/opening', async () => {
  const open = (await import('@preact/signals')).signal('open');
  return { openings: { part: () => open, askPart: async () => {} } };
});

class FakeContext extends EventTarget {
  state = 'suspended';
  move(state: string) {
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }
  resume = async () => { this.move('running'); };
  suspend = async () => { this.move('suspended'); };
}
const context = new FakeContext();
/** What the engine was told last: 'go' or 'rest'. */
let heard = '';
vi.mock('./sound', async (original) => {
  const { createSound } = await original<typeof import('./sound')>();
  const { settings } = await import('./settings');
  const none = () => {};
  const engine: Engine = {
    open: none, setTension: none, play: () => { heard = 'go'; }, pause: () => { heard = 'rest'; }, end: none, close: () => { heard = 'close'; },
    effect: none, hold: none, setVolumes: none, setPulse: none, beat: null, voices: 0,
  };
  return { sound: createSound({ settings, createContext: () => context as unknown as AudioContext, load: async () => () => engine }) };
});

installPage();
const { GamePage } = await import('../GamePage');
const { isHeard, settings } = await import('./settings');

beforeEach(() => {
  vi.useFakeTimers();
  if (!isHeard(settings.state.peek())) settings.toggleAll();
});
afterEach(async () => {
  await act(() => render(null, page.root as unknown as Element));
  vi.useRealTimers();
});

const later = (milliseconds: number) => act(async () => { await vi.advanceTimersByTimeAsync(milliseconds); });
const phase = () => shown.state.value.phase;
const LEAVING = {
  hidden: () => {
    Object.assign(document, { hidden: true });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.assign(document, { hidden: false });
    document.dispatchEvent(new Event('visibilitychange'));
  },
  frozen: () => document.dispatchEvent(new Event('freeze')),
  left: () => window.dispatchEvent(new Event('pagehide')),
  'taken by a call': () => context.move('interrupted'),
};

it.each(Object.keys(modules))('%s waits in silence, until "Reprendre"', async (id) => {
  const module = modules[id];
  const world = isHeardIn(module.meta);
  await act(() => render(h(GamePage, { module, games: [] }), page.root as unknown as Element));
  await act(() => { submit(); });
  await later(100);
  for (const [how, leave] of Object.entries(LEAVING)) {
    if (!world && how === 'taken by a call') continue; // no sound: nothing tells the page
    expect(phase(), how).toBe('playing');
    if (world) expect([heard, context.state], how).toEqual(['go', 'running']);
    await act(() => { leave(); });
    expect(phase(), how).toBe('paused');
    // The system gives the sound back, and the player touches the page.
    if (world) await act(() => context.move('running'));
    await act(() => { for (const type of ['pointerup', 'keydown']) window.dispatchEvent(Object.assign(new Event(type), { code: 'KeyZ' })); });
    await later(10_000);
    expect(phase(), how).toBe('paused');
    if (world) expect([heard, context.state], how).toEqual(['rest', 'suspended']);
    await act(() => { click(one('button', 'Reprendre')); });
    await later(100);
  }
  expect(all('canvas')).toHaveLength(1);
});
