import { afterEach, expect, it } from 'vitest';
import { solo, takeSolo } from './solo';

/** A session storage of the test, with its content readable. */
function store() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  } as unknown as Storage & { data: Map<string, string> };
}

afterEach(() => {
  solo.value = null;
});

it('takes the mark of the start address and keeps it for the visit', () => {
  const kept = store();
  takeSolo('?app=flipper', kept);
  expect(solo.value).toBe('flipper');
  expect(kept.data.get('stp-games.app')).toBe('flipper');
  // A page of the visit that lost the address still shows this game alone.
  takeSolo('', kept);
  expect(solo.value).toBe('flipper');
  takeSolo('?debug=ergo', kept);
  expect(solo.value).toBe('flipper');
});

it('leaves the site whole without the mark', () => {
  takeSolo('', store());
  expect(solo.value).toBeNull();
  takeSolo('?debug=ergo', store());
  expect(solo.value).toBeNull();
});

it('refuses a mark that names no game, and an empty mark ends the mode', () => {
  const kept = store();
  takeSolo('?app=flipper', kept);
  takeSolo('?app=Not-A-Game', kept);
  expect(solo.value).toBeNull();
  expect(kept.data.has('stp-games.app')).toBe(false);
  takeSolo('?app=flipper', kept);
  takeSolo('?app=', kept);
  expect(solo.value).toBeNull();
  expect(kept.data.has('stp-games.app')).toBe(false);
});

it('ignores a kept mark that names no game', () => {
  const kept = store();
  kept.setItem('stp-games.app', 'Not A Game');
  takeSolo('', kept);
  expect(solo.value).toBeNull();
});

it('goes on when the storage is refused', () => {
  const refused = {
    getItem: () => { throw new Error('refused'); },
    setItem: () => { throw new Error('refused'); },
    removeItem: () => { throw new Error('refused'); },
  } as unknown as Storage;
  takeSolo('?app=flipper', refused);
  expect(solo.value).toBe('flipper');
  takeSolo('', refused);
  expect(solo.value).toBeNull();
  takeSolo('?app=flipper', undefined);
  expect(solo.value).toBe('flipper');
});
