import { expect, it } from 'vitest';
import { createSettings, DEFAULTS, parseSettings, STORAGE_KEY } from './settings';

/** Two tabs share one storage. What one writes is told to the other, as browsers do, unless it sleeps. */
function open(initial?: string) {
  const entries = new Map(initial === undefined ? [] : [[STORAGE_KEY, initial]]);
  const storage = { getItem: (key: string) => entries.get(key) ?? null, setItem: (key: string, value: string) => void entries.set(key, value) } as Storage;
  const tab = () => createSettings(() => storage);
  return { entries, tab, kept: () => entries.get(STORAGE_KEY) ?? null };
}
const ON = { muted: false, music: true, effects: true };

it('keeps the choices on the device, each part on its own', () => {
  const { tab, kept } = open();
  const first = tab();
  expect(first.state.value).toEqual(ON);
  first.toggle('music');
  expect(JSON.parse(kept()!)).toEqual({ version: 1, ...ON, music: false });
  expect(tab().state.value).toEqual({ ...ON, music: false });
  first.toggle('music');
  first.toggleAll();
  expect(tab().state.value).toEqual({ ...ON, muted: true });
});

it('brings back what was there before the silence, and both when nothing was', () => {
  const settings = open().tab();
  settings.toggle('music');
  settings.toggleAll();
  settings.toggleAll();
  expect(settings.state.value).toEqual({ ...ON, music: false });
  settings.toggle('effects');
  expect(settings.state.value).toEqual({ muted: false, music: false, effects: false });
  settings.toggleAll();
  expect(settings.state.value).toEqual(ON);
});

it('brings back one part alone when it is asked for after silence', () => {
  const settings = open().tab();
  settings.toggleAll();
  settings.toggle('effects');
  expect(settings.state.value).toEqual({ muted: false, music: false, effects: true });
});

it('never loses a choice of silence: an entry that cannot be read means silence', () => {
  expect(parseSettings(null)).toEqual(DEFAULTS);
  for (const text of ['', 'x', '3', 'null', '[]', '{"version":1}', '{"version":1,"muted":"yes"}']) expect(parseSettings(text).muted, text).toBe(true);
  expect(parseSettings('{"version":2,"muted":true,"volume":4}')).toEqual({ ...ON, muted: true });
  expect(parseSettings('{"version":1,"muted":false,"music":99,"effects":false}')).toEqual({ ...ON, effects: false });
});

it('takes silence from another tab, never sound', () => {
  const { tab, kept } = open();
  const [here, there] = [tab(), tab()];
  there.toggleAll();
  here.receive(kept());
  expect(here.state.value.muted).toBe(true);
  there.toggleAll();
  here.receive(kept());
  expect(here.state.value.muted).toBe(true);
  // The whole storage is cleared elsewhere: the silence chosen here is written again.
  here.receive(null);
  expect(here.state.value.muted).toBe(true);
  expect(tab().state.value.muted).toBe(true);
});

it('does not undo the silence of another tab that it has not heard of', () => {
  const { tab } = open();
  const [asleep, other] = [tab(), tab()];
  other.toggleAll();
  asleep.toggle('music'); // off: less sound still
  expect(tab().state.value).toEqual({ muted: true, music: false, effects: true });
  asleep.toggle('effects'); // asked for here
  expect(tab().state.value).toEqual({ muted: false, music: false, effects: true });
});

it('lasts for the visit without a storage', () => {
  const settings = createSettings(() => { throw new Error('No storage'); });
  settings.toggleAll();
  expect(settings.state.value.muted).toBe(true);
  settings.receive(null);
  expect(settings.state.value.muted).toBe(true);
});
