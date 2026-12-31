// Real shell composition tests for opt-in gamepads: GamePage -> selection.Panel / PlayScreen -> GameCanvas + PausePanel + EndPanel.
import { signal } from '@preact/signals';
import { type ComponentChild, h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GameModule, GamepadChooser, GameSelection, Outcome, PadFrame, PadTarget } from '../core/contract';
import { createGamepads } from '../core/gamepads';
import { speak } from '../core/i18n';
import { createSession } from '../core/session';
import { all, click, installPage, one, page, submit } from './testPage';

vi.mock('../gl/theme', () => ({ readTheme: () => ({}) }));
vi.mock('../gl/renderer', () => ({
  GLRenderer: class {
    resize() {}
    setView() {}
    setFree() {}
    frame() {}
    setImage() {}
    ready() { return true; }
    newRound() {}
    level = 'medium';
    dispose() {}
  },
}));

installPage();

const observers = new Set<() => void>();
vi.stubGlobal('ResizeObserver', class {
  private readonly run: () => void;
  constructor(run: () => void) { this.run = run; }
  observe() { observers.add(this.run); }
  disconnect() { observers.delete(this.run); }
});

const rafQueue = new Map<number, FrameRequestCallback>();
let rafSeq = 0;
let rafNow = 0;
vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
  const id = ++rafSeq;
  rafQueue.set(id, cb);
  return id;
});
vi.stubGlobal('cancelAnimationFrame', (id: number) => {
  rafQueue.delete(id);
});

const tickFrame = () => act(() => {
  rafNow += 20;
  for (const [id, cb] of [...rafQueue]) {
    if (rafQueue.delete(id)) cb(rafNow);
  }
});

const { GamePage } = await import('./GamePage');
const { PlayScreen } = await import('./PlayScreen');

interface FakePad {
  id: string;
  index: number;
  connected: boolean;
  mapping: GamepadMappingType;
  axes: number[];
  buttons: { pressed: boolean; touched: boolean; value: number }[];
  timestamp: number;
}

function makePad(index: number): FakePad {
  return {
    id: `Pad ${index}`,
    index,
    connected: true,
    mapping: 'standard',
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 16 }, () => ({ pressed: false, touched: false, value: 0 })),
    timestamp: 100,
  };
}

function setButton(pad: FakePad, idx: number, on: boolean, value = on ? 1 : 0) {
  pad.buttons[idx] = { pressed: on, touched: on || value > 0, value };
}

function joinAndReady(chooser: GamepadChooser, ...pads: FakePad[]) {
  chooser.poll();
  for (const p of pads) setButton(p, 0, true);
  chooser.poll();
  for (const p of pads) setButton(p, 0, false);
  chooser.poll();
  chooser.poll();
  for (const p of pads) setButton(p, 0, true);
  chooser.poll();
  for (const p of pads) setButton(p, 0, false);
  chooser.poll();
}

const root = page.root as unknown as Element;
const show = (node: ComponentChild) => act(() => render(node, root));
const isDisabled = (el: { getAttribute(name: string): string | null }) => el.getAttribute('disabled') !== null;

afterEach(async () => {
  speak('fr');
  await show(null);
  rafQueue.clear();
  vi.restoreAllMocks();
});

