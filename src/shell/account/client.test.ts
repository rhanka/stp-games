import { expect, it } from 'vitest';
import { createAccountClient } from './client';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

it('treats only 200 or 401 with JSON on /me as an existing service', async () => {
  const absent = [
    () => Promise.resolve(new Response('not found', { status: 404 })),
    () => Promise.resolve(json({ code: 'not_found', message: 'no' }, 404)),
    () => Promise.resolve(json({ code: 'internal', message: 'boom' }, 500)),
    () => Promise.resolve(new Response('<html>login</html>', { status: 200, headers: { 'content-type': 'text/html' } })),
    () => Promise.resolve(new Response('{bad', { status: 200, headers: { 'content-type': 'application/json' } })),
    () => Promise.reject(new TypeError('offline')),
  ];
  for (const fn of absent) {
    const client = createAccountClient(fn);
    expect(await client.probeMe()).toEqual({ available: false });
  }

  expect(await createAccountClient(async () => json({ code: 'unauthenticated', message: 'no' }, 401)).probeMe())
    .toEqual({ available: true, signedIn: false });
  expect(await createAccountClient(async () => json({ kind: 'adult', age: 'declared', futureField: 1 }, 200)).probeMe())
    .toEqual({ available: true, signedIn: true, me: { kind: 'adult', age: 'declared' } });
});

it('sends PUT /rating with sanitized version and DELETE /rating with no body', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const sampleOpinion = {
    reference: 'ref-1',
    target: { app: 'games', kind: 'game', id: 'serpent' },
    stars: 4,
    text: 'Bien',
    textState: 'received',
    version: 'cb3a4ca',
    updatedAt: '2026-12-31T18:05:00.000Z',
  };
  const client = createAccountClient(async (url, init) => {
    calls.push({ url, init });
    if (init?.method === 'PUT') return json(sampleOpinion);
    return json({ withdrawn: true, backupsUntil: null });
  });

  const put = await client.putRating({ id: 'serpent', stars: 4, text: 'Bien', version: 'cb3a4ca 1735171200' });
  expect(put).toEqual({ ok: true, value: sampleOpinion });
  expect(calls[0].url).toBe('/api/games/v1/feedbacks/rating');
  expect(JSON.parse(String(calls[0].init?.body))).toEqual({
    app: 'games',
    kind: 'game',
    id: 'serpent',
    stars: 4,
    text: 'Bien',
    version: 'cb3a4ca',
  });

  const del = await client.deleteRating('serpent');
  expect(del).toEqual({ ok: true, value: { withdrawn: true, backupsUntil: null } });
  expect(calls[1].url).toBe('/api/games/v1/feedbacks/rating?app=games&kind=game&id=serpent');
  expect(calls[1].init?.body).toBeUndefined();
  expect((calls[1].init?.headers as Record<string, string>)['Content-Type']).toBeUndefined();
});

it('handles session/end 204, 401 and errors', async () => {
  expect(await createAccountClient(async () => new Response(null, { status: 204 })).endSession())
    .toEqual({ ok: true, status: 204 });
  expect(await createAccountClient(async () => json({ code: 'unauthenticated', message: 'no' }, 401)).endSession())
    .toEqual({ ok: true, status: 401 });
  expect(await createAccountClient(async () => json({ code: 'internal', message: 'err' }, 500)).endSession())
    .toMatchObject({ ok: false, code: 'internal', status: 500 });
});

it('parses export, erase, mine/all, aggregates and texts cursor', async () => {
  const client = createAccountClient(async (url) => {
    if (url.endsWith('/me/export')) {
      return json({ exportedAt: '2026-12-31T18:05:00.000Z', age: 'declared', opinions: [] });
    }
    if (url.endsWith('/me/erase')) {
      return json({ erased: true, backupsUntil: '2027-01-15' });
    }
    if (url.includes('/mine/all')) {
      return json({ items: [] });
    }
    if (url.includes('/aggregates')) {
      return json({ items: [{ target: { app: 'games', kind: 'game', id: 'serpent' }, count: 7, average: 4.29 }] });
    }
    return json({ items: [{ stars: 5, text: '<b>ok</b>', updatedAt: '2026-12-31T18:10:00.000Z' }], nextCursor: 'c2' });
  });

  expect(await client.exportData()).toEqual({
    ok: true,
    value: { exportedAt: '2026-12-31T18:05:00.000Z', age: 'declared', opinions: [] },
  });
  expect(await client.eraseData()).toEqual({
    ok: true,
    value: { erased: true, backupsUntil: '2027-01-15' },
  });
  expect(await client.getMineAll()).toEqual({ ok: true, value: [] });
  expect(await client.getAggregates()).toEqual({
    ok: true,
    value: [{ target: { app: 'games', kind: 'game', id: 'serpent' }, count: 7, average: 4.29 }],
  });
  expect(await client.getTexts('serpent', 'c1', 10)).toEqual({
    ok: true,
    value: { items: [{ stars: 5, text: '<b>ok</b>', updatedAt: '2026-12-31T18:10:00.000Z' }], nextCursor: 'c2' },
  });
});

it('maps API error codes and network failures', async () => {
  const errCodes = [
    ['invalid_target', 400],
    ['invalid_rating', 400],
    ['invalid_text', 413],
    ['invalid_version', 400],
    ['invalid_cursor', 400],
    ['unauthenticated', 401],
    ['adult_required', 403],
    ['denied', 403],
    ['text_not_allowed', 403],
    ['forbidden', 403],
    ['origin_mismatch', 403],
    ['not_found', 404],
    ['invalid_content_type', 415],
    ['rate_limited', 429],
    ['internal', 500],
  ] as const;

  for (const [code, status] of errCodes) {
    const client = createAccountClient(async () => json({ code, message: code }, status));
    expect(await client.putRating({ id: 'serpent', stars: 4 })).toMatchObject({ ok: false, status, code });
  }

  expect(await createAccountClient(async () => { throw new Error('down'); }).putRating({ id: 'serpent', stars: 4 }))
    .toMatchObject({ ok: false, status: 0, code: 'network' });
});
