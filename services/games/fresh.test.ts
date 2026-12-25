import { expect, it } from 'vitest';
import { FRESH, signedInNow } from './fresh';

const NOW = 1_800_000_000;
const from = (session: { userId: string; authTime: number } | null) => signedInNow(async () => session, () => NOW * 1000)(new Request('https://games.test/api/games/stop'));

it('counts from the central sign-in, not from the session here: a minute at most', async () => {
  for (const [age, isGood] of [[0, true], [FRESH, true], [FRESH + 1, false], [300, false], [-5, true], [-6, false], [NaN, false]] as const) {
    expect(await from({ userId: 'somebody', authTime: NOW - age }), `${age} s`).toBe(isGood ? 'somebody' : undefined);
  }
  expect(await from({ userId: 'somebody' } as never)).toBeUndefined();
  expect(await from(null)).toBeUndefined();
});

it('lets the failure of the sign-in through: nobody is taken for somebody who has not signed in', async () => {
  await expect(signedInNow(() => Promise.reject(new Error('Away')))(new Request('https://games.test/'))).rejects.toThrow('Away');
});
