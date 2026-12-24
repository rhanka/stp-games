import { afterEach, beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('window', new EventTarget());
});
afterEach(() => vi.unstubAllGlobals());

class FakeWorker extends EventTarget {
  state = 'installing';
  postMessage = vi.fn();
  become(state: string) {
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }
}

class FakeRegistration extends EventTarget {
  installing: FakeWorker | null = null;
  waiting: FakeWorker | null = null;
  active: FakeWorker | null = null;
  update = async () => {};
}

async function follow(registration: FakeRegistration) {
  const register = vi.fn(async () => registration);
  const reload = vi.fn();
  vi.stubGlobal('navigator', { serviceWorker: { register } });
  vi.stubGlobal('location', { reload });
  const update = await import('./update');
  await update.followUpdates();
  return { ...update, register, reload };
}

function download(registration: FakeRegistration) {
  const worker = new FakeWorker();
  registration.installing = worker;
  registration.dispatchEvent(new Event('updatefound'));
  registration.installing = null;
  registration.waiting = worker;
  worker.become('installed');
  return worker;
}

it('registers the worker relative to the page and stays silent on the first install', async () => {
  const registration = new FakeRegistration();
  const { register, updateReady } = await follow(registration);
  expect(register).toHaveBeenCalledWith('./sw.js', { updateViaCache: 'none' });
  download(registration);
  expect(updateReady.value).toBe(false);
});

it('asks once for the older files to be deleted, a moment after the start, and only when it knows its version', async () => {
  vi.useFakeTimers();
  try {
    const registration = new FakeRegistration();
    const { CLEAN_AFTER, followUpdates } = await follow(registration);
    registration.active = new FakeWorker(); // the first install ends meanwhile
    await vi.advanceTimersByTimeAsync(2 * CLEAN_AFTER);
    expect(registration.active.postMessage).not.toHaveBeenCalled();
    await followUpdates({ mayReload: () => false, script: 'https://games.example/assets/index-1.js' });
    await vi.advanceTimersByTimeAsync(CLEAN_AFTER - 1);
    expect(registration.active.postMessage).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2 * CLEAN_AFTER);
    expect(registration.active.postMessage.mock.calls.map(([message]) => message)).toEqual([{ clean: 'https://games.example/assets/index-1.js' }]);
  } finally {
    vi.useRealTimers();
  }
});

it('asks again for the cleanup when it was refused, at most once a minute, until it is done', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  const settle = async () => {
    for (let turn = 0; turn < 5; turn++) await new Promise((resolve) => setImmediate(resolve)); // real message ports
  };
  try {
    const registration = new FakeRegistration();
    const worker = (registration.active = new FakeWorker());
    const answers = [false, null, true]; // refused, no answer, done
    const asked = vi.fn();
    worker.postMessage.mockImplementation((message: object, [port]: MessagePort[]) => {
      asked(message);
      const answer = answers.shift();
      if (answer !== null) port.postMessage(answer);
    });
    const { CLEAN_AFTER, followUpdates, lookForUpdate, LOOK_EVERY } = await follow(registration);
    await followUpdates({ mayReload: () => false, script: 'index-1.js' });
    const look = async (after: number) => {
      await vi.advanceTimersByTimeAsync(after);
      lookForUpdate();
      await settle();
      return asked.mock.calls.length;
    };
    expect(await look(CLEAN_AFTER - 1)).toBe(0);
    expect(await look(1)).toBe(1);
    expect(await look(1000)).toBe(1);
    expect(await look(LOOK_EVERY)).toBe(2);
    expect(await look(LOOK_EVERY)).toBe(3);
    expect(await look(LOOK_EVERY)).toBe(3);
    expect(asked).toHaveBeenLastCalledWith({ clean: 'index-1.js' });
  } finally {
    vi.useRealTimers();
  }
});

it('names to the worker the shelves that the page has loaded before it, then each new one, and says nothing without a worker', async () => {
  const controller = new FakeWorker();
  const { keepSeenBoxes, noteShelf } = await import('./update');
  vi.stubGlobal('navigator', {});
  noteShelf('https://games.example/assets/one.js');
  vi.stubGlobal('navigator', { serviceWorker: { controller: null } });
  keepSeenBoxes();
  vi.stubGlobal('navigator', { serviceWorker: { controller } });
  keepSeenBoxes();
  expect(controller.postMessage).toHaveBeenLastCalledWith({ seen: ['https://games.example/assets/one.js'] });
  noteShelf('https://games.example/assets/two.js');
  expect(controller.postMessage).toHaveBeenLastCalledWith({ seen: ['https://games.example/assets/one.js', 'https://games.example/assets/two.js'] });
  expect(controller.postMessage).toHaveBeenCalledTimes(2);
});

