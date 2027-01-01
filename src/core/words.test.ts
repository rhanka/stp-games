import { afterEach, describe, expect, it, vi } from 'vitest';
import { tokensOf } from './canvasWords';
import { followInput } from './input';
import { inputKind, measured, rulesFor, tied, visualUnits, worded, type Words } from './words';

afterEach(() => void (inputKind.value = 'mouse'));

describe('the kind of input', () => {
  class FakeElement extends EventTarget { constructor(readonly field: boolean) { super(); } matches() { return this.field; } }
  /** Sends events to a page that follows them. */
  const page = () => {
    vi.stubGlobal('Element', FakeElement);
    const target = new EventTarget();
    followInput(target as unknown as Window);
    const send = (type: string, init: object, from: EventTarget = new FakeElement(false)) => {
      const event = Object.assign(new Event(type), init);
      Object.defineProperty(event, 'target', { value: from });
      target.dispatchEvent(event);
      return inputKind.value;
    };
    return { press: (pointerType: string) => send('pointerdown', { pointerType }), key: (code: string, init = {}, field = false) => send('keydown', { code, ...init }, new FakeElement(field)) };
  };
  afterEach(() => vi.unstubAllGlobals());

  it('is the last one used', () => {
    const { press, key } = page();
    expect([press('touch'), key('ArrowLeft'), press('mouse'), key('Tab'), press('pen'), key('Enter')]).toEqual(['touch', 'keys', 'mouse', 'keys', 'touch', 'keys']);
  });

  it('stays the finger while a phone writes in a field, or sends a key that no game has', () => {
    const { press, key } = page();
    press('touch');
    expect([key(''), key('Space', {}, true), key('KeyX', {}, true), key('AudioVolumeUp'), key('KeyA', { ctrlKey: true })]).toEqual(Array(5).fill('touch'));
  });

  it.each([[true, 'touch'], [false, 'mouse']])('with a coarse pointer (%s), is %s before anything is pressed', async (matches, kind) => {
    vi.resetModules();
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: matches && query === '(pointer: coarse)' }));
    expect((await import('./words')).inputKind.value).toBe(kind);
  });
});

it('gives the words of the finger, also to the mouse, or those of the keyboard', () => {
  const pair: Words = ['Touche.', 'Presse Entrée.'];
  const said = (['touch', 'mouse', 'keys'] as const).map((kind) => {
    inputKind.value = kind;
    return [worded(pair), worded('Toujours.')];
  });
  expect(said).toEqual([['Touche.', 'Toujours.'], ['Touche.', 'Toujours.'], ['Presse Entrée.', 'Toujours.']]);
});

it('lists the rules for each kind, without the empty side of a pair', () => {
  const rules: Words[] = ['But.', ['Touche.', 'Presse Entrée.'], ['', 'Au clavier.'], ['Glisse.', '']];
  expect(rulesFor(rules, 'touch')).toEqual(['But.', 'Touche.', 'Glisse.']);
  expect(rulesFor(rules, 'keys')).toEqual(['But.', 'Presse Entrée.', 'Au clavier.']);
  expect(rulesFor(rules, 'mouse')).toEqual(['But.', 'Touche.', 'Presse Entrée.', 'Au clavier.', 'Glisse.']);
});

it('ties a sign to its word, and touches nothing else', () => {
  expect(tied('Bravo ! Le mot « lune » : ça va ? Oui ; à toi.')).toBe('Bravo\u00a0! Le mot «\u00a0lune\u00a0»\u00a0: ça va\u00a0? Oui\u00a0; à toi.');
  expect(tied(' : 12')).toBe('\u00a0: 12');
  expect(tied('Avant 6 h. À 23 h 12, 2 heures.')).toBe('Avant 6\u00a0h. À 23\u00a0h\u00a012, 2 heures.');
  for (const text of ['Well done! One: two.', 'Un - deux', '']) expect(tied(text)).toBe(text);
});

it('keeps a number and its unit on the same line', () => {
  expect(measured('13,58', 's')).toBe('13,58\u00a0s');
});

it('preserves Latin spacing and keeps Chinese punctuation with its neighbour', () => {
  for (const text of ['  Bravo ! ', 'Press Ctrl + A.', 'À 23 h 12.', '']) {
    expect(tokensOf(tied(text)).map(([word]) => word)).toEqual(tied(text).split(' '));
    expect(visualUnits(text)).toBe(text.length);
  }
  const text = '走「左边」，到 A12（右边）。';
  const tokens = tokensOf(text);
  expect(tokens.map(([word]) => word)).toEqual(['走', '「左', '边」，', '到', 'A12', '（右', '边）。']);
  expect(tokens.map(([word, join]) => join + word).join('')).toBe(text);
  expect(visualUnits('走A')).toBeCloseTo(2.85);
  expect(visualUnits('𠮷A')).toBeCloseTo(2.85);
});
