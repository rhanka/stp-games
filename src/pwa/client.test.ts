import { afterEach, beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => vi.resetModules());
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
    expect(registration.active.postMessage.mock.calls).toEqual([[{ clean: 'https://games.example/assets/index-1.js' }]]);
  } finally {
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
