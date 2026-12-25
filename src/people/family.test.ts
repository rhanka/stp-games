// An adult looks after their family: each act, each refusal, and what stays on the screen when the service does not answer. Without network, with the people of the trial.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PEOPLE } from '../../services/games/trial/page';
import { nicknameFrom } from '../duo/words';
import { all, field } from '../shell/testPage';
import { alerts, ask, button, buttons, fill, hide, installScreens, openPerson, pass, press, says, show, shown, tick, title } from './testScreens';
import { CODE, createTestService, type Device, type TestService } from './testService';
import { texts } from './texts';

let service: TestService;
/** The phone of Ann, whose child is Lea. Bob has another family, with Noe. */
let phone: Device;
let other: Device;
let tablet: Device;
const [ann, bob, lea, noe] = PEOPLE.map(([, nickname]) => nicknameFrom(nickname)!);
const { child: aChild } = texts.kind;

beforeEach(() => {
  installScreens();
  service = createTestService(PEOPLE);
  phone = service.open(service.device(), 'ann');
  other = service.open(service.device(), 'bob');
  tablet = service.device();
});
afterEach(() => {
  hide();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const heard = (name: string) => service.heard.filter((one) => one.name === `POST ${name}`).map(({ body }) => body);
const links = () => all('a').map((link) => link.textContent);
/** Six digits that Bob reads aloud, for Noe. */
const digitsOfBob = async () => (await ask(other, 'connections/digits', { for: 'noe' })).value.digits as string;
/** Ann reads six digits for Lea, Bob types them for Noe: gives the two digits that he then reads. */
async function bobSaysYes(): Promise<string> {
  await openPerson(lea);
  await press(texts.addFriend);
  await press(texts.iRead);
  const { value } = await ask(other, 'connections/accept', { for: 'noe', digits: shown(), code: CODE });
  await pass(4000);
  return String(value.back);
}

it('shows each person of the family, and nothing to confirm when there is nothing', async () => {
  await show(phone, 'family');
  expect(title()).toBe(texts.family);
  expect(all('strong').map((name) => name.textContent)).toEqual([ann, lea]);
  expect(all('h2')).toEqual([]);
  expect(says()).not.toContain(texts.again);
  expect(alerts()).toEqual([]);
  await openPerson(lea);
  expect(title()).toBe(lea);
  expect(document.activeElement).toBe(all('h1')[0]);
});

it('adds a child once, with the box and the code, then goes on to their device', async () => {
  await show(phone, 'family');
  await press(texts.addChild);
  await press(texts.add);
  expect(alerts()).toEqual([texts.tick]);
  await tick(texts.guardian);
  await press(texts.add);
  expect(alerts()).toEqual([texts.missing]);
  expect(heard('people/child')).toEqual([]);
  await fill({ [texts.code]: '5555' });
  await press(texts.add);
  expect(alerts()).toEqual([texts.why.no]);
  expect(field(texts.code).value).toBe('5555');
  await fill({ [texts.code]: CODE });
  await press(texts.add, 3);
  expect(heard('people/child')).toHaveLength(2);
  const added = [...service.rows.values()].at(-1)!;
  expect(heard('people/child')[1]).toEqual({ nickname: added.nickname, code: CODE, declared: true });
  expect(title()).toBe(texts.openFor(nicknameFrom(added.nickname)!));
});

it('opens the device of a child with the digits that the parent reads on it', async () => {
  const { digits } = (await ask(tablet, 'devices', {})).value;
  await show(phone, 'family');
  await openPerson(lea);
  await press(texts.openDevice);
  expect(says()).toContain(texts.openCare);
  await fill({ [texts.sixDigits]: '999999', [texts.code]: CODE });
  await press(texts.open);
  // Somebody else may have typed them first: new ones, never the same again.
  expect(alerts()).toEqual([texts.notOpened]);
  expect([field(texts.sixDigits).value, field(texts.code).value]).toEqual(['999999', CODE]);
  await fill({ [texts.sixDigits]: digits });
  await press(texts.open);
  expect(says()).toContain(texts.opened(lea));
  expect(buttons()).toEqual([texts.family]);
  expect((await ask(tablet, 'me')).value).toMatchObject({ id: 'lea' });
});

it('says that the code is locked after five wrong ones', async () => {
  await show(phone, 'family');
  await openPerson(lea);
  await press(texts.openDevice);
  await fill({ [texts.sixDigits]: '123123', [texts.code]: '5555' });
  for (let tries = 0; tries < 4; tries++) await press(texts.open);
  expect(alerts()).toEqual([texts.notOpened]);
  await press(texts.open);
  expect(alerts()).toEqual([texts.locked]);
});

it('gives six digits to read, then shows who it is before the two digits that make the yes', async () => {
  await show(phone, 'family');
  const back = await bobSaysYes();
  expect(says()).toContain(texts.saysYes(lea, noe, aChild));
  await press(texts.answer);
  expect(title()).toBe(texts.with(lea, noe, aChild));
  expect(says()).toContain(texts.noDigits);
  await fill({ [texts.backDigits]: back === '99' ? '98' : '99', [texts.code]: CODE });
  await press(texts.sayYes);
  expect(alerts()).toEqual([texts.why.no]);
  await fill({ [texts.backDigits]: back });
  await press(texts.sayYes, 2);
  expect(title()).toBe(texts.agreed(lea, noe));
  expect(heard('connections/confirm')).toHaveLength(2);
  expect(service.lines.get('lea noe')!.yes.size).toBe(2);
});

it('types the six digits of the other adult, then shows the two to read, until they confirm', async () => {
  await show(phone, 'family');
  await openPerson(lea);
  await press(texts.addFriend);
  await press(texts.iType);
  await fill({ [texts.sixDigits]: await digitsOfBob(), [texts.code]: CODE });
  await press(texts.sayYes);
  expect(title()).toBe(texts.with(lea, noe, aChild));
  const back = service.lines.get('lea noe')!.back;
  expect(shown()).toBe(String(back));
  expect((await ask(other, 'connections/confirm', { for: 'noe', id: 'lea', back, code: CODE })).status).toBe(204);
  await pass(4000);
  expect(title()).toBe(texts.agreed(lea, noe));
});

it('says that there is no agreement when the other adult says no', async () => {
  await show(phone, 'family');
  await bobSaysYes();
  await press(texts.answer);
  await ask(other, 'connections/refuse', { for: 'noe', id: 'lea' });
  await pass(4000);
  expect(says()).toContain(texts.notAgreed);
  await press(texts.restart);
  expect(title()).toBe(texts.friendOf(lea));
});

it('keeps what was typed when a yes cannot be kept, and a no goes through', async () => {
  await show(phone, 'family');
  const back = await bobSaysYes();
  await press(texts.answer);
  await fill({ [texts.backDigits]: back, [texts.code]: CODE });
  service.state.weather = 'late';
  await press(texts.sayYes);
  expect(alerts()).toEqual([texts.yesLater]);
  expect([field(texts.backDigits).value, field(texts.code).value]).toEqual([back, CODE]);
  await press(texts.sayNo);
  expect(title()).toBe(texts.family);
  expect(heard('connections/refuse')).toEqual([{ for: 'lea', id: 'noe' }]);
  expect(service.lines.has('lea noe')).toBe(false);
});

it.each([['sayYes', 'sayNo', 'confirm'], ['sayNo', 'sayYes', 'refuse']] as const)('sends one answer when both buttons are pressed: %s, then %s', async (first, second, sent) => {
  await show(phone, 'family');
  const back = await bobSaysYes();
  await press(texts.answer);
  await fill({ [texts.backDigits]: back, [texts.code]: CODE });
  service.state.slow = 1000;
  await press(texts[first]);
  expect(button(texts[second]).getAttribute('aria-disabled')).toBe('true');
  expect(button(texts.wait).getAttribute('aria-disabled')).toBe('true');
  await press(texts[second], 2);
  await pass(3000);
  expect(service.heard.map(({ name }) => name).filter((name) => /confirm|refuse/.test(name))).toEqual([`POST connections/${sent}`]);
  expect(title()).toBe(first === 'sayYes' ? texts.agreed(lea, noe) : texts.family);
});

it('takes the other answer once the first one has failed', async () => {
  await show(phone, 'family');
  const back = await bobSaysYes();
  await press(texts.answer);
  await fill({ [texts.backDigits]: back, [texts.code]: CODE });
  service.state.weather = 'cut';
  await press(texts.sayNo);
  expect(alerts()).toContain(texts.why.away);
  service.state.weather = 'fine';
  await press(texts.sayYes);
  expect(title()).toBe(texts.agreed(lea, noe));
});

it('says the same of six digits that come too early', async () => {
  await show(phone, 'family');
  await openPerson(lea);
  await press(texts.addFriend);
  await press(texts.iType);
  const digits = await digitsOfBob();
  await fill({ [texts.sixDigits]: digits, [texts.code]: CODE });
  service.state.weather = 'late';
  await press(texts.sayYes);
  expect(alerts()).toEqual([texts.yesLater]);
  service.state.weather = 'fine';
  await press(texts.sayYes);
  expect(title()).toBe(texts.with(lea, noe, aChild));
});

it('takes six digits away when they are over', async () => {
  await show(phone, 'family');
  await openPerson(lea);
  await press(texts.addFriend);
  await press(texts.iRead);
  const first = shown();
  await pass(604_000);
  expect([shown(), says().includes(texts.over)]).toEqual(['', true]);
  await press(texts.newDigits);
  expect(shown()).toMatch(/^\d{6}$/);
  expect(shown()).not.toBe(first);
});

it('asks to confirm again after an incident, says nothing of before, and one answer is enough inside a family', async () => {
  service.agree('lea', 'noe');
  service.withdrawAll();
  service.open(phone, 'ann');
  await show(phone, 'family');
  expect(says()).toContain(texts.again);
  expect(says()).toContain(texts.againWith(ann, lea, aChild));
  expect(says()).toContain(texts.againWith(lea, noe, aChild));
  expect(alerts()).toEqual([]); // no alarm
  await press(`${texts.yes}, ${ann}, ${lea}`);
  expect(all('input')).toHaveLength(1);
  await fill({ [texts.code]: CODE });
  await press(texts.sayYes);
  expect(says()).toContain(texts.agreed(ann, lea));
  expect(heard('connections/accept')).toHaveLength(1);
  await press(texts.family);
  // With another family, the six digits, as for a new friend.
  expect(says()).toContain(texts.again);
  await press(`${texts.yes}, ${lea}, ${noe}`);
  expect(title()).toBe(texts.friendOf(lea));
  await press(texts.family);
  await press(`${texts.no}, ${lea}, ${noe}`);
  expect(heard('connections/refuse')).toEqual([{ for: 'lea', id: 'noe' }]);
  expect(says()).not.toContain(texts.again);
  expect(all('h2')).toEqual([]);
});

it('shows whoever is halfway once, as an answer to give', async () => {
  service.agree('lea', 'noe');
  service.withdrawAll();
  service.open(phone, 'ann');
  service.open(other, 'bob');
  await show(phone, 'family');
  await bobSaysYes();
  await press(texts.family);
  expect(buttons()).toContain(`${texts.answer}, ${lea}, ${noe}`);
  expect(buttons()).not.toContain(`${texts.yes}, ${lea}, ${noe}`);
});

it('shows the friends that a child asks for, whoever they are', async () => {
  service.wish('lea', [1, 1]);
  await show(phone, 'family');
  expect(says()).toContain(texts.wishes(lea, noe));
  await press(`${texts.answer}, ${lea}, ${noe}`);
  expect(title()).toBe(texts.friendOf(lea));
});

it('asks twice before an erasure, waits for a slow one, and sends it once', async () => {
  await show(phone, 'family');
  await openPerson(lea);
  await press(texts.erase);
  expect(says()).toContain(texts.eraseWhat);
  await press(texts.erase);
  expect(alerts()).toEqual([texts.missing]);
  await fill({ [texts.code]: CODE });
  await press(texts.erase);
  expect(says()).toContain(texts.eraseSure);
  expect(heard('people/erase')).toEqual([]);
  service.state.slow = 5500;
  await press(texts.eraseYes, 3);
  expect(says()).toContain(texts.erasing);
  expect(buttons()).toEqual([texts.wait]);
  await pass(5500);
  expect(says()).toContain(texts.erased);
  expect(heard('people/erase')).toEqual([{ id: 'lea', code: CODE }]);
  expect(service.rows.has('lea')).toBe(false);
});

it('offers no second try when the service has still something to do', async () => {
  service.state.erasure = 202;
  await show(phone, 'family');
  await openPerson(lea);
  await press(texts.erase);
  await fill({ [texts.code]: CODE });
  await press(texts.erase);
  await press(texts.eraseYes);
  expect(says()).toContain(texts.erasedLater);
  expect(buttons()).toEqual([texts.family]);
  await press(texts.family);
  expect(all('strong').map((name) => name.textContent)).toEqual([ann]);
});

it('goes back to the code after a refusal, and says that a child is gone when the answer was lost', async () => {
  await show(phone, 'family');
  await openPerson(lea);
  await press(texts.erase);
  await fill({ [texts.code]: '5555' });
  await press(texts.erase);
  await press(texts.eraseYes);
  expect(alerts()).toEqual([texts.why.no]);
  await fill({ [texts.code]: CODE });
  await press(texts.erase);
  service.state.next.set('POST people/erase', 502);
  await press(texts.eraseYes);
  expect(says()).toContain(texts.erasedLater);
  expect(alerts()).toEqual([]);
});

it('erases the whole family, and has nothing more to offer', async () => {
  await show(phone, 'family');
  await openPerson(ann);
  await press(texts.eraseAll);
  expect(says()).toContain(texts.eraseAllWhat);
  await fill({ [texts.code]: CODE });
  await press(texts.erase);
  await press(texts.eraseYes);
  expect(says()).toContain(texts.erased);
  expect([...buttons(), ...links()]).toEqual([]);
  expect([...service.rows.keys()]).toEqual(['bob', 'noe']);
  await pass(20_000);
  expect(says()).toContain(texts.erased);
});

// 503: the store was late, and the erasure can have been written all the same.
it.each([502, 503])('does not say that the family is gone when nobody knows it: %i', async (status) => {
  await show(phone, 'family');
  await openPerson(ann);
  await press(texts.eraseAll);
  await fill({ [texts.code]: CODE });
  await press(texts.erase);
  service.state.next.set('POST people/erase', status);
  await press(texts.eraseYes);
  expect(says()).toContain(texts.eraseUnknown);
  expect(says()).not.toContain(texts.erased);
  expect(links()).toEqual([texts.signIn]);
});

it('says what a forgotten code costs, then signs every device out', async () => {
  service.open(tablet, 'lea');
  await show(phone, 'family');
  await press(texts.forgot);
  expect(says()).toContain(texts.forgotWhat(texts.inCharge));
  await press(texts.forgotYes, 2);
  expect(says()).toContain(texts.forgotten);
  expect(links()).toEqual([texts.signIn]);
  expect(heard('people/forgot')).toHaveLength(1);
  expect((await ask(tablet, 'me')).status).toBe(401);
});

it('closes the devices of a child, or one’s own, without the code', async () => {
  service.open(tablet, 'lea');
  await show(phone, 'family');
  await openPerson(lea);
  await press(texts.detach);
  expect(says()).toContain(texts.detachSure);
  await press(texts.cancel);
  expect(document.activeElement).toBe(button(texts.detach));
  await press(texts.detach);
  await press(texts.detach);
  expect((await ask(tablet, 'me')).status).toBe(401);
  expect(buttons()).not.toContain(texts.detach);
  await press(texts.family);
  await openPerson(ann);
  await press(texts.detachYours);
  await press(texts.detachYours);
  expect(says()).toContain(texts.left);
  expect(links()).toEqual([texts.signIn]);
});

it('signs this device out when it is asked twice, and gives the focus back', async () => {
  await show(phone, 'family');
  await press(texts.leave);
  expect(says()).toContain(texts.leaveSure);
  await press(texts.cancel);
  expect(document.activeElement).toBe(button(texts.leave));
  await press(texts.leave);
  await press(texts.leave);
  expect(says()).toContain(texts.left);
  expect(links()).toEqual([texts.signIn]);
  expect(heard('session/end')).toHaveLength(1);
});

it('removes a friend, also one whom the other adult has just removed', async () => {
  service.agree('lea', 'noe');
  await show(phone, 'family');
  await openPerson(lea);
  expect(says()).toContain(texts.ofYours);
  await press(texts.removeWho(noe));
  expect(says()).toContain(texts.removeSure(noe));
  await ask(other, 'connections/refuse', { for: 'noe', id: 'lea' });
  await press(texts.remove);
  expect(buttons()).not.toContain(texts.removeWho(noe));
  expect(alerts()).toEqual([]);
});

it('says that play is closed for a check, and still takes a no and an erasure', async () => {
  service.agree('lea', 'noe');
  service.state.weather = 'check';
  await show(phone, 'family');
  expect(alerts()).toEqual([texts.why.closed]);
  await openPerson(lea);
  await press(texts.removeWho(noe));
  await press(texts.remove);
  expect(service.lines.has('lea noe')).toBe(false);
  await press(texts.family);
  await press(texts.addChild);
  await tick(texts.guardian);
  await fill({ [texts.code]: CODE });
  await press(texts.add);
  expect(alerts()).toEqual([texts.why.closed]);
  await press(texts.family);
  await openPerson(lea);
  await press(texts.erase);
  await fill({ [texts.code]: CODE });
  await press(texts.erase);
  await press(texts.eraseYes);
  expect(says()).toContain(texts.erased);
});

it('keeps the family on the screen when the service goes silent, and says it', async () => {
  await show(phone, 'family');
  service.state.weather = 'page';
  await pass(4000);
  expect(all('strong')).toHaveLength(2);
  expect(alerts()).toEqual([texts.why.away]);
  service.state.weather = 'fine';
  await press(texts.retry);
  expect(alerts()).toEqual([]);
});

it('never waits more than eight seconds, with a yes in the middle', async () => {
  await show(phone, 'family');
  await press(texts.addChild);
  await tick(texts.guardian);
  await fill({ [texts.code]: CODE });
  service.state.slow = 5000;
  await press(texts.add);
  await pass(8000);
  expect(title()).toBe(texts.family); // the child is there, and the page says that it could not read the family again
  expect(alerts()).toEqual([texts.why.away]);
  expect(heard('people/child')).toHaveLength(1);
});

it('asks to sign in again when another device has closed this one', async () => {
  await show(phone, 'family');
  phone.cookie = null;
  await pass(4000);
  expect(says()).toContain(texts.why.nobody);
  expect(links()).toEqual([texts.signIn]);
  expect(alerts()).toEqual([]);
});

it('gives the number again when the family is no longer in the list, and can still stop everything', async () => {
  service.invite('ann', false);
  await show(phone, 'family');
  expect(says()).toContain(texts.closedFamily(texts.inCharge));
  expect(shown()).toBe(service.rows.get('ann')!.number);
  expect(says()).toContain(texts.numberStays);
  expect(buttons()).not.toContain(texts.addChild);
  await openPerson(lea);
  expect(buttons()).not.toContain(texts.openDevice);
  expect(buttons()).not.toContain(texts.addFriend);
  expect(buttons()).toContain(texts.erase);
});

it('offers no yes in a family that is no longer in the list, says why, and still takes a no', async () => {
  await show(phone, 'family');
  await bobSaysYes();
  await press(texts.answer);
  await fill({ [texts.code]: CODE });
  service.invite('ann', false);
  await pass(4000);
  // The form goes, and what the page says is the cause, not « check what you typed ».
  expect(says()).toContain(texts.closedFamily(texts.inCharge));
  expect(all('input')).toEqual([]);
  expect(buttons()).toEqual([texts.copy, texts.sayNo, texts.family]);
  await press(texts.family);
  expect(buttons()).toContain(`${texts.see}, ${lea}, ${noe}`);
  expect(buttons().filter((name) => name.startsWith(texts.answer))).toEqual([]);
  await press(`${texts.see}, ${lea}, ${noe}`);
  await press(texts.sayNo);
  expect(title()).toBe(texts.family);
  expect(service.lines.has('lea noe')).toBe(false);
  expect(alerts()).toEqual([]);
});

it('leaves a form that a family no longer in the list cannot send', async () => {
  await show(phone, 'family');
  await press(texts.addChild);
  await tick(texts.guardian);
  await fill({ [texts.code]: CODE });
  service.invite('ann', false);
  await press(texts.add);
  expect(title()).toBe(texts.family);
  expect(says()).toContain(texts.closedFamily(texts.inCharge));
  expect(alerts()).toEqual([]);
});

it('names nobody of the other family but by a nickname', async () => {
  service.agree('lea', 'noe');
  await show(phone, 'family');
  await openPerson(lea);
  expect(says()).toContain(noe);
  expect(says()).not.toContain(bob);
});
