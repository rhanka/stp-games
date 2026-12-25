// An adult comes in: from the first press to the family, and each way it can fail. Without network, with the people of the trial.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PEOPLE } from '../../services/games/trial/page';
import { all, click, field, type } from '../shell/testPage';
import { alerts, buttons, hide, installScreens, pass, press, says, show, shown, title } from './testScreens';
import { CODE, createTestService, type Device, type TestService, type Weather } from './testService';
import { texts } from './texts';

let service: TestService;
let phone: Device;
let copied: string[];
beforeEach(() => {
  ({ copied } = installScreens());
  service = createTestService(PEOPLE);
  phone = service.device();
});
afterEach(() => {
  hide();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const names = () => service.heard.map(({ name }) => name);
const link = () => all('a')[0];
/** Back from Google, as somebody new whose number is in the list of the owner. */
async function visit(isInvited = true) {
  service.signIn(phone, 'zoe');
  await show(phone, 'join');
  if (!isInvited) return;
  service.invite('zoe');
  await press(texts.look);
}
async function toCode() {
  await visit();
  field(texts.read).checked = true;
  field(texts.read).dispatchEvent(new Event('change'));
  await pass();
  await press(texts.next);
  await press(texts.next);
}

it('sends whoever comes for the first time to Google, in one press', async () => {
  await show(phone, 'join');
  expect(title()).toBe(texts.join);
  expect(says()).toContain(texts.first);
  expect(says()).toContain(texts.choose.google);
  expect([link().textContent, link().getAttribute('href')]).toEqual([texts.withGoogle, '/auth/login?return_to=%2F%23%2Ffamille']);
  expect(alerts()).toEqual([]);
  // Once the sign-in server takes a passkey, whoever has an account there is told so. The button still names Google alone.
  await show(phone, 'join', { passkey: true });
  expect(says()).toContain(texts.choose.passkey);
  expect(link().textContent).toBe(texts.withGoogle);
});

it('calls the service at once after the return from Google, and shows the number', async () => {
  await visit(false);
  expect(names()).toEqual(['POST session', 'GET family']);
  expect(title()).toBe(texts.number);
  expect(shown()).toBe(service.rows.get('zoe')!.number);
  await press(texts.copy);
  expect(copied).toEqual([service.rows.get('zoe')!.number]);
  expect(says()).toContain(texts.copied);
  await press(texts.look);
  expect(says()).toContain(texts.notYet);
  expect(alerts()).toEqual([]);
});

it('asks to sign in again when the return was too slow, on both screens, and never as an error', async () => {
  await show(phone, 'join');
  click(link());
  await show(phone, 'family');
  // The page of the family tries to come in, since this tab has gone to Google.
  expect(names().slice(-2)).toEqual(['POST session', 'GET family']);
  expect(says()).toContain(texts.why.nobody);
  expect(says()).not.toContain(texts.choose.google);
  expect(link().textContent).toBe(texts.signIn);
  expect(alerts()).toEqual([]);
  click(link());
  await show(phone, 'join');
  expect(says()).toContain(texts.why.nobody);
  // The mark serves once.
  await show(phone, 'join');
  expect(says()).toContain(texts.first);
});

it.each(['join', 'family'] as const)('has the words of a return when this browser keeps nothing: %s', async (screen) => {
  const refuse = () => { throw new DOMException('No storage here', 'SecurityError'); };
  vi.stubGlobal('sessionStorage', { getItem: refuse, setItem: refuse, removeItem: refuse });
  await show(phone, screen);
  click(link());
  await show(phone, screen);
  expect(names().slice(-2)).toEqual(['POST session', 'GET family']);
  expect(says()).toContain(texts.why.nobody);
  expect(says()).not.toContain(texts.first);
  expect(says()).not.toContain(texts.choose.google);
  expect(link().textContent).toBe(texts.signIn);
  expect(alerts()).toEqual([]);
});

it('comes in on the page of the family too, with or without a memory', async () => {
  await show(phone, 'family');
  expect(names()).toEqual(['GET family']);
  click(link());
  service.signIn(phone, 'ann');
  await show(phone, 'family');
  expect(all('strong')).toHaveLength(2);
  const other = service.device();
  service.signIn(other, 'bob');
  vi.stubGlobal('sessionStorage', undefined);
  await show(other, 'family');
  expect(all('strong')).toHaveLength(2);
});

it('says nothing of a second call that is refused once somebody is in', async () => {
  service.signIn(phone, 'ann');
  await show(phone, 'join');
  await show(phone, 'join');
  expect(names().filter((name) => name === 'POST session')).toHaveLength(2);
  expect(title()).toBe(texts.family);
  expect(alerts()).toEqual([]);
});

it('goes through what is kept, a nickname and a code, one page for each', async () => {
  await visit();
  expect(title()).toBe(texts.kept);
  await press(texts.next);
  expect(alerts()).toEqual([texts.tick]);
  field(texts.read).checked = true;
  field(texts.read).dispatchEvent(new Event('change'));
  await pass();
  await press(texts.next);
  expect(title()).toBe(texts.nickname);
  const [animals, traits] = all('select');
  animals.value = '4';
  animals.dispatchEvent(new Event('change'));
  await pass();
  traits.value = '3';
  traits.dispatchEvent(new Event('change'));
  await pass();
  await press(texts.next);
  expect(title()).toBe(texts.newCode);

  await press(texts.finish);
  expect(alerts()).toEqual([texts.missing]);
  for (const [code, same, fault] of [['12345678', '1234', texts.easy], ['4071', '4072', texts.different]]) {
    type(texts.chooseCode, code);
    type(texts.sameCode, same);
    await pass();
    await press(texts.finish);
    expect(alerts()).toEqual([fault]);
  }
  expect(names()).not.toContain('POST people/me');
  type(texts.chooseCode, '4 0-7x1');
  type(texts.sameCode, '4071');
  await pass();
  await press(texts.finish, 3);
  expect(service.heard.filter(({ name }) => name === 'POST people/me')).toEqual([{ name: 'POST people/me', body: { nickname: [4, 3], code: '4071', declared: true } }]);
  expect(title()).toBe(texts.family);
  expect(service.rows.get('zoe')).toMatchObject({ nickname: [4, 3], code: CODE });
});

it('hides the code without a password field, so that no browser offers to keep it', async () => {
  await toCode();
  const code = field(texts.chooseCode);
  expect([code.getAttribute('type'), code.getAttribute('autocomplete'), code.getAttribute('inputmode')]).toEqual(['text', 'off', 'numeric']);
  expect(code.getAttribute('class')).toContain('g-people-secret');
});

it('keeps the code that was typed when the store cannot take it, and an answer that was lost is no refusal', async () => {
  await toCode();
  type(texts.chooseCode, CODE);
  type(texts.sameCode, CODE);
  await pass();
  service.state.weather = 'late';
  await press(texts.finish);
  expect(alerts()).toEqual([texts.why.later]);
  expect(field(texts.chooseCode).value).toBe(CODE);
  service.state.weather = 'fine';
  service.state.next.set('POST people/me', 502);
  await press(texts.finish);
  expect(title()).toBe(texts.family);
  expect(alerts()).toEqual([]);
});

it.each<Weather>(['503', 'page', 'cut', 'silent'])('says that the service does not answer when the host has closed it: %s', async (weather) => {
  service.signIn(phone, 'ann');
  service.state.weather = weather;
  for (const screen of ['join', 'family'] as const) {
    await show(phone, screen);
    if (weather === 'silent') {
      expect(says()).toContain(texts.wait);
      await pass(8000);
    }
    expect(alerts()).toEqual([texts.why.away]);
    expect(buttons()).toEqual([texts.retry]);
    expect(all('a')).toEqual([]);
  }
  service.state.weather = 'fine';
  await show(phone, 'join');
  expect(title()).toBe(texts.family);
});

it('comes in at the next press once the service answers', async () => {
  service.signIn(phone, 'ann');
  service.state.weather = 'cut';
  await show(phone, 'join');
  service.state.weather = 'fine';
  await press(texts.retry, 2);
  expect(title()).toBe(texts.family);
  expect(names()).toEqual(['POST session', 'GET family', 'POST session', 'GET family']);
});

it('says that play is closed for a check, when the service says so', async () => {
  service.state.weather = 'check';
  service.signIn(phone, 'zoe');
  await show(phone, 'join');
  expect(alerts()).toEqual([texts.why.closed]);
  expect(buttons()).toEqual([texts.retry]);
  // Somebody known comes in, to refuse or to erase.
  service.signIn(phone, 'ann');
  await show(phone, 'join');
  expect(title()).toBe(texts.family);
  expect(alerts()).toEqual([texts.why.closed]);
});

it('tells a child to open this page on the device of an adult', async () => {
  service.open(phone, 'lea');
  for (const screen of ['join', 'family'] as const) {
    await show(phone, screen);
    expect(says()).toContain(texts.notAdult);
    expect([...buttons(), ...all('a')]).toEqual([]);
  }
});

it('keeps the sentence of an incident for the page of the family, and still asks what is to confirm', async () => {
  service.withdrawAll();
  service.signIn(phone, 'ann');
  await show(phone, 'join');
  expect(title()).toBe(texts.family);
  expect(says()).not.toContain(texts.again);
  expect(all('h2').map((heading) => heading.textContent)).toEqual([texts.toAnswer]);
  await show(phone, 'family');
  expect(says()).toContain(texts.again);
});

it('says that the number stays, and offers no way to lose it', async () => {
  await visit(false);
  expect(says()).toContain(texts.numberStays);
  expect(buttons()).toEqual([texts.copy, texts.look]);
});

it('changes nothing on the page once it is closed', async () => {
  service.signIn(phone, 'ann');
  service.state.slow = 1000;
  const close = await show(phone, 'join');
  close();
  await pass(9000);
  expect(says()).toBe('');
  expect(names()).toEqual(['POST session', 'GET family']);
});
