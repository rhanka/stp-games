import {
  isValidId,
  isValidVersion,
  MAX_BODY_CHARS,
  MAX_TEXT_CHARS,
  type AgeState,
  type ErrorCode,
  type Opinion,
} from './client';

export const EXAMPLE_REFERENCE = '6d16492e-b210-47b2-adda-770c5a3c0825';
export const EXAMPLE_ID = 'example';
export const EXAMPLE_VERSION = '0.2.138';
export const EXAMPLE_UPDATED_AT = '2026-12-31T18:05:00.000Z';
export const EXAMPLE_TEXT_UPDATED_AT = '2026-12-31T18:10:00.000Z';

export type FakeFault =
  | 'silent'
  | 'slow'
  | 'network'
  | 'html'
  | 'malformed'
  | '401'
  | '403:adult_required'
  | '403:denied'
  | '403:text_not_allowed'
  | '403:forbidden'
  | '403:origin_mismatch'
  | '400:invalid_target'
  | '400:invalid_rating'
  | '400:invalid_text'
  | '400:invalid_version'
  | '400:invalid_cursor'
  | '413'
  | '415'
  | '429'
  | '500';

export interface RecordedCall {
  readonly method: string;
  readonly url: string;
  readonly credentials: RequestCredentials | undefined;
  readonly cache: RequestCache | undefined;
  readonly contentType: string | null;
  readonly body: string | null;
}

export interface FakeOptions {
  readonly me?: { readonly kind: string | null; readonly age: AgeState } | null;
  readonly knownGames?: readonly string[];
  readonly opinions?: readonly Opinion[];
  readonly textsOpen?: boolean;
  readonly slowMs?: number;
}

export interface FakeOpinionsService {
  readonly fetch: typeof fetch;
  readonly calls: RecordedCall[];
  setMe(me: { readonly kind: string | null; readonly age: AgeState } | null): void;
  setFault(fault: FakeFault | null): void;
  /** The next call fails; with a method, the next call of that method. */
  faultNext(fault: FakeFault, method?: string): void;
  setTextsOpen(open: boolean): void;
  setOpinions(opinions: readonly Opinion[]): void;
  getOpinions(): readonly Opinion[];
}

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const err = (status: number, code: ErrorCode): Response =>
  json(status, { code, message: code });

