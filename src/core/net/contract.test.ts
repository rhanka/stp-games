import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('is the contract that both sides copy as it is', () => {
  const text = readFileSync(new URL('./contract.ts', import.meta.url));
  expect(createHash('sha256').update(text).digest('hex')).toBe('50457831588b0eabe196572da316e649ec630f846ba27847d631d302cd62708c');
});
