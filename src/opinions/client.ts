import type { Stars } from '../shell/ratings/store';

export const REQUEST_TIMEOUT_MS = 10_000;
export const MAX_BODY_CHARS = 8_192;
export const MAX_ID_CHARS = 128;
export const MAX_VERSION_CHARS = 32;
export const MAX_TEXT_CHARS = 500;
export const DEFAULT_TEXTS_LIMIT = 20;

const APP = 'games' as const;
const KIND = 'game' as const;
const API_BASE = '/api/games/v1';
const ID_RE = /^[A-Za-z0-9._-]{1,128}$/;
const VERSION_RE = /^[A-Za-z0-9._-]{1,32}$/;
const ISO_TS_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;
const ISO_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export const ERROR_CODES = [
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
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];
export type OpinionError = ErrorCode | 'no_answer';

export type Result<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: OpinionError };

export type AgeState = 'none' | 'declared' | 'verified';
export type TextState = 'received' | 'approved' | 'refused';

export interface MeResponse {
  readonly kind: string | null;
  readonly age: AgeState;
}

export interface OpinionTarget {
  readonly app: 'games';
  readonly kind: 'game';
  readonly id: string;
}

export interface Opinion {
  readonly reference: string;
  readonly target: OpinionTarget;
  readonly stars: Stars;
  readonly text: string | null;
  readonly textState: TextState | null;
  readonly version: string | null;
  readonly updatedAt: string;
}

export interface WithdrawResponse {
  readonly withdrawn: true;
  readonly backupsUntil: string | null;
}

export interface MineAllResponse {
  readonly items: readonly Opinion[];
}

export interface Aggregate {
  readonly target: OpinionTarget;
  readonly count: number;
  readonly average: number;
}

export interface AggregatesResponse {
  readonly items: readonly Aggregate[];
}

export interface PublicText {
  readonly stars: Stars;
  readonly text: string;
  readonly updatedAt: string;
}

export interface TextsResponse {
  readonly items: readonly PublicText[];
  readonly nextCursor: string | null;
}

export interface ExportResponse {
  readonly exportedAt: string;
  readonly age: AgeState;
  readonly opinions: readonly Opinion[];
}

export interface EraseResponse {
  readonly erased: true;
  readonly backupsUntil: string | null;
}

export interface PutRatingInput {
  readonly id: string;
  readonly stars: Stars;
  /** Absent (`undefined`): unchanged; `null`: removed; string: trimmed 1..500 units. */
  readonly text?: string | null | undefined;
  readonly version?: string | undefined;
}

export interface GetTextsInput {
  readonly id: string;
  readonly limit?: number | undefined;
  readonly cursor?: string | null | undefined;
}

export interface OpinionsClient {
  getMe(): Promise<Result<MeResponse>>;
  declareAdult(): Promise<Result<MeResponse>>;
  endSession(): Promise<Result<null>>;
  putRating(input: PutRatingInput): Promise<Result<Opinion>>;
  deleteRating(id: string): Promise<Result<WithdrawResponse>>;
  getMineAll(): Promise<Result<MineAllResponse>>;
  getAggregates(): Promise<Result<AggregatesResponse>>;
  getTexts(input: GetTextsInput): Promise<Result<TextsResponse>>;
  exportMyData(): Promise<Result<ExportResponse>>;
  eraseMyData(): Promise<Result<EraseResponse>>;
}

