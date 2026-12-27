import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Engine } from '../../audio/door';
import { createSettings, isHeard } from './settings';
import { AFTER_VOICE, createSound, LEVELS, UNDER } from './sound';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

class FakeContext extends EventTarget {
  state = 'suspended';
  /** A call, or a browser that has seen no gesture. */
  refuses = false;
  move(state: string) {
    if (this.state === state) return;
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }
  resume = vi.fn(async () => {
    if (this.refuses) throw new DOMException('Not now', 'InvalidStateError');
    await null; // never at once
    this.move('running');
  });
  suspend = vi.fn(async () => { this.move('suspended'); });
}

function setup({ muted = false, load: loads = async () => {} } = {}) {
  const settings = createSettings(() => { throw new Error('No storage'); });
  if (isHeard(settings.state.peek()) === muted) settings.toggleAll(); // whatever the first visit is
  const log: string[] = [];
  const beats: (number | null)[] = [];
  const note = (name: string) => (...values: unknown[]) => { log.push([name, ...values.filter((value) => value !== undefined)].join(' ')); };
  const engine: Engine = {
    open: note('open'), setTension: () => {}, play: note('go'), pause: (cut) => note('rest')(cut ? 'cut' : 'fade'), end: note('finish'), close: note('close'),
    effect: note('effect'), hold: note('hold'), setVolumes: note('volumes'), setPulse: (pulse) => { beats.push(pulse?.tempo ?? null); }, beat: { tempo: 150, beats: 4, place: 1.5 }, voices: 0,
    prepareInstrument: note('prepare'), releaseInstrument: note('release instrument'),
  };
  const context = new FakeContext();
  let cut = () => {};
  const createContext = vi.fn((lose: () => void) => {
    cut = lose;
    return context as unknown as AudioContext;
  });
  const load = vi.fn(async () => {
    await loads();
    return () => engine;
  });
  const held = { session: false };
  const sound = createSound({ settings, createContext, taken: () => held.session, load });
  const onCut = vi.fn();
  /** What the engine is told by `run`, and by all that follows at once. */
  const told = async (run: () => void) => {
    log.length = 0;
    run();
    await vi.advanceTimersByTimeAsync(0);
    return [...log];
  };
  const start = () => told(() => {
    sound.open('jardin', onCut);
    sound.go();
  });
  return { settings, sound, context, createContext, load, onCut, told, start, log, beats, held, systemCut: () => cut() };
}
const VOLUMES = `volumes ${LEVELS.music} ${LEVELS.effects}`;

it('plays the sounds of a game that has no music', async () => {
  const { sound, told } = setup();
  const heard = await told(() => {
    sound.open(undefined, () => {});
    sound.go();
  });
  expect(heard).toContain('go');
  expect(heard.join()).not.toContain('open');
  expect(await told(() => sound.effect('low', 0, 4))).toEqual(['effect low 0 4']);
  expect(await told(() => sound.finish('won'))).toEqual(['finish won']);
});

it('keeps the instrument across pauses and rounds until the game page is left', async () => {
  const { sound, told } = setup();
  const open = () => sound.open(undefined, () => {}, 'piano-note');
  const go = () => { open(); sound.go(); };
  expect(await told(go)).toEqual([VOLUMES, 'prepare piano-note', 'go']);
  expect(await told(sound.rest)).toEqual(['rest fade']);
  await vi.advanceTimersByTimeAsync(400);
  expect(await told(sound.go)).toEqual(['go']);
  expect(await told(() => sound.finish('finished'))).toEqual(['finish finished']);

  expect(await told(go)).toEqual(['prepare piano-note', 'go']);
  expect(await told(go)).toEqual(['close', 'prepare piano-note', 'go']);
  sound.rest();
  await vi.advanceTimersByTimeAsync(400);
  expect(await told(sound.close)).toEqual(['close']);
  expect(await told(sound.releaseInstrument)).toEqual(['release instrument']);
});