const neverReady = () => Object.assign(new FakeRegistration(), { installing: new FakeWorker(), update: vi.fn(async () => {}) });
it.each<[string, object]>([
  ['no worker', {}],
  ['a blocked worker, which gives no registration', { serviceWorker: { register: async () => undefined } }],
  ['a refused worker', { serviceWorker: { register: async () => { throw new DOMException('refused', 'SecurityError'); } } }],
  ['a registration that never ends', { serviceWorker: { register: () => new Promise(() => {}) } }],
  ['a worker that never becomes ready', { serviceWorker: { register: async () => neverReady() } }],
])('works with %s, without an error in the console', async (_, navigator) => {
  vi.useFakeTimers();
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    const reload = vi.fn();
    vi.stubGlobal('navigator', navigator);
    vi.stubGlobal('location', { reload });
    const { applyUpdate, CLEAN_AFTER, followUpdates, lookNow, tryUpdate, updateReady } = await import('./update');
    const ended = vi.fn();
    void followUpdates({ mayReload: () => true, script: 'index-1.js' }).then(ended);
    await vi.advanceTimersByTimeAsync(2 * CLEAN_AFTER);
    lookNow();
    tryUpdate();
    await vi.advanceTimersByTimeAsync(2 * CLEAN_AFTER);
    expect(ended).toHaveBeenCalledTimes(_ === 'a registration that never ends' ? 0 : 1);
    expect(error).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(_ === 'a refused worker' ? 1 : 0);
    expect(updateReady.value).toBe(false);
    expect(reload).not.toHaveBeenCalled();
    applyUpdate(() => true); // the button of the player still loads the page again
    expect(reload).toHaveBeenCalledOnce();
  } finally {
    error.mockRestore();
    warn.mockRestore();
    vi.useRealTimers();
  }
});

it('announces an update and reloads only once it is accepted and active', async () => {
  const registration = new FakeRegistration();
  registration.active = new FakeWorker();
  const { applyUpdate, reload, updateReady } = await follow(registration);
  const worker = download(registration);
  expect(updateReady.value).toBe(true);
  expect(worker.postMessage).not.toHaveBeenCalled();

  applyUpdate(() => true);
  expect(worker.postMessage).toHaveBeenCalledWith('apply-update');
  worker.become('activating');
  expect(reload).not.toHaveBeenCalled();
  worker.become('activated');
  expect(reload).toHaveBeenCalledOnce();
});

it('does not reload when a game was opened in the meantime', async () => {
  const registration = new FakeRegistration();
  registration.active = new FakeWorker();
  const { applyUpdate, reload } = await follow(registration);
  const worker = download(registration);
  applyUpdate(() => false);
  worker.become('activated');
  expect(reload).not.toHaveBeenCalled();
});

it('offers the installation only while the browser does, and asks once', async () => {
  const target = new EventTarget();
  vi.stubGlobal('window', target);
  const { canInstall, followInstall, install } = await import('./install');
  followInstall();
  expect(canInstall()).toBe(false);

  const offer = () => {
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: vi.fn(async () => {}) });
    target.dispatchEvent(event);
    return event;
  };
  const event = offer();
  expect(event.defaultPrevented).toBe(true);
  expect(event.prompt).not.toHaveBeenCalled();
  expect(canInstall()).toBe(true);
  await install();
  await install();
  expect(event.prompt).toHaveBeenCalledOnce();
  expect(canInstall()).toBe(false);

  offer();
  target.dispatchEvent(new Event('appinstalled'));
  expect(canInstall()).toBe(false);
});

it.each([[undefined, false], [true, false], [false, true]])('explains the Share menu on iOS only, until installed: %s', async (standalone, expected) => {
  vi.stubGlobal('navigator', { standalone });
  const { needsManualInstall } = await import('./install');
  expect(needsManualInstall()).toBe(expected);
});
