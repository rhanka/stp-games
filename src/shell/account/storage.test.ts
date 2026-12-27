import { expect, it, vi } from 'vitest';
import {
  ACCOUNT_STORAGE_KEY,
  buildLoginUrl,
  cleanOpinionText,
  createAccountStore,
  evaluateBirthYear,
  listenSessionEnd,
  publishSessionEnd,
  sanitizeReturnTo,
  sanitizeVersion,
} from './storage';

function createMemoryStorage(initial?: string) {
  const map = new Map<string, string>(initial === undefined ? [] : [[ACCOUNT_STORAGE_KEY, initial]]);
  const storage = {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, value); },
    removeItem: (key: string) => { map.delete(key); },
  } as Storage;
  return { map, storage };
}

it('evaluates birth year at the 19-year threshold without keeping it', () => {
  expect(evaluateBirthYear('2007', 2026)).toBe('adult');
  expect(evaluateBirthYear('2008', 2026)).toBe('minor');
  expect(evaluateBirthYear('1990', 2026)).toBe('adult');
  expect(evaluateBirthYear(' 2000 ', 2026)).toBe('adult');
  expect(evaluateBirthYear('2027', 2026)).toBe('invalid');
  expect(evaluateBirthYear('1899', 2026)).toBe('invalid');
  expect(evaluateBirthYear('99', 2026)).toBe('invalid');
  expect(evaluateBirthYear('abcd', 2026)).toBe('invalid');
  expect(evaluateBirthYear('', 2026)).toBe('invalid');
});

it('validates return_to paths and encodes once', () => {
  expect(sanitizeReturnTo('/#/jeu/serpent')).toBe('/#/jeu/serpent');
  expect(sanitizeReturnTo('/games/play?x=1')).toBe('/games/play?x=1');
  expect(sanitizeReturnTo('//evil.example/x')).toBe('/');
  expect(sanitizeReturnTo('/bad%20path')).toBe('/');
  expect(sanitizeReturnTo('/bad path')).toBe('/');
  expect(sanitizeReturnTo('/bad\\path')).toBe('/');
  expect(sanitizeReturnTo('/a//b')).toBe('/');
  expect(sanitizeReturnTo('/./a')).toBe('/');
  expect(sanitizeReturnTo('/a/../b')).toBe('/');
  expect(sanitizeReturnTo('/#/jeu/..')).toBe('/');
  expect(sanitizeReturnTo('https://evil.example')).toBe('/');
  expect(buildLoginUrl('/#/jeu/serpent')).toBe('/auth/login?return_to=%2F%23%2Fjeu%2Fserpent');
  expect(buildLoginUrl('//evil.example')).toBe('/auth/login?return_to=%2F');
});

it('cleans opinion text and keeps no half emoji', () => {
  expect(cleanOpinionText('  un\r\ndeux  ')).toBe('un\ndeux');
  expect(cleanOpinionText(`${'x'.repeat(499)}😀`)).toBe('x'.repeat(499));
  expect(cleanOpinionText(`${'x'.repeat(498)}😀`)).toHaveLength(500);
});

it('sanitizes game version to CONTRACT.md characters and length', () => {
  expect(sanitizeVersion('cb3a4ca 1735171200')).toBe('cb3a4ca');
  expect(sanitizeVersion('0.2.171')).toBe('0.2.171');
  expect(sanitizeVersion('a'.repeat(33))).toBeUndefined();
  expect(sanitizeVersion('bad/version!')).toBeUndefined();
  expect(sanitizeVersion('')).toBeUndefined();
});

it('persists adult flag, drafts and pendingGameId, and forgets adult on sign-out or erase', () => {
  const { map, storage } = createMemoryStorage();
  const store = createAccountStore(() => storage);
  store.setAdult(true);
  store.setDraft('serpent', { stars: 4, text: 'Bien', version: '0.2.171' });
  store.setPendingGame('serpent');

  const reloaded = createAccountStore(() => storage);
  expect(reloaded.isAdult()).toBe(true);
  expect(reloaded.getDraft('serpent')).toEqual({ stars: 4, text: 'Bien', version: '0.2.171' });
  expect(reloaded.getPendingGame()).toBe('serpent');
  expect(map.get(ACCOUNT_STORAGE_KEY)).not.toContain('birth');

  reloaded.forgetAdult();
  expect(reloaded.isAdult()).toBe(false);
  expect(reloaded.getPendingGame()).toBeNull();
  reloaded.clearDraft('serpent');
  expect(reloaded.getDraft('serpent')).toBeNull();
});

it('reports kept=false when storage throws or holds a newer version', () => {
  const denied = createAccountStore(() => { throw new Error('denied'); });
  denied.setAdult(true);
  expect(denied.kept.value).toBe(false);
  expect(denied.isAdult()).toBe(true);

  const later = '{"version":2,"extra":"keep"}';
  const { map, storage } = createMemoryStorage(later);
  const store = createAccountStore(() => storage);
  store.setAdult(true);
  expect(store.kept.value).toBe(false);
  expect(map.get(ACCOUNT_STORAGE_KEY)).toBe(later);
});

it('notifies same-document subscribers once when publishing session end', () => {
  const { storage } = createMemoryStorage();
  const store = createAccountStore(() => storage);
  store.setAdult(true);

  let notified = 0;
  const stop = listenSessionEnd(store, () => { notified += 1; });
  try {
    expect(publishSessionEnd(store, 0)).toBe(true);
    expect(store.isAdult()).toBe(false);
    expect(notified).toBe(1);

    expect(publishSessionEnd(store, 0)).toBe(false);
    expect(notified).toBe(1);
  } finally {
    stop();
  }

  expect(publishSessionEnd(store, 1)).toBe(true);
  expect(notified).toBe(1);
});

it('notifies cross-tab session end even when a draft write refreshed the session counter first', () => {
  const { map, storage } = createMemoryStorage();
  const tabA = createAccountStore(() => storage);
  tabA.setAdult(true);
  const tabB = createAccountStore(() => storage);

  const target = new EventTarget();
  vi.stubGlobal('window', target);

  let notified = 0;
  let stop = () => {};
  try {
    stop = listenSessionEnd(tabA, () => { notified += 1; });

    tabB.forgetAdult();
    const rawEnd = map.get(ACCOUNT_STORAGE_KEY) ?? null;

    tabA.setDraft('serpent', { stars: 4, text: 'Bien' });
    expect(tabA.getSession()).toBe(1);

    const event = Object.assign(new Event('storage'), {
      key: ACCOUNT_STORAGE_KEY,
      newValue: rawEnd,
    });
    target.dispatchEvent(event);
    expect(notified).toBe(1);

    target.dispatchEvent(event);
    expect(notified).toBe(1);
  } finally {
    stop();
    vi.unstubAllGlobals();
  }
});