it('creates nothing, loads nothing and plays nothing before a round goes', async () => {
  const { sound, createContext, load, told, start } = setup();
  expect(await told(() => {
    sound.touch();
    sound.effect('tap');
    sound.open('jardin', () => {});
    sound.touch();
    sound.setTension(1);
    sound.rest();
    sound.close();
  })).toEqual([]);
  expect([createContext.mock.calls.length, load.mock.calls.length]).toEqual([0, 0]);
  expect(await start()).toEqual([VOLUMES, 'open jardin', 'go']);
  expect(await told(() => sound.effect('hop', 0.1))).toEqual(['effect hop 0.1']);
  expect(await told(() => sound.effect('hop', 0, 3))).toEqual(['effect hop 0 3']);
  expect(await told(() => sound.effect('hop', 0, undefined, 0.5))).toEqual(['effect hop 0 0.5']);
});

it('forgets the beat of a round when the next one opens', async () => {
  const { sound, told, start, beats } = setup();
  sound.open('jardin', () => {});
  sound.setPulse({ tempo: 150, now: () => 0 });
  await told(sound.go);
  expect(beats.at(-1)).toBe(150);
  await told(() => sound.finish('won'));
  await start();
  expect(beats.at(-1)).toBeNull();
});

it('tells the beat only while the music can be heard', async () => {
  const { settings, sound, context, told, start } = setup();
  expect(sound.beat()).toBeNull();
  await start();
  expect(sound.beat()).toEqual({ tempo: 150, beats: 4, place: 1.5 });
  await told(sound.rest);
  expect(sound.beat()).toBeNull();
  await told(sound.go);
  expect(sound.beat()).not.toBeNull();
  await told(() => settings.toggle('music'));
  expect(sound.beat()).toBeNull();
  await told(() => settings.toggle('music'));
  expect(sound.beat()).not.toBeNull();
  await told(sound.hide);
  expect(sound.beat()).toBeNull();
  sound.close();

  const refused = setup();
  refused.context.refuses = true;
  await refused.start();
  expect(refused.sound.beat()).toBeNull();
  expect(context.state).toBeDefined();
});

it('creates nothing while the sound is off, and stops when another tab turns it off', async () => {
  const quiet = setup({ muted: true });
  expect(await quiet.start()).toEqual([]);
  expect([quiet.createContext.mock.calls.length, quiet.load.mock.calls.length]).toEqual([0, 0]);

  const { settings, sound, context, told, start } = setup();
  await start();
  expect(await told(() => settings.receive('{"version":1,"muted":true}'))).toEqual(['rest fade']);
  await vi.advanceTimersByTimeAsync(500);
  expect(context.state).toBe('suspended');
  expect(await told(() => {
    settings.receive('{"version":1,"muted":false}');
    sound.touch();
    sound.effect('tap');
  })).toEqual([]);
});

it('is silent in a pause, lets the hardware rest, and goes on with the player', async () => {
  const { sound, context, told, start } = setup();
  await start();
  expect(await told(() => sound.rest())).toEqual(['rest fade']);
  expect(context.state).toBe('running'); // the time of the fade
  await vi.advanceTimersByTimeAsync(500);
  expect(context.state).toBe('suspended');
  expect(vi.getTimerCount()).toBe(0);
  expect(await told(() => {
    sound.effect('tap');
    sound.touch();
  })).toEqual([]);
  expect(await told(() => sound.go())).toEqual(['go']); // the music was open already
  // Back before the end of the fade: the hardware does not stop later.
  await told(() => sound.rest());
  expect(await told(() => sound.go())).toEqual(['go']);
  await vi.advanceTimersByTimeAsync(5000);
  expect(context.state).toBe('running');
});

