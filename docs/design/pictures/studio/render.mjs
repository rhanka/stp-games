import { Worker } from 'node:worker_threads';
import os from 'node:os';
import { sharp } from './sharp.mjs';
export { sharp };
sharp.concurrency(2);
/** Renders one scene with a few low-priority threads; returns raw RGBA bytes. */
export async function render(file, name, args, W, H, threads = 6) {
  os.setPriority(0, 19);
  const t0 = Date.now(), depth = new Float32Array(W * H), rgba = Buffer.alloc(W * H * 4), step = Math.max(8, Math.ceil(H / (threads * 6)));
  let next = 0, left = 0;
  await new Promise((done, fail) => {
    for (let i = 0; i < threads; i++) {
      const w = new Worker(new URL('./worker.mjs', import.meta.url), { workerData: { file, name, args, W, H } });
      const give = () => { if (next >= H) { w.terminate(); if (--left === 0) done(); return; } const y0 = next; next = Math.min(H, next + step); w.postMessage({ y0, y1: next }); };
      left++;
      w.on('error', fail);
      w.on('message', (m) => { if (m.z) depth.set(m.z, m.y0 * W); if (!m.ready) for (let k = 0, o = m.y0 * W * 4; k < m.b.length; k++, o++) rgba[o] = Math.max(0, Math.min(255, Math.round(m.b[k] * 255 + (k % 4 === 3 ? 0 : (((k * 7919 + m.y0 * 104729) % 97) / 97 - 0.5) * 0.9)))); give(); });
    }
  });
  console.log(`${name} ${JSON.stringify(args ?? '')} ${W}x${H} ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  rgba.depth = depth;
  return rgba;
}
export const image = (rgba, W, H) => sharp(rgba, { raw: { width: W, height: H, channels: 4 } });

/** Blur that grows with the distance: sharp up to `from`, full blur at `to`. What is sharp does not leak into what is blurred. */
export async function focus(rgba, W, H, { from, to, radius }) {
  const n = W * H, amount = new Float32Array(n), far = Buffer.from(rgba), pics = [];
  for (let i = 0; i < n; i++) { let q = (rgba.depth[i] - from) / (to - from); q = q < 0 ? 0 : q > 1 ? 1 : q; amount[i] = q * q * (3 - 2 * q); far[i * 4 + 3] = Math.round(Math.min(1, amount[i] * 1.6 + 0.012) * 255); }
  for (const s of [radius * 0.35, radius]) pics.push(await image(far, W, H).blur(Math.max(0.4, s)).raw().toBuffer());
  const out = Buffer.from(rgba);
  for (let i = 0; i < n; i++) { const q = amount[i]; for (let c = 0; c < 3; c++) { const o = i * 4 + c; out[o] = q < 0.5 ? rgba[o] * (1 - q * 2) + pics[0][o] * q * 2 : pics[0][o] * (2 - q * 2) + pics[1][o] * (q * 2 - 1); } }
  return out;
}
