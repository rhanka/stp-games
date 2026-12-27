import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { all, click, installPage, one, page, submit, type } from '../testPage';
import { createAccountClient, type FetchFn } from './client';
import { ACCOUNT_STORAGE_KEY, createAccountStore, listenSessionEnd } from './storage';
import { fr } from './texts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function createMemoryStorage() {
  const entries = new Map<string, string>();
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value); },
    removeItem: (key: string) => { entries.delete(key); },
  } as Storage;
  return { entries, storage };
}

const flush = async () => {
  for (let round = 0; round < 3; round++) {
    await act(async () => {
      for (let i = 0; i < 6; i++) await Promise.resolve();
      await new Promise((resolve) => setTimeout(resolve, 0));
      for (let i = 0; i < 6; i++) await Promise.resolve();
    });
  }
};

beforeEach(() => {
  installPage();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it('shows nothing and does not call feedback routes when /me is 404, 5xx, HTML or offline', async () => {
  const { render, h } = await import('preact');
  const { AccountOpinion } = await import('./AccountOpinion');

  const cases: FetchFn[] = [
    async () => new Response('missing', { status: 404 }),
    async () => json({ code: 'internal', message: 'err' }, 500),
    async () => new Response('<html>hi</html>', { status: 200, headers: { 'content-type': 'text/html' } }),
    async () => { throw new TypeError('offline'); },
  ];

  for (const fn of cases) {
    const requested: string[] = [];
    const wrapped: FetchFn = async (url, init) => {
      requested.push(url);
      return fn(url, init);
    };
    await act(async () => {
      render(
        h(AccountOpinion, {
          gameId: 'serpent',
          gameTitle: 'Serpent',
          client: createAccountClient(wrapped),
          store: createAccountStore(() => createMemoryStorage().storage),
        }),
        page.root,
      );
    });
    await flush();
    expect(requested).toEqual(['/api/games/v1/me']);
    expect(page.root.textContent).toBe('');
    await act(async () => {
      render(null, page.root);
    });
  }
});

it('blocks minors in the isolated NotOldEnough branch without email or storing the birth year', async () => {
  const { render, h } = await import('preact');
  const { AccountOpinion } = await import('./AccountOpinion');
  const { entries, storage } = createMemoryStorage();
  const store = createAccountStore(() => storage);
  const client = createAccountClient(async (url) => {
    if (url === '/api/games/v1/me') return json({ code: 'unauthenticated', message: 'no' }, 401);
    if (url.includes('/aggregates')) {
      return json({ items: [{ target: { app: 'games', kind: 'game', id: 'serpent' }, count: 6, average: 4.5 }] });
    }
    return json({ items: [{ stars: 5, text: '<b>Super</b>', updatedAt: '2026-12-31T18:10:00.000Z' }], nextCursor: null });
  });

  await act(async () => {
    render(
      h(AccountOpinion, {
        gameId: 'serpent',
        gameTitle: 'Serpent',
        localRating: { stars: 4, comment: 'Chouette' },
        currentYear: 2026,
        client,
        store,
      }),
      page.root,
    );
  });
  await flush();

  expect(page.root.textContent).toContain('4,50');
  expect(page.root.textContent).toContain('<b>Super</b>');
  click(one('button', fr.sendButton));
  await flush();

  type(fr.yearLabel, '2010');
  await flush();
  submit(0);
  await flush();

  expect(page.root.textContent).toContain(fr.notOldEnoughTitle);
  expect(page.root.textContent).toContain(fr.notOldEnoughBody);
  expect(all('input').filter((el) => el.getAttribute('type') === 'email')).toEqual([]);
  expect(entries.get(ACCOUNT_STORAGE_KEY) ?? '').not.toContain('2010');
  expect(store.isAdult()).toBe(false);
});

it('saves adult flag and draft then redirects to /auth/login on 401', async () => {
  const { render, h } = await import('preact');
  const { AccountOpinion } = await import('./AccountOpinion');
  const { entries, storage } = createMemoryStorage();
  const store = createAccountStore(() => storage);
  let navigated = '';
  const client = createAccountClient(async (url) => {
    if (url === '/api/games/v1/me') return json({ code: 'unauthenticated', message: 'no' }, 401);
    return json({ items: [], nextCursor: null });
  });

  const where = { pathname: '/', search: '', hash: '#/jeu/serpent' };
  vi.stubGlobal('location', where);
  if (typeof window !== 'undefined') Object.defineProperty(window, 'location', { value: where, configurable: true });
  await act(async () => {
    render(
      h(AccountOpinion, {
        gameId: 'serpent',
        gameTitle: 'Serpent',
        localRating: { stars: 5, comment: 'Top' },
        currentYear: 2026,
        client,
        store,
        onNavigate: (url) => { navigated = url; },
      }),
      page.root,
    );
  });
  await flush();

  click(one('button', fr.sendButton));
  await flush();
  type(fr.yearLabel, '1990');
  await flush();
  submit(0);
  await flush();
  click(one('button', fr.signIn));
  await flush();

  expect(store.isAdult()).toBe(true);
  expect(store.getDraft('serpent')).toEqual({ stars: 5, text: 'Top' });
  expect(store.getPendingGame()).toBe('serpent');
  expect(entries.get(ACCOUNT_STORAGE_KEY)).not.toContain('1990');
  expect(navigated).toBe('/auth/login?return_to=%2F%23%2Fjeu%2Fserpent');
});

it('resumes after sign-in, calls me/age, sends rating, handles adult_required while declared, and withdraws only on 200', async () => {
  const { render, h } = await import('preact');
  const { AccountOpinion } = await import('./AccountOpinion');
  const { storage } = createMemoryStorage();
  const store = createAccountStore(() => storage);
  store.setAdult(true);
  store.setDraft('serpent', { stars: 4, text: 'Bien' });
  store.setPendingGame('serpent');

  const calls: string[] = [];
  let failOnceWithAdultRequired = true;
  let deleteStatus = 500;
  const savedOpinion = {
    reference: 'ref-1',
    target: { app: 'games', kind: 'game', id: 'serpent' },
    stars: 4,
    text: 'Bien',
    textState: 'received',
    version: '0.2.171',
    updatedAt: '2026-12-31T18:05:00.000Z',
  };

  const client = createAccountClient(async (url, init) => {
    calls.push(`${init?.method ?? 'GET'} ${url}`);
    if (url === '/api/games/v1/me') return json({ kind: null, age: 'none' });
    if (url === '/api/games/v1/me/age') return json({ kind: 'adult', age: 'declared' });
    if (url === '/api/games/v1/feedbacks/rating' && init?.method === 'PUT') {
      if (failOnceWithAdultRequired) {
        failOnceWithAdultRequired = false;
        return json({ code: 'adult_required', message: 'real check' }, 403);
      }
      return json(savedOpinion);
    }
    if (url.startsWith('/api/games/v1/feedbacks/rating') && init?.method === 'DELETE') {
      if (deleteStatus === 500) return json({ code: 'internal', message: 'err' }, 500);
      return json({ withdrawn: true, backupsUntil: null });
    }
    return json({ items: [], nextCursor: null });
  });

  await act(async () => {
    render(
      h(AccountOpinion, { gameId: 'serpent', gameTitle: 'Serpent', version: '0.2.171', client, store }),
      page.root,
    );
  });
  await flush();

  expect(calls).toContain('POST /api/games/v1/me/age');
  expect(page.root.textContent).toContain(fr.reviewTitle);

  click(one('button', fr.confirmSend));
  await flush();
  expect(page.root.textContent).toContain(fr.errors.adult_verification_required);
  expect(page.root.textContent).not.toContain(fr.sentTitle);
  expect(store.getDraft('serpent')).not.toBeNull();

  click(one('button', fr.confirmSend));
  await flush();
  expect(page.root.textContent).toContain(fr.sentTitle);
  expect(page.root.textContent).toContain(fr.textStateReceived);

  click(one('button', fr.withdraw));
  await flush();
  expect(page.root.textContent).toContain(fr.errors.internal);
  expect(page.root.textContent).not.toContain(fr.withdrawnTitle);

  deleteStatus = 200;
  click(one('button', fr.withdraw));
  await flush();
  expect(page.root.textContent).toContain(fr.withdrawnTitle);
  expect(page.root.textContent).toContain(fr.withdrawnBody(null));
});

it('handles export, erase only on 200, and sign-out 204 vs 500 in MyDataPanel', async () => {
  const { render, h } = await import('preact');
  const { AccountOpinion } = await import('./AccountOpinion');
  const { storage } = createMemoryStorage();
  const store = createAccountStore(() => storage);
  store.setAdult(true);

  let signOutStatus = 500;
  let eraseStatus = 500;
  const client = createAccountClient(async (url, init) => {
    if (url === '/api/games/v1/me') return json({ kind: 'adult', age: 'declared' });
    if (url === '/api/games/v1/me/export') {
      return json({ exportedAt: '2026-12-31T18:05:00.000Z', age: 'declared', opinions: [] });
    }
    if (url === '/api/games/v1/session/end') {
      return signOutStatus === 204
        ? new Response(null, { status: 204 })
        : json({ code: 'internal', message: 'err' }, 500);
    }
    if (url === '/api/games/v1/me/erase' && init?.method === 'POST') {
      return eraseStatus === 200
        ? json({ erased: true, backupsUntil: '2027-01-15' })
        : json({ code: 'internal', message: 'err' }, 500);
    }
    return json({ items: [], nextCursor: null });
  });

  await act(async () => {
    render(h(AccountOpinion, { gameId: 'serpent', gameTitle: 'Serpent', client, store }), page.root);
  });
  await flush();

  click(one('button', fr.myDataButton));
  await flush();

  click(one('button', fr.exportButton));
  await flush();
  expect(page.root.textContent).toContain(fr.exportTitle);
  expect(page.root.textContent).toContain('2026-12-31T18:05:00.000Z');

  click(one('button', fr.signOutButton));
  await flush();
  expect(page.root.textContent).toContain(fr.signOutFailed);
  expect(store.isAdult()).toBe(true);

  click(one('button', fr.eraseButton));
  await flush();
  click(one('button', fr.eraseConfirmButton));
  await flush();
  expect(page.root.textContent).toContain(fr.errors.internal);
  expect(page.root.textContent).not.toContain('2027-01-15');
  expect(store.isAdult()).toBe(true);

  eraseStatus = 200;
  click(one('button', fr.eraseConfirmButton));
  await flush();
  expect(page.root.textContent).toContain(fr.erasedBody('2027-01-15'));
  expect(store.isAdult()).toBe(false);
});

it('keeps drafts seeded from a pending or refused opinion out of device storage across sign-out', async () => {
  const { render, h } = await import('preact');
  const { AccountOpinion } = await import('./AccountOpinion');

  for (const textState of ['received', 'refused'] as const) {
    const { entries, storage } = createMemoryStorage();
    const store = createAccountStore(() => storage);
    store.setAdult(true);
    let signedInAccount: 'first' | 'second' = 'first';
    const secret = `Texte ${textState} prive`;
    const client = createAccountClient(async (url, init) => {
      if (url === '/api/games/v1/me') return json({ kind: 'adult', age: 'declared' });
      if (url.includes('/mine/all')) {
        return json({
          items: signedInAccount === 'first'
            ? [{
                reference: `ref-${textState}`,
                target: { app: 'games', kind: 'game', id: 'serpent' },
                stars: 3,
                text: secret,
                textState,
                version: '0.2.171',
                updatedAt: '2026-12-31T18:05:00.000Z',
              }]
            : [],
        });
      }
      if (url === '/api/games/v1/session/end' && init?.method === 'POST') {
        signedInAccount = 'second';
        return new Response(null, { status: 204 });
      }
      return json({ items: [], nextCursor: null });
    });

    await act(async () => {
      render(h(AccountOpinion, { gameId: 'serpent', gameTitle: 'Serpent', client, store }), page.root);
    });
    await flush();

    click(one('button', fr.editAgain));
    await flush();
    expect(store.getDraft('serpent')).toBeNull();
    expect(entries.get(ACCOUNT_STORAGE_KEY) ?? '').not.toContain(secret);

    type(fr.commentLabel, `${secret} modifie`);
    await flush();
    submit(0);
    await flush();
    expect(page.root.textContent).toContain(`${secret} modifie`);
    expect(store.getDraft('serpent')).toBeNull();
    expect(entries.get(ACCOUNT_STORAGE_KEY) ?? '').not.toContain(secret);

    click(one('button', fr.cancel));
    await flush();
    click(one('button', fr.myDataButton));
    await flush();
    click(one('button', fr.signOutButton));
    await flush();
    expect(store.isAdult()).toBe(false);
    expect(store.getDraft('serpent')).toBeNull();
    expect(entries.get(ACCOUNT_STORAGE_KEY) ?? '').not.toContain(secret);

    await act(async () => {
      render(null, page.root);
    });
    await act(async () => {
      render(h(AccountOpinion, { gameId: 'serpent', gameTitle: 'Serpent', client, store }), page.root);
    });
    await flush();
    click(one('button', fr.sendButton));
    await flush();
    expect((all('textarea')[0] as unknown as HTMLTextAreaElement).value).toBe('');
    expect(page.root.textContent).not.toContain(secret);

    await act(async () => {
      render(null, page.root);
    });
  }
});

it('clears device state when erase or sign-out succeeds after Back closes MyDataPanel', async () => {
  const { render, h } = await import('preact');
  const { AccountOpinion } = await import('./AccountOpinion');

  for (const action of ['erase', 'sign_out'] as const) {
    const { storage } = createMemoryStorage();
    const store = createAccountStore(() => storage);
    store.setAdult(true);
    store.setDraft('serpent', { stars: 4, text: 'Brouillon' });
    let finish = (_response: Response) => {};
    const pending = new Promise<Response>((resolve) => { finish = resolve; });

    const client = createAccountClient(async (url, init) => {
      if (url === '/api/games/v1/me') return json({ kind: 'adult', age: 'declared' });
      if (url === '/api/games/v1/me/erase' && init?.method === 'POST') return pending;
      if (url === '/api/games/v1/session/end' && init?.method === 'POST') return pending;
      return json({ items: [], nextCursor: null });
    });

    await act(async () => {
      render(h(AccountOpinion, { gameId: 'serpent', gameTitle: 'Serpent', client, store }), page.root);
    });
    await flush();

    click(one('button', fr.myDataButton));
    await flush();
    if (action === 'erase') {
      click(one('button', fr.eraseButton));
      await flush();
      click(one('button', fr.eraseConfirmButton));
    } else {
      click(one('button', fr.signOutButton));
    }
    await flush();

    click(one('button', fr.back));
    await flush();
    expect(page.root.textContent).toContain(fr.sendButton);

    finish(
      action === 'erase'
        ? json({ erased: true, backupsUntil: '2027-01-15' })
        : new Response(null, { status: 204 }),
    );
    await flush();

    expect(store.isAdult()).toBe(false);
    if (action === 'erase') {
      expect(store.getDraft('serpent')).toBeNull();
      expect(page.root.textContent).toContain(fr.erasedBody('2027-01-15'));
    } else {
      expect(page.root.textContent).toContain(fr.signedOut);
    }

    await act(async () => {
      render(null, page.root);
    });
  }
});

it('re-reads the adult flag before redirecting and asks for the year if another tab signed out', async () => {
  const { render, h } = await import('preact');
  const { AccountOpinion } = await import('./AccountOpinion');
  const { storage } = createMemoryStorage();
  const otherTab = createAccountStore(() => storage);
  otherTab.setAdult(true);
  const store = createAccountStore(() => storage);
  let navigated = '';
  const client = createAccountClient(async (url) => {
    if (url === '/api/games/v1/me') return json({ code: 'unauthenticated', message: 'no' }, 401);
    return json({ items: [], nextCursor: null });
  });

  await act(async () => {
    render(
      h(AccountOpinion, {
        gameId: 'serpent',
        gameTitle: 'Serpent',
        currentYear: 2026,
        client,
        store,
        onNavigate: (url) => { navigated = url; },
      }),
      page.root,
    );
  });
  await flush();

  click(one('button', fr.sendButton));
  await flush();
  expect(page.root.textContent).toContain(fr.signInTitle);

  otherTab.forgetAdult();
  expect(otherTab.isAdult()).toBe(false);

  click(one('button', fr.signIn));
  await flush();

  expect(navigated).toBe('');
  expect(store.isAdult()).toBe(false);
  expect(otherTab.isAdult()).toBe(false);
  expect(page.root.textContent).toContain(fr.yearLabel);
});

it('ignores a delayed mine/all response that resolves after sign-out', async () => {
  const { render, h } = await import('preact');
  const { AccountOpinion } = await import('./AccountOpinion');
  const { storage } = createMemoryStorage();
  const store = createAccountStore(() => storage);
  store.setAdult(true);

  let mineCalls = 0;
  let resolveInitialMine = (_response: Response) => {};
  const initialMine = new Promise<Response>((resolve) => { resolveInitialMine = resolve; });

  const client = createAccountClient(async (url, init) => {
    if (url === '/api/games/v1/me') return json({ kind: 'adult', age: 'declared' });
    if (url.includes('/mine/all')) {
      mineCalls += 1;
      if (mineCalls === 1) return initialMine;
      return json({ items: [] });
    }
    if (url === '/api/games/v1/session/end' && init?.method === 'POST') {
      return new Response(null, { status: 204 });
    }
    return json({ items: [], nextCursor: null });
  });

  await act(async () => {
    render(h(AccountOpinion, { gameId: 'serpent', gameTitle: 'Serpent', client, store }), page.root);
  });
  await flush();

  click(one('button', fr.myDataButton));
  await flush();
  click(one('button', fr.signOutButton));
  await flush();
  expect(page.root.textContent).toContain(fr.signedOut);

  resolveInitialMine(json({
    items: [{
      reference: 'ref-delayed',
      target: { app: 'games', kind: 'game', id: 'serpent' },
      stars: 5,
      text: 'Avis retarde prive',
      textState: 'received',
      version: '0.2.171',
      updatedAt: '2026-12-31T18:05:00.000Z',
    }],
  }));
  await flush();

  expect(page.root.textContent).not.toContain('Avis retarde prive');
  expect(page.root.textContent).not.toContain(fr.editAgain);
});

it('clears private opinions and session drafts when another tab signs out via a storage event', async () => {
  const { render, h } = await import('preact');
  const { AccountOpinion } = await import('./AccountOpinion');
  const { entries, storage } = createMemoryStorage();
  const otherTab = createAccountStore(() => storage);
  otherTab.setAdult(true);
  const store = createAccountStore(() => storage);

  const client = createAccountClient(async (url) => {
    if (url === '/api/games/v1/me') return json({ kind: 'adult', age: 'declared' });
    if (url.includes('/mine/all')) {
      return json({
        items: [{
          reference: 'ref-tab',
          target: { app: 'games', kind: 'game', id: 'serpent' },
          stars: 4,
          text: 'Avis autre onglet',
          textState: 'received',
          version: '0.2.171',
          updatedAt: '2026-12-31T18:05:00.000Z',
        }],
      });
    }
    return json({ items: [], nextCursor: null });
  });

  await act(async () => {
    render(h(AccountOpinion, { gameId: 'serpent', gameTitle: 'Serpent', client, store }), page.root);
  });
  await flush();
  expect(page.root.textContent).toContain('Avis autre onglet');

  click(one('button', fr.editAgain));
  await flush();
  expect((all('textarea')[0] as unknown as HTMLTextAreaElement).value).toBe('Avis autre onglet');

  otherTab.forgetAdult();
  await act(async () => {
    window.dispatchEvent(Object.assign(new Event('storage'), {
      key: ACCOUNT_STORAGE_KEY,
      newValue: entries.get(ACCOUNT_STORAGE_KEY) ?? null,
    }));
  });
  await flush();

  expect(store.isAdult()).toBe(false);
  expect(page.root.textContent).toContain(fr.signedOut);
  expect(page.root.textContent).not.toContain('Avis autre onglet');
  expect(page.root.textContent).not.toContain(fr.editAgain);
  expect(page.root.textContent).not.toContain(fr.myDataButton);
});

it('clears the private opinion and its session-only draft on 401 so Cancel does not reveal them', async () => {
  const { render, h } = await import('preact');
  const { AccountOpinion } = await import('./AccountOpinion');
  const { storage } = createMemoryStorage();
  const store = createAccountStore(() => storage);
  store.setAdult(true);

  let signedInAccount: 'first' | 'second' = 'first';
  const client = createAccountClient(async (url, init) => {
    if (url === '/api/games/v1/me') return json({ kind: 'adult', age: 'declared' });
    if (url.includes('/mine/all')) {
      return json({
        items: signedInAccount === 'first'
          ? [{
              reference: 'ref-401',
              target: { app: 'games', kind: 'game', id: 'serpent' },
              stars: 3,
              text: 'Secret precedent',
              textState: 'refused',
              version: '0.2.171',
              updatedAt: '2026-12-31T18:05:00.000Z',
            }]
          : [],
      });
    }
    if (url === '/api/games/v1/feedbacks/rating' && init?.method === 'PUT') {
      signedInAccount = 'second';
      return json({ code: 'unauthenticated', message: 'expired' }, 401);
    }
    return json({ items: [], nextCursor: null });
  });

  await act(async () => {
    render(h(AccountOpinion, { gameId: 'serpent', gameTitle: 'Serpent', client, store }), page.root);
  });
  await flush();
  expect(page.root.textContent).toContain('Secret precedent');

  click(one('button', fr.editAgain));
  await flush();
  submit(0);
  await flush();
  click(one('button', fr.confirmSend));
  await flush();

  expect(page.root.textContent).toContain(fr.signInTitle);
  expect(page.root.textContent).toContain(fr.errors.unauthenticated);

  click(one('button', fr.cancel));
  await flush();
  expect(page.root.textContent).not.toContain('Secret precedent');
  expect(page.root.textContent).not.toContain(fr.editAgain);
  expect(page.root.textContent).not.toContain(fr.myDataButton);
  expect(store.getDraft('serpent')).toBeNull();

  await act(async () => {
    render(null, page.root);
  });
  await act(async () => {
    render(h(AccountOpinion, { gameId: 'serpent', gameTitle: 'Serpent', client, store }), page.root);
  });
  await flush();
  click(one('button', fr.sendButton));
  await flush();
  expect((all('textarea')[0] as unknown as HTMLTextAreaElement).value).toBe('');
  expect(page.root.textContent).not.toContain('Secret precedent');
});

it('shows draftSaved on failed or uncertain send only when the current draft was persisted', async () => {
  const { render, h } = await import('preact');
  const { AccountOpinion } = await import('./AccountOpinion');

  // Case A: session-only draft seeded from an existing opinion.
  {
    const { storage } = createMemoryStorage();
    const store = createAccountStore(() => storage);
    store.setAdult(true);
    let failMode: 'server' | 'network' = 'server';
    const client = createAccountClient(async (url, init) => {
      if (url === '/api/games/v1/me') return json({ kind: 'adult', age: 'declared' });
      if (url.includes('/mine/all')) {
        if (failMode === 'network') throw new TypeError('offline');
        return json({
          items: [{
            reference: 'ref-mem',
            target: { app: 'games', kind: 'game', id: 'serpent' },
            stars: 3,
            text: 'Deja envoye',
            textState: 'received',
            version: '0.2.171',
            updatedAt: '2026-12-31T18:05:00.000Z',
          }],
        });
      }
      if (url === '/api/games/v1/feedbacks/rating' && init?.method === 'PUT') {
        if (failMode === 'network') throw new TypeError('offline');
        return json({ code: 'internal', message: 'err' }, 500);
      }
      return json({ items: [], nextCursor: null });
    });

    await act(async () => {
      render(h(AccountOpinion, { gameId: 'serpent', gameTitle: 'Serpent', client, store }), page.root);
    });
    await flush();

    click(one('button', fr.editAgain));
    await flush();
    submit(0);
    await flush();
    click(one('button', fr.confirmSend));
    await flush();
    expect(page.root.textContent).toContain(fr.errors.internal);
    expect(page.root.textContent).not.toContain(fr.draftSaved);

    failMode = 'network';
    click(one('button', fr.confirmSend));
    await flush();
    expect(page.root.textContent).toContain(fr.sendUncertain);
    expect(page.root.textContent).not.toContain(fr.draftSaved);

    await act(async () => {
      render(null, page.root);
    });
  }

  // Case B: storage refused when saving a new draft.
  {
    const store = createAccountStore(() => { throw new Error('denied'); });
    const client = createAccountClient(async (url, init) => {
      if (url === '/api/games/v1/me') return json({ kind: 'adult', age: 'declared' });
      if (url.includes('/mine/all')) return json({ items: [] });
      if (url === '/api/games/v1/feedbacks/rating' && init?.method === 'PUT') {
        return json({ code: 'internal', message: 'err' }, 500);
      }
      return json({ items: [], nextCursor: null });
    });

    await act(async () => {
      render(
        h(AccountOpinion, {
          gameId: 'serpent',
          gameTitle: 'Serpent',
          localRating: { stars: 4, comment: 'Mon texte' },
          client,
          store,
        }),
        page.root,
      );
    });
    await flush();

    click(one('button', fr.sendButton));
    await flush();
    submit(0);
    await flush();
    click(one('button', fr.confirmSend));
    await flush();
    expect(page.root.textContent).toContain(fr.errors.internal);
    expect(page.root.textContent).toContain(fr.draftNotKept);
    expect(page.root.textContent).not.toContain(fr.draftSaved);

    await act(async () => {
      render(null, page.root);
    });
  }

  // Case C: draft actually persisted to storage.
  {
    const { storage } = createMemoryStorage();
    const store = createAccountStore(() => storage);
    const client = createAccountClient(async (url, init) => {
      if (url === '/api/games/v1/me') return json({ kind: 'adult', age: 'declared' });
      if (url.includes('/mine/all')) return json({ items: [] });
      if (url === '/api/games/v1/feedbacks/rating' && init?.method === 'PUT') {
        return json({ code: 'internal', message: 'err' }, 500);
      }
      return json({ items: [], nextCursor: null });
    });

    await act(async () => {
      render(
        h(AccountOpinion, {
          gameId: 'serpent',
          gameTitle: 'Serpent',
          localRating: { stars: 4, comment: 'Garde' },
          client,
          store,
        }),
        page.root,
      );
    });
    await flush();

    click(one('button', fr.sendButton));
    await flush();
    submit(0);
    await flush();
    click(one('button', fr.confirmSend));
    await flush();
    expect(page.root.textContent).toContain(fr.errors.internal);
    expect(page.root.textContent).toContain(fr.draftSaved);

    await act(async () => {
      render(null, page.root);
    });
  }
});

it('publishes cross-tab session-end when erase or sign-out succeeds after leaving the game', async () => {
  const { render, h } = await import('preact');
  const { AccountOpinion } = await import('./AccountOpinion');

  for (const action of ['erase', 'sign_out'] as const) {
    const { entries, storage } = createMemoryStorage();
    const store = createAccountStore(() => storage);
    store.setAdult(true);
    store.setDraft('serpent', { stars: 4, text: 'Brouillon' });
    const otherTab = createAccountStore(() => storage);
    let finish = (_response: Response) => {};
    const pending = new Promise<Response>((resolve) => { finish = resolve; });

    const client = createAccountClient(async (url, init) => {
      if (url === '/api/games/v1/me') return json({ kind: 'adult', age: 'declared' });
      if (url === '/api/games/v1/me/erase' && init?.method === 'POST') return pending;
      if (url === '/api/games/v1/session/end' && init?.method === 'POST') return pending;
      return json({ items: [], nextCursor: null });
    });

    await act(async () => {
      render(h(AccountOpinion, { gameId: 'serpent', gameTitle: 'Serpent', client, store }), page.root);
    });
    await flush();

    click(one('button', fr.myDataButton));
    await flush();
    if (action === 'erase') {
      click(one('button', fr.eraseButton));
      await flush();
      click(one('button', fr.eraseConfirmButton));
    } else {
      click(one('button', fr.signOutButton));
    }
    await flush();

    await act(async () => {
      render(null, page.root);
    });

    finish(
      action === 'erase'
        ? json({ erased: true, backupsUntil: '2027-01-15' })
        : new Response(null, { status: 204 }),
    );
    await flush();

    expect(store.isAdult()).toBe(false);
    expect(store.getSession()).toBe(1);
    const saved = JSON.parse(entries.get(ACCOUNT_STORAGE_KEY) ?? '{}') as { adult?: boolean; session?: number };
    expect(saved.adult).toBe(false);
    expect(saved.session).toBe(1);
    expect(otherTab.syncSession()).toBe(1);
    expect(otherTab.isAdult()).toBe(false);
    if (action === 'erase') expect(store.getDraft('serpent')).toBeNull();
  }
});

it('publishes session-end on 401 via storage event and falls back to BroadcastChannel when storage writes fail', async () => {
  const { render, h } = await import('preact');
  const { AccountOpinion } = await import('./AccountOpinion');

  const channels = new Set<FakeBroadcastChannel>();
  const posted: unknown[] = [];
  class FakeBroadcastChannel {
    readonly name: string;
    private readonly listeners = new Set<(event: Event) => void>();
    constructor(name: string) {
      this.name = name;
      channels.add(this);
    }
    addEventListener(type: string, listener: (event: Event) => void) {
      if (type === 'message') this.listeners.add(listener);
    }
    removeEventListener(type: string, listener: (event: Event) => void) {
      if (type === 'message') this.listeners.delete(listener);
    }
    postMessage(data: unknown) {
      posted.push(data);
      for (const peer of channels) {
        if (peer === this || peer.name !== this.name) continue;
        const event = Object.assign(new Event('message'), { data });
        for (const listener of [...peer.listeners]) listener(event);
      }
    }
    close() {
      this.listeners.clear();
      channels.delete(this);
    }
  }
  vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel);

  // Storage write succeeds: notifies via storage event, no BroadcastChannel fallback.
  {
    const { entries, storage } = createMemoryStorage();
    const store = createAccountStore(() => storage);
    const otherTab = createAccountStore(() => storage);
    store.setAdult(true);
    const client = createAccountClient(async (url, init) => {
      if (url === '/api/games/v1/me') return json({ kind: 'adult', age: 'declared' });
      if (url === '/api/games/v1/feedbacks/rating' && init?.method === 'PUT') {
        return json({ code: 'unauthenticated', message: 'expired' }, 401);
      }
      return json({ items: [], nextCursor: null });
    });

    await act(async () => {
      render(
        h(AccountOpinion, {
          gameId: 'serpent',
          gameTitle: 'Serpent',
          localRating: { stars: 4, comment: 'Mon avis' },
          client,
          store,
        }),
        page.root,
      );
    });
    await flush();
    click(one('button', fr.sendButton));
    await flush();
    submit(0);
    await flush();
    click(one('button', fr.confirmSend));
    await flush();

    expect(store.isAdult()).toBe(false);
    expect(store.getSession()).toBe(1);
    const saved = JSON.parse(entries.get(ACCOUNT_STORAGE_KEY) ?? '{}') as { adult?: boolean; session?: number };
    expect(saved.adult).toBe(false);
    expect(saved.session).toBe(1);
    expect(otherTab.syncSession()).toBe(1);
    expect(otherTab.isAdult()).toBe(false);
    expect(posted).toEqual([]);

    await act(async () => {
      render(null, page.root);
    });
  }

  // Storage write fails: falls back to BroadcastChannel and clears another tab.
  {
    const failingStorage = {
      getItem: () => null,
      setItem: () => { throw new Error('denied'); },
      removeItem: () => { throw new Error('denied'); },
    } as unknown as Storage;
    const failingStore = createAccountStore(() => failingStorage);
    failingStore.setAdult(true);
    const { storage: peerStorage } = createMemoryStorage();
    const peerTab = createAccountStore(() => peerStorage);
    peerTab.setAdult(true);
    let remoteSignals = 0;
    const stopListening = listenSessionEnd(peerTab, () => { remoteSignals += 1; });

    const client = createAccountClient(async (url, init) => {
      if (url === '/api/games/v1/me') return json({ kind: 'adult', age: 'declared' });
      if (url === '/api/games/v1/feedbacks/rating' && init?.method === 'PUT') {
        return json({ code: 'unauthenticated', message: 'expired' }, 401);
      }
      return json({ items: [], nextCursor: null });
    });

    await act(async () => {
      render(
        h(AccountOpinion, {
          gameId: 'serpent',
          gameTitle: 'Serpent',
          localRating: { stars: 4, comment: 'Mon avis' },
          client,
          store: failingStore,
        }),
        page.root,
      );
    });
    await flush();
    click(one('button', fr.sendButton));
    await flush();
    submit(0);
    await flush();
    click(one('button', fr.confirmSend));
    await flush();

    expect(failingStore.isAdult()).toBe(false);
    expect(failingStore.getSession()).toBe(1);
    expect(posted).toEqual([{ type: 'session_end', session: 1 }]);
    expect(remoteSignals).toBe(1);
    expect(peerTab.isAdult()).toBe(false);

    stopListening();
    await act(async () => {
      render(null, page.root);
    });

    const { storage: mountedStorage } = createMemoryStorage();
    const mountedPeer = createAccountStore(() => mountedStorage);
    mountedPeer.setAdult(true);
    const peerClient = createAccountClient(async (url) => {
      if (url === '/api/games/v1/me') return json({ kind: 'adult', age: 'declared' });
      if (url.includes('/mine/all')) {
        return json({
          items: [{
            reference: 'ref-bc',
            target: { app: 'games', kind: 'game', id: 'serpent' },
            stars: 4,
            text: 'Secret autre onglet',
            textState: 'received',
            version: '0.2.171',
            updatedAt: '2026-12-31T18:05:00.000Z',
          }],
        });
      }
      return json({ items: [], nextCursor: null });
    });

    await act(async () => {
      render(h(AccountOpinion, { gameId: 'serpent', gameTitle: 'Serpent', client: peerClient, store: mountedPeer }), page.root);
    });
    await flush();
    expect(page.root.textContent).toContain('Secret autre onglet');

    await act(async () => {
      failingStore.forgetAdult();
    });
    await flush();

    expect(mountedPeer.isAdult()).toBe(false);
    expect(page.root.textContent).toContain(fr.signedOut);
    expect(page.root.textContent).not.toContain('Secret autre onglet');
    expect(page.root.textContent).not.toContain(fr.editAgain);
    expect(page.root.textContent).not.toContain(fr.myDataButton);

    await act(async () => {
      render(null, page.root);
    });
  }
});