it('changes the music and the effects apart, during a pause', async () => {
  const { settings, sound, told, start } = setup();
  await start();
  await told(() => sound.rest());
  await told(() => settings.toggle('music'));
  expect(await told(() => sound.go())).toEqual(['close', 'go']);
  expect(await told(() => sound.effect('tap'))).toEqual(['effect tap']);
  await told(() => sound.rest());
  await told(() => {
    settings.toggle('music');
    settings.toggle('effects');
  });
  expect(await told(() => sound.go())).toEqual(['open jardin', 'go']);
  expect(await told(() => sound.effect('tap'))).toEqual([]);
});

it.each(['interrupted', 'suspended'])('stops for a call (%s), pauses the round, and comes back only with the player', async (state) => {
  const { sound, context, onCut, told, start } = setup();
  onCut.mockImplementation(() => sound.rest()); // the round is paused
  await start();
  context.refuses = true;
  expect(await told(() => context.move(state))).toEqual(['rest cut']);
  expect(onCut).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(1000);
  // The player goes on during the call: refused, then tried again at the next gesture.
  expect(await told(() => sound.go())).toEqual([]);
  expect(await told(() => sound.touch())).toEqual([]);
  await told(() => sound.rest());
  // The call is over and the system starts the context again: still silence.
  context.refuses = false;
  expect(await told(() => context.move('running'))).toEqual([]);
  expect(context.state).toBe('suspended');
  expect(await told(() => sound.go())).toEqual(['go']);
  expect(onCut).toHaveBeenCalledOnce();
});

/** Milliseconds: the first look at the state of a context that says nothing, then the time after which only a gesture looks again. */
const [SOON, LATE] = [300, 5500];

it('starts with a context that runs, though its promise never answers and nothing tells the change', async () => {
  const { context, told, start, sound } = setup();
  context.resume.mockImplementation(() => {
    context.state = 'running';
    return new Promise(() => {});
  });
  expect(await start()).toEqual([VOLUMES]);
  expect(await told(() => vi.advanceTimersByTime(SOON))).toEqual(['open jardin', 'go']);
  expect(await told(() => sound.effect('tap'))).toEqual(['effect tap']);
  await told(() => sound.rest());
  await vi.advanceTimersByTimeAsync(1000);
  expect(vi.getTimerCount()).toBe(0);
  await told(() => sound.go());
  expect(await told(() => vi.advanceTimersByTime(SOON))).toEqual(['go']);
});

it('does not believe a promise that answers while the context does not run, and starts once it does', async () => {
  const { context, onCut, told, start, sound } = setup();
  context.resume.mockImplementation(async () => {});
  expect(await start()).toEqual([VOLUMES]);
  expect(await told(() => sound.effect('tap'))).toEqual([]);
  expect(await told(() => vi.advanceTimersByTime(1000))).toEqual([]);
  context.state = 'running'; // without a word
  expect(await told(() => vi.advanceTimersByTime(SOON))).toEqual(['open jardin', 'go']);
  expect(onCut).not.toHaveBeenCalled(); // the round has never waited for its music
});

it('looks for some seconds, then again at a gesture, even one that comes again and again', async () => {
  const { context, told, start, sound } = setup();
  context.resume.mockImplementation(() => new Promise(() => {}));
  await start();
  await vi.advanceTimersByTimeAsync(LATE);
  expect(vi.getTimerCount()).toBe(0);
  context.state = 'running';
  expect(await told(() => vi.advanceTimersByTime(LATE))).toEqual([]);
  expect(await told(() => {
    for (let i = 0; i < 6; i++) {
      sound.touch();
      vi.advanceTimersByTime(50);
    }
  })).toEqual(['open jardin', 'go']);
});

it('does not look any more once the round is paused, left or silent', async () => {
  for (const stop of ['rest', 'hide', 'close', 'mute'] as const) {
    const { context, settings, told, start, sound } = setup();
    context.resume.mockImplementation(() => new Promise(() => {}));
    await start();
    if (stop === 'mute') settings.toggleAll();
    else sound[stop]();
    context.state = 'running';
    expect(await told(() => vi.advanceTimersByTime(LATE)), stop).toEqual([]);
    expect(vi.getTimerCount(), stop).toBe(0);
  }
});

