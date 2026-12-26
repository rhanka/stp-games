import { h, render, type ComponentChild } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import css from './opinions.css?raw';
import { all, choose, click, field, installPage, one, page, submit, type } from '../shell/testPage';

installPage();
const { OPINIONS_ON } = await import('./on');
const { OpinionSlot } = await import('./load');
const { createOpinionsClient } = await import('./client');
const { createDraftStore, OPINIONS_STORAGE_KEY } = await import('./draft');
const { createFakeOpinionsService, EXAMPLE_ID, EXAMPLE_TEXT_UPDATED_AT } = await import('./fake');
const { OpinionPanel } = await import('./OpinionPanel');
const { MyOpinions } = await import('./MyOpinions');
const { fr } = await import('./texts');

const show = (what: ComponentChild) => act(() => render(what, page.root as unknown as Element));
const text = () => page.root.textContent;
const press = (label: string) => act(() => { click(one('button', label)); });
const flush = () => act(async () => {
  for (let i = 0; i < 4; i++) await new Promise<void>((resolve) => setTimeout(() => resolve(), 0));
});

let entries: Map<string, string>;
beforeEach(() => {
  entries = new Map();
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
    removeItem: (key: string) => void entries.delete(key),
  } as Storage;
  page.storage = () => storage;
});

afterEach(async () => {
  await show(null);
  vi.restoreAllMocks();
});

it('keeps OPINIONS_ON false and renders/loads/fetches nothing', async () => {
  expect(OPINIONS_ON).toBe(false);
  const fetchSpy = vi.fn();
  vi.stubGlobal('fetch', fetchSpy);
  await show(h(OpinionSlot, { gameId: EXAMPLE_ID, gameTitle: 'Exemple' }));
  expect(text()).toBe('');
  expect(fetchSpy).not.toHaveBeenCalled();
});

it('shows average and public comments strictly as plain text', async () => {
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    const headers = { 'content-type': 'application/json' };
    if (url.includes('/aggregates')) {
      return new Response(JSON.stringify({ items: [{ target: { app: 'games', kind: 'game', id: EXAMPLE_ID }, count: 7, average: 4.29 }] }), { status: 200, headers });
    }
    if (url.includes('/texts')) {
      return new Response(JSON.stringify({ items: [{ stars: 4, text: 'Bien <b>gras</b> <script>x</script>', updatedAt: EXAMPLE_TEXT_UPDATED_AT }], nextCursor: null }), { status: 200, headers });
    }
    return new Response(JSON.stringify({ code: 'unauthenticated', message: 'unauthenticated' }), { status: 401, headers });
  };
  const client = createOpinionsClient({ fetchImpl: () => fetchImpl });
  const draftStore = createDraftStore(() => page.storage());

  await show(h(OpinionPanel, { gameId: EXAMPLE_ID, gameTitle: 'Exemple', client, draftStore }));
  await flush();
  expect(text()).toContain('4,29');
  expect(one('p', 'gras').textContent).toBe('Bien <b>gras</b> <script>x</script>');
  expect(all('b')).toEqual([]);
  expect(all('script')).toEqual([]);
});

it('asks an empty birth year with no age hint, and blocks under 19 neutrally without sign-in', async () => {
  const fake = createFakeOpinionsService({ me: null });
  const client = createOpinionsClient({ fetchImpl: () => fake.fetch });
  const draftStore = createDraftStore(() => page.storage());
  const onNavigate = vi.fn();

  await show(h(OpinionPanel, { gameId: EXAMPLE_ID, gameTitle: 'Exemple', currentYear: 2026, client, draftStore, onNavigate }));
  await flush();
  await press(fr.sendButton);
  await flush();

  const yearInput = field(fr.yearLabel);
  expect(yearInput.value).toBe('');
  expect(text()).not.toContain('19');
  expect(page.focused).toBe(one('h3', fr.yearTitle));

  await act(() => { type(fr.yearLabel, '2010'); });
  await act(() => { submit(); });
  expect(text()).toContain(fr.underAgeBody);
  expect(text()).not.toContain(fr.signIn);
  expect(onNavigate).not.toHaveBeenCalled();
  expect(entries.get(OPINIONS_STORAGE_KEY) ?? '').not.toContain('2010');
  expect(page.focused).toBe(one('h3', fr.underAgeTitle));
});