function faultResponse(fault: FakeFault): Response {
  switch (fault) {
    case 'html':
      return new Response('<!doctype html><html><body>Login</body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    case 'malformed':
      return new Response('{broken', {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    case '401': return err(401, 'unauthenticated');
    case '403:adult_required': return err(403, 'adult_required');
    case '403:denied': return err(403, 'denied');
    case '403:text_not_allowed': return err(403, 'text_not_allowed');
    case '403:forbidden': return err(403, 'forbidden');
    case '403:origin_mismatch': return err(403, 'origin_mismatch');
    case '400:invalid_target': return err(400, 'invalid_target');
    case '400:invalid_rating': return err(400, 'invalid_rating');
    case '400:invalid_text': return err(400, 'invalid_text');
    case '400:invalid_version': return err(400, 'invalid_version');
    case '400:invalid_cursor': return err(400, 'invalid_cursor');
    case '413': return err(413, 'invalid_text');
    case '415': return err(415, 'invalid_content_type');
    case '429': return err(429, 'rate_limited');
    case '500': return err(500, 'internal');
    case 'silent':
    case 'slow':
    case 'network':
      return err(500, 'internal');
  }
}

function waitWithSignal(ms: number | null, signal: AbortSignal | null | undefined): Promise<never> | Promise<void> {
  return new Promise((resolve, reject) => {
    const abortErr = () => new DOMException('Aborted', 'AbortError');
    if (signal?.aborted) {
      reject(abortErr());
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onAbort = () => {
      if (timer !== undefined) clearTimeout(timer);
      reject(abortErr());
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    if (ms !== null) {
      timer = setTimeout(() => {
        signal?.removeEventListener('abort', onAbort);
        resolve();
      }, ms);
    }
  });
}

const PUT_FIELDS = new Set(['app', 'kind', 'id', 'stars', 'text', 'version']);

/** Test-only imitation of CONTRACT-1 answering with the exact example shapes. */
export function createFakeOpinionsService(options: FakeOptions = {}): FakeOpinionsService {
  let me: { kind: string | null; age: AgeState } | null = options.me === undefined ? null : options.me;
  const knownGames = new Set(options.knownGames ?? [EXAMPLE_ID, 'a', 'b', 'serpent']);
  let opinions: Opinion[] = [...(options.opinions ?? [])];
  let textsOpen = options.textsOpen ?? true;
  let persistentFault: FakeFault | null = null;
  let nextFault: FakeFault | null = null;
  let nextMethod: string | undefined;
  const slowMs = options.slowMs ?? 250;
  const calls: RecordedCall[] = [];

  const fetchImpl: typeof fetch = async (input, init) => {
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const method = (init?.method ?? 'GET').toUpperCase();
    const headers = new Headers(init?.headers);
    const body = typeof init?.body === 'string' ? init.body : null;
    calls.push({
      method,
      url: rawUrl,
      credentials: init?.credentials,
      cache: init?.cache,
      contentType: headers.get('content-type'),
      body,
    });

    const due = nextMethod === undefined || nextMethod === method;
    const fault = (due ? nextFault : null) ?? persistentFault;
    if (due) nextFault = null;
    if (fault === 'silent') {
      await waitWithSignal(null, init?.signal);
      throw new TypeError('Aborted');
    }
    if (fault === 'slow') {
      await waitWithSignal(slowMs, init?.signal);
    } else if (fault === 'network') {
      throw new TypeError('Failed to fetch');
    } else if (fault !== null) {
      return faultResponse(fault);
    }

    const url = new URL(rawUrl, 'https://games.sent-tech.ca');
    const path = url.pathname;

    if (method === 'GET' && path === '/api/games/v1/me') {
      if (!me) return err(401, 'unauthenticated');
      return json(200, { kind: me.kind, age: me.age });
    }

    if (method === 'POST' && path === '/api/games/v1/me/age') {
      if (!me) return err(401, 'unauthenticated');
      if (!headers.get('content-type')?.includes('application/json')) return err(415, 'invalid_content_type');
      let parsed: unknown;
      try {
        parsed = JSON.parse(body ?? '');
      } catch {
        return err(400, 'invalid_target');
      }
      if (typeof parsed !== 'object' || parsed === null || (parsed as Record<string, unknown>).adult !== true) {
        return err(403, 'adult_required');
      }
      if (me.age !== 'verified') me = { kind: 'adult', age: 'declared' };
      return json(200, { kind: me.kind, age: me.age });
    }

    if (method === 'POST' && path === '/api/games/v1/session/end') {
      if (!me) return err(401, 'unauthenticated');
      me = null;
      return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
    }

    if (method === 'GET' && path === '/api/games/v1/me/export') {
      if (!me) return err(401, 'unauthenticated');
      return json(200, { exportedAt: EXAMPLE_UPDATED_AT, age: me.age, opinions });
    }

    if (method === 'POST' && path === '/api/games/v1/me/erase') {
      if (!me) return err(401, 'unauthenticated');
      opinions = [];
      me = null;
      return json(200, { erased: true, backupsUntil: null });
    }

    if (method === 'GET' && path === '/api/games/v1/feedbacks/aggregates') {
      if (url.searchParams.get('app') !== 'games') return err(403, 'denied');
      return json(200, {
        items: [{ target: { app: 'games', kind: 'game', id: EXAMPLE_ID }, count: 7, average: 4.29 }],
      });
    }

    if (method === 'GET' && path === '/api/games/v1/feedbacks/texts') {
      if (url.searchParams.get('app') !== 'games') return err(403, 'denied');
      const id = url.searchParams.get('id') ?? '';
      if (!isValidId(id) || url.searchParams.get('kind') !== 'game') return err(400, 'invalid_target');
      if (!textsOpen || !knownGames.has(id)) return json(200, { items: [], nextCursor: null });
      return json(200, {
        items: [{ stars: 4, text: 'Bien', updatedAt: EXAMPLE_TEXT_UPDATED_AT }],
        nextCursor: null,
      });
    }

    if (method === 'GET' && path === '/api/games/v1/feedbacks/mine/all') {
      if (!me) return err(401, 'unauthenticated');
      if (me.kind !== 'adult') return err(403, 'adult_required');
      if (url.searchParams.get('app') !== 'games') return err(403, 'denied');
      return json(200, { items: opinions });
    }

    if (method === 'PUT' && path === '/api/games/v1/feedbacks/rating') {
      if (!headers.get('content-type')?.includes('application/json')) return err(415, 'invalid_content_type');
      if (body === null || body.length > MAX_BODY_CHARS) return err(413, 'invalid_text');
      let raw: unknown;
      try {
        raw = JSON.parse(body);
      } catch {
        return err(400, 'invalid_target');
      }
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return err(400, 'invalid_target');
      const data = raw as Record<string, unknown>;
      for (const key of Object.keys(data)) {
        if (!PUT_FIELDS.has(key)) return err(400, 'invalid_target');
      }
      if (data.app !== 'games') return err(403, 'denied');
      if (data.kind !== 'game' || !isValidId(data.id)) return err(400, 'invalid_target');
      if (!me) return err(401, 'unauthenticated');
      if (me.kind !== 'adult') return err(403, 'adult_required');
      if (!knownGames.has(data.id)) return err(403, 'denied');
      const stars = data.stars;
      if (typeof stars !== 'number' || !Number.isInteger(stars) || stars < 1 || stars > 5) {
        return err(400, 'invalid_rating');
      }
      const existing = opinions.find((item) => item.target.id === data.id);
      let nextText: string | null = existing?.text ?? null;
      let nextTextState = existing?.textState ?? null;
      if ('text' in data) {
        if (data.text === null) {
          nextText = null;
          nextTextState = null;
        } else if (typeof data.text === 'string') {
          const trimmed = data.text.trim();
          if (trimmed.length < 1 || trimmed.length > MAX_TEXT_CHARS) return err(400, 'invalid_text');
          nextText = trimmed;
          nextTextState = 'received';
        } else {
          return err(400, 'invalid_text');
        }
      }
      let nextVersion: string | null = null;
      if (data.version !== undefined && data.version !== null) {
        if (!isValidVersion(data.version)) return err(400, 'invalid_version');
        nextVersion = data.version;
      }
      const opinion: Opinion = {
        reference: existing?.reference ?? EXAMPLE_REFERENCE,
        target: { app: 'games', kind: 'game', id: data.id },
        stars: stars as 1 | 2 | 3 | 4 | 5,
        text: nextText,
        textState: nextTextState,
        version: nextVersion,
        updatedAt: EXAMPLE_UPDATED_AT,
      };
      opinions = [opinion, ...opinions.filter((item) => item.target.id !== data.id)];
      return json(200, opinion);
    }

    if (method === 'DELETE' && path === '/api/games/v1/feedbacks/rating') {
      if (!me) return err(401, 'unauthenticated');
      if (me.kind !== 'adult') return err(403, 'adult_required');
      if (url.searchParams.get('app') !== 'games') return err(403, 'denied');
      const id = url.searchParams.get('id') ?? '';
      if (url.searchParams.get('kind') !== 'game' || !isValidId(id)) return err(400, 'invalid_target');
      if (!knownGames.has(id)) return err(403, 'denied');
      const index = opinions.findIndex((item) => item.target.id === id);
      if (index < 0) return err(404, 'not_found');
      opinions = opinions.filter((item) => item.target.id !== id);
      return json(200, { withdrawn: true, backupsUntil: null });
    }

    return err(404, 'not_found');
  };

  return {
    fetch: fetchImpl,
    calls,
    setMe: (next) => { me = next ? { kind: next.kind, age: next.age } : null; },
    setFault: (fault) => { persistentFault = fault; },
    faultNext: (fault, method) => { nextFault = fault; nextMethod = method; },
    setTextsOpen: (open) => { textsOpen = open; },
    setOpinions: (next) => { opinions = [...next]; },
    getOpinions: () => opinions,
  };
}
