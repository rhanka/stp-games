/** Downloads the four source meshes and the painted horizon. */
import type { Model } from '../../../gl3d/scene';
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
let riderFiles: (() => Rig | undefined)[] | undefined;
let rigs: Rigs | undefined;
/** The title and successive rounds share the same downloads. */
export function loadRigs(): Rigs | undefined {
  if (rigs || typeof window === 'undefined') return rigs;
  riderFiles ??= [
    new URL('./assets/rider-board-near.car', import.meta.url).href,
    new URL('./assets/rider-board-far.car', import.meta.url).href,
    new URL('./assets/rider-ski-near.car', import.meta.url).href,
    new URL('./assets/rider-ski-far.car', import.meta.url).href,
  ].map((url) => streamed(url, new AbortController().signal, open));
  const [a, b, c, d] = riderFiles.map((file) => file());
  if (a && b && c && d) rigs = { board: { near: a, far: b }, skis: { near: c, far: d } };
  return rigs;
}

export function createHorizon() {
  const lifetime = new AbortController();
  const horizon = new URL('./assets/horizon.webp', import.meta.url).href;
  const far = streamed(horizon, lifetime.signal, async (reply) => band(await createImageBitmap(await reply.blob(), { premultiplyAlpha: 'none' })), (model) => model.atlas?.close());
  return {
    horizon: (): Model | undefined => far(),
    dispose() { lifetime.abort(); far()?.atlas?.close(); },
  };
}
