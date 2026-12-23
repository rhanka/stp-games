import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createRoundMessage, READ, READ_LONG } from './message';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const say = (status: string, turn?: 0 | 1, hint = '') => ({ status, hint, turn });

it('shows what is new, for the time to read it', () => {
  const message = createRoundMessage();
  message.tell(say('Touche une carte.'));
  expect(message.shown.value?.status).toBe('Touche une carte.');
  vi.advanceTimersByTime(READ - 1);
  expect(message.shown.value).not.toBeNull();
  vi.advanceTimersByTime(1);
  expect(message.shown.value).toBeNull();

  message.tell(say('Touche une carte.', undefined, 'Une carte claire a un côté libre.')); // over forty letters together
  vi.advanceTimersByTime(READ);
  expect(message.shown.value).not.toBeNull();
  vi.advanceTimersByTime(READ_LONG - READ);
  expect(message.shown.value).toBeNull();
});

it('leaves when the board is touched, and comes back when it is asked', () => {
  const message = createRoundMessage();
  message.tell(say('Touche une carte.'));
  message.close();
  expect(message.shown.value).toBeNull();
  message.again();
  expect(message.shown.value?.status).toBe('Touche une carte.');
  vi.advanceTimersByTime(READ);
  expect(message.shown.value).toBeNull();
});

it('does not come back for a count that changes, but keeps it right while it is there', () => {
  const message = createRoundMessage();
  message.tell(say('30 coups · Pommes 0/16'));
  message.tell(say('29 coups · Pommes 3/16'));
  expect(message.shown.value?.status).toBe('29 coups · Pommes 3/16');
  vi.advanceTimersByTime(READ);
  message.tell(say('28 coups · Pommes 6/16'));
  expect(message.shown.value).toBeNull();
  message.again();
  expect(message.shown.value?.status).toBe('28 coups · Pommes 6/16');
});

it('leaves a turn that comes back to the capsule, and still says a refusal each time', () => {
  const message = createRoundMessage();
  message.tell(say('À toi de jouer.', 0));
  message.tell(say('L’ordinateur réfléchit…', 1));
  expect(message.shown.value?.status).toBe('L’ordinateur réfléchit…');
  message.tell(say('À toi de jouer.', 0));
  expect(message.shown.value).toBeNull();
  for (let i = 0; i < 2; i++) {
    message.tell(say('Cette colonne est pleine.', 0));
    expect(message.shown.value?.status).toBe('Cette colonne est pleine.');
    message.tell(say('À toi de jouer.', 0));
  }
});

it('waits behind the pause', () => {
  const message = createRoundMessage();
  message.tell(say('Touche une carte.'));
  message.hold(true);
  vi.advanceTimersByTime(READ * 3);
  expect(message.shown.value).not.toBeNull();
  message.hold(false);
  vi.advanceTimersByTime(READ);
  expect(message.shown.value).toBeNull();
});

it('shows nothing for a game that says nothing', () => {
  const message = createRoundMessage();
  message.tell(say(''));
  expect(message.shown.value).toBeNull();
});

it('stays long enough to be read while two hands keep touching the board', () => {
  const message = createRoundMessage(true);
  message.tell(say('Une carte !'));
  for (let time = 0; time < READ; time += 100) {
    message.close();
    expect(message.shown.value).not.toBeNull();
    vi.advanceTimersByTime(100);
  }
  expect(message.shown.value).toBeNull();
  message.tell(say('Ouvrez les trois serrures du vieux coffre.')); // a long one leaves at a touch, once it was there long enough
  vi.advanceTimersByTime(READ);
  expect(message.shown.value).not.toBeNull();
  message.close();
  expect(message.shown.value).toBeNull();
});

it('does not say a help again when only the sentence above it has gone', () => {
  const message = createRoundMessage();
  message.tell(say('Tirez, puis lâchez !', undefined, 'Ouvrez le coffre.'));
  message.tell(say('', undefined, 'Ouvrez le coffre.'));
  expect(message.shown.value).toMatchObject({ status: '', hint: 'Ouvrez le coffre.' });
  vi.advanceTimersByTime(READ_LONG);
  message.tell(say('Dernière balle.', undefined, 'Ouvrez le coffre.'));
  vi.advanceTimersByTime(READ_LONG);
  message.tell(say('', undefined, 'Ouvrez le coffre.'));
  expect(message.shown.value).toBeNull();
});