it('pauses the round for a call that comes before the first note, but not for its own last rest that ends late', async () => {
  const { context, onCut, told, start, sound } = setup();
  context.resume.mockImplementation(() => new Promise(() => {}));
  await start();
  expect(await told(() => context.move('interrupted'))).toEqual(['rest cut']);
  expect(onCut).toHaveBeenCalledOnce();
  await told(() => sound.go());
  context.move('suspended');
  expect(onCut).toHaveBeenCalledOnce();
  expect(await told(() => context.move('running'))).toEqual(['open jardin', 'go']);
});

it('believes a system that says by itself that it takes the sound', async () => {
  const { onCut, told, start, systemCut } = setup();
  expect(await told(() => systemCut())).toEqual([]);
  await start();
  expect(await told(() => systemCut())).toEqual(['rest cut']);
  expect(onCut).toHaveBeenCalledOnce();
});

it('stops as soon as the page is hidden, whatever is heard, and waits for the player', async () => {
  const { sound, context, onCut, told, start } = setup();
  await start();
  expect(await told(() => {
    sound.hide();
    sound.rest(); // the round is paused by the page
  })).toEqual(['rest cut']);
  await vi.advanceTimersByTimeAsync(100);
  expect(context.state).toBe('suspended');
  await told(() => sound.go());
  expect(await told(() => sound.finish('won'))).toEqual(['finish won']);
  expect(await told(() => sound.hide())).toEqual(['rest cut']);
  expect(onCut).not.toHaveBeenCalled();
});

it('does not start late when the round was paused or left during the loading', async () => {
  for (const stop of ['rest', 'close'] as const) {
    let arrive = () => {};
    const { sound, told, start } = setup({ load: () => new Promise<void>((resolve) => { arrive = resolve; }) });
    expect(await start()).toEqual([]);
    sound[stop]();
    expect(await told(arrive)).toEqual([VOLUMES]);
  }
});

it('lets the last phrase be heard, then the hardware rest', async () => {
  const { sound, context, told, start } = setup();
  await start();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(await told(() => sound.finish('lost'))).toEqual(['finish lost']);
  await vi.advanceTimersByTimeAsync(9000);
  expect(context.state).toBe('running');
  await vi.advanceTimersByTimeAsync(4000);
  expect(context.state).toBe('suspended');
  // The next round has its own music.
  expect(await start()).toEqual(['open jardin', 'go']);
  expect(await told(() => sound.close())).toEqual(['close']);
  await vi.advanceTimersByTimeAsync(1500);
  expect(context.state).toBe('suspended');
});

it('lets the games go on without Web Audio or without the engine, and tries again later', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  let offline = true;
  const { sound, load, told, start } = setup({ load: async () => { if (offline) throw new Error('offline'); } });
  expect(await start()).toEqual([]);
  expect(warn).toHaveBeenCalledOnce();
  offline = false;
  await told(() => sound.rest());
  expect(await told(() => sound.go())).toEqual([VOLUMES, 'open jardin', 'go']);
  expect(load).toHaveBeenCalledTimes(2);

  const none = createSound({ settings: createSettings(() => { throw new Error(); }), createContext: () => null, load });
  none.open('jardin', () => {});
  none.go();
  none.effect('tap');
  none.finish('won');
  expect(load).toHaveBeenCalledTimes(2);
});

it('goes under a voice, and comes back, also when the engine comes in between', async () => {
  const { sound, told, start } = setup();
  const under = `volumes ${LEVELS.music * UNDER} ${LEVELS.effects * UNDER}`;
  await told(() => sound.lower(true)); // the voice starts with the round
  expect(await start()).toEqual([under, 'open jardin', 'go']);
  expect(await told(() => sound.lower(true))).toEqual([]);
  expect(await told(() => sound.lower(false))).toEqual([VOLUMES]);
});

