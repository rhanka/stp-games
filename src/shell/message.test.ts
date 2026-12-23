import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { signal } from '@preact/signals';
import { createRoundMessage, READ, READ_LONG, toldBy } from './message';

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

it('leaves to the scene what the scene writes itself, and shows the sentence again after it', () => {
  const written = signal(true);
  const game = { status: signal('Lapin : prêt à sauter.'), hint: signal('Gauche, droite : choisir.'), written };
  expect(toldBy(game)).toEqual({ status: '', hint: 'Gauche, droite : choisir.', turn: undefined });
  const message = createRoundMessage();
  message.tell(toldBy(game));
  vi.advanceTimersByTime(READ);
  expect(message.shown.value).toBeNull();
  // Another hero: its name is on the card, so the page has nothing new to say.
  game.status.value = 'Tortue : prête à sauter.';
  message.tell(toldBy(game));
  expect(message.shown.value).toBeNull();
  written.value = false;
  message.tell(toldBy(game));
  expect(message.shown.value?.status).toBe('Tortue : prête à sauter.');
  expect(toldBy({ status: game.status }).status).toBe('Tortue : prête à sauter.');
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

it('says a help that does not fit under its sentence after it, so that a message keeps to two lines', () => {
  const message = createRoundMessage();
  const long = say('Récif 12 : 34 bulles, marée haute dans 5 tirs', undefined, 'La palourde n’éclate pas : fais tomber ce qui la tient.');
  message.tell(long);
  expect(message.shown.value).toEqual({ ...long, hint: '' });
  vi.advanceTimersByTime(READ_LONG);
  expect(message.shown.value).toEqual({ ...long, status: '' });
  // A count that changes meanwhile does not bring the sentence back.
  message.tell({ ...long, status: long.status.replace('34', '31') });
  expect(message.shown.value).toEqual({ ...long, status: '' });
  vi.advanceTimersByTime(READ_LONG);
  expect(message.shown.value).toBeNull();
  message.again();
  expect(message.shown.value?.status).toContain('31 bulles');
});

it('shows nothing for a game that says nothing, even when it is asked', () => {
  const message = createRoundMessage();
  message.again();
  expect(message.shown.value).toBeNull();
  message.tell(say(''));
  expect(message.shown.value).toBeNull();
  message.again();
  expect(message.shown.value).toBeNull();
  message.tell(say('Touche une carte.'));
  message.tell(say(''));
  message.again();
  expect(message.shown.value).toBeNull();
});
