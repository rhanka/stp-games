import { DatabaseSync } from 'node:sqlite';
import { expect, it } from 'vitest';
import { isKept } from './app';
import { accountsOn } from './real';

it('gives a device a cookie that no script and no other site has, or does not start', async () => {
  if (!accountsOn) {
    await expect(import('./main')).rejects.toThrow('No accounts');
    return;
  }
  const accounts = accountsOn(new DatabaseSync(':memory:'), () => {});
  expect(accounts.madeUp).toBeUndefined();
  const response = await accounts.router.fetch(new Request('https://games.test/api/games/v1/devices', { method: 'POST', body: '{}', headers: { 'content-type': 'application/json' } }));
  const cookies = response.headers.getSetCookie();
  expect(cookies.length).toBeGreaterThan(0);
  for (const cookie of cookies) expect(cookie, 'Secure, HttpOnly and SameSite').toSatisfy(isKept);
});
