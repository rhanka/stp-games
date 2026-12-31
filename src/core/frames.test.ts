import { signal } from '@preact/signals';
import { afterEach, expect, it, vi } from 'vitest';
import type { GameModule, Outcome, SoundEffect } from './contract';
import { followSession } from './frames';
import { createSession } from './session';

afterEach(() => vi.unstubAllGlobals());

function setup({ endOn, ready, beforeTick }: { endOn: 'input' | 'update'; ready?: () => boolean; beforeTick?: () => void }) {
  let pending: FrameRequestCallback | null = null;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    pending = callback;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', () => { pending = null; });
  let now = 0;
  const frame = () => {
    const callback = pending;
    pending = null;
    callback?.(now += 20);
  };

  const outcome = signal<Outcome | null>(null);
  const end = () => { outcome.value = { result: 'finished', message: 'Fini' }; };
  const module: GameModule = {
    meta: { id: 'demo', title: '', summary: '', learning: '', rules: [], players: 1, view: { width: 10, height: 10 } },
    create: ({ sound }) => ({
      status: signal(''), score: signal(null), outcome,
      input: () => { if (endOn === 'input') end(); },
      update: () => {
        sound?.('hop');
        if (endOn === 'update') end();
      },
      render: () => {},
      dispose: () => {},
    }),
  };
  const heard: SoundEffect[] = [];
  const session = createSession(module, { sound: (effect) => heard.push(effect) });
  const drawn: (string | undefined)[] = [];
  const stop = followSession(session, () => drawn.push(outcome.peek()?.result), ready, beforeTick);
  session.start({});
  return { session, drawn, heard, frame, stop, waiting: () => pending !== null };
}

it('draws the final state once when an input ends the round', () => {
  const { session, drawn, frame, waiting } = setup({ endOn: 'input' });
  frame();
  expect(drawn).toEqual([undefined]);
  session.input({ type: 'action', action: 'primary', phase: 'down' });
  expect(drawn).toEqual([undefined, 'finished']);
  expect(waiting()).toBe(false);
});

it('draws the final state once when an update ends the round', () => {
  const { drawn, frame, waiting } = setup({ endOn: 'update' });
  frame();
  frame();
  expect(drawn).toEqual([undefined, 'finished']);
  expect(waiting()).toBe(false);
});

it('stops the frames during a pause', () => {
  const { session, drawn, frame, stop, waiting } = setup({ endOn: 'input' });
  frame();
  session.pause();
  expect(waiting()).toBe(false);
  session.resume();
  frame();
  expect(drawn).toHaveLength(2);
  stop();
  expect(waiting()).toBe(false);
});

it('goes on without a picture while the renderer is late, and still draws the state that ends the round', () => {
  let ready = true;
  const { session, drawn, heard, frame, waiting } = setup({ endOn: 'input', ready: () => ready });
  frame();
  ready = false;
  for (let i = 0; i < 5; i++) {
    const before = heard.length;
    frame();
    // The effects come with the game: they do not wait for the picture.
    expect(heard.length).toBeGreaterThan(before);
  }
  expect(drawn).toEqual([undefined]);
  expect(waiting()).toBe(true);
  ready = true;
  frame();
  expect(drawn).toEqual([undefined, undefined]);
  ready = false;
  session.input({ type: 'action', action: 'primary', phase: 'down' });
  expect(drawn).toEqual([undefined, undefined, 'finished']);
});

it('runs an optional pre-tick hook and skips the tick when that hook pauses the session', () => {
  let pauseNext = false;
  let polls = 0;
  let sessionRef: ReturnType<typeof createSession> | null = null;
  const { session, drawn, heard, frame, waiting } = setup({
    endOn: 'input',
    beforeTick: () => {
      polls++;
      if (pauseNext) sessionRef?.pause();
    },
  });
  sessionRef = session;
  frame();
  expect(polls).toBe(1);
  expect(drawn).toHaveLength(1);
  const heardBefore = heard.length;
  pauseNext = true;
  frame();
  expect(polls).toBe(2);
  expect(session.state.peek().phase).toBe('paused');
  expect(heard.length).toBe(heardBefore);
  expect(drawn).toHaveLength(1);
  expect(waiting()).toBe(false);
});