describe('PlayScreen + PausePanel + EndPanel real shell composition (B2 & M3)', () => {
  function mountPlayScreen(target: PadTarget = 2) {
    let pads: (FakePad | null)[] = Array.from({ length: target }, (_, i) => makePad(i));
    const getGamepads = vi.fn(() => pads as unknown as (Gamepad | null)[]);
    Object.defineProperty(globalThis, 'navigator', { value: { getGamepads }, configurable: true });

    const frames: PadFrame[] = [];
    const outcome = signal<Outcome | null>(null);
    const meta: GameModule['meta'] = {
      id: 'pads-shell', title: 'Démo manettes', summary: '', learning: '', rules: ['Une règle.'], players: '1-4', view: { width: 190, height: 200 },
    };
    const module: GameModule = {
      meta,
      create: () => {
        outcome.value = null;
        return {
          status: signal('En course'),
          score: signal(null),
          outcome,
          input() {},
          gamepads(f) { frames.push(f); },
          update() {},
          render() {},
          dispose() {},
        };
      },
    };
    const session = createSession(module, { policy: { refusal: () => null, record() {} }, seed: () => 1 });
    const channel = createGamepads({ session, max: 4, target, getGamepads });
    const minutes = { limited: signal(false), reward: signal(null) } as never;

    const renderScreen = () => {
      const state = session.state.value;
      if (state.phase !== 'playing' && state.phase !== 'paused' && state.phase !== 'ended') return null;
      return h(PlayScreen, {
        meta,
        session,
        state,
        minutes,
        rank: null,
        gamepads: channel,
        onHelp() {},
        onEasier() {},
        onView() {},
      });
    };

    const Host = () => renderScreen();
    return {
      pads: () => pads,
      setPads(next: (FakePad | null)[]) { pads = next; },
      session,
      channel,
      frames,
      outcome,
      mount: (key = 'fr') => show(h(Host, { key })),
    };
  }

  it('B2: polls while paused through the real shell, names the missing slot (FR & EN), gates Resume/Restart until rejoin + neutral + ready, and always keeps Leave usable', async () => {
    const ctx = mountPlayScreen(2);
    const [p0, p1] = ctx.pads() as FakePad[];
    joinAndReady(ctx.channel, p0, p1);
    ctx.session.start({});
    await ctx.mount();
    tickFrame();
    expect(ctx.session.state.value.phase).toBe('playing');

    // Disconnect J2 during play -> next frame pauses and shows PausePanel naming J2.
    ctx.setPads([p0, null]);
    tickFrame();
    expect(ctx.session.state.value.phase).toBe('paused');

    const resumeBtn = () => one('button', 'Reprendre');
    const restartBtn = () => one('button', 'Recommencer');
    const leaveBtn = () => one('button', 'Quitter la partie');

    expect(isDisabled(resumeBtn())).toBe(true);
    expect(isDisabled(restartBtn())).toBe(true);
    expect(isDisabled(leaveBtn())).toBe(false);
    expect(one('p', 'J2').textContent).toContain('Manette J2 absente');

    // Verify English copy loads from the adapter too (a language switch reloads the page).
    speak('en');
    await ctx.mount('en');
    expect(one('p', 'J2').textContent).toContain('Controller J2 missing');
    speak('fr');
    await ctx.mount('fr');

    // Clicking disabled Resume or pressing Escape while J2 is missing cannot resume.
    await act(() => { window.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Escape' })); });
    expect(ctx.session.state.value.phase).toBe('paused');

    // Plug a replacement pad in at index 3: NO manual channel.poll() — real RAF pause loop polls!
    const replacement = makePad(3);
    ctx.setPads([p0, null, null, replacement]);
    tickFrame(); // RAF sees replacement neutral
    setButton(replacement, 0, true);
    tickFrame(); // RAF sees fresh press -> claims J2
    expect(ctx.channel.status.value.missing).toEqual([]);
    // Still not ready: Resume remains disabled and notice prompts neutral + ready.
    expect(isDisabled(resumeBtn())).toBe(true);
    expect(one('p', 'J1, J2').textContent).toContain('Relâche tout');

    // Both pads go neutral -> press 0 -> release, driven solely by RAF ticks.
    setButton(replacement, 0, false);
    tickFrame(); // seenNeutral
    setButton(p0, 0, true);
    setButton(replacement, 0, true);
    tickFrame(); // pressedReady
    setButton(p0, 0, false);
    setButton(replacement, 0, false);
    tickFrame(); // ready!

    expect(ctx.channel.status.value.allReady).toBe(true);
    expect(isDisabled(resumeBtn())).toBe(false);
    expect(isDisabled(restartBtn())).toBe(false);
    expect(one('p', 'prêtes').textContent).toContain('Toutes les manettes sont prêtes.');

    // Click Resume -> back in playing with J1 and replacement J2 driving slots 0 and 1.
    await act(() => { click(resumeBtn()); });
    expect(ctx.session.state.value.phase).toBe('playing');
    p0.axes[0] = -1;
    replacement.axes[0] = 1;
    tickFrame();
    tickFrame();
    expect(ctx.frames.at(-1)?.map((s) => s?.axis ?? null)).toEqual([-100, 100, null, null]);

    // Disconnect ALL pads -> Leave button still works with touch/mouse/keyboard even with zero pads!
    ctx.setPads([null, null, null, null]);
    tickFrame();
    expect(ctx.session.state.value.phase).toBe('paused');
    expect(one('p', 'J1, J2').textContent).toContain('prend la place J1');
    expect(isDisabled(resumeBtn())).toBe(true);
    expect(isDisabled(leaveBtn())).toBe(false);
    await act(() => { click(leaveBtn()); });
    expect(ctx.session.state.value.phase).toBe('idle');

    ctx.channel.dispose();
  });

  it('M3: on EndPanel after a pad loss, gates Replay until rejoin + neutral + ready via RAF and keeps leaving enabled', async () => {
    const ctx = mountPlayScreen(2);
    const [p0, p1] = ctx.pads() as FakePad[];
    joinAndReady(ctx.channel, p0, p1);
    ctx.session.start({});
    await ctx.mount();
    tickFrame();

    // Finish the round -> EndPanel appears; Replay is disabled until everyone readies up again.
    await act(() => {
      ctx.outcome.value = { result: 'won', message: 'Arrivée !' };
      ctx.session.tick(1 / 60);
    });
    expect(ctx.session.state.value.phase).toBe('ended');
    const replayBtn = () => one('button', 'Rejouer');
    const settingsBtn = () => one('button', 'Réglages');
    expect(isDisabled(replayBtn())).toBe(true);
    expect(isDisabled(settingsBtn())).toBe(false);

    // J2 unplugs on EndPanel -> stays ended, names J2, Replay stays disabled.
    ctx.setPads([p0, null]);
    tickFrame();
    expect(ctx.session.state.value.phase).toBe('ended');
    expect(one('p', 'J2').textContent).toContain('Manette J2 absente');
    expect(isDisabled(replayBtn())).toBe(true);

    // Replacement plugs in and claims J2, then both ready up via RAF (no manual poll!).
    const replacement = makePad(2);
    ctx.setPads([p0, null, replacement]);
    tickFrame();
    setButton(replacement, 0, true);
    tickFrame();
    setButton(replacement, 0, false);
    tickFrame();
    setButton(p0, 0, true);
    setButton(replacement, 0, true);
    tickFrame();
    setButton(p0, 0, false);
    setButton(replacement, 0, false);
    tickFrame();

    expect(isDisabled(replayBtn())).toBe(false);
    await act(() => { click(replayBtn()); });
    expect(ctx.session.state.value.phase).toBe('playing');
    ctx.channel.dispose();
  });
});

describe('GamePage wiring: lifecycle, chooser handoff, PlayScreen forwarding and disposal', () => {
  it('mounts the channel only for chooser/round, preserves it across guarded start to PlayScreen, and disposes listeners on exit', async () => {
    const p0 = makePad(0);
    const p1 = makePad(1);
    let padList: (FakePad | null)[] = [p0, p1];
    const getGamepads = vi.fn(() => padList as unknown as (Gamepad | null)[]);
    Object.defineProperty(globalThis, 'navigator', { value: { getGamepads }, configurable: true });

    let created = 0;
    let disposed = 0;
    let chooserPads: GamepadChooser | undefined;
    let chooserStart: ((opts: Record<string, string>) => boolean) | undefined;
    const frames: PadFrame[] = [];

    const Panel: GameSelection['Panel'] = ({ gamepads, onStart }) => {
      chooserPads = gamepads;
      chooserStart = onStart;
      return h('div', { class: 'chooser' },
        h('button', {
          type: 'button',
          disabled: !gamepads?.status.value.allReady,
          onClick: () => onStart({}),
        }, 'Lancer'));
    };

    const module: GameModule = {
      meta: { id: 'wired-pads', title: 'Kart câblé', summary: 'Résumé.', learning: 'Savoir.', rules: ['Règle.'], players: '1-4', view: { width: 190, height: 200 } },
      selection: { options: [], ready: signal<GameSelection | undefined>({ Panel, initial: () => '' }) },
      gamepads: {
        max: 4,
        create(session) {
          created++;
          const ch = createGamepads({ session, max: 4, target: 2, getGamepads });
          return {
            ...ch,
            dispose() {
              disposed++;
              ch.dispose();
            },
          };
        },
      },
      create: () => ({
        status: signal('Départ'),
        score: signal(null),
        outcome: signal<Outcome | null>(null),
        input() {},
        gamepads(f) { frames.push(f); },
        update() {},
        render() {},
        dispose() {},
      }),
    };

    // Start page open (neither choosing nor inRound): channel must NOT be created yet.
    await show(h(GamePage, { module, games: [] }));
    expect(created).toBe(0);
    expect(getGamepads).not.toHaveBeenCalled();

    // Open chooser by submitting the start form -> channel created and passed to selection.Panel.
    await act(() => { submit(); });
    expect(created).toBe(1);
    expect(disposed).toBe(0);
    expect(chooserPads).toBeDefined();
    expect(isDisabled(one('button', 'Lancer'))).toBe(true);

    // Join and ready 2 pads in the chooser -> Start button unlocks.
    await act(() => { joinAndReady(chooserPads!, p0, p1); });
    expect(isDisabled(one('button', 'Lancer'))).toBe(false);

    // Start round from chooser -> transitions to PlayScreen keeping the EXACT SAME channel instance!
    await act(() => { chooserStart!({}); });
    expect(created).toBe(1);
    expect(disposed).toBe(0);
    tickFrame();
    p0.axes[0] = -1;
    p1.axes[0] = 1;
    tickFrame();
    expect(frames.at(-1)?.map((s) => s?.axis ?? null)).toEqual([-100, 100, null, null]);

    // Disconnect J2 -> PlayScreen forwards channel state to PausePanel (missing J2 named, Resume disabled).
    padList = [p0, null];
    tickFrame();
    expect(one('p', 'J2').textContent).toContain('Manette J2 absente');
    expect(isDisabled(one('button', 'Reprendre'))).toBe(true);

    // Leave round via PausePanel -> back on start screen, channel is disposed!
    await act(() => { click(one('button', 'Quitter la partie')); });
    expect(disposed).toBe(1);
    expect(all('button', page.root).some((b) => b.textContent?.includes('Jouer'))).toBe(true);
  });

  it('never touches navigator.getGamepads when GamePage hosts a game without module.gamepads', async () => {
    const getGamepads = vi.fn(() => []);
    Object.defineProperty(globalThis, 'navigator', { value: { getGamepads }, configurable: true });
    const module: GameModule = {
      meta: { id: 'no-pads', title: 'Sans manette', summary: 'Résumé.', learning: 'Savoir.', rules: ['Règle.'], players: 1, view: { width: 190, height: 200 } },
      create: () => ({
        status: signal('En jeu'),
        score: signal(null),
        outcome: signal<Outcome | null>(null),
        input() {},
        update() {},
        render() {},
        dispose() {},
      }),
    };
    await show(h(GamePage, { module, games: [] }));
    await act(() => { submit(); });
    tickFrame();
    tickFrame();
    expect(getGamepads).not.toHaveBeenCalled();
  });
});
