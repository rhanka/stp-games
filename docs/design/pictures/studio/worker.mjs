import { parentPort, workerData } from 'node:worker_threads';
import { renderRows } from './core.mjs';
const { file, name, args, W, H } = workerData;
const mod = await import(file);
const scene = await mod[name](args);
parentPort.on('message', ({ y0, y1 }) => { const { buf, depths } = renderRows(scene, W, H, y0, y1); parentPort.postMessage({ y0, y1, b: buf, z: depths }, depths ? [buf.buffer, depths.buffer] : [buf.buffer]); });
parentPort.postMessage({ ready: true });
