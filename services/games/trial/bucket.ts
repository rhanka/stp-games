// A bucket on this machine for the tests, with the rights of ours: PUT, GET and the list, no DELETE. It reads each signature on its own: nothing here comes from ../s3.ts.
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

/** The key of the documentation of S3. */
export const EXAMPLE = { region: 'us-east-1', keyId: 'AKIAIOSFODNN7EXAMPLE', key: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY' };

const { subtle } = crypto;
const bytesOf = (text: string) => new TextEncoder().encode(text);
const hex = (data: ArrayBuffer) => [...new Uint8Array(data)].map((one) => one.toString(16).padStart(2, '0')).join('');
const digest = async (data: Uint8Array) => hex(await subtle.digest('SHA-256', new Uint8Array(data)));
const seal = async (key: Uint8Array, text: string) => new Uint8Array(await subtle.sign('HMAC', await subtle.importKey('raw', new Uint8Array(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), bytesOf(text)));
/** Byte by byte, as the documentation says it: UriEncode. */
const written = (text: string) => [...bytesOf(text)].map((one) => (/[A-Za-z0-9._~-]/.test(String.fromCharCode(one)) ? String.fromCharCode(one) : `%${one.toString(16).toUpperCase().padStart(2, '0')}`)).join('');

/** What the documentation asks, from the bytes that have come: the names of the signed headers and the date are those of the request. */
async function isSigned(method: string, target: string, headers: Record<string, string>, body: Uint8Array): Promise<boolean> {
  const [, keyId, day, region, names, signature] = /^AWS4-HMAC-SHA256 Credential=([^/]+)\/(\d{8})\/([^/]+)\/s3\/aws4_request,SignedHeaders=([^,]+),Signature=([0-9a-f]{64})$/.exec(headers.authorization ?? '') ?? [];
  if (keyId !== EXAMPLE.keyId || region !== EXAMPLE.region || !headers['x-amz-date']?.startsWith(day) || headers['x-amz-content-sha256'] !== await digest(body)) return false;
  if (!['host', 'x-amz-content-sha256', 'x-amz-date'].every((name) => names.split(';').includes(name))) return false;
  const [path, query = ''] = target.split('?');
  const pairs = query.split('&').filter(Boolean).map((pair) => pair.split('=').map((part) => written(decodeURIComponent(part)))).sort(([one], [two]) => (one < two ? -1 : 1));
  const canonical = [method, path.split('/').map((part) => written(decodeURIComponent(part))).join('/'), pairs.map(([name, value = '']) => `${name}=${value}`).join('&'), ...names.split(';').map((name) => `${name}:${headers[name].trim()}`), '', names, await digest(body)];
  let key = bytesOf(`AWS4${EXAMPLE.key}`);
  for (const part of [day, region, 's3', 'aws4_request']) key = await seal(key, part);
  const text = `AWS4-HMAC-SHA256\n${headers['x-amz-date']}\n${day}/${region}/s3/aws4_request\n${await digest(bytesOf(canonical.join('\n')))}`;
  return hex((await seal(key, text)).buffer) === signature;
}

/** Its name is `games`. A page of its list has two names, and the word that asks for the next one has every sign that is easy to write wrong. */
export async function startBucket() {
  const held = new Map<string, Buffer>();
  const asked = new Set<string>();
  const WORD = "a+/=!'()*&~ é";
  const server = createServer((request, response) => {
    void (async () => {
      const chunks: Buffer[] = [];
      for await (const chunk of request as AsyncIterable<Buffer>) chunks.push(chunk);
      const body = Buffer.concat(chunks);
      const method = request.method!;
      asked.add(method);
      if (!await isSigned(method, request.url!, request.headers as Record<string, string>, body)) return void response.writeHead(403).end('<Error/>');
      const url = new URL(request.url!, 'http://bucket');
      const name = url.pathname.slice('/games/'.length);
      if (method === 'PUT') {
        held.set(name, body);
        response.end();
      } else if (method === 'GET' && url.pathname === '/games') {
        const next = url.searchParams.get('continuation-token');
        if (next !== null && !next.startsWith(WORD)) return void response.writeHead(400).end('<Error/>');
        const from = Number(next?.slice(WORD.length) ?? 0);
        const names = [...held.keys()].sort();
        const more = from + 2 < names.length;
        response.end(`<?xml version="1.0"?><ListBucketResult><IsTruncated>${more}</IsTruncated>${names.slice(from, from + 2).map((one) => `<Contents><Key>${one}</Key></Contents>`).join('')}${more ? `<NextContinuationToken>${WORD.replace('&', '&amp;')}${from + 2}</NextContinuationToken>` : ''}</ListBucketResult>`);
      } else if (method === 'GET' && held.has(name)) response.end(held.get(name));
      else response.writeHead(method === 'GET' ? 404 : 403).end('<Error/>');
    })().catch(() => response.writeHead(400).end());
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    held, asked, endpoint: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    stop() {
      server.close();
      server.closeAllConnections();
    },
  };
}
