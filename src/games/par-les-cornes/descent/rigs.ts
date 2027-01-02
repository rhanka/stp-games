/** Downloads the four source meshes and the painted horizon. */
import { signal } from '@preact/signals';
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
let batch: AbortController | undefined, owners = 0;
let rigs: Rigs | undefined;
const failed = signal(false);
export const rigLoadFailed: Readonly<typeof failed> = failed;
export const loadRigs = () => rigs;

function wait(ms: number, lifetime: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const cancel = () => { clearTimeout(timer); reject(lifetime.reason); };
    const timer = setTimeout(() => { lifetime.removeEventListener('abort', cancel); resolve(); }, ms);
    lifetime.addEventListener('abort', cancel, { once: true });
  });
}

async function riderFile(url: string, lifetime: AbortSignal): Promise<Rig> {
  // At most 12.75 seconds, including the pauses, when all three requests time out.
  for (const pause of [750, 1500, 0]) {
    lifetime.throwIfAborted();
    try {
      const reply = await fetch(url, { signal: AbortSignal.any([lifetime, AbortSignal.timeout(3500)]) });
      if (!reply.ok) throw new Error('Rider unavailable');
      return await open(reply);
    } catch (error) {
      lifetime.throwIfAborted();
      if (!pause) throw error;
      await wait(pause, lifetime);
    }
  }
  throw new Error('Rider unavailable');
}

/** The title and race share one batch. Only asking to play clears a previous failure. */
export function retainRigs(play = false): () => void {
  if (typeof window === 'undefined' || rigs) return () => {};
  owners++;
  if (play) failed.value = false;
  if (!batch && !failed.peek()) {
    const request = batch = new AbortController();
    void Promise.all([
      new URL('./assets/rider-board-near.car', import.meta.url).href,
      new URL('./assets/rider-board-far.car', import.meta.url).href,
      new URL('./assets/rider-ski-near.car', import.meta.url).href,
      new URL('./assets/rider-ski-far.car', import.meta.url).href,
    ].map((url) => riderFile(url, request.signal))).then(([a, b, c, d]) => {
      if (batch !== request) return;
      batch = undefined;
      rigs = { board: { near: a, far: b }, skis: { near: c, far: d } };
    }, () => {
      if (batch !== request) return;
      batch = undefined;
      request.abort();
      failed.value = true;
    });
  }
  return () => {
    owners--;
    // The title can be disposed just before the race claims the batch, in the same turn.
    queueMicrotask(() => {
      if (owners || !batch) return;
      const request = batch;
      batch = undefined;
      request.abort();
    });
  };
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
