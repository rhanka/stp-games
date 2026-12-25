import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, expect, it } from 'vitest';
import { SILENT } from './copies';
import { bucketStore, LATE, signatureOf } from './s3';
import { EXAMPLE, startBucket } from './trial/bucket';

// « Signature calculations for the Authorization header », list of a bucket.
it('signs as the documentation of S3 says', () => {
  const headers = signatureOf(EXAMPLE, 'GET', new URL('https://examplebucket.s3.amazonaws.com/?max-keys=2&prefix=J'), new Uint8Array(), new Date('2013-05-24T00:00:00Z'));
  expect(headers.authorization).toBe('AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request,SignedHeaders=host;x-amz-content-sha256;x-amz-date,Signature=34b48302e7b5fa45bde8084f4b7868a86f0a534bc59db6670ed5711ef69dc6f7');
});

const stops: (() => void)[] = [];
afterEach(() => stops.splice(0).forEach((stop) => stop()));

async function bucket() {
  const made = await startBucket();
  stops.push(made.stop);
  return made;
}

it('gives up before the service does: nothing arrives after a no', () => expect(LATE).toBeLessThan(SILENT));

it('writes, reads and lists every copy, page after page', async () => {
  const { endpoint, held, asked } = await bucket();
  const store = bucketStore({ ...EXAMPLE, endpoint, bucket: 'games' });
  expect(await store.list()).toEqual([]);
  const bytes = new Uint8Array(70_000).map((_, at) => at % 251);
  await store.put('copies/0000000000001.sqlite', bytes);
  for (const name of ['copies/0000000000002.sqlite', 'copies/0000000000003.sqlite', 'marks/last-copy', 'marks/living']) await store.put(name, Buffer.from('one'));
  await store.put('marks/living', Buffer.from('two'));
  expect(await store.list()).toEqual([...held.keys()].sort());
  expect([...asked].sort()).toEqual(['GET', 'PUT']);
  expect(await store.get('copies/0000000000001.sqlite')).toEqual(bytes);
  expect(Buffer.from(await store.get('marks/living')).toString()).toBe('two');
});

it('gives 1001 names, and nothing at all when a page is missing or cut', async () => {
  const { endpoint, held } = await bucket();
  for (let at = 0; at < 1001; at++) held.set(`marks/erased/${String(at).padStart(16, '0')}`, Buffer.alloc(0));
  const store = bucketStore({ ...EXAMPLE, endpoint, bucket: 'games' });
  expect(await store.list()).toEqual([...held.keys()].sort());
  await store.put('marks/erased/an-id-of-16-char', new Uint8Array()); // of 0 byte
  expect((await store.list()).length).toBe(1002);
  const names = '<ListBucketResult><IsTruncated>true</IsTruncated><Contents><Key>marks/living</Key></Contents>';
  for (const text of [names, `${names}</ListBucketResult>`, `${names}<NextContinuationToken>2</NextContinuationToken></ListBucketResult>`]) {
    const cut = createServer(({ url }, response) => response.writeHead(url!.includes('continuation') ? 500 : 200).end(text)).listen(0, '127.0.0.1');
    stops.push(() => cut.close());
    await once(cut, 'listening');
    await expect(bucketStore({ ...EXAMPLE, endpoint: `http://127.0.0.1:${(cut.address() as AddressInfo).port}`, bucket: 'games' }).list()).rejects.toThrow();
  }
});

it('finds the last stop on the last of many pages, and gives no list when a later page is cut', async () => {
  const { endpoint, held } = await bucket();
  const nameOf = (at: number, state: string) => `marks/play/${String(at).padStart(13, '0')}.${state}`;
  for (let at = 1; at <= 1100; at++) held.set(nameOf(at, 'open'), Buffer.alloc(0));
  held.set(nameOf(1101, 'closed'), Buffer.alloc(0));
  expect((await bucketStore({ ...EXAMPLE, endpoint, bucket: 'games' }).list()).at(-1)).toBe(nameOf(1101, 'closed'));
  const first = `<ListBucketResult><IsTruncated>true</IsTruncated><Contents><Key>${nameOf(1, 'open')}</Key></Contents><NextContinuationToken>2</NextContinuationToken></ListBucketResult>`;
  const second = `<ListBucketResult><IsTruncated>false</IsTruncated><Contents><Key>${nameOf(2, 'closed')}</Key></Contents></ListBucketResult>`;
  let page = second;
  const cut = createServer(({ url }, response) => response.end(url!.includes('continuation') ? page : first)).listen(0, '127.0.0.1');
  stops.push(() => cut.close());
  await once(cut, 'listening');
  const store = bucketStore({ ...EXAMPLE, endpoint: `http://127.0.0.1:${(cut.address() as AddressInfo).port}`, bucket: 'games' });
  expect(await store.list()).toEqual([nameOf(1, 'open'), nameOf(2, 'closed')]);
  for (const wrong of [second.slice(0, 70), second.slice(0, -5), second.replace(/<IsTruncated>.*<.IsTruncated>/, ''), '']) {
    page = wrong;
    await expect(store.list(), wrong).rejects.toThrow('Not the list of a store');
  }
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
