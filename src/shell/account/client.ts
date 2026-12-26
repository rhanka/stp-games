// Client for CONTRACT.md (step 1). Same-origin cookies, no caching, strict JSON checks.
import { STARS, type Stars } from '../ratings/store';
import { sanitizeVersion } from './storage';
import type { ErrorCode } from './texts';

export type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

export type AgeState = 'none' | 'declared' | 'verified';

export interface MeInfo {
  readonly kind: string | null;
  readonly age: AgeState;
}

export type MeProbeResult =
  | { readonly available: false }
  | { readonly available: true; readonly signedIn: false }
  | { readonly available: true; readonly signedIn: true; readonly me: MeInfo };

export interface Opinion {
  readonly reference: string;
  readonly target: { readonly app: string; readonly kind: string; readonly id: string };
  readonly stars: Stars;
  readonly text: string | null;
  readonly textState: string | null;
  readonly version: string | null;
  readonly updatedAt: string;
}

export interface AggregateItem {
  readonly target: { readonly app: string; readonly kind: string; readonly id: string };
  readonly count: number;
  readonly average: number;
}

export interface PublicTextItem {
  readonly stars: Stars;
  readonly text: string;
  readonly updatedAt: string;
}

export interface TextsPage {
  readonly items: readonly PublicTextItem[];
  readonly nextCursor: string | null;
}

export interface ExportData {
  readonly exportedAt: string;
  readonly age: AgeState;
  readonly opinions: readonly Opinion[];
}

export interface WithdrawResult {
  readonly withdrawn: true;
  readonly backupsUntil: string | null;
}

export interface EraseResult {
  readonly erased: true;
  readonly backupsUntil: string | null;
}

export interface ApiFailure {
  readonly ok: false;
  readonly status: number;
  readonly code: ErrorCode;
  readonly message: string;
}

export type ApiResult<T> = { readonly ok: true; readonly value: T } | ApiFailure;

export type SessionEndResult =
  | { readonly ok: true; readonly status: 204 | 401 }
  | ApiFailure;

export interface PutRatingInput {
  readonly id: string;
  readonly stars: Stars;
  readonly text?: string | null;
  readonly version?: string;
}

export interface AccountClient {
  probeMe(): Promise<MeProbeResult>;
  declareAdult(): Promise<ApiResult<MeInfo>>;
  endSession(): Promise<SessionEndResult>;
  exportData(): Promise<ApiResult<ExportData>>;
  eraseData(): Promise<ApiResult<EraseResult>>;
  putRating(input: PutRatingInput): Promise<ApiResult<Opinion>>;
  deleteRating(id: string): Promise<ApiResult<WithdrawResult>>;
  getMineAll(): Promise<ApiResult<readonly Opinion[]>>;
  getAggregates(): Promise<ApiResult<readonly AggregateItem[]>>;
  getTexts(id: string, cursor?: string | null, limit?: number): Promise<ApiResult<TextsPage>>;
}

