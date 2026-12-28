import assert from 'node:assert/strict';
import { test } from 'node:test';
import { githubRead } from '../scripts/publish.mjs';

test('release asset requests use the read token only for the original GitHub API request', async () => {
  const token = 'test-only-read-token';
  const calls = [];
  const request = async (_url, { headers, redirect }) => {
    calls.push({ auth: headers.get('authorization'), redirect });
    if (calls.length === 1) {
      return new Response(null, { status: 302, headers: { location: 'https://release.example/file?sig=opaque' } });
    }
    if (calls.length === 2) {
      return new Response(null, { status: 307, headers: { location: 'https://api.github.com/redirected' } });
    }
    return new Response('release');
  };
  const answer = await githubRead(request, token)('https://api.github.com/repos/example/app/releases/assets/123');
  assert.equal(await answer.text(), 'release');
  assert.deepEqual(calls.map(({ auth }) => auth), [`Bearer ${token}`, null, null]);
  assert.ok(calls.every(({ redirect }) => redirect === 'manual'));
});

test('requests work without a token and never authorize another host', async () => {
  const anonymous = async (_url, { headers }) => new Response(String(headers.has('authorization')));
  const publicAsset = await githubRead(anonymous, 'test-token')('https://api.github.com.example.org/');
  assert.equal(await publicAsset.text(), 'false');
  const publicApi = await githubRead(anonymous)('https://api.github.com/');
  assert.equal(await publicApi.text(), 'false');
});

test('request errors redact credentials and signed download URLs', async () => {
  const request = async () => { throw new Error('test-token https://release.example/file?sig=opaque'); };
  await assert.rejects(githubRead(request, 'test-token')('https://api.github.com/'), {
    message: 'GitHub request failed',
  });
});