it('does not load the engine for the voice alone', async () => {
  const { settings, load, start } = setup();
  settings.toggle('music');
  settings.toggle('effects');
  expect(isHeard(settings.state.peek())).toBe(true);
  expect(await start()).toEqual([]);
  expect(load).not.toHaveBeenCalled();
});

// The voice of the page: on an iPhone, the speech of the device may take the sound as a call does ----------------------------------------------

/** A round whose voice speaks, and which its own cut would pause. */
async function speaking() {
  const all = setup();
  all.onCut.mockImplementation(() => all.sound.rest());
  await all.start();
  all.sound.lower(true);
  return all;
}

it('does not pause the round for its own voice, and the music comes back with the system', async () => {
  const { context, onCut, told, sound } = await speaking();
  expect(await told(() => context.move('interrupted'))).toEqual(['rest cut']);
  await vi.advanceTimersByTimeAsync(10_000); // a long voice
  expect(await told(() => sound.lower(false))).toEqual([VOLUMES, 'go']);
  await vi.advanceTimersByTimeAsync(60_000);
  expect([onCut.mock.calls.length, context.state]).toEqual([0, 'running']);
});

it('does not pause the round when the voice takes the sound before the first note', async () => {
  const { sound, context, onCut, told, start } = setup();
  context.resume.mockImplementation(() => new Promise(() => {}));
  sound.lower(true);
  await start();
  await told(() => context.move('interrupted'));
  await vi.advanceTimersByTimeAsync(LATE);
  sound.lower(false);
  expect(await told(() => context.move('running'))).toEqual(['open jardin', 'go']);
  await vi.advanceTimersByTimeAsync(AFTER_VOICE);
  expect(onCut).not.toHaveBeenCalled();
});

it('does not pause the round for a short interruption just after the voice', async () => {
  const { sound, context, onCut, told } = await speaking();
  await told(() => sound.lower(false));
  await vi.advanceTimersByTimeAsync(AFTER_VOICE / 2);
  expect(await told(() => context.move('interrupted'))).toEqual(['rest cut']);
  expect(await told(() => context.move('running'))).toEqual(['go']);
  await vi.advanceTimersByTimeAsync(AFTER_VOICE);
  expect(onCut).not.toHaveBeenCalled();
});

it('waits for a touch when the system leaves the sound suspended after the voice', async () => {
  const { sound, context, onCut, told } = await speaking();
  context.refuses = true;
  await told(() => context.move('interrupted'));
  await told(() => context.move('suspended'));
  await told(() => sound.lower(false));
  await vi.advanceTimersByTimeAsync(AFTER_VOICE + LATE);
  expect(onCut).not.toHaveBeenCalled();
  context.refuses = false;
  expect(await told(() => sound.touch())).toEqual(['go']);
});

it('pauses the round for an interruption that goes on after the voice', async () => {
  const { sound, context, onCut, told } = await speaking();
  context.refuses = true;
  await told(() => context.move('interrupted'));
  await told(() => sound.lower(false));
  await vi.advanceTimersByTimeAsync(AFTER_VOICE - 1);
  expect(onCut).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(onCut).toHaveBeenCalledOnce();
  // As after any call: only the player brings the music back.
  context.refuses = false;
  expect(await told(() => context.move('running'))).toEqual([]);
  expect(await told(() => sound.go())).toEqual(['go']);
});

it('pauses the round at once for an interruption long after the voice', async () => {
  const { sound, context, onCut, told } = await speaking();
  await told(() => sound.lower(false));
  await vi.advanceTimersByTimeAsync(AFTER_VOICE);
  expect(await told(() => context.move('interrupted'))).toEqual(['rest cut']);
  expect(onCut).toHaveBeenCalledOnce();
});