const KNOWN_CODES = new Set<string>([
  'invalid_target',
  'invalid_rating',
  'invalid_text',
  'invalid_version',
  'invalid_cursor',
  'unauthenticated',
  'adult_required',
  'denied',
  'text_not_allowed',
  'forbidden',
  'origin_mismatch',
  'not_found',
  'invalid_content_type',
  'rate_limited',
  'internal',
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function isJsonContentType(header: string | null): boolean {
  if (!header) return false;
  const mime = header.split(';', 1)[0].trim().toLowerCase();
  return mime === 'application/json' || mime.endsWith('+json');
}

async function readJson(response: Response): Promise<{ ok: true; data: unknown } | { ok: false }> {
  if (!isJsonContentType(response.headers.get('content-type'))) return { ok: false };
  try {
    return { ok: true, data: await response.json() };
  } catch {
    return { ok: false };
  }
}

function parseAge(value: unknown): AgeState | null {
  return value === 'none' || value === 'declared' || value === 'verified' ? value : null;
}

function parseStars(value: unknown): Stars | null {
  return STARS.find((known) => known === value) ?? null;
}

function parseMe(data: unknown): MeInfo | null {
  if (!isRecord(data)) return null;
  const age = parseAge(data.age);
  if (!age) return null;
  if (data.kind !== null && typeof data.kind !== 'string') return null;
  return { kind: data.kind, age };
}

function parseOpinion(data: unknown): Opinion | null {
  if (!isRecord(data)) return null;
  if (typeof data.reference !== 'string' || !isRecord(data.target)) return null;
  const { app, kind, id } = data.target;
  if (typeof app !== 'string' || typeof kind !== 'string' || typeof id !== 'string') return null;
  const stars = parseStars(data.stars);
  if (!stars || typeof data.updatedAt !== 'string') return null;
  const text = data.text === null ? null : typeof data.text === 'string' ? data.text : undefined;
  const textState = data.textState === null
    ? null
    : typeof data.textState === 'string'
      ? data.textState
      : undefined;
  if (text === undefined || textState === undefined) return null;
  const version = typeof data.version === 'string' ? data.version : null;
  return {
    reference: data.reference,
    target: { app, kind, id },
    stars,
    text,
    textState,
    version,
    updatedAt: data.updatedAt,
  };
}

function parseFailure(status: number, data: unknown): ApiFailure {
  const rawCode = isRecord(data) && typeof data.code === 'string' ? data.code : '';
  const message = isRecord(data) && typeof data.message === 'string' ? data.message : '';
  let code: ErrorCode;
  if (KNOWN_CODES.has(rawCode)) {
    code = rawCode as ErrorCode;
  } else if (status === 401) {
    code = 'unauthenticated';
  } else if (status === 404) {
    code = 'not_found';
  } else if (status === 413) {
    code = 'invalid_text';
  } else if (status === 415) {
    code = 'invalid_content_type';
  } else if (status === 429) {
    code = 'rate_limited';
  } else if (status >= 500) {
    code = 'internal';
  } else {
    code = 'invalid_response';
  }
  return { ok: false, status, code, message };
}

const networkFailure = (): ApiFailure => ({ ok: false, status: 0, code: 'network', message: '' });
const badResponse = (status: number): ApiFailure => ({ ok: false, status, code: 'invalid_response', message: '' });

export function createAccountClient(fetchFn?: FetchFn): AccountClient {
  const send: FetchFn = (url, init) => {
    if (fetchFn) return fetchFn(url, init);
    if (typeof globalThis.fetch !== 'function') return Promise.reject(new TypeError('No fetch'));
    return globalThis.fetch.call(globalThis, url, init);
  };
  const requestJson = async <T>(
    url: string,
    init: RequestInit,
    parse: (data: unknown) => T | null,
    expectedStatus?: number,
  ): Promise<ApiResult<T>> => {
    let response: Response;
    try {
      response = await send(url, {
        ...init,
        credentials: 'same-origin',
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...init.headers,
        },
      });
    } catch {
      return networkFailure();
    }
    const json = await readJson(response);
    if (!response.ok) return parseFailure(response.status, json.ok ? json.data : null);
    if (expectedStatus !== undefined && response.status !== expectedStatus) return badResponse(response.status);
    if (!json.ok) return badResponse(response.status);
    const parsed = parse(json.data);
    return parsed === null ? badResponse(response.status) : { ok: true, value: parsed };
  };

  return {
    async probeMe() {
      let response: Response;
      try {
        response = await send('/api/games/v1/me', {
          method: 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { Accept: 'application/json' },
        });
      } catch {
        return { available: false };
      }
      if (response.status !== 200 && response.status !== 401) return { available: false };
      const json = await readJson(response);
      if (!json.ok) return { available: false };
      if (response.status === 401) return { available: true, signedIn: false };
      const me = parseMe(json.data);
      return me ? { available: true, signedIn: true, me } : { available: false };
    },

    declareAdult: () =>
      requestJson('/api/games/v1/me/age', { method: 'POST', body: JSON.stringify({ adult: true }) }, parseMe),

    async endSession() {
      let response: Response;
      try {
        response = await send('/api/games/v1/session/end', {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: '{}',
        });
      } catch {
        return networkFailure();
      }
      if (response.status === 204 || response.status === 401) {
        return { ok: true, status: response.status };
      }
      const json = await readJson(response);
      return parseFailure(response.status, json.ok ? json.data : null);
    },

    exportData: () =>
      requestJson('/api/games/v1/me/export', { method: 'GET' }, (data) => {
        if (!isRecord(data) || typeof data.exportedAt !== 'string' || !Array.isArray(data.opinions)) return null;
        const age = parseAge(data.age);
        if (!age) return null;
        const opinions = data.opinions.map(parseOpinion).filter((item): item is Opinion => item !== null);
        return { exportedAt: data.exportedAt, age, opinions };
      }),

    eraseData: () =>
      requestJson('/api/games/v1/me/erase', { method: 'POST', body: '{}' }, (data) => {
        if (!isRecord(data) || data.erased !== true) return null;
        if (data.backupsUntil !== null && typeof data.backupsUntil !== 'string') return null;
        return { erased: true, backupsUntil: data.backupsUntil };
      }, 200),

    putRating(input) {
      const payload: Record<string, unknown> = {
        app: 'games',
        kind: 'game',
        id: input.id,
        stars: input.stars,
      };
      if (input.text !== undefined) payload.text = input.text;
      const version = sanitizeVersion(input.version);
      if (version) payload.version = version;
      return requestJson(
        '/api/games/v1/feedbacks/rating',
        { method: 'PUT', body: JSON.stringify(payload) },
        parseOpinion,
        200,
      );
    },

    deleteRating(id) {
      const query = new URLSearchParams({ app: 'games', kind: 'game', id }).toString();
      // DELETE has no body and no Content-Type header (CONTRACT.md).
      return requestJson(
        `/api/games/v1/feedbacks/rating?${query}`,
        { method: 'DELETE' },
        (data) => {
          if (!isRecord(data) || data.withdrawn !== true) return null;
          if (data.backupsUntil !== null && typeof data.backupsUntil !== 'string') return null;
          return { withdrawn: true, backupsUntil: data.backupsUntil };
        },
        200,
      );
    },

    getMineAll: () =>
      requestJson('/api/games/v1/feedbacks/mine/all?app=games', { method: 'GET' }, (data) => {
        if (!isRecord(data) || !Array.isArray(data.items)) return null;
        return data.items.map(parseOpinion).filter((item): item is Opinion => item !== null);
      }),

    getAggregates: () =>
      requestJson('/api/games/v1/feedbacks/aggregates?app=games', { method: 'GET' }, (data) => {
        if (!isRecord(data) || !Array.isArray(data.items)) return null;
        return data.items.flatMap((raw) => {
          if (!isRecord(raw) || !isRecord(raw.target)) return [];
          const { app, kind, id } = raw.target;
          if (typeof app !== 'string' || typeof kind !== 'string' || typeof id !== 'string') return [];
          if (typeof raw.count !== 'number' || typeof raw.average !== 'number') return [];
          return [{ target: { app, kind, id }, count: raw.count, average: raw.average }];
        });
      }),

    getTexts(id, cursor = null, limit = 20) {
      const params = new URLSearchParams({ app: 'games', kind: 'game', id, limit: String(limit) });
      if (cursor) params.set('cursor', cursor);
      return requestJson(`/api/games/v1/feedbacks/texts?${params.toString()}`, { method: 'GET' }, (data) => {
        if (!isRecord(data) || !Array.isArray(data.items)) return null;
        if (data.nextCursor !== null && typeof data.nextCursor !== 'string') return null;
        const items = data.items.flatMap((raw) => {
          if (!isRecord(raw)) return [];
          const stars = parseStars(raw.stars);
          if (!stars || typeof raw.text !== 'string' || typeof raw.updatedAt !== 'string') return [];
          return [{ stars, text: raw.text, updatedAt: raw.updatedAt }];
        });
        return { items, nextCursor: data.nextCursor };
      });
    },
  };
}
