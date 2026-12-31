import { gzipSync } from 'node:zlib';
import { expect, it, vi } from 'vitest';
import { decodeModel, modelTiers } from './models';

function fixture() {
  // One mapped triangle with a satin palette, and five empty slots.
  const bytes = new Uint8Array(16 + 6 * 20 + 3 * 14 + 6);
  const data = new DataView(bytes.buffer);
  bytes.set([87, 67, 82, 49, 1, 1, 0, 0, 255, 190, 49, 255, 0, 0, 1, 0]);
  data.setFloat32(16, -0.75, true);
  data.setUint32(28, 3, true);
  data.setUint32(32, 3, true);
  bytes[43] = 127;
  data.setInt16(50, 8192, true);
  data.setInt16(66, 8192, true);
  data.setUint16(80, 1, true);
  data.setUint16(82, 2, true);
  return bytes;
}

it('decodes pivots, geometry and atlas coordinates from the six slots', () => {
  const bytes = fixture();
  const atlas = { width: 16, height: 16 } as ImageBitmap;
  const parts = decodeModel(bytes.buffer, atlas);
  expect(parts).toHaveLength(6);
  expect(parts[0].pivot).toEqual([-0.75, 0, 0]);
  expect(parts[0].model.atlas).toBe(atlas);
  expect([...parts[0].model.indices]).toEqual([0, 1, 2]);
  expect(parts[0].model.vertices[10]).toBe(1);
  expect(parts[0].model.vertices[21]).toBe(1);
  expect(parts.slice(1).every(({ model }) => model.indices.length === 0)).toBe(true);
  expect(() => decodeModel(bytes.buffer.slice(0, -1))).toThrow();
  bytes[80] = 3;
  expect(() => decodeModel(bytes.buffer)).toThrow('index');
});

it('shares a pending download and reports availability only after decoding', async () => {
  const fetch = vi.fn(async () => new Response(new Uint8Array(gzipSync(fixture()))));
  vi.stubGlobal('fetch', fetch);
  try {
    const files = () => ({ mesh: './fixture.car' });
    const first = modelTiers(files);
    const second = modelTiers(files);
    first.want(1);
    second.want(1);
    expect(first.best(1)).toBeUndefined();
    expect(first.pending(1)).toBe(true);
    await vi.waitFor(() => expect(second.best(1)).toHaveLength(6));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(second.best(0)).toBeUndefined();
    expect(first.best(1)).toBe(second.best(1));
    second.dispose();
    expect(second.best(1)).toBeUndefined();
  } finally {
    vi.unstubAllGlobals();
  }
});

it('retries both tiers when their shared atlas failed', async () => {
  let offline = true;
  const fetch = vi.fn(async (url: string) => url.endsWith('.webp')
    ? new Response('', { status: offline ? 503 : 200 })
    : new Response(new Uint8Array(gzipSync(fixture()))));
  vi.stubGlobal('fetch', fetch);
  vi.stubGlobal('createImageBitmap', async () => ({ width: 32, height: 32 }));
  try {
    const tiers = modelTiers(tier => ({ mesh: `./retry-${tier}.car`, atlas: './retry.webp' }));
    tiers.want(0);
    tiers.want(1);
    await vi.waitFor(() => expect(tiers.pending(0) || tiers.pending(1)).toBe(false));
    expect(tiers.best(1)).toBeUndefined();
    offline = false;
    tiers.want(0);
    tiers.want(1);
    await vi.waitFor(() => expect(tiers.best(1, true)).toHaveLength(6));
    expect(tiers.best(0, true)?.[0].model.atlas).toBe(tiers.best(1, true)?.[0].model.atlas);
    expect(tiers.best(1, true)).toHaveLength(6);
    expect(fetch.mock.calls.filter(([url]) => url.endsWith('.webp'))).toHaveLength(2);
  } finally {
    vi.unstubAllGlobals();
  }
});
