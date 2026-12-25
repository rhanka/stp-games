// A device that nobody holds yet becomes the one of a child. Without network, with the people of the trial.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PEOPLE } from '../../services/games/trial/page';
import { nicknameFrom } from '../duo/words';
import { alerts, ask, buttons, hide, installScreens, pass, press, says, show, shown, title } from './testScreens';
import { CODE, createTestService, type Device, type TestService, type Weather } from './testService';
import { texts } from './texts';

let service: TestService;
let tablet: Device;
let parent: Device;
beforeEach(() => {
  installScreens();
  service = createTestService(PEOPLE);
  tablet = service.device();
  parent = service.open(service.device(), 'ann');
});
afterEach(() => {
  hide();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const names = () => service.heard.map(({ name }) => name);
const lea = nicknameFrom([0, 0])!;
const ann = nicknameFrom([10, 0])!;

it('shows six digits, says to whom the device goes, then whose it is', async () => {
  await show(tablet, 'device');
  const digits = shown();
  expect(digits).toMatch(/^\d{6}$/);
  expect(says()).toContain(texts.firstAdult);
  expect((await ask(parent, 'devices/attach', { for: 'lea', digits, code: CODE })).status).toBe(204);
  await pass(3000);
  expect(title()).toBe(texts.itIs(lea));
  // Their adult is not told from those of their friends: the page names none, and does not ask.
  expect(says()).not.toContain(ann);
  expect(says()).not.toMatch(/Les adultes|The adults/);
  expect(names()).not.toContain('GET friends');
  await pass(60_000);
  expect(names().filter((name) => name === 'GET me')).toHaveLength(2);
});

it('starts again from the device of somebody else, with other digits', async () => {
  service.open(tablet, 'noe');
  await show(tablet, 'device');
  expect(title()).toBe(texts.itIs(nicknameFrom([1, 1])!));
  await press(texts.newDigits);
  expect(says()).toContain(texts.notTheirs(nicknameFrom([1, 1])!));
  expect(names()).not.toContain('POST session/end');
  await press(texts.newDigits);
  expect(shown()).toMatch(/^\d{6}$/);
  expect(names()).toContain('POST session/end');
});

it('takes the digits away after ten minutes, and gives new ones at one press', async () => {
  await show(tablet, 'device');
  const first = shown();
  await pass(600_000);
  expect(says()).toContain(texts.over);
  expect(shown()).toBe('');
  await press(texts.newDigits);
  expect(shown()).toMatch(/^\d{6}$/);
  expect(shown()).not.toBe(first);
});

it('keeps the digits on the screen when a look fails, and says it', async () => {
  await show(tablet, 'device');
  const digits = shown();
  service.state.weather = 'cut';
  await pass(3000);
  expect(shown()).toBe(digits);
  expect(alerts()).toEqual([texts.noNewDigits]);
  service.state.weather = 'fine';
  await pass(3000);
  expect(alerts()).toEqual([]);
});

it.each<Weather>(['503', 'page', 'cut', 'silent'])('tells a child to try again later when the host has closed the service: %s', async (weather) => {
  service.state.weather = weather;
  await show(tablet, 'device');
  if (weather === 'silent') await pass(8000);
  expect(alerts()).toEqual([texts.noNewDigits]);
  service.state.weather = 'fine';
  await press(texts.retry);
  expect(shown()).toMatch(/^\d{6}$/);
});

// 429 and 404: too many devices wait.
it.each([429, 404, 403, 500, 502, 503])('tells a child to try again later when no digits come: %i', async (status) => {
  service.state.next.set('POST devices', status);
  await show(tablet, 'device');
  expect(alerts()).toEqual([texts.noNewDigits]);
  expect(buttons()).toEqual([texts.retry]);
  expect(shown()).toBe('');
  await press(texts.retry, 2);
  expect(shown()).toMatch(/^\d{6}$/);
  expect(names().filter((name) => name === 'POST devices')).toHaveLength(2);
});

it('gives no digits while play is closed, without a word on whoever holds the device', async () => {
  service.state.weather = 'check';
  await show(tablet, 'device');
  expect(alerts()).toEqual([texts.noNewDigits]);
  expect(buttons()).toEqual([texts.retry]);
});

it.each(['ann', 'zoe'])('leaves the device of an adult as it is: %s', async (who) => {
  // One of them has not ended the first visit: the service does not show them.
  service.signIn(tablet, who);
  await ask(tablet, 'session', {});
  await show(tablet, 'device');
  expect(says()).toContain(texts.ofAdult);
  expect(buttons()).toEqual([]);
});
