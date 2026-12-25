/**
 * The calls of the screens of the accounts: this origin alone, with the cookie of this device. The service says yes in one way for each call. Anything else is a refusal or a failure,
 * and the page never guesses which person it is about.
 */
import { nicknameFrom, type Nickname } from '../duo/words';

/** Milliseconds that a person waits at most, whatever the number of calls behind one press. */
export const PATIENCE = 8000;

/**
 * `no`: refused, and the service never says why. `nobody`: nobody holds this device. `many`: too many tries at once. `later`: it was not kept. `closed`: closed for a check.
 * `away`: no answer in time, or not one of the service.
 */
export type Why = 'no' | 'nobody' | 'many' | 'later' | 'closed' | 'away';
export interface Yes<T> { readonly ok: true; readonly value: T; readonly isClosed: boolean }
export interface No { readonly ok: false; readonly why: Why }
export type Answer<T> = Yes<T> | No;

export interface Person { readonly id: string; readonly kind: 'adult' | 'child'; readonly nickname: Nickname | null; readonly name: string | null }
/** `confirm`: the other adult has said yes, and reads two digits that are typed here. `read`: these two digits are to read to the other adult. */
export interface Friend extends Person { readonly state: 'yes' | 'confirm' | 'read'; readonly back: number | null }
export interface Member extends Person { readonly devices: number; readonly wishes: readonly string[]; readonly friends: readonly Friend[]; readonly withdrawn: readonly Person[] }
export interface Family { readonly number: string; readonly invited: boolean; readonly ready: boolean; readonly locked: boolean; readonly again: boolean; readonly people: readonly Member[] }
export interface Digits { readonly digits: string; readonly until: number }

type Fields = Readonly<Record<string, unknown>>;
const fieldsOf = (value: unknown): Fields => (typeof value === 'object' && value !== null ? value as Fields : {});
const listOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);

/** The name is null for words that this version of the page does not know: this person can still be refused or erased. Nothing else that the service says of a person is read. */
export function readPerson(value: unknown): Person | undefined {
  const { id, kind, nickname } = fieldsOf(value);
  if (typeof id !== 'string' || id === '' || (kind !== 'adult' && kind !== 'child')) return undefined;
  const name = nicknameFrom(nickname);
  return { id, kind, name, nickname: name === null ? null : nickname as Nickname };
}
const readPeople = (value: unknown) => listOf(value).flatMap((one) => readPerson(one) ?? []);

function readFriend(value: unknown): Friend[] {
  const person = readPerson(value);
  const { state, back } = fieldsOf(value);
  if (!person || (state !== 'yes' && state !== 'confirm' && state !== 'read')) return [];
  return [{ ...person, state, back: state === 'read' && Number.isInteger(back) ? back as number : null }];
}

function readMember(value: unknown): Member[] {
  const person = readPerson(value);
  const { devices, wishes, friends, withdrawn } = fieldsOf(value);
  if (!person) return [];
  return [{ ...person, devices: Number.isInteger(devices) ? devices as number : 0, wishes: listOf(wishes).flatMap((wish) => nicknameFrom(wish) ?? []), friends: listOf(friends).flatMap(readFriend), withdrawn: readPeople(withdrawn) }];
}

/** Undefined unless it is whole: a family that is not is never shown as an empty one. */
export function readFamily(value: unknown): Family | undefined {
  const { number, invited, ready, locked, again, people } = fieldsOf(value);
  if (typeof number !== 'string' || !/^\d+$/.test(number) || typeof invited !== 'boolean' || typeof ready !== 'boolean' || !Array.isArray(people)) return undefined;
  const members = people.flatMap(readMember);
  if (members.length < people.length) return undefined;
  return { number, invited, ready, locked: locked === true, again: again === true, people: members };
}

/** Milliseconds that six digits live. */
const LIFE = 600_000;
/** `until` is told by the clock of the service. On a device whose clock is wrong, the ten minutes count from the answer. */
const readDigits = (value: unknown): Digits | undefined => {
  const { digits, until } = fieldsOf(value);
  if (typeof digits !== 'string' || !/^\d{6}$/.test(digits) || typeof until !== 'number') return undefined;
  const now = Date.now();
  return { digits, until: until > now && until <= now + LIFE ? until : now + LIFE };
};
const readId = (value: unknown): string | undefined => {
  const { id } = fieldsOf(value);
  return typeof id === 'string' && id !== '' ? id : undefined;
};
/** The adults among the friends who may play now. */
const readAdults = (value: unknown): readonly string[] | undefined =>
  (Array.isArray(value) ? value.filter((one) => fieldsOf(one).state === 'yes').flatMap((one) => readPerson(one) ?? []).flatMap(({ kind, name }) => (kind === 'adult' && name !== null ? [name] : [])) : undefined);

/** Gives the calls one signal, that ends all of them when the person has waited enough: `ms`, what is left of it after other calls. */
export async function inTime<T>(ask: (late: AbortSignal) => Promise<T>, ms = PATIENCE): Promise<T> {
  const late = new AbortController();
  const timer = setTimeout(() => late.abort(), ms);
  try {
    return await ask(late.signal);
  } finally {
    clearTimeout(timer);
  }
}

