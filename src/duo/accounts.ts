/**
 * What the accounts answer about the person of this device, as the module of accounts writes it, and how the pages read it. A person is an id of our own, two
 * numbers in a closed list of words, and child or adult: a field that is not one of these is never read.
 */
import type { Friend, Me } from './players';
import { nicknameFrom } from './words';

export interface Person { readonly id: string; readonly nickname: readonly [number, number]; readonly kind: 'adult' | 'child' }
export interface Mine extends Person { readonly people: readonly (Person & { readonly state: 'yes' | 'waiting' })[] }

/** The three members of the module, in the service of the games. The router has the `fetch` of Hono, and nothing else of it is used. */
export interface Accounts {
  readonly router: { fetch(request: Request): Response | Promise<Response> };
  /** The account of this device. */
  who(request: Request): Promise<string | null>;
  /** Both sides say yes, now. */
  mayPlay(one: string, two: string): Promise<boolean>;
}

const readPerson = (value: Partial<Person> | null | undefined): Me | null => {
  const nickname = nicknameFrom(value?.nickname);
  return value && nickname !== null && typeof value.id === 'string' && value.id !== '' && (value.kind === 'adult' || value.kind === 'child')
    ? { id: value.id, nickname, kind: value.kind } : null;
};

/** `calls`: the friends who wait in a game now, by id. The service of the games knows it, not the accounts. */
export function readMine(value: unknown, calls: Readonly<Record<string, string>> = {}): { me: Me; friends: Friend[] } | null {
  const mine = value as Partial<Mine> | null;
  const me = readPerson(mine);
  if (!me) return null;
  const friends = (Array.isArray(mine!.people) ? mine!.people : []).flatMap((one: Partial<Mine['people'][number]> | null): Friend[] => {
    const person = readPerson(one);
    if (!person || (one!.state !== 'yes' && one!.state !== 'waiting')) return [];
    const { id, nickname } = person;
    return [{ id, nickname, link: one!.state === 'yes' ? 'friend' : 'waiting', ...(one!.state === 'yes' && typeof calls[id] === 'string' && { calls: calls[id] }) }];
  });
  return { me, friends };
}
