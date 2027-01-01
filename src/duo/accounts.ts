/**
 * What the accounts say of a person, as their module writes it, and how the pages read it. A person is an id of our own, two numbers in a closed list of
 * words, and child or adult. One that is not whole is nobody, and a field that is not one of these is never read: no text that somebody wrote can be shown.
 */
import type { Friend, Me } from './players';
import { nicknameFrom, type Nickname } from './words';

export interface Person { readonly id: string; readonly nickname: Nickname; readonly kind: 'adult' | 'child' }
/** `no`: the answer was no. `calls`: the game in which this friend waits for me now; the service of the games adds it. */
export interface Contact extends Person { readonly state: 'yes' | 'waiting' | 'no'; readonly calls?: string }

export function readMe(value: unknown): Me | null {
  const person = value as Partial<Person> | null | undefined;
  const nickname = nicknameFrom(person?.nickname);
  if (!person || nickname === null || typeof person.id !== 'string' || person.id === '' || (person.kind !== 'adult' && person.kind !== 'child')) return null;
  return { id: person.id, nickname, kind: person.kind };
}

const LINKS: Readonly<Record<string, Friend['link']>> = { yes: 'friend', waiting: 'waiting', no: 'no' };

/** The friends that can be shown. One that is damaged is left out. */
export const readFriends = (value: unknown): Friend[] => (Array.isArray(value) ? value : []).flatMap((contact: Partial<Contact> | null) => {
  const person = readMe(contact);
  const link = Object.hasOwn(LINKS, String(contact?.state)) ? LINKS[contact!.state!] : null;
  if (!person || !link) return [];
  const { calls } = contact!;
  return [{ id: person.id, nickname: person.nickname, link, ...(link === 'friend' && typeof calls === 'string' && { calls }) }];
});
