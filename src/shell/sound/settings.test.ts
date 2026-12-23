import { expect, it } from 'vitest';
import { createSettings, DEFAULTS, isHeard, parseSettings, STORAGE_KEY } from './settings';

/** Two tabs share one storage. What one writes is told to the other, as browsers do, unless it sleeps. */
function open(initial?: string) {
  const entries = new Map(initial === undefined ? [] : [[STORAGE_KEY, initial]]);
  const storage = { getItem: (key: string) => entries.get(key) ?? null, setItem: (key: string, value: string) => void entries.set(key, value) } as Storage;
  const tab = () => createSettings(() => storage);
  return { entries, tab, kept: () => entries.get(STORAGE_KEY) ?? null };
}
const ON = { muted: false, music: true, effects: true, voice: true };
/** What a player has who has already heard a round: these tests do not depend on the first visit. */
const HEARD = JSON.stringify({ version: 1, ...ON });

it('is on at the first visit, music and effects', () => {
  expect(open().tab().state.value).toEqual({ muted: false, music: true, effects: true, voice: true });
});

it('keeps the choices on the device, each part on its own', () => {
  const { tab, kept } = open(HEARD);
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
  const settings = open(HEARD).tab();
  settings.toggle('music');
  settings.toggleAll();
  settings.toggleAll();
  expect(settings.state.value).toEqual({ ...ON, music: false });
  settings.toggle('effects');
  settings.toggle('voice');
  expect(settings.state.value).toEqual({ muted: false, music: false, effects: false, voice: false });
  settings.toggleAll();
  expect(settings.state.value).toEqual(ON);
});

it('brings back one part alone when it is asked for after silence', () => {
  const settings = open(HEARD).tab();
  settings.toggleAll();
  settings.toggle('effects');
  expect(settings.state.value).toEqual({ muted: false, music: false, effects: true, voice: false });
  settings.toggleAll();
  settings.toggle('voice');
  expect(settings.state.value).toEqual({ muted: false, music: false, effects: false, voice: true });
  settings.toggleAll();
  settings.toggleAll();
  expect(settings.state.value).toEqual({ muted: false, music: false, effects: false, voice: true });
});

it('does not count the voice in a game that has none', () => {
  const settings = open(JSON.stringify({ version: 1, muted: false, music: false, effects: false, voice: true })).tab();
  expect([isHeard(settings.state.value), isHeard(settings.state.value, false)]).toEqual([true, false]);
  settings.toggleAll(false); // "Remettre le son": something is heard
  expect(settings.state.value).toEqual(ON);
  settings.toggle('music');
  settings.toggleAll(false);
  expect(settings.state.value).toEqual({ ...ON, music: false, muted: true });
  settings.toggleAll(false);
  expect(settings.state.value).toEqual({ ...ON, music: false });
});

it('never loses a choice of silence: an entry that cannot be read means silence', () => {
  expect(parseSettings(null)).toEqual(DEFAULTS);
  for (const text of ['', 'x', '3', 'null', '[]', '{"version":1}', '{"version":1,"muted":"yes"}']) expect(parseSettings(text).muted, text).toBe(true);
  expect(parseSettings('{"version":1,"muted":false,"music":99,"effects":false}')).toEqual({ ...ON, effects: false });
});

it('takes an entry of another version for silence, and leaves it as it is until the player chooses', () => {
  for (const text of ['{"version":2,"muted":false,"music":true,"effects":true}', '{"version":"1","muted":false}', '{"muted":false}', '{"version":0,"muted":false,"music":false}']) {
    const { entries, tab, kept } = open(text);
    const settings = tab();
    expect(settings.state.value, text).toEqual({ ...ON, muted: true });
    settings.receive(text);
    settings.receive(null); // late news of a storage that was cleared, then written by that other version
    expect(kept(), text).toBe(text);
    settings.toggle('music');
    expect(JSON.parse(kept()!)).toEqual({ version: 1, muted: false, music: true, effects: false, voice: false });
    // A tab with sound on hears of it: silent too, and nothing written.
    entries.set(STORAGE_KEY, HEARD);
    const other = tab();
    entries.set(STORAGE_KEY, text);
    other.receive(text);
    expect(other.state.value.muted, text).toBe(true);
    expect(kept(), text).toBe(text);
  }
});

it('takes silence from another tab, never sound', () => {
  const { entries, tab, kept } = open(HEARD);
  const [here, there] = [tab(), tab()];
  there.toggleAll();
  here.receive(kept());
  expect(here.state.value.muted).toBe(true);
  there.toggleAll();
  here.receive(kept());
  expect(here.state.value.muted).toBe(true);
  // The whole storage is cleared elsewhere: the silence chosen here is written again.
  entries.clear();
  here.receive(null);
  expect(here.state.value.muted).toBe(true);
  expect(tab().state.value.muted).toBe(true);
});

it('does not undo the silence of another tab that it has not heard of', () => {
  const { tab } = open(HEARD);
  const [asleep, other] = [tab(), tab()];
  other.toggleAll();
  asleep.toggle('music'); // off: less sound still
  expect(tab().state.value).toEqual({ muted: true, music: false, effects: true, voice: true });
  asleep.toggle('effects'); // asked for here
  expect(tab().state.value).toEqual({ muted: false, music: false, effects: true, voice: false });
});

it('lasts for the visit without a storage', () => {
  const settings = createSettings(() => { throw new Error('No storage'); });
  if (settings.state.value.muted) settings.toggleAll();
  settings.toggle('music');
  // The first visit is not a choice that comes back with each touch, whatever it is.
  expect(settings.state.value).toEqual({ ...ON, music: false });
  settings.toggleAll();
  expect(settings.state.value.muted).toBe(true);
  settings.receive(null);
  expect(settings.state.value.muted).toBe(true);
});

it('reads what an older version has written, which knew no voice, and is read by it', () => {
  // As 0.24.1 writes it.
  const { tab, kept } = open('{"version":1,"muted":false,"music":false,"effects":true}');
  const settings = tab();
  expect(settings.state.value).toEqual({ muted: false, music: false, effects: true, voice: true });
  settings.toggle('voice');
  // As 0.24.1 reads it: the version, then three booleans.
  expect(JSON.parse(kept()!)).toMatchObject({ version: 1, muted: false, music: false, effects: true });
  expect(tab().state.value.voice).toBe(false);
  expect(parseSettings('{"version":1,"muted":true,"music":true,"effects":true}')).toEqual({ ...ON, muted: true });
});