it('asks the system itself at the end of the voice, when only the system tells the interruption', async () => {
  for (const goesOn of [false, true]) {
    const { sound, onCut, told, held, systemCut } = await speaking();
    held.session = true;
    expect(await told(systemCut)).toEqual([]); // the context runs: the music too
    held.session = goesOn;
    await told(() => sound.lower(false));
    await vi.advanceTimersByTimeAsync(AFTER_VOICE);
    expect(onCut).toHaveBeenCalledTimes(goesOn ? 1 : 0);
  }
});

it('stays silent when the page is hidden, or the round paused, during an interruption by the voice', async () => {
  for (const how of ['hide', 'rest'] as const) {
    const { sound, context, onCut, told } = await speaking();
    await told(() => context.move('interrupted'));
    await told(() => {
      sound[how]();
      sound.lower(false); // the pause ends the voice
      sound.rest();
    });
    expect(await told(() => context.move('running'))).toEqual([]);
    await vi.advanceTimersByTimeAsync(AFTER_VOICE);
    expect([context.state, onCut.mock.calls.length], how).toEqual(['suspended', 0]);
    expect(vi.getTimerCount(), how).toBe(0);
    expect(await told(() => sound.go()), how).toEqual(['go']);
  }
});

it.each(['rest', 'finish', 'close'] as const)('keeps what it excuses to the round of the voice: %s', async (leave) => {
  for (const order of ['before', 'after']) {
    const { sound, context, onCut, told, start } = await speaking();
    const stop = () => { if (leave === 'finish') sound.finish('won'); else sound[leave](); };
    // The voice and the round stop together, in any order.
    if (order === 'before') sound.lower(false);
    stop();
    if (order === 'after') sound.lower(false);
    if (leave === 'rest') await told(() => sound.go());
    else await start();
    onCut.mockClear();
    expect(await told(() => context.move('interrupted')), order).toEqual(['rest cut']);
    expect(onCut, order).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(AFTER_VOICE);
    expect(onCut, order).toHaveBeenCalledOnce();
  }
});

it('leaves no timer behind once the round of the voice is over', async () => {
  const { sound } = await speaking();
  sound.lower(false);
  sound.rest();
  await vi.advanceTimersByTimeAsync(500);
  expect(vi.getTimerCount()).toBe(0);
});

it('keeps up a sound that lasts only while the round goes and the effects are heard', async () => {
  const { sound, settings, start, told } = setup();
  const hold = () => told(() => sound.hold('motor', 0.5, 1.2));
  expect(await hold()).toEqual([]);
  await start();
  expect(await hold()).toEqual(['hold motor 0.5 1.2']);
  await told(() => sound.rest());
  expect(await hold()).toEqual([]);
  await told(() => sound.go());
  expect(await hold()).toEqual(['hold motor 0.5 1.2']);
  await told(() => sound.hide());
  expect(await hold()).toEqual([]);
  await told(() => sound.touch());
  await told(() => { if (isHeard(settings.state.peek())) settings.toggleAll(); });
  expect(await hold()).toEqual([]);
});

it('takes away what lasts with a round that is left, also without music, and touches nothing else', async () => {
  const { sound, told } = setup();
  const round = () => { sound.open(undefined, () => {}); sound.go(); };
  await told(round);
  await told(() => sound.effect('tap'));
  expect(await told(() => sound.close()), 'only short sounds: they ring to their end').not.toContain('close');
  await told(round);
  await told(() => sound.hold('rolling', 0.5));
  expect(await told(() => sound.close())).toContain('close');
  // Another round takes its place at once.
  await told(round);
  await told(() => sound.hold('rolling', 0.5));
  expect((await told(round))[0]).toBe('close');
  // The end of a round does it by itself.
  await told(() => sound.hold('rolling', 0.5));
  expect(await told(() => sound.finish('won'))).toEqual(['finish won']);
  expect(await told(round)).not.toContain('close');
});