const STATUS_ERROR_MAP: Readonly<Record<number, readonly ErrorCode[]>> = {
  400: ['invalid_target', 'invalid_rating', 'invalid_text', 'invalid_version', 'invalid_cursor'],
  401: ['unauthenticated'],
  403: ['adult_required', 'denied', 'text_not_allowed', 'forbidden', 'origin_mismatch'],
  404: ['not_found'],
  413: ['invalid_text'],
  415: ['invalid_content_type'],
  429: ['rate_limited'],
  500: ['internal'],
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const isValidId = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= MAX_ID_CHARS && ID_RE.test(value);

export const isValidVersion = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= MAX_VERSION_CHARS && VERSION_RE.test(value);

const isStars = (value: unknown): value is Stars =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5;

const isAgeState = (value: unknown): value is AgeState =>
  value === 'none' || value === 'declared' || value === 'verified';

const isTextState = (value: unknown): value is TextState =>
  value === 'received' || value === 'approved' || value === 'refused';

const isIsoTimestamp = (value: unknown): value is string =>
  typeof value === 'string' && ISO_TS_RE.test(value) && !Number.isNaN(Date.parse(value));

const isBackupsUntil = (value: unknown): value is string | null =>
  value === null || (typeof value === 'string' && ISO_DAY_RE.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00.000Z`)));

const isJsonContentType = (response: Response): boolean => {
  const raw = response.headers.get('content-type');
  if (!raw) return false;
  return raw.split(';', 1)[0].trim().toLowerCase() === 'application/json';
};

function parseTarget(value: unknown): OpinionTarget | null {
  if (!isObject(value)) return null;
  if (value.app !== APP || value.kind !== KIND || !isValidId(value.id)) return null;
  return { app: APP, kind: KIND, id: value.id };
}

function parseMe(value: unknown): MeResponse | null {
  if (!isObject(value)) return null;
  const { kind, age } = value;
  if (kind !== null && typeof kind !== 'string') return null;
  if (!isAgeState(age)) return null;
  if (kind === null && age !== 'none') return null;
  if (kind === 'adult' && age === 'none') return null;
  return { kind, age };
}

function parseOpinion(value: unknown): Opinion | null {
  if (!isObject(value)) return null;
  if (typeof value.reference !== 'string' || value.reference.length === 0) return null;
  const target = parseTarget(value.target);
  if (!target) return null;
  if (!isStars(value.stars)) return null;
  if (!isIsoTimestamp(value.updatedAt)) return null;
  const { text, textState, version } = value;
  if (version !== null && !isValidVersion(version)) return null;
  if (text === null && textState === null) {
    return {
      reference: value.reference,
      target,
      stars: value.stars,
      text: null,
      textState: null,
      version,
      updatedAt: value.updatedAt,
    };
  }
  if (typeof text !== 'string' || text.length === 0 || !isTextState(textState)) return null;
  return {
    reference: value.reference,
    target,
    stars: value.stars,
    text,
    textState,
    version,
    updatedAt: value.updatedAt,
  };
}

function parseMineAll(value: unknown): MineAllResponse | null {
  if (!isObject(value) || !Array.isArray(value.items)) return null;
  const items: Opinion[] = [];
  for (const item of value.items) {
    const parsed = parseOpinion(item);
    if (!parsed) return null;
    items.push(parsed);
  }
  return { items };
}

function parseAggregates(value: unknown): AggregatesResponse | null {
  if (!isObject(value) || !Array.isArray(value.items)) return null;
  const items: Aggregate[] = [];
  for (const item of value.items) {
    if (!isObject(item)) return null;
    const target = parseTarget(item.target);
    if (!target) return null;
    if (typeof item.count !== 'number' || !Number.isInteger(item.count) || item.count < 1) return null;
    if (typeof item.average !== 'number' || !Number.isFinite(item.average) || item.average < 1 || item.average > 5) return null;
    items.push({ target, count: item.count, average: item.average });
  }
  return { items };
}

function parseTexts(value: unknown): TextsResponse | null {
  if (!isObject(value) || !Array.isArray(value.items)) return null;
  if (value.nextCursor !== null && (typeof value.nextCursor !== 'string' || value.nextCursor.length === 0)) return null;
  const items: PublicText[] = [];
  for (const item of value.items) {
    if (!isObject(item)) return null;
    if (!isStars(item.stars)) return null;
    if (typeof item.text !== 'string' || item.text.length === 0) return null;
    if (!isIsoTimestamp(item.updatedAt)) return null;
    items.push({ stars: item.stars, text: item.text, updatedAt: item.updatedAt });
  }
  return { items, nextCursor: value.nextCursor };
}

function parseWithdraw(value: unknown): WithdrawResponse | null {
  if (!isObject(value) || value.withdrawn !== true || !isBackupsUntil(value.backupsUntil)) return null;
  return { withdrawn: true, backupsUntil: value.backupsUntil };
}

function parseExport(value: unknown): ExportResponse | null {
  if (!isObject(value) || !isIsoTimestamp(value.exportedAt) || !isAgeState(value.age) || !Array.isArray(value.opinions)) return null;
  const opinions: Opinion[] = [];
  for (const item of value.opinions) {
    const parsed = parseOpinion(item);
    if (!parsed) return null;
    opinions.push(parsed);
  }
  return { exportedAt: value.exportedAt, age: value.age, opinions };
}

function parseErase(value: unknown): EraseResponse | null {
  if (!isObject(value) || value.erased !== true || !isBackupsUntil(value.backupsUntil)) return null;
  return { erased: true, backupsUntil: value.backupsUntil };
}

function parseErrorCode(status: number, body: unknown, allowAuth: boolean): OpinionError {
  if (status === 401 && !allowAuth) return 'no_answer';
  const allowed = STATUS_ERROR_MAP[status];
  if (!allowed || !isObject(body) || typeof body.code !== 'string') return 'no_answer';
  const match = allowed.find((code) => code === body.code);
  return match ?? 'no_answer';
}

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = <T>(error: OpinionError): Result<T> => ({ ok: false, error });

async function readJson(response: Response): Promise<{ valid: true; data: unknown } | { valid: false }> {
  if (!isJsonContentType(response)) return { valid: false };
  try {
    const raw = await response.text();
    if (raw.length === 0) return { valid: false };
    return { valid: true, data: JSON.parse(raw) as unknown };
  } catch {
    return { valid: false };
  }
}

export interface ClientOptions {
  readonly fetchImpl?: (() => typeof fetch) | undefined;
  readonly timeoutMs?: number | undefined;
}

export function createOpinionsClient(options: ClientOptions = {}): OpinionsClient {
  const getFetch = options.fetchImpl ?? (() => globalThis.fetch);
  const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;

  async function request<T>(
    path: string,
    init: {
      method: 'GET' | 'POST' | 'PUT' | 'DELETE';
      body?: Record<string, unknown>;
      expectedStatus: 200 | 204;
      allowAuth?: boolean;
      allowedErrors?: readonly ErrorCode[];
      parse?: (value: unknown) => T | null;
    },
  ): Promise<Result<T>> {
    let payload: string | undefined;
    const headers: Record<string, string> = {};
    if (init.body !== undefined) {
      payload = JSON.stringify(init.body);
      if (payload.length > MAX_BODY_CHARS) return fail('invalid_text');
      headers['content-type'] = 'application/json';
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response: Response;
    try {
      const fetchInit: RequestInit = {
        method: init.method,
        credentials: 'same-origin',
        cache: 'no-store',
        signal: controller.signal,
      };
      if (payload !== undefined) {
        fetchInit.headers = headers;
        fetchInit.body = payload;
      }
      response = await getFetch()(`${API_BASE}${path}`, fetchInit);
    } catch {
      clearTimeout(timer);
      return fail('no_answer');
    }

    try {
      if (response.status === init.expectedStatus) {
        if (init.expectedStatus === 204) return ok(null as T);
        const parsedJson = await readJson(response);
        if (!parsedJson.valid || !init.parse) return fail('no_answer');
        const value = init.parse(parsedJson.data);
        return value === null ? fail('no_answer') : ok(value);
      }

      const parsedJson = await readJson(response);
      if (!parsedJson.valid) return fail('no_answer');
      const allowAuth = init.allowAuth ?? true;
      const code = parseErrorCode(response.status, parsedJson.data, allowAuth);
      if (code === 'no_answer') return fail('no_answer');
      if (init.allowedErrors && !init.allowedErrors.includes(code)) return fail('no_answer');
      return fail(code);
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    getMe: () =>
      request('/me', {
        method: 'GET',
        expectedStatus: 200,
        parse: parseMe,
      }),

    declareAdult: () =>
      request('/me/age', {
        method: 'POST',
        body: { adult: true },
        expectedStatus: 200,
        parse: parseMe,
      }),

    endSession: () =>
      request('/session/end', {
        method: 'POST',
        body: {},
        expectedStatus: 204,
      }),

    putRating(input) {
      if (!isValidId(input.id)) return Promise.resolve(fail('invalid_target'));
      if (!isStars(input.stars)) return Promise.resolve(fail('invalid_rating'));
      if (input.version !== undefined && !isValidVersion(input.version)) return Promise.resolve(fail('invalid_version'));
      const body: Record<string, unknown> = {
        app: APP,
        kind: KIND,
        id: input.id,
        stars: input.stars,
      };
      if (input.text === null) {
        body.text = null;
      } else if (typeof input.text === 'string') {
        const trimmed = input.text.trim();
        if (trimmed.length < 1 || trimmed.length > MAX_TEXT_CHARS) return Promise.resolve(fail('invalid_text'));
        body.text = trimmed;
      }
      if (input.version !== undefined) body.version = input.version;
      return request('/feedbacks/rating', {
        method: 'PUT',
        body,
        expectedStatus: 200,
        parse: parseOpinion,
      });
    },

    deleteRating(id) {
      if (!isValidId(id)) return Promise.resolve(fail('invalid_target'));
      return request(`/feedbacks/rating?app=${APP}&kind=${KIND}&id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        expectedStatus: 200,
        parse: parseWithdraw,
      });
    },

    getMineAll: () =>
      request(`/feedbacks/mine/all?app=${APP}`, {
        method: 'GET',
        expectedStatus: 200,
        parse: parseMineAll,
      }),

    getAggregates: () =>
      request(`/feedbacks/aggregates?app=${APP}`, {
        method: 'GET',
        expectedStatus: 200,
        allowAuth: false,
        parse: parseAggregates,
      }),

    getTexts(input) {
      if (!isValidId(input.id)) return Promise.resolve(fail('invalid_target'));
      const limit = input.limit ?? DEFAULT_TEXTS_LIMIT;
      if (!Number.isInteger(limit) || limit < 1 || limit > 50) return Promise.resolve(fail('invalid_target'));
      const query = new URLSearchParams({
        app: APP,
        kind: KIND,
        id: input.id,
        limit: String(limit),
      });
      if (input.cursor !== undefined && input.cursor !== null) {
        if (input.cursor.length === 0) return Promise.resolve(fail('invalid_cursor'));
        query.set('cursor', input.cursor);
      }
      return request(`/feedbacks/texts?${query.toString()}`, {
        method: 'GET',
        expectedStatus: 200,
        allowAuth: false,
        parse: parseTexts,
      });
    },

    exportMyData: () =>
      request('/me/export', {
        method: 'GET',
        expectedStatus: 200,
        parse: parseExport,
      }),

    eraseMyData: () =>
      request('/me/erase', {
        method: 'POST',
        body: {},
        expectedStatus: 200,
        parse: parseErase,
      }),
  };
}
