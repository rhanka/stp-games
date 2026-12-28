import { describe, expect, it, vi } from 'vitest';
import { TODAY } from '../themes/today';
import { type Address } from './grid';
import { PlainTileSource, TileStream, type Eye } from './stream';
import { tileHeader, worldBounds } from './tile';

const origin: Address = [17, 66384, 45084];
const fixture = (address: Address) => JSON.stringify({ ...tileHeader(address), buildings: [], roads: [], crossings: [], cover: [] });
const eyeAt = (address: Address): Eye => {
  const [w, n, e, s] = worldBounds(address);
  return { x: (w + e) / 2, z: (n + s) / 2, lookX: 0, lookZ: -1, wide: 0.9 };
};

describe('city streaming', () => {
  it('reopens previously loaded tile bodies offline and retries unsuccessful downloads', async () => {
    const [zoom, x, z] = origin;
    const retry: Address = [zoom, x + 1, z];
    const request = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(fixture(origin)))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(new Response(fixture(retry)));
    const source = new PlainTileSource(new URL('https://example.invalid/paris/'), request);
    await expect(source.get(origin)).resolves.toEqual(fixture(origin));
    await expect(source.get(retry)).rejects.toThrow('503');
    await expect(source.get(retry)).resolves.toEqual(fixture(retry));
    request.mockRejectedValue(new Error('offline'));
    await expect(source.get(origin)).resolves.toEqual(fixture(origin));
    expect(request).toHaveBeenCalledTimes(3);
  });

  it('uses two requests at once, builds models and drops them when the eye leaves', async () => {
    const requested: Address[] = [];
    const pending: (() => void)[] = [];
    const addresses: Address[] = [origin, [17, 66384, 45083], [17, 66385, 45084]];
    const stream = new TileStream({ get: (address) => {
      requested.push(address);
      return new Promise((resolve) => pending.push(() => resolve(fixture(address))));
    } }, addresses);
    const eye = eyeAt(origin);
    expect(stream.update(eye, 'high', TODAY).loading).toBe(2);
    expect(requested[0]).toEqual(origin);
    expect(stream.update(eye, 'high', TODAY).loading).toBe(2);
    expect(requested).toHaveLength(2);
    for (const release of pending.splice(0)) release();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(stream.update(eye, 'high', TODAY).models.some(({ key }) => key === origin.join('/'))).toBe(true);
    expect(stream.memory().meshBytes).toBeGreaterThan(0);
    const far = stream.update({ ...eye, x: eye.x - 1200 }, 'high', TODAY);
    expect(far.models).toEqual([]);
    expect(stream.memory()).toEqual({ active: 0, meshBytes: 0 });
    for (const release of pending.splice(0)) release();
  });
});

it('reserves every extra draw and triangle before batching the visible tiles', async () => {
  const addresses = Array.from({ length: 4 }, (_, i): Address => [17, 66384, 45084 - i]);
  const stream = new TileStream({ get: async (address) => fixture(address) }, addresses);
  const extras = { drawCalls: 12, triangles: 59_980 };
  const eye = eyeAt(origin);
  for (let i = 0; i < 12; i++) {
    stream.update(eye, 'high', TODAY, extras);
    await Promise.resolve();
    await Promise.resolve();
  }
  const { models } = stream.update(eye, 'high', TODAY, extras);
  expect(models).toHaveLength(1);
  expect(models.reduce((sum, { model }) => sum + model.indices.length / 3, extras.triangles + 13)).toBeLessThanOrEqual(60_000);
});
