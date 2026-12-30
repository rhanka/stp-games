import { afterEach, expect, it } from 'vitest';
import { solo, takeSolo } from './solo';

// The accepted marks are the ids of android/games.json, read when the tests are built
// (virtual:app-ids, src/shell/build/apps.ts): flipper, degringolade, la-barque-coincee today.

afterEach(() => {
  solo.value = null;
});

it('takes the mark of the start address when it names an app', () => {
  takeSolo('?app=flipper');
  expect(solo.value).toBe('flipper');
  takeSolo('?app=degringolade');
  expect(solo.value).toBe('degringolade');
  takeSolo('?app=la-barque-coincee');
  expect(solo.value).toBe('la-barque-coincee');
  takeSolo('?debug=ergo&app=flipper');
  expect(solo.value).toBe('flipper');
});

it('leaves the site whole without the mark, whatever the visit showed before', () => {
  takeSolo('?app=flipper');
  expect(solo.value).toBe('flipper');
  // The query is the only truth: an address without the mark ends the single-game visit, even in
  // the same tab that opened the app. Nothing is kept in a storage.
  takeSolo('');
  expect(solo.value).toBeNull();
  takeSolo('?app=flipper');
  takeSolo('?debug=ergo');
  expect(solo.value).toBeNull();
});

it('refuses a mark that names no app, and an empty mark', () => {
  takeSolo('?app=flippr'); // a typo names no app
  expect(solo.value).toBeNull();
  takeSolo('?app=Not-A-Game');
  expect(solo.value).toBeNull();
  takeSolo('?app=flipper');
  takeSolo('?app=');
  expect(solo.value).toBeNull();
});
