// The store of the copies in a bucket, with what Node has: `fetch`, and the signature of AWS, version 4. Its key writes, reads and lists. It has no use of a right to delete.
import { createHash, createHmac } from 'node:crypto';
import type { Store } from './copies';

export interface BucketInit {
  /** `https://s3.…`, without the bucket, which comes first in each path. */
  endpoint: string;
  region: string;
  bucket: string;
  keyId: string;
  key: string;
}

/** Milliseconds for one answer: less than `SILENT` of ./copies.ts, so that a write which was given up does not arrive later. */
export const LATE = 9000;

/** As the signature asks: all is written %XX but letters, digits and -._~ */
const written = (text: string) => encodeURIComponent(text).replace(/[!'()*]/g, (one) => `%${one.charCodeAt(0).toString(16).toUpperCase()}`);

const sha256 = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex');
const hmac = (key: string | Uint8Array, text: string) => createHmac('sha256', key).update(text).digest();

/** What makes this request the one of the holder of the key. The query comes sorted, and written as in the address. */
export function signatureOf({ region, keyId, key }: Pick<BucketInit, 'region' | 'keyId' | 'key'>, method: string, url: URL, body: Uint8Array, at: Date): Record<string, string> {
  const time = at.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const scope = `${time.slice(0, 8)}/${region}/s3/aws4_request`;
  const sent = { host: url.host, 'x-amz-content-sha256': sha256(body), 'x-amz-date': time };
  const names = Object.keys(sent).join(';');
  const asked = [method, url.pathname, url.search.slice(1), ...Object.entries(sent).map(([name, value]) => `${name}:${value}`), '', names, sent['x-amz-content-sha256']].join('\n');
  const own = [time.slice(0, 8), region, 's3', 'aws4_request'].reduce<string | Uint8Array>((last, part) => hmac(last, part), `AWS4${key}`);
  const signature = createHmac('sha256', own).update(['AWS4-HMAC-SHA256', time, scope, sha256(asked)].join('\n')).digest('hex');
  return { 'x-amz-content-sha256': sent['x-amz-content-sha256'], 'x-amz-date': time, authorization: `AWS4-HMAC-SHA256 Credential=${keyId}/${scope},SignedHeaders=${names},Signature=${signature}` };
}

export function bucketStore(init: BucketInit): Store {
  const call = async (method: string, path: string, query: Record<string, string> = {}, body = new Uint8Array()): Promise<Response> => {
    const url = new URL(`/${init.bucket}${path}`, init.endpoint);
    url.search = Object.keys(query).sort().map((name) => `${name}=${written(query[name])}`).join('&');
    const response = await fetch(url, { method, headers: signatureOf(init, method, url, body, new Date()), redirect: 'error', signal: AbortSignal.timeout(LATE), ...(method === 'PUT' && { body }) });
    if (response.ok) return response;
    await response.body?.cancel();
    throw new Error(`The store answers ${response.status}`); // no address, no name, no key
  };
  return {
    async put(name, bytes) {
      await (await call('PUT', `/${name}`, {}, new Uint8Array(bytes))).arrayBuffer();
    },
    get: async (name) => new Uint8Array(await (await call('GET', `/${name}`)).arrayBuffer()),
    /** All of them: a list has 1000 names at most, then says how to go on. */
    async list() {
      const names: string[] = [];
      let next: string | undefined;
      do {
        const text = await (await call('GET', '', { 'list-type': '2', ...(next !== undefined && { 'continuation-token': next }) })).text();
        if (!text.includes('<ListBucketResult') || !text.includes('</ListBucketResult>') || !/<IsTruncated>(true|false)</.test(text)) throw new Error('Not the list of a store');
        names.push(...[...text.matchAll(/<Key>([^<]*)<\/Key>/g)].map((found) => found[1])); // our own names have nothing to unescape
        next = /<IsTruncated>true</.test(text) ? /<NextContinuationToken>([^<]+)</.exec(text)![1].replaceAll('&amp;', '&') : undefined;
      } while (next !== undefined);
      return names;
    },
  };
}