it('redirects adult to /auth/login keeping draft, then reviews, sends and withdraws', async () => {
  const fake = createFakeOpinionsService({ me: null });
  const client = createOpinionsClient({ fetchImpl: () => fake.fetch });
  const draftStore = createDraftStore(() => page.storage());
  draftStore.setDraft(EXAMPLE_ID, { stars: 4, text: 'Très bien' });
  const onNavigate = vi.fn();

  await show(h(OpinionPanel, {
    gameId: EXAMPLE_ID,
    gameTitle: 'Exemple',
    returnTo: '/games/example',
    currentYear: 2026,
    client,
    draftStore,
    onNavigate,
  }));
  await flush();
  await press(fr.sendButton);
  await flush();
  await act(() => { type(fr.yearLabel, '1990'); });
  await act(() => { submit(); });
  expect(onNavigate).toHaveBeenCalledWith('/auth/login?return_to=%2Fgames%2Fexample');
  expect(draftStore.isAdult()).toBe(true);
  expect(draftStore.getDraft(EXAMPLE_ID)).toEqual({ stars: 4, text: 'Très bien' });

  // Simulate return from login with age = none.
  fake.setMe({ kind: null, age: 'none' });
  await show(h(OpinionPanel, {
    key: 'returned',
    gameId: EXAMPLE_ID,
    gameTitle: 'Exemple',
    returnTo: '/games/example',
    currentYear: 2026,
    client,
    draftStore,
    onNavigate,
  }));
  await flush();

  // Review screen plainly announces comment becomes public without name.
  expect(page.focused).toBe(one('h3', fr.reviewTitle));
  expect(text()).toContain(fr.publicNotice);
  expect(text()).not.toContain('privé');

  await press(fr.confirmSend);
  await flush();
  expect(text()).toContain(fr.textStateLabel('received'));

  await press(fr.withdraw);
  await flush();
  expect(text()).toContain('Votre avis a été retiré.');
  expect(text()).toContain('Les copies de sauvegarde sont vidées plus tard.');
});

it('shows exact messages for silent service, unknown game (denied), and adult_required while declared', async () => {
  const fake = createFakeOpinionsService({ me: { kind: 'adult', age: 'declared' } });
  const client = createOpinionsClient({ fetchImpl: () => fake.fetch });
  const draftStore = createDraftStore(() => page.storage());

  // Silent service on me.
  await show(h(OpinionPanel, { gameId: EXAMPLE_ID, gameTitle: 'Exemple', client, draftStore }));
  await flush();
  fake.faultNext('network');
  await press(fr.sendButton);
  await flush();
  expect(text()).toContain('Le service des avis ne répond pas. Vos jeux continuent.');
  expect(one('button', fr.retry)).toBeTruthy();

  // Unknown game -> denied, draft kept.
  await press(fr.retry);
  await flush();
  await act(() => { choose(fr.stars(3)); });
  await act(() => { type(fr.commentLabel, 'Mon avis'); });
  await act(() => { submit(); });
  fake.faultNext('403:denied', 'PUT');
  await press(fr.confirmSend);
  await flush();
  expect(text()).toContain("Ce jeu n'est pas encore ouvert aux avis. Votre brouillon reste sur cet appareil.");
  expect(draftStore.getDraft(EXAMPLE_ID)).toEqual({ stars: 3, text: 'Mon avis' });

  // adult_required while me says declared.
  fake.faultNext('403:adult_required', 'PUT');
  await press(fr.confirmSend);
  await flush();
  expect(text()).toContain("Une vraie vérification d'âge est nécessaire. Elle n'est pas encore disponible.");
  expect(draftStore.getDraft(EXAMPLE_ID)).toEqual({ stars: 3, text: 'Mon avis' });
});

it('requires confirmation before erase, says Effacé only after 200, and keeps signed in when sign-out fails', async () => {
  const fake = createFakeOpinionsService({ me: { kind: 'adult', age: 'declared' } });
  const client = createOpinionsClient({ fetchImpl: () => fake.fetch });
  const draftStore = createDraftStore(() => page.storage());
  draftStore.setAdult(true);
  await client.putRating({ id: EXAMPLE_ID, stars: 5, text: 'Super' });

  await show(h(MyOpinions, { client, draftStore, titleFor: (id) => `Jeu ${id}` }));
  await flush();
  expect(text()).toContain('Jeu example');
  expect(text()).toContain('Super');

  // Sign-out failure keeps the user signed in.
  fake.faultNext('500');
  await press(fr.signOut);
  await flush();
  expect(text()).toContain(fr.stillSignedIn);
  expect(draftStore.isAdult()).toBe(true);

  // Export works.
  await press(fr.exportButton);
  await flush();
  expect(text()).toContain('"age": "declared"');

  // Erase asks for confirmation; failure never claims Effacé.
  await press(fr.eraseButton);
  expect(text()).toContain(fr.eraseConfirmBody);
  fake.faultNext('500');
  await press(fr.eraseConfirmAction);
  await flush();
  expect(text()).not.toContain(fr.erasedBody);
  expect(draftStore.isAdult()).toBe(true);

  // Erase 200 says Effacé and copies emptied later without any date.
  await press(fr.eraseButton);
  await press(fr.eraseConfirmAction);
  await flush();
  expect(text()).toContain('Effacé');
  expect(text()).toContain('Les copies de sauvegarde sont vidées plus tard.');
  expect(draftStore.isAdult()).toBe(false);
});

it('enforces 44 CSS px targets and wrapping rules in opinions.css', () => {
  expect(css).toContain('min-width: max(2.75rem, 44px);');
  expect(css).toContain('min-height: max(2.75rem, 44px);');
  expect(css).toContain('width: max(2.75rem, 44px);');
  expect(css).toContain('height: max(2.75rem, 44px);');
  expect(css).toContain('overflow-wrap: anywhere;');
});
