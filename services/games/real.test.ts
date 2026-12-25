import { DatabaseSync } from 'node:sqlite';
import { expect, it } from 'vitest';
import { isKept } from './app';
import { accountsOn } from './real';

it.skipIf(accountsOn)('STUB: there are no real accounts yet, so the service on line does not start. Their cookies are not tested', async () => {
  await expect(import('./main')).rejects.toThrow('No accounts');
});

it.runIf(accountsOn)('gives a device a cookie that no script and no other site has', async () => {
  const accounts = accountsOn!(new DatabaseSync(':memory:'), () => {}, { onlyKnown: () => false, letIn() {} });
  expect(accounts.madeUp).toBeUndefined();
  const response = await accounts.router.fetch(new Request('https://games.test/api/games/v1/devices', { method: 'POST', body: '{}', headers: { 'content-type': 'application/json' } }));
  const cookies = response.headers.getSetCookie();
  expect(cookies.length).toBeGreaterThan(0);
  for (const cookie of cookies) expect(cookie, 'Secure, HttpOnly and SameSite').toSatisfy(isKept);
});
