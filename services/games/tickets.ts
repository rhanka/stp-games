// The tickets of the rooms, signed with a key drawn at each start and stored nowhere. They never reach a page.
import { generateKeyPairSync, sign, verify } from 'node:crypto';
import type { Ticket } from '../../src/core/net/contract';

export function createSigner() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  return {
    /** For the rooms, which check each ticket with it. */
    publicKey,
    sign(ticket: Ticket): string {
      const text = Buffer.from(JSON.stringify(ticket)).toString('base64url');
      return `${text}.${sign(null, Buffer.from(text), privateKey).toString('base64url')}`;
    },
    read(value: string): Ticket | null {
      const [text, signature, more] = value.split('.');
      if (!text || !signature || more !== undefined || !verify(null, Buffer.from(text), publicKey, Buffer.from(signature, 'base64url'))) return null;
      return JSON.parse(Buffer.from(text, 'base64url').toString()) as Ticket;
    },
  };
}
