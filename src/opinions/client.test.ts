import { afterEach, describe, expect, it, vi } from 'vitest';
import { createOpinionsClient, REQUEST_TIMEOUT_MS } from './client';
import {
  createFakeOpinionsService,
  EXAMPLE_ID,
  EXAMPLE_REFERENCE,
  EXAMPLE_TEXT_UPDATED_AT,
  EXAMPLE_UPDATED_AT,
  EXAMPLE_VERSION,
} from './fake';

afterEach(() => {
  vi.useRealTimers();
});

describe('opinions client', () => {
  it('uses same-origin credentials, no-store cache, and no body on DELETE', async () => {
    const fake = createFakeOpinionsService({ me: { kind: 'adult', age: 'declared' } });
    const client = createOpinionsClient({ fetchImpl: () => fake.fetch });

    const me = await client.getMe();
    expect(me).toEqual({ ok: true, value: { kind: 'adult', age: 'declared' } });

    const saved = await client.putRating({ id: EXAMPLE_ID, stars: 4, text: 'Bien', version: EXAMPLE_VERSION });
    expect(saved).toEqual({
      ok: true,
      value: {
        reference: EXAMPLE_REFERENCE,
        target: { app: 'games', kind: 'game', id: EXAMPLE_ID },
        stars: 4,
        text: 'Bien',
        textState: 'received',
        version: EXAMPLE_VERSION,
        updatedAt: EXAMPLE_UPDATED_AT,
      },
    });

    const withdrawn = await client.deleteRating(EXAMPLE_ID);
    expect(withdrawn).toEqual({ ok: true, value: { withdrawn: true, backupsUntil: null } });

    for (const call of fake.calls) {
      expect(call.credentials).toBe('same-origin');
      expect(call.cache).toBe('no-store');
      expect(call.url.startsWith('/api/games/v1/')).toBe(true);
    }
    const del = fake.calls.find((call) => call.method === 'DELETE')!;
    expect(del.body).toBeNull();
    expect(del.contentType).toBeNull();
  });

  it('parses all contract endpoints and ignores unknown fields', async () => {
    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input);
      const headers = { 'content-type': 'application/json' };
      if (url.endsWith('/me')) return new Response(JSON.stringify({ kind: 'adult', age: 'verified', extra: 1 }), { status: 200, headers });
      if (url.includes('/aggregates')) return new Response(JSON.stringify({ items: [{ target: { app: 'games', kind: 'game', id: EXAMPLE_ID, x: 2 }, count: 7, average: 4.29, extra: true }], future: 'ok' }), { status: 200, headers });
      if (url.includes('/texts')) return new Response(JSON.stringify({ items: [{ stars: 4, text: 'Bien', updatedAt: EXAMPLE_TEXT_UPDATED_AT, extra: 'ignored' }], nextCursor: null, extra: 1 }), { status: 200, headers });
      if (url.includes('/me/export')) return new Response(JSON.stringify({ exportedAt: EXAMPLE_UPDATED_AT, age: 'declared', opinions: [], extra: 42 }), { status: 200, headers });
      if (url.includes('/me/erase')) return new Response(JSON.stringify({ erased: true, backupsUntil: '2027-01-15', extra: 1 }), { status: 200, headers });
      return new Response(null, { status: 204 });
    };
    const client = createOpinionsClient({ fetchImpl: () => fetchImpl });

    expect(await client.getMe()).toEqual({ ok: true, value: { kind: 'adult', age: 'verified' } });
    expect(await client.getAggregates()).toEqual({
      ok: true,
      value: { items: [{ target: { app: 'games', kind: 'game', id: EXAMPLE_ID }, count: 7, average: 4.29 }] },
    });
    expect(await client.getTexts({ id: EXAMPLE_ID })).toEqual({
      ok: true,
      value: { items: [{ stars: 4, text: 'Bien', updatedAt: EXAMPLE_TEXT_UPDATED_AT }], nextCursor: null },
    });
    expect(await client.exportMyData()).toEqual({
      ok: true,
      value: { exportedAt: EXAMPLE_UPDATED_AT, age: 'declared', opinions: [] },
    });
    expect(await client.eraseMyData()).toEqual({
      ok: true,
      value: { erased: true, backupsUntil: '2027-01-15' },
    });
    expect(await client.endSession()).toEqual({ ok: true, value: null });
  });

  it('rejects HTML, malformed JSON, wrong status, bad content-type and missing fields as no_answer', async () => {
    const responses: Response[] = [
      new Response('<html>ok</html>', { status: 200, headers: { 'content-type': 'text/html' } }),
      new Response('{bad', { status: 200, headers: { 'content-type': 'application/json' } }),
      new Response(JSON.stringify({ kind: 'adult', age: 'declared' }), { status: 200, headers: { 'content-type': 'text/plain' } }),
      new Response(JSON.stringify({ kind: 'adult', age: 'none' }), { status: 200, headers: { 'content-type': 'application/json' } }),
      new Response(JSON.stringify({ code: 'unknown_code', message: 'nope' }), { status: 403, headers: { 'content-type': 'application/json' } }),
      new Response('<!doctype html>', { status: 401, headers: { 'content-type': 'text/html' } }),
      new Response(JSON.stringify({ code: 'unauthenticated', message: 'no' }), { status: 401, headers: { 'content-type': 'application/json' } }),
      new Response(JSON.stringify({}), { status: 200, headers: { 'content-type': 'application/json' } }),
    ];
    let index = 0;
    const fetchImpl: typeof fetch = async () => responses[index++];
    const client = createOpinionsClient({ fetchImpl: () => fetchImpl });

    for (let i = 0; i < 6; i++) {
      expect(await client.getMe()).toEqual({ ok: false, error: 'no_answer' });
    }
    // 401 is never accepted on public calls.
    expect(await client.getAggregates()).toEqual({ ok: false, error: 'no_answer' });
    expect(await client.getMe()).toEqual({ ok: false, error: 'no_answer' });
  });

  it('maps every contract error code strictly', async () => {
    const fake = createFakeOpinionsService({ me: { kind: 'adult', age: 'declared' } });
    const client = createOpinionsClient({ fetchImpl: () => fake.fetch });
    const cases: [Parameters<typeof fake.faultNext>[0], string][] = [
      ['401', 'unauthenticated'],
      ['403:adult_required', 'adult_required'],
      ['403:denied', 'denied'],
      ['403:text_not_allowed', 'text_not_allowed'],
      ['403:forbidden', 'forbidden'],
      ['403:origin_mismatch', 'origin_mismatch'],
      ['400:invalid_target', 'invalid_target'],
      ['400:invalid_rating', 'invalid_rating'],
      ['400:invalid_text', 'invalid_text'],
      ['400:invalid_version', 'invalid_version'],
      ['400:invalid_cursor', 'invalid_cursor'],
      ['413', 'invalid_text'],
      ['415', 'invalid_content_type'],
      ['429', 'rate_limited'],
      ['500', 'internal'],
      ['html', 'no_answer'],
      ['malformed', 'no_answer'],
      ['network', 'no_answer'],
    ];
    for (const [fault, expected] of cases) {
      fake.faultNext(fault);
      expect(await client.getMe()).toEqual({ ok: false, error: expected });
    }
  });

  it('times out silent responses after 10 seconds as no_answer', async () => {
    vi.useFakeTimers();
    const fake = createFakeOpinionsService();
    fake.setFault('silent');
    const client = createOpinionsClient({ fetchImpl: () => fake.fetch });

    const pending = client.getMe();
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    expect(await pending).toEqual({ ok: false, error: 'no_answer' });
  });

  it('returns 403 denied on write for an unknown game and empty items on texts read', async () => {
    const fake = createFakeOpinionsService({ me: { kind: 'adult', age: 'declared' }, knownGames: [EXAMPLE_ID] });
    const client = createOpinionsClient({ fetchImpl: () => fake.fetch });

    expect(await client.putRating({ id: 'unknown', stars: 3 })).toEqual({ ok: false, error: 'denied' });
    expect(await client.deleteRating('unknown')).toEqual({ ok: false, error: 'denied' });
    expect(await client.getTexts({ id: 'unknown' })).toEqual({ ok: true, value: { items: [], nextCursor: null } });
  });

  it('returns 404 not_found when deleting an absent opinion and 204 on session/end', async () => {
    const fake = createFakeOpinionsService({ me: { kind: 'adult', age: 'declared' } });
    const client = createOpinionsClient({ fetchImpl: () => fake.fetch });

    expect(await client.deleteRating(EXAMPLE_ID)).toEqual({ ok: false, error: 'not_found' });
    expect(await client.endSession()).toEqual({ ok: true, value: null });
    expect(await client.endSession()).toEqual({ ok: false, error: 'unauthenticated' });
  });

  it('accepts null text/textState when an opinion has no comment', async () => {
    const fake = createFakeOpinionsService({ me: { kind: 'adult', age: 'declared' } });
    const client = createOpinionsClient({ fetchImpl: () => fake.fetch });

    const res = await client.putRating({ id: EXAMPLE_ID, stars: 5, text: null });
    expect(res).toEqual({
      ok: true,
      value: {
        reference: EXAMPLE_REFERENCE,
        target: { app: 'games', kind: 'game', id: EXAMPLE_ID },
        stars: 5,
        text: null,
        textState: null,
        version: null,
        updatedAt: EXAMPLE_UPDATED_AT,
      },
    });
  });

  it('validates client-side fields before sending', async () => {
    const fake = createFakeOpinionsService({ me: { kind: 'adult', age: 'declared' } });
    const client = createOpinionsClient({ fetchImpl: () => fake.fetch });

    expect(await client.putRating({ id: 'bad id!', stars: 3 })).toEqual({ ok: false, error: 'invalid_target' });
    expect(await client.putRating({ id: EXAMPLE_ID, stars: 6 as 5 })).toEqual({ ok: false, error: 'invalid_rating' });
    expect(await client.putRating({ id: EXAMPLE_ID, stars: 3, version: 'bad version' })).toEqual({ ok: false, error: 'invalid_version' });
    expect(await client.putRating({ id: EXAMPLE_ID, stars: 3, text: 'x'.repeat(501) })).toEqual({ ok: false, error: 'invalid_text' });
    expect(fake.calls).toHaveLength(0);
  });
});
