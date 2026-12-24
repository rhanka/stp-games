import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, expect, it } from 'vitest';
import { bucketStore, signatureOf } from './s3';

// The example of the documentation of S3, « Signature calculations for the Authorization header », list of a bucket.
const EXAMPLE = { region: 'us-east-1', keyId: 'AKIAIOSFODNN7EXAMPLE', key: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY' };

it('signs as the documentation of S3 says', () => {
  const headers = signatureOf(EXAMPLE, 'GET', new URL('https://examplebucket.s3.amazonaws.com/?max-keys=2&prefix=J'), new Uint8Array(), new Date('2013-05-24T00:00:00Z'));
  expect(headers.authorization).toBe('AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request,SignedHeaders=host;x-amz-content-sha256;x-amz-date,Signature=34b48302e7b5fa45bde8084f4b7868a86f0a534bc59db6670ed5711ef69dc6f7');
});

const stops: (() => void)[] = [];
afterEach(() => stops.splice(0).forEach((stop) => stop()));

/** A bucket that checks each signature and keeps the same rights as ours: no DELETE. A page of its list has two names. */
async function bucket() {
  const held = new Map<string, Buffer>();
  const asked: string[] = [];
  const server = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const body = Buffer.concat(chunks);
    const url = new URL(request.url!, `http://${request.headers.host}`);
    const time = String(request.headers['x-amz-date']).replace(/(....)(..)(..T..)(..)(..Z)/, '$1-$2-$3:$4:$5');
    asked.push(request.method!);
    if (signatureOf(EXAMPLE, request.method!, url, body, new Date(time)).authorization !== request.headers.authorization) return void response.writeHead(403).end('<Error/>');
    const name = url.pathname.slice('/games/'.length);
    if (request.method === 'PUT') {
      held.set(name, body);
      response.end();
    } else if (url.pathname === '/games') {
      const from = Number(url.searchParams.get('continuation-token')?.slice(4) ?? 0);
      const names = [...held.keys()].sort();
      const more = from + 2 < names.length;
      response.end(`<?xml version="1.0"?><ListBucketResult><IsTruncated>${more}</IsTruncated>${names.slice(from, from + 2).map((one) => `<Contents><Key>${one}</Key></Contents>`).join('')}${more ? `<NextContinuationToken>a&amp;=/${from + 2}</NextContinuationToken>` : ''}</ListBucketResult>`);
    } else if (held.has(name)) response.end(held.get(name));
    else response.writeHead(404).end('<Error/>');
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  stops.push(() => {
    server.close();
    server.closeAllConnections();
  });
  return { held, asked, endpoint: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

it('writes, reads and lists every copy, page after page', async () => {
  const { endpoint, held } = await bucket();
  const store = bucketStore({ ...EXAMPLE, endpoint, bucket: 'games' });
  expect(await store.list()).toEqual([]);
  const bytes = new Uint8Array(70_000).map((_, at) => at % 251);
  await store.put('copies/0000000000001.sqlite', bytes);
  for (const name of ['copies/0000000000002.sqlite', 'copies/0000000000003.sqlite', 'marks/last-copy', 'marks/living']) await store.put(name, Buffer.from('one'));
  await store.put('marks/living', Buffer.from('two'));
  expect(await store.list()).toEqual([...held.keys()].sort());
  expect(await store.get('copies/0000000000001.sqlite')).toEqual(bytes);
  expect(Buffer.from(await store.get('marks/living')).toString()).toBe('two');
});

it('takes no refusal, and no other page, for an answer', async () => {
  const { endpoint } = await bucket();
  const store = bucketStore({ ...EXAMPLE, endpoint, bucket: 'games' });
  await expect(store.get('marks/living')).rejects.toThrow('The store answers 404');
  const other = bucketStore({ ...EXAMPLE, key: 'another', endpoint, bucket: 'games' });
  for (const work of [() => other.put('marks/living', new Uint8Array(3)), () => other.get('marks/living'), other.list]) await expect(work()).rejects.toThrow('The store answers 403');
  await expect(bucketStore({ ...EXAMPLE, endpoint: 'http://127.0.0.1:1', bucket: 'games' }).list()).rejects.toThrow();
  const page = createServer((_, response) => response.end('<html>Welcome</html>')).listen(0, '127.0.0.1');
  stops.push(() => page.close());
  await once(page, 'listening');
  await expect(bucketStore({ ...EXAMPLE, endpoint: `http://127.0.0.1:${(page.address() as AddressInfo).port}`, bucket: 'games' }).list()).rejects.toThrow('Not the list of a store');
});
