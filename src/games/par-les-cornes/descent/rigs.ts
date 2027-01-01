/** Fetches the four models of the riders and the painted horizon once the page shows the race. A race can begin without them: simple riders stand in. */
import type { Model } from '../../../gl3d/scene';
import boardFar from './assets/rider-board-far.car';
import boardNear from './assets/rider-board-near.car';
import skiFar from './assets/rider-ski-far.car';
import skiNear from './assets/rider-ski-near.car';
import horizon from './assets/horizon.webp';
import { band } from './far';
import { parseCar, type Rig } from './rig';

/** An optional file: asked again after a break when it fails, and with no request left after the round. */
function streamed<T>(url: string, lifetime: AbortSignal, decode: (reply: Response) => Promise<T>, discard?: (asset: T) => void) {
  let value: T | undefined, retry = 0;
  return () => {
    if (!lifetime.aborted && performance.now() >= retry) {
      retry = Infinity;
      void fetch(url, { signal: AbortSignal.any([lifetime, AbortSignal.timeout(10_000)]) }).then((reply) => {
        if (!reply.ok) throw new Error('Asset unavailable');
        return decode(reply);
      }).then((asset) => {
        if (lifetime.aborted) discard?.(asset);
        else value = asset;
      }).catch(() => { retry = performance.now() + 2500; });
    }
    return value;
  };
}

const open = async (reply: Response) => parseCar(await new Response(reply.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());

export type Rigs = Readonly<Record<'board' | 'skis', { readonly near: Rig; readonly far: Rig }>>;
export function createFiles() {
  const lifetime = new AbortController();
  const files = [boardNear, boardFar, skiNear, skiFar].map((url) => streamed(url, lifetime.signal, open));
  const far = streamed(horizon, lifetime.signal, async (reply) => band(await createImageBitmap(await reply.blob(), { premultiplyAlpha: 'none' })), (model) => model.atlas?.close());
  return {
    /** All four, or nothing yet. */
    rigs(): Rigs | undefined {
      const [a, b, c, d] = files.map((file) => file());
      return a && b && c && d ? { board: { near: a, far: b }, skis: { near: c, far: d } } : undefined;
    },
    horizon: (): Model | undefined => far(),
    dispose() { lifetime.abort(); far()?.atlas?.close(); },
  };
}