interface Ask<T> {
  body?: object;
  /** The one yes of this call: from the status, and from the JSON that a 200 brings. */
  yes(status: number, value: unknown): T | undefined;
  /** It is taken also while play is closed: a refusal is then a refusal. */
  isAlways?: boolean;
  late?: AbortSignal;
}

async function call<T>(name: string, { body, yes, isAlways = false, late }: Ask<T>): Promise<Answer<T>> {
  if (!late) return inTime((signal) => call(name, { body, yes, isAlways, late: signal }));
  try {
    const response = await fetch(`/api/games/v1/${name}`, {
      cache: 'no-store', redirect: 'error', signal: late, ...(body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    });
    const { status, headers } = response;
    const type = headers.get('content-type');
    const isClosed = headers.get('x-play') === 'closed';
    const value = yes(status, status === 200 && type?.startsWith('application/json') ? await response.json() : undefined);
    if (value !== undefined) return { ok: true, value, isClosed };
    return { ok: false, why: whyOf(status, type !== null, isClosed && !isAlways) };
  } catch {
    return { ok: false, why: 'away' }; // no connection, no answer in time, or a page in the place of the service
  }
}

/** The service refuses without a word: a page comes from whatever stands in its place. */
function whyOf(status: number, isPage: boolean, isClosed: boolean): Why {
  if (isClosed && (status === 404 || status === 503)) return 'closed';
  if (status === 503) return 'later';
  if (isPage) return 'away';
  return ({ 401: 'nobody', 403: 'no', 404: 'no', 413: 'no', 429: 'many' } as Record<number, Why>)[status] ?? 'away';
}

const done = (status: number) => (status === 204 ? true as const : undefined);
/** 200 with the id of whom it is about, and the two digits to read, unless one adult has answered for both. */
const readAccepted = (value: unknown): { id: string; back: number | null } | undefined => {
  const id = readId(value);
  const { back } = fieldsOf(value);
  return id === undefined ? undefined : { id, back: Number.isInteger(back) ? back as number : null };
};

export const calls = {
  me: (late?: AbortSignal) => call('me', { yes: (_, value) => readPerson(value), late }),
  adults: (late?: AbortSignal) => call('friends', { yes: (_, value) => readAdults(value), late }),
  family: (late?: AbortSignal) => call('family', { yes: (_, value) => readFamily(value), late }),

  /** 404 here has one cause: the service is closed, and only those who have finished their first visit come in. */
  async enter(late?: AbortSignal): Promise<Answer<true>> {
    const answer = await call('session', { body: {}, yes: done, late });
    return !answer.ok && answer.why === 'no' ? { ok: false, why: 'closed' } : answer;
  },
  leave: (late?: AbortSignal) => call('session/end', { body: {}, yes: done, isAlways: true, late }),
  showDigits: (late?: AbortSignal) => call('devices', { body: {}, yes: (_, value) => readDigits(value), late }),

  begin: (nickname: Nickname, code: string) => call('people/me', { body: { nickname, code, declared: true }, yes: done }),
  addChild: (nickname: Nickname, code: string) => call('people/child', { body: { nickname, code, declared: true }, yes: (_, value) => readId(value) }),
  /** `later`: gone from the game, and the service does the rest by itself. */
  erase: (id: string, code: string) => call('people/erase', { body: { id, code }, isAlways: true, yes: (status) => (status === 204 ? 'now' as const : status === 202 ? 'later' as const : undefined) }),
  forget: () => call('people/forgot', { body: {}, yes: done }),

  attach: (child: string, digits: string, code: string) => call('devices/attach', { body: { for: child, digits, code }, yes: done }),
  detach: (id: string) => call('devices/detach', { body: { for: id }, yes: done, isAlways: true }),

  giveDigits: (who: string, late?: AbortSignal) => call('connections/digits', { body: { for: who }, yes: (_, value) => readDigits(value), isAlways: true, late }),
  accept: (who: string, digits: string, code: string, late?: AbortSignal) => call('connections/accept', { body: { for: who, digits, code }, yes: (_, value) => readAccepted(value), late }),
  confirm: (who: string, id: string, back: number, code: string) => call('connections/confirm', { body: { for: who, id, back, code }, yes: done }),
  refuse: (who: string, id: string) => call('connections/refuse', { body: { for: who, id }, yes: done, isAlways: true }),
  /** Two people of one family: its adult answers for both, and types nothing but the code. */
  agreeInside: (one: string, two: string, code: string) => inTime(async (late): Promise<Answer<unknown>> => {
    const given = await calls.giveDigits(one, late);
    return given.ok ? calls.accept(two, given.value.digits, code, late) : given;
  }),
};

/** What a child tries first on a phone left open: four times the same digit, or four in a row. The service refuses them too. */
export const isEasy = (code: string): boolean => /^(\d)\1+$/.test(code) || '0123456789'.includes(code) || '9876543210'.includes(code);
